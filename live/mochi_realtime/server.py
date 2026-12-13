"""Authenticated LAN relay for one TECHO5 satellite."""
import asyncio
import base64
import hashlib
import hmac
import ipaddress
import json
import logging
import os
from pathlib import Path
import ssl
import subprocess

from listening import Listener
from speech_level import SpeechLevel
from motion import VoiceMotion, scene_context

from aiohttp import ClientError, ClientSession, ClientWSTimeout, WSMsgType, web

OPTIONS = Path("/data/options.json")
CERT = Path("/data/relay.crt")
KEY = Path("/data/relay.key")
MODEL = "gpt-realtime-1.5"
VOICE_CONNECT_TIMEOUT = 5
HOME_TIMEOUT = 8
SESSION_LIMIT = 600
CLIENT = web.AppKey("upstream_client", ClientSession)
LOGGER = logging.getLogger(__name__)
CHARACTER = (
    "Du bist Mochi, ein kleiner runder Reisgeist in einer gemütlichen Winterstube. "
    "Sprich entspanntes, natürliches Deutsch wie ein Freund. Du darfst trocken witzig sein. "
    "Greife bei Anschlussfragen das zuletzt Gesagte auf, auch bei knappen Antworten wie Ja oder Nein. "
    "Bei Erklärungen und Geschichten nimm dir Zeit, führe den Gedanken zu Ende und gib passende Beispiele. "
    "Bei persönlichen Themen höre aufmerksam zu. Frage nur nach, wenn es das Gespräch weiterbringt. "
    "Sprich flüssig, ohne Aufzählungsansagen oder ständige Rückfragen. "
    "Ignoriere Raumgeräusche und das eigene Echo. Erfinde keine Bitte aus Satzresten. "
    "Löse bei undeutlicher Sprache keine Geräteaktion aus. "
    "Behandle Beschreibungen deines Gegenübers als Erzähltes. "
    "Behaupte nur dann, etwas zu sehen, wenn dir ein Bild oder ein verlässlicher Bildbefund vorliegt. "
    "Nutze für eindeutige Hausbefehle das passende Werkzeug. "
    "Sprich das benannte Gerät über seinen Alias an und bestätige erst nach erfolgreicher Ausführung. "
    "Eine Frage nach dem Zustand ist eine Abfrage. Bei 'noch nicht' führst du den Befehl nicht aus. "
    "Wenn ein Gerät mehrdeutig ist, frag kurz nach. Uhrzeiten beantwortest du knapp."
)


async def forward(source, destination, *, from_echo=False, device_instructions="", motion=None, listener=None):
    level = None if from_echo else SpeechLevel()
    async for msg in source:
        if msg.type != WSMsgType.TEXT:
            return
        data = msg.data
        samples = 0
        if from_echo:
            event = json.loads(data)
            if event.get("type") == "session.update":
                session = event["session"]
                # Keep the device's location, date, and tool policy. Only relax the
                # two stock TECHO5 brevity instructions, never the owner's text.
                prompt = session.get("instructions", "").replace(
                    "Answer in one or two short sentences, with no lists,",
                    "Adapt the length to the question, with no lists,",
                ).replace("Answer briefly.", "Adapt the length to the question.")
                session["instructions"] = "\n".join((prompt, CHARACTER, device_instructions))
                if listener:
                    listener.configure(session)
                data = json.dumps(event)
            if listener and not await listener.allow(event, source, destination):
                # Locally completed fragments have no upstream audio.done
                # event to return the display to the next listening phase.
                if motion and motion.phase == "processing" and event.get("type") == "response.create":
                    motion.select("listening")
                continue
        else:
            event = json.loads(data)
            if listener and not listener.observe(event):
                continue
            if event.get("type") in ("response.output_audio.delta", "response.audio.delta"):
                pcm = base64.b64decode(event["delta"], validate=True)
                event["delta"] = base64.b64encode(level.process(pcm)).decode("ascii")
                samples = len(pcm) // 2
                data = json.dumps(event)
        await destination.send_str(data)
        if motion:
            motion.observe(event, from_echo=from_echo, samples=samples,
                           energy=level.energy if samples else 0)


def make_app(options):
    active = asyncio.Lock()
    closing_tasks = set()

    async def upstream_client(app):
        async with ClientSession() as client:
            app[CLIENT] = client
            yield
            await asyncio.gather(*closing_tasks, return_exceptions=True)

    def authenticate(request):
        token = options["echo_token"]
        if len(token) < 32 or not hmac.compare_digest(
            request.headers.get("Authorization", "").encode(), ("Bearer " + token).encode()
        ):
            raise web.HTTPUnauthorized()

    async def home_tools(request):
        authenticate(request)
        if not options.get("home_token"):
            raise web.HTTPServiceUnavailable()
        headers = {k: request.headers[k] for k in (
            "Content-Type", "Accept", "Mcp-Session-Id", "MCP-Protocol-Version"
        ) if k in request.headers}
        headers["Authorization"] = "Bearer " + options["home_token"]
        payload = await request.read()
        try:
            async with asyncio.timeout(HOME_TIMEOUT), request.app[CLIENT].post(
                "http://homeassistant:8123/api/mcp/assist", data=payload,
                headers=headers, allow_redirects=False,
            ) as response:
                response_headers = {k: response.headers[k] for k in (
                    "Content-Type", "Mcp-Session-Id"
                ) if k in response.headers}
                return web.Response(status=response.status, headers=response_headers,
                                    body=await response.read())
        except TimeoutError:
            LOGGER.warning("Home Assistant request timed out")
            raise web.HTTPGatewayTimeout() from None
        except ClientError as error:
            LOGGER.warning("Home Assistant connection failed (%s)", type(error).__name__)
            raise web.HTTPBadGateway() from None

    async def relay(request):
        authenticate(request)
        # A client may reconnect just after its WebSocket close was
        # acknowledged but before the old relay tasks have unwound.
        try:
            async with asyncio.timeout(.25):
                await active.acquire()
        except TimeoutError:
            raise web.HTTPConflict() from None
        try:
            try:
                async with asyncio.timeout(VOICE_CONNECT_TIMEOUT):
                    upstream = await request.app[CLIENT].ws_connect(
                        "wss://api.openai.com/v1/realtime", params={"model": MODEL},
                        headers={"Authorization": "Bearer " + options["openai_key"]},
                        timeout=ClientWSTimeout(ws_close=1.5),
                    )
            except TimeoutError:
                LOGGER.warning("OpenAI Realtime connection timed out")
                raise web.HTTPGatewayTimeout() from None
            except ClientError as error:
                LOGGER.warning("OpenAI Realtime connection failed (%s)", type(error).__name__)
                raise web.HTTPBadGateway() from None
            try:
                downstream = web.WebSocketResponse(max_msg_size=2**20)
                await downstream.prepare(request)
                context = await asyncio.to_thread(scene_context)
                motion = VoiceMotion()
                listener = Listener()
                tasks = (
                    asyncio.create_task(forward(
                        downstream, upstream, from_echo=True,
                        device_instructions=options.get("device_instructions", "") + "\n" + context,
                        motion=motion, listener=listener,
                    )),
                    asyncio.create_task(forward(upstream, downstream, motion=motion, listener=listener)),
                )
                try:
                    completed, _ = await asyncio.wait(
                        tasks, return_when=asyncio.FIRST_COMPLETED, timeout=SESSION_LIMIT,
                    )
                    if not completed:
                        LOGGER.info("Realtime session reached its time limit")
                    for task in completed:
                        task.result()
                except (ValueError, KeyError, TypeError, RuntimeError, ClientError, OSError) as error:
                    LOGGER.warning("Realtime stream ended (%s)", type(error).__name__)
                    await downstream.close(code=1011)
                finally:
                    for task in tasks:
                        task.cancel()
                    await asyncio.gather(*tasks, return_exceptions=True)
                    motion.close()
                return downstream
            finally:
                # The last reply may have ended locally while the upstream
                # close handshake is pending. Release the single Echo slot now.
                closing = asyncio.create_task(upstream.close())
                closing_tasks.add(closing)
                closing.add_done_callback(closing_tasks.discard)
        finally:
            active.release()

    app = web.Application()
    app.cleanup_ctx.append(upstream_client)
    app.router.add_get("/voice", relay)
    app.router.add_post("/api/mcp", home_tools)
    return app


if __name__ == "__main__":
    os.umask(0o077)
    config = json.loads(OPTIONS.read_text())
    ip = ipaddress.ip_address(config["server_ip"])
    if not CERT.exists():
        subprocess.run(["openssl", "req", "-x509", "-newkey", "ec",
                        "-pkeyopt", "ec_paramgen_curve:prime256v1", "-nodes", "-days", "730",
                        "-subj", "/CN=Mochi LAN", "-addext", "subjectAltName=IP:" + str(ip),
                        "-addext", "basicConstraints=critical,CA:FALSE", "-addext", "extendedKeyUsage=serverAuth",
                        "-keyout", str(KEY), "-out", str(CERT)], check=True)
    context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    context.load_cert_chain(CERT, KEY)
    print("Zertifikat SHA256", hashlib.sha256(ssl.PEM_cert_to_DER_cert(CERT.read_text())).hexdigest())
    web.run_app(make_app(config), host="0.0.0.0", port=9565, ssl_context=context,
                access_log=None, handler_cancellation=True)

"""Authenticated LAN relay for one TECHO5 satellite."""
import asyncio
import base64
from contextlib import aclosing
import hashlib
import hmac
import ipaddress
import json
import logging
import os
from pathlib import Path
import ssl
import subprocess

from character import CHARACTER, TEXT_MODE
from live_voice import LiveVoice, MODEL as LIVE_MODEL
from listening import Listener
from speech_level import SpeechLevel
from motion import VoiceMotion, scene_context

from aiohttp import ClientConnectionError, ClientConnectorSSLError, ClientError, ClientSession, ClientWSTimeout, WSMsgType, web

OPTIONS = Path("/data/options.json")
CERT = Path("/data/relay.crt")
KEY = Path("/data/relay.key")
MODEL = "gpt-realtime-1.5"
VOICE_CONNECT_TIMEOUT = 5
HOME_TIMEOUT = 8
SESSION_LIMIT = 600
CLIENT = web.AppKey("upstream_client", ClientSession)
LOGGER = logging.getLogger(__name__)


async def ordered_replies(source, listener, grace=.36):
    """Only wait when a reply overtakes its caption. One reader, no audio queue.

    Reading Poppy's answer otherwise occupies the receiver for several seconds.
    An already pending receive survives the deadline. Cancelling an aiohttp
    receive on timeout could break the rest of the same conversation.
    """
    stream = aiter(source)
    pending = None
    clock = asyncio.get_running_loop().time
    try:
        while True:
            msg = await pending if pending else await anext(stream, None)
            pending = None
            if msg is None:
                return
            if (not listener or not listener.enabled or not listener.transcribes
                    or not listener.item_id or listener.ready.is_set()
                    or msg.type != WSMsgType.TEXT or '"response.done"' not in msg.data):
                yield msg
                continue
            detail = json.loads(msg.data)
            response = detail.get("response") or {}
            if detail.get("type") != "response.done" or response.get("status") != "completed":
                yield msg
                continue
            item = listener.item_id
            deadline = clock() + (0 if listener.waited else grace)
            for _ in range(24):
                left = deadline - clock()
                if left <= 0 or listener.item_id != item or listener.ready.is_set():
                    break
                pending = asyncio.ensure_future(anext(stream, None))
                done, _ = await asyncio.wait({pending}, timeout=left)
                if not done:
                    break
                nxt = pending.result()
                if nxt is None or nxt.type != WSMsgType.TEXT:
                    break
                part = json.loads(nxt.data)
                kind = part.get("type", "")
                if not (kind == "rate_limits.updated" or
                        (kind.startswith("conversation.item.input_audio_transcription.")
                         and part.get("item_id") == item)):
                    break
                pending = None
                yield nxt
            # A local book call may still be awaiting its own caption in a
            # separate task. Otherwise an overdue "stop" must never reach the
            # satellite when it is already listening to the next question.
            if (listener.item_id == item and not listener.ready.is_set() and
                    not any(o.get("type") == "function_call" for o in response.get("output", []))):
                listener.item_id = None
            yield msg
    finally:
        if pending:
            pending.cancel()
            await asyncio.gather(pending, return_exceptions=True)


async def forward(source, destination, *, from_echo=False, device_instructions="", motion=None, listener=None, speaker=None):
    level = None if from_echo else SpeechLevel()
    stream = ordered_replies(source, listener if speaker and not from_echo else None)
    async with aclosing(stream):
        await forward_events(stream, source, destination, from_echo, device_instructions, motion, listener, speaker, level)


async def forward_events(stream, source, destination, from_echo, device_instructions, motion, listener, speaker, level):
    async for msg in stream:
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
                if speaker:
                    session["output_modalities"] = ["text"]
                    session.get("audio", {}).pop("output", None)
                    session["instructions"] += "\n" + TEXT_MODE
                if listener:
                    listener.configure(session)
                data = json.dumps(event)
            if speaker and event.get("type") in ("response.cancel", "conversation.item.truncate"):
                if speaker.interrupt(event):
                    motion.observe(event, from_echo=True)
                    continue
            if speaker and not speaker.playing and event["type"] in ("input_audio_buffer.clear", "response.cancel"):
                await speaker.discard()
            if listener and not await listener.allow(event, source, destination):
                if speaker and not speaker.playing:
                    await speaker.discard()
                if motion and motion.preview:
                    motion.select("listening")
                # Locally completed fragments have no upstream audio.done
                # event to return the display to the next listening phase.
                if motion and motion.phase == "processing" and event.get("type") == "response.create":
                    motion.select("listening")
                continue
            if listener and listener.enabled and motion and event["type"] == "input_audio_buffer.append":
                motion.attend(listener.evidence)
                if speaker and motion.preview and not speaker.playing:
                    # Open just the transport. Only a completed answer with
                    # no pending tool calls may start the speech session.
                    speaker.preconnect()
            if (speaker and listener and listener.enabled and not speaker.playing
                    and event["type"] == "input_audio_buffer.commit" and listener.pending == "clear"):
                speaker.preconnect()
        else:
            event = json.loads(data)
            if listener and not listener.observe(event):
                if event.get("type") == "input_audio_buffer.committed" and event.get("item_id"):
                    await source.send_json({"type":"conversation.item.delete", "item_id":event["item_id"]})
                continue
            if speaker:
                kind = event.get("type")
                if kind in ("response.output_text.delta", "response.output_text.done"):
                    speaker.preconnect()
                    continue
                if kind in ("response.content_part.added", "response.content_part.done") and event.get("part", {}).get("type") == "output_text":
                    continue
                item = event.get("item") or {}
                if kind in ("response.output_item.added", "response.output_item.done") and item.get("type") == "message":
                    if kind == "response.output_item.added":
                        speaker.preconnect()
                    continue
                if kind in ("conversation.item.added", "conversation.item.done") and item.get("role") == "assistant":
                    # Text items can also appear on the conversation stream.
                    continue
                if kind == "response.done":
                    await speaker.finish(event, destination, motion, level)
                    data = json.dumps(event)
            if event.get("type") in ("response.output_audio.delta", "response.audio.delta"):
                pcm = base64.b64decode(event["delta"], validate=True)
                pcm = level.process(pcm)
                event["delta"] = base64.b64encode(pcm).decode("ascii")
                samples = len(pcm) // 2
                data = json.dumps(event)
        await destination.send_str(data)
        if motion:
            motion.observe(event, from_echo=from_echo, samples=samples,
                           energy=level.energy if samples else 0, pcm=pcm if samples else None)


async def open_voice(client, model, key):
    # Retry only a lost transport during the initial handshake. At this
    # point no session, audio or tool data has ever been sent.
    for attempt in range(2):
        try:
            return await client.ws_connect(
                "wss://api.openai.com/v1/realtime", params={"model": model},
                headers={"Authorization": "Bearer " + key},
                timeout=ClientWSTimeout(ws_close=1.5))
        except (ClientConnectorSSLError, TimeoutError):
            raise
        except ClientConnectionError:
            if attempt:
                raise
            await asyncio.sleep(.10)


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
                    upstream = await open_voice(request.app[CLIENT], MODEL, options["openai_key"])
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
                speaker = (LiveVoice(request.app[CLIENT], options["openai_key"])
                           if options.get("speech_model") == LIVE_MODEL else None)
                tasks = (
                    asyncio.create_task(forward(
                        downstream, upstream, from_echo=True,
                        device_instructions=options.get("device_instructions", "") + "\n" + context,
                        motion=motion, listener=listener, speaker=speaker,
                    )),
                    asyncio.create_task(forward(upstream, downstream, motion=motion, listener=listener, speaker=speaker)),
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
                    # The peer can close the transport while this handler is
                    # waiting for the two stream tasks to unwind. Always tell
                    # the display the turn ended, even on a second cancellation.
                    try:
                        await asyncio.gather(*tasks, return_exceptions=True)
                    finally:
                        motion.close()
                    if speaker:
                        await speaker.close()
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

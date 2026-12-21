"""GPT-Live PCM reader shared by the Echo relay and Assist speech output."""
import asyncio
from array import array
import base64
import re
from time import monotonic

from aiohttp import WSMsgType

MODEL = "gpt-live-1.1"
URL = "wss://api.openai.com/v1/live/sessions"
RATE = 24000
SILENCE = base64.b64encode(bytes(RATE*2//10)).decode("ascii")


async def pace(ws):
    """Live expects real-time PCM even when the speaker is reading a line."""
    while True:
        await ws.send_json({"type": "session.input_audio.append", "audio": SILENCE})
        await asyncio.sleep(.1)


async def speech(ws, text, voice, style):
    line = text.replace("<", "‹").replace(">", "›")
    session = {
        "model": MODEL, "instructions": style, "store": False,
        "audio": {"format": {"type": "audio/pcm", "rate": RATE}, "output": {"voice": voice}},
        "delegation": {"type": "client"},
    }
    if isinstance(voice, dict):
        # The optional Assist voice designs expect the initial script as input.
        session["input"] = [{"type": "message", "role": "developer", "content": [{
            "type": "input_text",
            "text": "Your first and only utterance is this exact German line. Read it immediately: "
                    "<say>"+line+"</say>",
        }]}]
    await ws.send_json({"type": "session.start", "session": session})
    clock = None
    quiet = bytearray()
    last, started = None, monotonic()
    expected = re.findall(r"\w+", text.casefold())
    transcript = ""
    tail = 1.25
    try:
        # Live has no audio-done event. Trim trailing silence locally, retaining
        # short pauses inside the line. Never stall the Echo on an empty stream.
        async with asyncio.timeout(90):
            while True:
                left = (last+tail if last is not None else started+12)-monotonic()
                if left <= 0:
                    if last is None:
                        raise TimeoutError
                    break
                try:
                    msg = await ws.receive(timeout=left)
                except TimeoutError:
                    if last is None:
                        raise
                    break
                if msg.type != WSMsgType.TEXT:
                    raise ConnectionError
                data = msg.json()
                kind = data.get("type")
                if kind in ("error", "session.closed"):
                    raise ConnectionError
                if kind == "session.started" and clock is None:
                    # Required even when this line is independent of any delegated task.
                    await ws.send_json({"type": "session.instructions.append", "delegation_id": None,
                        "content": "Read the following exactly, without an introduction or explanation: "
                                   "<say>"+line+"</say>"})
                    clock = asyncio.create_task(pace(ws))
                elif kind == "session.output_transcript.delta" and clock:
                    # Only use a short tail if all requested words were heard.
                    # Different spellings or spoken numbers keep the full pause.
                    transcript = (transcript + data.get("delta", ""))[:8192]
                    words = re.findall(r"\w+", transcript.casefold())
                    tail = .48 if expected and words == expected else 1.25
                elif kind == "session.output_audio.delta" and clock:
                    pcm = base64.b64decode(data["delta"], validate=True)
                    if any(abs(n) > 140 for n in array("h", pcm)):
                        last = monotonic()
                        if quiet:
                            yield bytes(quiet)
                            quiet.clear()
                        yield pcm
                    elif last is not None:
                        quiet.extend(pcm)
                        if len(quiet) >= RATE*2*tail:
                            break
        if quiet:
            yield bytes(quiet[:RATE//5])
    finally:
        if clock:
            clock.cancel()
            await asyncio.gather(clock, return_exceptions=True)

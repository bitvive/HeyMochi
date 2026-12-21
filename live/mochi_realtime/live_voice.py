"""Speak completed TECHO5 text replies with GPT-Live. Never replay a tool call."""
import asyncio
import base64
from contextlib import aclosing, suppress
import re

from aiohttp import ClientError, ClientWSTimeout
from character import MOODS, VOICE_STYLE
from live_pcm import MODEL, URL, speech
from speech_level import LiveLevel


def line_for(response):
    output = response.get("output", [])
    if response.get("status") != "completed" or any(i.get("type") == "function_call" for i in output):
        return None
    content = [part.get("text", "") for item in output if item.get("type") == "message"
               for part in item.get("content", []) if part.get("type") == "output_text"]
    raw = " ".join(content).strip()
    match = re.match(r"^\[([a-zA-Z]+)\]\s*", raw)
    mood = match[1].lower() if match else "warm"
    text = raw[match.end():].strip() if match else raw
    # A model occasionally repeats its cue at a paragraph boundary.
    text = re.sub(r"\[(?:"+"|".join(MOODS)+r")\]\s*", "", text, flags=re.I).strip()
    return (mood if mood in MOODS else "warm", text) if text else None


class LiveVoice:
    """One optional speaker per authenticated Echo conversation."""
    def __init__(self, client, key, voice="juni"):
        self.client, self.key, self.voice = client, key, voice
        self.opening = self.playing = self.response = self.item = None
        self.cleanup = set()

    async def connect(self):
        async with asyncio.timeout(5):
            return await self.client.ws_connect(URL, headers={"Authorization": "Bearer "+self.key},
                                                timeout=ClientWSTimeout(ws_close=1))

    def preconnect(self):
        # Overlap the handshake with text generation. Start billing the Live
        # session only after a speakable answer and any tool results are ready.
        if self.opening is None:
            self.opening = asyncio.create_task(self.connect())

    async def disconnect(self, ws):
        with suppress(ClientError, OSError, TimeoutError):
            async with asyncio.timeout(1.5):
                if not ws.closed:
                    await ws.send_json({"type": "session.close"})
                await ws.close()

    def retire(self, ws):
        # The device can already accept follow-ups during the close handshake.
        task = asyncio.create_task(self.disconnect(ws))
        self.cleanup.add(task)
        task.add_done_callback(self.cleanup.discard)

    async def discard(self):
        opening, self.opening = self.opening, None
        if opening:
            opening.cancel()
            result, = await asyncio.gather(opening, return_exceptions=True)
            if not isinstance(result, BaseException):
                self.retire(result)

    def interrupt(self, event):
        if event["type"] == "conversation.item.truncate":
            # The upstream item contains text, so an audio cut is invalid.
            return True
        if event["type"] == "response.cancel" and not self.playing and self.response and event.get("response_id") == self.response:
            # Playback can still be draining locally after the upstream text turn ended.
            return True
        if event["type"] != "response.cancel" or not self.playing:
            return False
        if event.get("response_id") not in (None, self.response):
            return False
        self.playing.cancel()
        return True

    async def speak(self, echo, line, motion):
        level = LiveLevel()
        mood, text = line
        ws = await self.opening
        self.opening = None
        try:
            first = True
            style = VOICE_STYLE + "\n" + MOODS[mood]
            async with aclosing(speech(ws, text, self.voice, style)) as chunks:
                async for pcm in chunks:
                    if first:
                        motion.mood = mood
                        first = False
                    pcm = level.process(pcm)
                    event = {"type": "response.output_audio.delta", "response_id": self.response,
                             "item_id": self.item, "content_index": 0,
                             "delta": base64.b64encode(pcm).decode("ascii")}
                    await echo.send_json(event)
                    motion.observe(event, from_echo=False, samples=len(pcm)//2, energy=level.energy, pcm=pcm)
            await echo.send_json({"type": "response.output_audio_transcript.done",
                                  "response_id": self.response, "transcript": text})
            done = {"type": "response.output_audio.done", "response_id": self.response}
            await echo.send_json(done)
            motion.observe(done, from_echo=False)
        finally:
            self.retire(ws)

    async def finish(self, event, echo, motion, level):
        response = event["response"]
        line = line_for(response)
        # A late completed text response may cross an Echo cancellation.
        # Never start speaking it or relay raw stage directions. Keep tool items.
        if motion.cancelled and motion.response == response.get("id") and line:
            response["status"] = "cancelled"
            line = None
        if not line:
            response["output"] = [i for i in response.get("output", []) if i.get("type") != "message"]
            await self.discard()
            return
        # A long pause or tool round trip may outlive an unused connection.
        # Retry only before sending session.start, never replay a spoken line.
        if self.opening and self.opening.done():
            if (self.opening.cancelled() or self.opening.exception() is not None
                    or self.opening.result().closed):
                self.opening = None
        self.preconnect()
        self.response = response["id"]
        self.item = next((i.get("id") for i in response["output"] if i.get("type") == "message"), None)
        self.playing = asyncio.create_task(self.speak(echo, line, motion))
        try:
            await self.playing
        except asyncio.CancelledError:
            if asyncio.current_task().cancelling():
                raise
            response["status"] = "cancelled"
            motion.select("listening")
        except (ClientError, OSError, TimeoutError, ValueError, KeyError):
            response.update(status="failed", status_details={"error": {"message": "Mochis Stimme ist gerade nicht erreichbar."}})
            motion.select("listening")
        finally:
            self.playing = None
            await self.discard()
        # The Echo receives the clean caption, never a stage direction.
        response["output"] = []

    async def close(self):
        await self.discard()
        await asyncio.gather(*self.cleanup, return_exceptions=True)

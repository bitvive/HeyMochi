"""Loopback Echo, Realtime and GPT-Live. No account, microphone or home devices."""
import asyncio
import base64
import json
from pathlib import Path
import sys
from time import perf_counter
import unittest
from unittest.mock import patch

from aiohttp import ClientSession, web
from aiohttp.test_utils import TestClient, TestServer

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "live/mochi_realtime"))
import character
import live_voice
import motion
import server


def answer(text, rid="reply"):
    return {"type": "response.done", "response": {"id": rid, "status": "completed", "output": [
        {"type": "message", "role": "assistant", "content": [{"type": "output_text", "text": text}]}
    ]}}


class LiveTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        await self.start_loopback(self.addAsyncCleanup)

    async def start_loopback(self, register_cleanup):
        self.cues = []
        self.arrivals = []
        self.ready = asyncio.Event()
        self.inputs = asyncio.Queue()
        self.starts, self.lines = [], []
        self.reject = self.hang = False
        provider = web.Application()
        provider.router.add_get("/v1/realtime", self.dialog)
        provider.router.add_get("/v1/live/sessions", self.live)
        self.origin = TestServer(provider)
        await self.origin.start_server()
        register_cleanup(self.origin.close)
        request = ClientSession._request

        async def route(client, method, url, **kwargs):
            if str(url).startswith("wss://api.openai.com/"):
                url = self.origin.make_url("/"+str(url).split("/", 3)[-1])
            self.assertTrue(str(url).startswith("http://127.0.0.1:")
                            or str(url).startswith("ws://127.0.0.1:"))
            return await request(client, method, url, **kwargs)

        self.enterContext(patch.object(ClientSession, "_request", route))
        self.enterContext(patch.object(motion.VoiceMotion, "send", lambda actor, **cue: self.cues.append(cue)))
        self.enterContext(patch.object(server, "scene_context", return_value="Zimmerkontext"))
        self.app = TestClient(TestServer(server.make_app({"echo_token": "x"*40,
            "openai_key": "test", "speech_model": "gpt-live-1.1", "device_instructions": "Alias"})))
        await self.app.start_server()
        register_cleanup(self.app.close)
        self.echo = await self.app.ws_connect("/voice", headers={"Authorization": "Bearer "+"x"*40})
        register_cleanup(self.echo.close)
        await self.echo.send_json({"type": "session.update", "session": {"type": "realtime",
             "instructions": "Datum", "audio": {"output": {"voice": "marin"}},
             "tools": [{"type": "function", "name": "light"}]}})
        self.session = (await asyncio.wait_for(self.inputs.get(), 2))["session"]

    async def dialog(self, request):
        self.ws = web.WebSocketResponse()
        await self.ws.prepare(request)
        async for message in self.ws:
            await self.inputs.put(message.json())
        return self.ws

    async def live(self, request):
        ws = web.WebSocketResponse()
        await ws.prepare(request)
        self.ready.set()
        async for message in ws:
            event = message.json()
            if event["type"] == "session.start":
                self.starts.append(event["session"])
                await ws.send_json({"type": "error" if self.reject else "session.started"})
            elif event["type"] == "session.instructions.append":
                assert event["delegation_id"] is None
                self.lines.append(event["content"])
                self.arrivals.append(perf_counter())
                await ws.send_json({"type": "session.output_audio.delta",
                                    "delta": base64.b64encode(b"\x40\x03"*480).decode()})
                if not self.hang:
                    await ws.send_json({"type": "session.output_audio.delta",
                                        "delta": base64.b64encode(bytes(60000)).decode()})
            elif event["type"] == "session.close":
                break
        return ws

    async def begin(self, rid="reply"):
        await self.echo.send_json({"type": "response.create"})
        self.assertEqual((await asyncio.wait_for(self.inputs.get(), 2))["type"], "response.create")
        await self.ws.send_json({"type": "response.created", "response": {"id": rid}})
        self.assertEqual((await self.next())["type"], "response.created")

    async def next(self):
        return await asyncio.wait_for(self.echo.receive_json(), 2)

    async def drain(self):
        events = []
        for _ in range(10):
            events.append(await self.next())
            if events[-1]["type"] == "response.done":
                return events
        self.fail("no final response")

    async def test_pause_preview_never_commits_or_blocks_continuation(self):
        from unittest.mock import Mock, call
        voice=motion.VoiceMotion()
        self.addCleanup(voice.close)
        voice.send=Mock()
        ev=Mock(levels=[1]*10,last_speech=9)
        ev.attending.return_value=True
        voice.attend(ev)
        ev.attending.return_value=False
        ev.levels.extend([0]*21)
        voice.attend(ev)
        self.assertFalse(voice.preview)
        ev.levels.append(0)
        voice.attend(ev)
        voice.attend(ev)
        self.assertEqual(voice.phase,"listening")
        ev.last_speech=len(ev.levels)-1
        voice.attend(ev)
        self.assertEqual(voice.send.call_args_list,[call(focus=True),call(phase="processing"),call(phase="listening")])
        ev.levels.extend([0]*22)
        voice.attend(ev)
        voice.observe({"type":"input_audio_buffer.clear"},from_echo=True)
        self.assertFalse(voice.preview)
        voice.send.assert_called_with(phase="listening")

    async def test_prepared_socket_is_replaced_if_closed_before_answer(self):
        from unittest.mock import AsyncMock, Mock
        async with ClientSession() as client:
            voice = live_voice.LiveVoice(client, "test")
            voice.opening = asyncio.get_running_loop().create_future()
            voice.opening.set_result(Mock(closed=True))
            echo = AsyncMock()
            await voice.finish(answer("[warm] Guten Morgen!"), echo, Mock(cancelled=False), None)
            await voice.close()
            self.assertEqual(len(self.starts), 1)
            self.assertEqual(echo.send_json.await_args_list[0].args[0]["type"], "response.output_audio.delta")

    async def test_pause_prepares_transport_without_authorizing_speech(self):
        fmt = {"turn_detection":None, "format":{"type":"audio/pcm", "rate":24000}}
        await self.echo.send_json({"type":"session.update","session":{"audio":{"input":fmt}}})
        await asyncio.wait_for(self.inputs.get(),2)
        pcm = base64.b64encode(bytes(960)).decode()
        with patch.object(motion.VoiceMotion,"attend",lambda actor, evidence: setattr(actor,"preview",True)):
            await self.echo.send_json({"type":"input_audio_buffer.append","audio":pcm})
            await asyncio.wait_for(self.ready.wait(),2)
        await self.echo.send_json({"type":"input_audio_buffer.clear"})
        for kind in ("input_audio_buffer.append","input_audio_buffer.clear"):
            self.assertEqual((await asyncio.wait_for(self.inputs.get(),2))["type"],kind)
        self.assertFalse(self.starts)
        self.assertFalse(self.lines)

    async def test_session_end_survives_cancel_during_task_cleanup(self):
        gather = asyncio.gather
        cancelled = asyncio.Event()

        async def disconnect(*tasks, **kw):
            result = await gather(*tasks, **kw)
            if len(tasks) == 2 and kw.get("return_exceptions") and not cancelled.is_set():
                cancelled.set()
                raise asyncio.CancelledError
            return result

        with patch.object(server.asyncio, "gather", disconnect):
            await self.echo.close()
            await asyncio.wait_for(cancelled.wait(), 1)
        self.assertEqual(self.cues[-1], {"phase": "idle"})

    async def test_silence_inside_a_line_survives_but_completed_tail_is_short(self):
        from unittest.mock import AsyncMock
        from types import SimpleNamespace
        def packet(typ, **args):
            return SimpleNamespace(type=web.WSMsgType.TEXT, json=lambda: dict(type=typ, **args))
        def audio(pcm):
            return packet("session.output_audio.delta", delta=base64.b64encode(pcm))
        ws = AsyncMock()
        pcm = b"\x20\x02"*480
        ws.receive.side_effect = [
            packet("session.started"), audio(pcm),
            packet("session.output_transcript.delta", delta="Hallo"), audio(bytes(29000)),
            audio(pcm), packet("session.output_transcript.delta", delta=" Welt!"), audio(bytes(24000))]
        chunks = [c async for c in live_voice.speech(ws, "Hallo Welt!", "juni", character.VOICE_STYLE)]
        self.assertEqual(chunks, [pcm, bytes(29000), pcm, bytes(4800)])

    async def test_preconnect_then_seven_moods_clean_audio_and_followups(self):
        self.assertEqual(self.session["output_modalities"], ["text"])
        self.assertNotIn("output", self.session["audio"])
        self.assertEqual(self.session["tools"][0]["name"], "light")
        for text in ("Datum", "Alias", "Zimmerkontext", character.CHARACTER, character.TEXT_MODE):
            self.assertIn(text, self.session["instructions"])
        for i, mood in enumerate(character.MOODS):
            rid = "r"+str(i)
            await self.begin(rid)
            self.ready.clear()
            await self.ws.send_json({"type": "response.output_text.delta", "delta": "["})
            await asyncio.wait_for(self.ready.wait(), 2)
            self.assertEqual(len(self.starts), i)
            await self.ws.send_json(answer("["+mood+"] Hallo!", rid))
            events = await self.drain()
            self.assertEqual(events[0]["type"], "response.output_audio.delta")
            self.assertEqual(events[-1]["response"]["status"], "completed")
            self.assertEqual(events[-3]["transcript"], "Hallo!")
            self.assertNotIn("["+mood+"]", json.dumps(events)+self.lines[-1])
            self.assertIn("<say>Hallo!</say>", self.lines[-1])
            self.assertEqual(self.starts[-1]["model"], "gpt-live-1.1")
            self.assertFalse(self.starts[-1]["store"])
            self.assertIn(character.MOODS[mood], self.starts[-1]["instructions"])
            self.assertIn({"phase": "responding", "mood": mood}, self.cues)

    async def test_function_is_forwarded_without_speaking_or_waiting_for_live(self):
        await self.begin()
        item = {"type": "function_call", "name": "light", "arguments": "{}", "call_id": "c1"}
        await self.ws.send_json({"type": "response.output_item.done", "item": item})
        self.assertEqual((await self.next())["item"], item)
        event = answer("Noch kein Ergebnis.")
        event["response"]["output"].append(item)
        await self.ws.send_json(event)
        final = await self.next()
        self.assertEqual(final["response"]["output"], [item])
        self.assertFalse(self.ready.is_set())
        self.assertEqual(self.lines, [])

    async def test_action_and_result_do_not_wait_for_speech_setup(self):
        # Even if the model starts a message and then emits a call, the
        # action must get through while the optional audio socket is blocked.
        waiting = asyncio.Event()

        async def stalled_open(_):
            waiting.set()
            await asyncio.Event().wait()

        with patch.object(live_voice.LiveVoice, "connect", stalled_open):
            await self.begin("action")
            await self.ws.send_json({"type": "response.output_text.delta", "delta": "[sachlich]"})
            await asyncio.wait_for(waiting.wait(), 2)
            item = {"type": "function_call", "name": "light", "arguments": "{}", "call_id": "c1"}
            await self.ws.send_json({"type": "response.output_item.done", "item": item})
            self.assertEqual((await self.next())["item"], item)
            final = answer("[sachlich] Einen Moment.", "action")
            final["response"]["output"].append(item)
            await self.ws.send_json(final)
            self.assertEqual((await self.next())["response"]["output"], [item])
            result = {"type": "conversation.item.create", "item": {
                "type": "function_call_output", "call_id": "c1", "output": "OK"}}
            await self.echo.send_json(result)
            self.assertEqual(await asyncio.wait_for(self.inputs.get(), 2), result)
        self.assertFalse(self.starts)
        await self.begin("result")
        await self.ws.send_json(answer("[sachlich] Das Licht ist an.", "result"))
        self.assertEqual((await self.drain())[-3]["transcript"], "Das Licht ist an.")
        self.assertEqual(len(self.starts), 1)
        self.assertTrue(self.inputs.empty())

    async def test_cancel_crossing_text_completion_never_starts_playback(self):
        await self.begin()
        item = {"type": "message", "role": "assistant", "id": "i"}
        await self.ws.send_json({"type": "response.output_item.added", "item": item})
        await asyncio.wait_for(self.ready.wait(), 2)
        cancel = {"type": "response.cancel", "response_id": "reply"}
        await self.echo.send_json(cancel)
        self.assertEqual(await asyncio.wait_for(self.inputs.get(), 2), cancel)
        await self.ws.send_json({"type": "conversation.item.done", "item": item})
        await self.ws.send_json(answer("[frech] Zu spät."))
        final = (await self.next())["response"]
        self.assertEqual(final["status"], "cancelled")
        self.assertEqual(final["output"], [])
        self.assertFalse(self.starts)
        await self.begin("again")
        await self.ws.send_json(answer("[sanft] Ja. [warm] Genau.", "again"))
        events = await self.drain()
        self.assertEqual(events[-3]["transcript"], "Ja. Genau.")
        self.assertEqual(len(self.starts), 1)

    async def test_echo_can_interrupt_the_live_voice_and_continue(self):
        self.hang = True
        await self.begin()
        await self.ws.send_json(answer("[frech] Klebreis!"))
        self.assertEqual((await self.next())["type"], "response.output_audio.delta")
        await self.echo.send_json({"type": "response.cancel", "response_id": "reply"})
        await self.echo.send_json({"type": "conversation.item.truncate", "item_id": "local"})
        self.assertEqual((await self.next())["response"]["status"], "cancelled")
        self.hang = False
        await self.begin("again")
        await self.ws.send_json(answer("Ja.", "again"))
        self.assertEqual((await self.drain())[-1]["response"]["status"], "completed")
        self.assertEqual(len(self.starts), 2)

    async def test_failure_does_not_repeat_a_command_or_break_the_next_turn(self):
        self.reject = True
        await self.begin()
        await self.ws.send_json(answer("Erledigt."))
        self.assertEqual((await self.next())["response"]["status"], "failed")
        self.assertTrue(self.inputs.empty())
        self.assertEqual(self.cues[-1]["phase"], "listening")
        self.reject = False
        await self.begin("r2")
        await self.ws.send_json(answer("[unknown] Wie bitte?", "r2"))
        self.assertEqual((await self.drain())[-1]["response"]["status"], "completed")
        self.assertEqual(len(self.lines), 1)
        self.assertIn(character.MOODS["warm"], self.starts[-1]["instructions"])


if __name__ == "__main__":
    unittest.main()

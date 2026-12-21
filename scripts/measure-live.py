"""Loopback overhead only. Neither upstream performs inference in this benchmark."""
import asyncio
import json
from statistics import median
from time import perf_counter
from test_live_voice import LiveTests, answer


async def run():
    case = LiveTests()
    await case.start_loopback(lambda fn: None)
    voice, first, action = [], [], []
    try:
        for i in range(31):
            rid = f"tool{i}"
            await case.begin(rid)
            item = {"type": "function_call", "name": "light", "arguments": "{}", "call_id": rid}
            start = perf_counter()
            await case.ws.send_json({"type": "response.output_item.done", "item": item})
            assert (await case.next())["item"] == item
            action.append(perf_counter()-start)
            await case.ws.send_json({"type": "response.done", "response": {
                "id": rid, "status": "completed", "output": [item]}})
            assert (await case.next())["type"] == "response.done"
            assert len(case.starts) == i
            rid = f"answer{i}"
            await case.begin(rid)
            case.ready.clear()
            await case.ws.send_json({"type": "response.output_text.delta", "delta": "[sachlich]"})
            await asyncio.wait_for(case.ready.wait(), 2)
            start = perf_counter()
            await case.ws.send_json(answer("[sachlich] Das Leselicht ist an.", rid))
            assert (await case.next())["type"] == "response.output_audio.delta"
            end = perf_counter()
            first.append(end-start)
            voice.append(end-case.arrivals[-1])
            assert (await case.drain())[-1]["response"]["status"] == "completed"
        for label, rows in [("tool_to_echo", action), ("reply_to_echo_mock", first), ("pcm_to_echo", voice)]:
            data = [round(t*1000, 3) for t in rows[1:]]
            print(json.dumps(dict(path=label, runs=len(data), median_ms=median(data),
                                  p95_ms=sorted(data)[28], samples_ms=data)))
    finally:
        await case.echo.close()
        await case.app.close()
        await case.origin.close()
        # This runner uses unittest's synchronous patch contexts only.
        case.doCleanups()


if __name__ == "__main__":
    asyncio.run(run())

"""Offline regression tests for Gemini model fallback."""

import asyncio
import os
import httpx

from unittest.mock import patch, AsyncMock
from planner import Prompt, interpret


def response(status, data):
    return httpx.Response(
        status,
        json=data,
        request=httpx.Request(
            "POST", "https://example.org/"
        )
    )


async def check():
    config = {
        "GEMINI_API_KEY": "mock-test-key",
        "GEMINI_MODEL": "primary",
        "GEMINI_FALLBACK_MODEL": "secondary"
    }

    success = response(200, {
        "choices": [{
            "message": {
                "content": "Hello bhai!"
            }
        }]
    })

    prompt = Prompt(text="Hello")

    with patch.dict(os.environ, config):
        with patch(
            "httpx.AsyncClient.post",
            new_callable=AsyncMock
        ) as post:

            post.side_effect = [success]
            result = await interpret(prompt)
            assert result["mode"] == "llm"
            assert post.call_count == 1
            print("PASS: Primary model")

            post.reset_mock()
            post.side_effect = [
                response(503, {}), success
            ]
            result = await interpret(prompt)
            assert result["mode"] == "llm"
            assert post.call_count == 2
            assert post.call_args_list[1].kwargs[
                "json"
            ]["model"] == "secondary"
            print("PASS: Automatic fallback on 503")

            post.reset_mock()
            post.side_effect = [
                httpx.ReadTimeout("timeout"),
                success
            ]
            result = await interpret(prompt)
            assert result["mode"] == "llm"
            print("PASS: Timeout fallback")

            post.reset_mock()
            post.side_effect = [
                response(503, {}),
                response(503, {})
            ]
            result = await interpret(prompt)
            assert result["mode"] == "offline"
            assert post.call_count == 2
            print("PASS: Offline fallback")

            post.reset_mock()
            post.side_effect = [
                response(401, {})
            ]
            result = await interpret(prompt)
            assert result["mode"] == "offline"
            assert post.call_count == 1
            print("PASS: Authentication error handling")

    print("ALL GEMINI FALLBACK TESTS PASSED")


asyncio.run(check())

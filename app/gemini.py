"""The only file that knows which AI is used. Another company's model needs one other class with `converse`."""
import json
import logging
import time
from collections.abc import Callable
from dataclasses import dataclass
from functools import cached_property

log = logging.getLogger(__name__)

MOST_ROUNDS = 4
PATIENCE = 35  # seconds a patient waits at most
ONE_REQUEST = 12


class AiFailed(Exception):
    """No usable answer: the free requests are used up, the key is wrong, or the service is down."""


class _Busy(Exception):
    """This model has no free requests left, is overloaded or too slow. Another one may still answer."""


@dataclass(frozen=True)
class Done:
    """The messages for the page. This ends the turn."""

    messages: list[dict]


# Runs one tool. A dict goes back to the AI, Done goes to the patient.
UseTool = Callable[[str, dict], dict | Done]


class Gemini:
    def __init__(self, key: str, models: list[str], address: str | None = None):
        self._key, self._models, self._address = key, models, address

    @cached_property
    def _client(self):
        """Made for the first question. The library is big, and the page should not wait for it."""
        from google import genai
        from google.genai import types

        # The free plan counts every try. The library always tries twice, but only for the codes listed here.
        careful = types.HttpRetryOptions(attempts=1, http_status_codes=[408], initial_delay=0.2)
        return genai.Client(api_key=self._key, http_options=types.HttpOptions(base_url=self._address, retry_options=careful))

    def converse(self, instructions: str, text: str, tools: list[dict], use: UseTool) -> Done:
        until = time.monotonic() + PATIENCE
        for model in self._models:
            try:
                return self._turn(until, model, instructions, text, tools, use)
            except _Busy as reason:
                log.warning("%s is busy: %s", model, reason)
        raise AiFailed("every model is busy")

    def _turn(self, until: float, model: str, instructions: str, text: str, tools: list[dict], use: UseTool) -> Done:
        steps = [{"type": "user_input", "content": [{"type": "text", "text": text}]}]
        for _ in range(MOST_ROUNDS):
            answer = self._ask(until, model, instructions, steps, tools)
            calls = [step for step in answer.steps or [] if step.type == "function_call"]
            if not calls:
                raise AiFailed(f"{model} answered without a tool, status {answer.status}")
            steps += [step.model_dump(exclude_none=True) for step in answer.steps]
            for call in calls:
                outcome = use(call.name, dict(call.arguments or {}))
                if isinstance(outcome, Done):
                    return outcome
                steps.append({"type": "function_result", "name": call.name, "call_id": call.id,
                              "result": [{"type": "text", "text": json.dumps(outcome)}]})
        raise AiFailed(f"{model} found no answer in {MOST_ROUNDS} rounds")

    def _ask(self, until: float, model: str, instructions: str, steps: list[dict], tools: list[dict]):
        left = until - time.monotonic()
        if left < 1:
            raise AiFailed(f"{model} was too slow")
        names = [tool["name"] for tool in tools]
        try:
            return self._client.interactions.create(
                model=model, store=False, input=steps, system_instruction=instructions,
                tools=[{"type": "function", **tool} for tool in tools],
                generation_config={"thinking_level": "low",
                                   "tool_choice": {"allowed_tools": {"mode": "any", "tools": names}}},
                timeout=min(left, ONE_REQUEST))
        except Exception as error:  # the library's own error classes are not public
            status = getattr(error, "status_code", None)
            if status is None or status == 429 or status >= 500:
                raise _Busy(status or type(error).__name__) from error
            log.error("%s failed: %s %s", model, type(error).__name__, status)
            raise AiFailed(f"{model} failed with {status}") from error

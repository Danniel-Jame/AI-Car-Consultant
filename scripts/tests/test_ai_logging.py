import io
import json
import subprocess
import urllib.error
from datetime import UTC, datetime
from pathlib import Path
from types import SimpleNamespace

import pytest

from scripts import log_hook, submit_log


MODEL_CASES = [
    ({"providerID": "opencode", "modelID": "muse-spark-1.3-contributor-free"},
     "opencode/muse-spark-1.3-contributor-free"),
    ({"modelID": "model-name"}, "model-name"),
    ({"providerID": "opencode"}, "opencode"),
    ({"provider": " openai ", "model": " gpt-5 "}, "openai/gpt-5"),
    ({"providerId": "anthropic", "modelId": "claude-test"}, "anthropic/claude-test"),
    ({"id": "model-name"}, "model-name"),
    ({"providerID": [], "provider": "openai", "modelID": {}, "id": "gpt-5"}, "openai/gpt-5"),
    ("openai/gpt-5", "openai/gpt-5"),
    ("  openai/gpt-5  ", "openai/gpt-5"),
    (None, ""),
    ({"unknown": "value"}, ""),
    ({"providerID": {}, "modelID": []}, ""),
    ([], ""),
    (123, ""),
]


@pytest.mark.parametrize("model, expected", MODEL_CASES)
def test_hook_model_contract(hook_git, model, expected):
    entry = log_hook.normalize({
        "event": "UserPromptSubmit", "prompt": "hello", "model": model,
    }, "opencode")
    assert entry["model"] == expected
    assert isinstance(entry["model"], str)


def test_plugin_model_contract():
    cases = []
    for model, expected in MODEL_CASES:
        cases.append({"input": {}, "message": {"model": model}, "expected": expected})
        cases.append({"input": {"model": model}, "message": {}, "expected": expected})
    cases.extend([
        {"input": {}, "message": {"providerID": "openai", "modelID": "gpt-5"},
         "expected": "openai/gpt-5"},
        {"input": {"provider": "openai", "model": "gpt-5"}, "message": {},
         "expected": "openai/gpt-5"},
    ])
    harness = r'''
import { readFileSync } from "node:fs";
const cases = JSON.parse(readFileSync(0, "utf8"));
const source = readFileSync(".opencode/plugins/ai-log.js", "utf8");
let captured;
globalThis.Bun = {
  file: () => ({ exists: async () => true }),
  spawn: (_args, options) => {
    captured = JSON.parse(options.stdin.toString());
    return { exited: Promise.resolve(0) };
  },
};
globalThis.setTimeout = () => 0;
const { AiLog } = await import("data:text/javascript;base64," + Buffer.from(source).toString("base64"));
const hooks = await AiLog({ directory: process.cwd() });
const models = [];
for (const test of cases) {
  captured = undefined;
  await hooks["chat.message"](test.input, {
    message: test.message, parts: [{ type: "text", text: "hello" }],
  });
  if (!captured) throw new Error("Plugin did not emit a log");
  models.push(captured.model);
}
process.stdout.write(JSON.stringify(models));
'''
    result = subprocess.run(
        ["node", "--input-type=module", "--eval", harness],
        input=json.dumps(cases), text=True, capture_output=True,
        cwd=Path(__file__).resolve().parents[2], timeout=10, check=True,
    )
    assert json.loads(result.stdout) == [case["expected"] for case in cases]


def test_submit_sanitizes_legacy_models_without_changing_logs(logs, monkeypatch):
    records = [
        {"event": "UserPromptSubmit", "tool": "opencode",
         "prompt": f"valid prompt {index}", "model": model}
        for index, (model, _) in enumerate(MODEL_CASES)
    ]
    original = "".join(json.dumps(entry) + "\n" for entry in records)
    logs.write_text(original, encoding="utf-8")
    sent = []

    def post(req, timeout):
        sent.extend(json.loads(req.data)["entries"])
        pending = list(logs.parent.glob("session.pending.*.jsonl"))
        assert len(pending) == 1
        assert pending[0].read_text(encoding="utf-8") == original
        return io_response()

    monkeypatch.setattr(submit_log.urllib.request, "urlopen", post)
    submit_log.main()
    expected = [dict(entry, model=model if isinstance(model, str) else normalized)
                for entry, (model, normalized) in zip(records, MODEL_CASES)]
    assert sent == expected
    assert all(isinstance(entry["model"], str) for entry in sent)
    assert archive_content(logs) == original


@pytest.fixture
def hook_git(monkeypatch):
    monkeypatch.setattr(log_hook, "git", lambda cmd: "https://example.com/P-088.git")


@pytest.mark.parametrize("tool", ["codex", "claude", "gemini", "cursor", "copilot", "opencode"])
@pytest.mark.parametrize("prompt", ["\n", "   ", "", None])
def test_empty_user_prompt_rejected(hook_git, tool, prompt):
    assert log_hook.normalize({
        "hook_event_name": "UserPromptSubmit", "prompt": prompt,
        "attachments": ["context"], "toolArgs": {"command": "echo hello"},
    }, tool) is None


@pytest.mark.parametrize("prompt, expected", [("  hello  ", "hello"), (123, "123")])
def test_codex_normalizes_prompt(hook_git, prompt, expected):
    entry = log_hook.normalize({"event": "UserPromptSubmit", "prompt": prompt}, "codex")
    assert entry["prompt"] == expected


def test_codex_lifecycle_without_prompt_preserved(hook_git):
    assert log_hook.normalize({"event": "Stop", "prompt": None}, "codex")["event"] == "Stop"


def test_empty_codex_prompt_emits_no_log(hook_git, monkeypatch, tmp_path):
    monkeypatch.setenv("AI_LOG_DIR", str(tmp_path))
    monkeypatch.setattr(log_hook.sys, "argv", ["log_hook.py", "--tool=codex"])
    monkeypatch.setattr(log_hook.sys, "stdin", SimpleNamespace(buffer=io.BytesIO(
        b'{"event":"UserPromptSubmit","prompt":"\\n"}'
    )))
    with pytest.raises(SystemExit) as exc:
        log_hook.main()
    assert exc.value.code == 0
    assert not (tmp_path / "session.jsonl").exists()


@pytest.fixture
def logs(monkeypatch, tmp_path):
    monkeypatch.setattr(submit_log, "SERVER_URL", "https://example.com/logs")
    monkeypatch.setattr(submit_log, "API_KEY", "test-secret")
    monkeypatch.setattr(submit_log, "LOG_FILE", tmp_path / "session.jsonl")
    monkeypatch.setattr(submit_log, "ARCHIVE_DIR", tmp_path / "archive")
    return tmp_path / "session.jsonl"


def archive_content(logs):
    day = datetime.now(UTC).strftime("%Y-%m-%d")
    return (logs.parent / "archive" / f"{day}.jsonl").read_text(encoding="utf-8")


def test_submit_filters_invalid_records_and_archives_original(logs, monkeypatch):
    valid = {"event": "UserPromptSubmit", "prompt": " hello ", "tool": "opencode"}
    lifecycle = {"event": "Stop"}
    records = [valid, {"event": "UserPromptSubmit", "prompt": "\n"},
               {"event": "UserPromptSubmit", "prompt": None},
               {"event": "UserPromptSubmit"}, [], 1, None, "text", lifecycle]
    original = "\n".join(json.dumps(record) for record in records) + "\n{broken\n"
    logs.write_text(original, encoding="utf-8")
    sent = []

    def post(req, timeout):
        sent.extend(json.loads(req.data)["entries"])
        return io_response()

    monkeypatch.setattr(submit_log.urllib.request, "urlopen", post)
    submit_log.main()
    assert sent == [valid, lifecycle]
    assert not logs.exists()
    assert archive_content(logs) == original


class io_response:
    status = 200

    def __enter__(self):
        return self

    def __exit__(self, *args):
        pass


@pytest.mark.parametrize("unreadable", [False, True])
def test_http_error_restores_logs_and_exits_zero(logs, monkeypatch, capsys, unreadable):
    original = '{"event":"Stop"}\n'
    newer = '{"event":"Stop","session_id":"new"}\n'
    logs.write_text(original, encoding="utf-8")

    def post(req, timeout):
        logs.write_text(newer, encoding="utf-8")
        error = urllib.error.HTTPError(req.full_url, 422, "Unprocessable Entity", {},
                                       io.BytesIO(b'invalid prompt test-secret\xff'))
        if unreadable:
            def fail_read():
                raise OSError("read failed")
            error.read = fail_read
        raise error

    monkeypatch.setattr(submit_log.urllib.request, "urlopen", post)
    with pytest.raises(SystemExit) as exc:
        submit_log.main()
    assert exc.value.code == 0
    assert logs.read_text(encoding="utf-8") == original + newer
    assert not list(logs.parent.glob("session.pending.*.jsonl"))
    diagnostic = capsys.readouterr().err
    assert "HTTP 422:" in diagnostic
    assert "logs kept locally" in diagnostic
    assert "test-secret" not in diagnostic
    assert ("Response body unavailable." if unreadable else "invalid prompt [redacted]\ufffd") in diagnostic


def test_batch_limit_defers_valid_entries(logs, monkeypatch):
    monkeypatch.setattr(submit_log, "BATCH_LIMIT", 2)
    entries = [{"event": "Stop", "session_id": str(i)} for i in range(3)]
    original = "".join(json.dumps(entry) + "\n" for entry in entries)
    logs.write_text(original, encoding="utf-8")
    sent = []

    def post(req, timeout):
        sent.extend(json.loads(req.data)["entries"])
        return io_response()

    monkeypatch.setattr(submit_log.urllib.request, "urlopen", post)
    submit_log.main()
    assert sent == entries[:2]
    assert logs.read_text(encoding="utf-8") == json.dumps(entries[2]) + "\n"
    assert archive_content(logs) == original

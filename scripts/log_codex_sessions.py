#!/usr/bin/env python3

import json
import hashlib
import os
from pathlib import Path
from datetime import datetime, timezone, timedelta

VN_TZ = timezone(timedelta(hours=7))

REPO_ROOT = Path(__file__).resolve().parent.parent
LOG_DIR = REPO_ROOT / ".ai-log"
LOG_FILE = LOG_DIR / "session.jsonl"
STATE_FILE = LOG_DIR / "codex-sync-state.json"

CODEX_HOME = Path(os.environ.get("CODEX_HOME", Path.home() / ".codex"))
SESSIONS_DIR = CODEX_HOME / "sessions"


def norm_path(p: str) -> str:
    try:
        return str(Path(p).resolve()).lower().replace("\\", "/")
    except Exception:
        return str(p).lower().replace("\\", "/")


TARGET_REPO = norm_path(str(REPO_ROOT))


def load_state():
    if not STATE_FILE.exists():
        return {"seen": []}

    try:
        return json.loads(STATE_FILE.read_text(encoding="utf-8"))
    except Exception:
        return {"seen": []}


def save_state(state):
    LOG_DIR.mkdir(parents=True, exist_ok=True)

    STATE_FILE.write_text(
        json.dumps(state, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )


def event_id(session_id, timestamp, message):
    raw = f"{session_id}|{timestamp}|{message}".encode("utf-8")
    return hashlib.sha256(raw).hexdigest()


def append_log(entry):
    LOG_DIR.mkdir(parents=True, exist_ok=True)

    with open(LOG_FILE, "a", encoding="utf-8") as f:
        f.write(json.dumps(entry, ensure_ascii=False) + "\n")


def find_model_in_dict(obj):
    """
    Recursively search a Codex rollout object for model information.

    Supports common field names:
      model
      model_name
      modelName
    """

    if not isinstance(obj, dict):
        return ""

    # Direct fields first
    for key in ("model", "model_name", "modelName"):
        value = obj.get(key)

        if isinstance(value, str) and value.strip():
            return value.strip()

    # Search nested dictionaries
    for value in obj.values():
        if isinstance(value, dict):
            found = find_model_in_dict(value)

            if found:
                return found

    return ""


def parse_rollout(path: Path, seen: set[str]):
    session_id = ""
    cwd = ""
    source = ""
    model = ""
    repo_matches = False
    added = 0

    try:
        lines = path.read_text(
            encoding="utf-8",
            errors="replace",
        ).splitlines()
    except Exception:
        return 0

    parsed_lines = []

    # ---------------------------------------------------------
    # Parse rollout once
    # ---------------------------------------------------------

    for line in lines:
        try:
            obj = json.loads(line)
            parsed_lines.append(obj)
        except Exception:
            continue

    # ---------------------------------------------------------
    # 1. Find session metadata
    # ---------------------------------------------------------

    for obj in parsed_lines:

        if obj.get("type") != "session_meta":
            continue

        payload = obj.get("payload", {})

        session_id = str(
            payload.get("session_id")
            or payload.get("id")
            or ""
        )

        cwd = str(
            payload.get("cwd")
            or ""
        )

        source = str(
            payload.get("source")
            or ""
        )

        # Try model from session metadata first
        model = find_model_in_dict(payload)

        if cwd and norm_path(cwd) == TARGET_REPO:
            repo_matches = True

        break

    # Ignore Codex sessions belonging to another repo
    if not repo_matches:
        return 0

    # ---------------------------------------------------------
    # 2. If session_meta didn't contain model,
    #    search the rest of the rollout.
    # ---------------------------------------------------------

    if not model:
        for obj in parsed_lines:

            found_model = find_model_in_dict(obj)

            if found_model:
                model = found_model
                break

    # ---------------------------------------------------------
    # 3. Extract user messages
    # ---------------------------------------------------------

    for obj in parsed_lines:

        if obj.get("type") != "event_msg":
            continue

        payload = obj.get("payload", {})

        if payload.get("type") != "user_message":
            continue

        message = payload.get("message", "")

        if not isinstance(message, str):
            continue

        message = message.strip()

        if not message:
            continue

        timestamp = str(
            obj.get("timestamp")
            or datetime.now(VN_TZ).isoformat()
        )

        eid = event_id(
            session_id,
            timestamp,
            message,
        )

        if eid in seen:
            continue

        # Sometimes model metadata may appear close to the
        # individual event instead of session_meta.
        event_model = find_model_in_dict(obj)

        final_model = (
            event_model
            or model
            or ""
        )

        entry = {
            "ts": timestamp,
            "tool": "codex",
            "event": "UserPromptSubmit",
            "prompt": message[:1000],

            "session_id": session_id,

            # Model detected from Codex rollout
            "model": final_model,

            "repo": REPO_ROOT.name,
            "source": source,
            "rollout_file": str(path),
            "sync_mode": "codex_rollout",
        }

        append_log(entry)

        seen.add(eid)
        added += 1

    return added


def main():

    if not SESSIONS_DIR.exists():
        print(
            f"[codex-sync] No sessions directory: "
            f"{SESSIONS_DIR}"
        )
        return

    state = load_state()

    seen = set(
        state.get("seen", [])
    )

    total = 0

    try:
        files = sorted(
            SESSIONS_DIR.rglob("rollout-*.jsonl"),
            key=lambda p: p.stat().st_mtime,
        )
    except Exception as exc:
        print(
            f"[codex-sync] Failed to scan sessions: {exc}"
        )
        return

    for path in files:
        total += parse_rollout(
            path,
            seen,
        )

    state["seen"] = list(seen)

    save_state(state)

    print(
        f"[codex-sync] Added {total} new prompt(s)."
    )


if __name__ == "__main__":
    main()
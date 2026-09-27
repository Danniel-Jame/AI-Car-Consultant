"""Exercise auth, conversation persistence, and profile through a running API."""

import json
from urllib.parse import urlencode
from urllib.request import Request, urlopen
from uuid import uuid4

BASE = "http://localhost:8000/api/v1"


def call(path: str, *, method: str = "GET", payload=None, token: str | None = None, form=False):
    headers = {}
    data = None
    if payload is not None:
        data = urlencode(payload).encode() if form else json.dumps(payload).encode()
        headers["Content-Type"] = "application/x-www-form-urlencoded" if form else "application/json"
    if token:
        headers["Authorization"] = f"Bearer {token}"
    with urlopen(Request(BASE + path, data=data, method=method, headers=headers), timeout=30) as response:
        return json.load(response)


def main() -> None:
    username = f"smoke-{uuid4()}"
    password = f"pass-{uuid4()}"
    call("/auth/register/customer", method="POST", payload={"username": username, "password": password})
    token = call("/auth/token", method="POST", payload={"username": username, "password": password}, form=True)["access_token"]
    first = call("/chat", method="POST", payload={"message": "Ngân sách 900 triệu"}, token=token)
    assert first["customer_profile"]["budget_max_vnd"] == 900_000_000
    second = call("/chat", method="POST", payload={"message": "Nhà 4 người", "session_id": first["session_id"]}, token=token)
    assert second["customer_profile"]["family_size"] == 4
    assert second["recommendations"]
    saved = call(f"/sessions/{first['session_id']}", token=token)
    assert saved["customer_profile"]["budget_max_vnd"] == 900_000_000
    print(json.dumps({"status": "ok", "session_id": first["session_id"],
                      "recommendation_count": len(second["recommendations"])}, ensure_ascii=False))


if __name__ == "__main__":
    main()

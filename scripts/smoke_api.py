"""Measure representative requests against a running local backend.

Set SMOKE_CONSULTANT_USERNAME and SMOKE_CONSULTANT_PASSWORD to include
consultant Lead requests. This script creates only uniquely named customer
smoke records; it does not seed or modify consultant accounts.
"""

import json
import os
from datetime import date, timedelta
from statistics import median
from time import perf_counter
from uuid import uuid4

import httpx


def percentile(values: list[float], percent: float) -> float:
    ordered = sorted(values)
    position = (len(ordered) - 1) * percent
    lower = int(position)
    upper = min(lower + 1, len(ordered) - 1)
    return ordered[lower] + (ordered[upper] - ordered[lower]) * (position - lower)


def main() -> None:
    base = os.getenv("SMOKE_BASE_URL", "http://localhost:8000").rstrip("/")
    username = f"smoke-{uuid4()}"
    password = f"smoke-{uuid4()}"
    consultant_user = os.getenv("SMOKE_CONSULTANT_USERNAME")
    consultant_password = os.getenv("SMOKE_CONSULTANT_PASSWORD")
    results: list[dict] = []
    with httpx.Client(base_url=base, timeout=45) as client:
        def check(name: str, method: str, path: str, expected: int = 200, samples: int = 1,
                  warmup: bool = False, **kwargs) -> dict:
            durations = []
            responses = []
            if warmup:
                client.request(method, path, **kwargs)
            for _ in range(samples):
                start = perf_counter()
                response = client.request(method, path, **kwargs)
                durations.append((perf_counter() - start) * 1000)
                responses.append(response)
            results.append({"name": name, "method": method, "endpoint": path, "status": responses[-1].status_code,
                            "samples": samples, "p50_ms": round(median(durations), 1),
                            "p95_ms": round(percentile(durations, 0.95), 1),
                            "min_ms": round(min(durations), 1), "max_ms": round(max(durations), 1),
                            "success": all(response.status_code == expected for response in responses),
                            "warmup_excluded": warmup})
            if not results[-1]["success"]:
                raise RuntimeError(f"{name}: expected {expected}, got {responses[-1].status_code}: {responses[-1].text[:300]}")
            return responses[-1].json()

        check("health", "GET", "/health", samples=5, warmup=True)
        check("customer register", "POST", "/api/v1/auth/register/customer", expected=200,
              json={"username": username, "password": password})
        token = check("customer login", "POST", "/api/v1/auth/token",
                      data={"username": username, "password": password})["access_token"]
        customer = {"Authorization": f"Bearer {token}"}
        check("catalog", "GET", "/api/v1/vehicles", samples=5, warmup=True)
        check("recommendation", "POST", "/api/v1/recommendations", samples=5, warmup=True,
              json={"budget_max_vnd": 900000000, "seat_count": 5})
        session_id = f"session-{uuid4()}"
        check("session create", "PUT", f"/api/v1/sessions/{session_id}", headers=customer,
              json={"customer_profile": {"budget_max_vnd": 900000000, "seat_count": 5}})
        chat = check("chat", "POST", "/api/v1/chat", headers=customer, samples=5, warmup=True,
                     json={"message": "Tư vấn xe phù hợp", "session_id": session_id})
        if not chat.get("recommendations") or "vf" not in chat.get("response", "").lower():
            raise RuntimeError("chat did not return a vehicle recommendation")
        check("persisted profile", "GET", "/api/v1/profile", headers=customer)
        lead_id = check("lead create", "POST", "/api/v1/leads", expected=201, headers=customer,
                        json={"name": "Smoke Demo", "phone": "0900000198", "session_id": session_id,
                              "interested_vehicle_ids": ["vf8"]})["lead_id"]
        check("lead customer denied", "GET", "/api/v1/consultant/leads", expected=403, headers=customer)
        check("test drive", "POST", "/api/v1/test-drive-requests", expected=201, headers=customer,
              json={"name": "Smoke Demo", "phone": "0900000198", "session_id": session_id,
                    "variant_id": "vf8_eco", "requested_date": str(date.today() + timedelta(days=14))})
        if consultant_user and consultant_password:
            consultant_token = check("consultant login", "POST", "/api/v1/auth/token",
                                     data={"username": consultant_user, "password": consultant_password})["access_token"]
            consultant = {"Authorization": f"Bearer {consultant_token}"}
            check("consultant lead list", "GET", "/api/v1/consultant/leads", headers=consultant)
            check("consultant lead update", "PATCH", f"/api/v1/consultant/leads/{lead_id}", headers=consultant,
                  json={"status": "contacted"})
    print(json.dumps(results, indent=2))


if __name__ == "__main__":
    main()

from pathlib import Path

from eval.profile_state_evaluator import evaluate_profile_state, load_golden_cases


def _golden_path() -> Path:
    return Path(__file__).parents[1] / "eval" / "Golden" / "golden_cases_15.json"


def test_profile_state_uses_only_the_four_golden_cases():
    cases = load_golden_cases(_golden_path())

    assert [case["id"] for case in cases] == ["GC-01", "GC-02", "GC-06", "GC-12"]


def test_profile_state_passes_exact_structured_outputs():
    outputs = {
        "GC-01": {
            "profile": {
                "passenger_count": 4,
                "budget_max_vnd": 700000000,
                "usage_modes": ["family", "city", "weekend_trip"],
            }
        },
        "GC-02": {
            "profile": {"budget_max_vnd": 600000000},
            "next_question": "main_priority_or_charging_condition",
        },
        "GC-06": {
            "profile": {
                "passenger_count": 5,
                "budget_max_vnd": 650000000,
                "primary_usage": "city",
                "daily_distance_km": 40,
            },
            "next_question": "main_priority_or_charging_condition",
        },
        "GC-12": {
            "profile": {"passenger_count": 5, "budget_max_vnd": 700000000},
            "shortlist_stale": True,
            "recommendation_stale": True,
        },
    }

    results = evaluate_profile_state(outputs, _golden_path())

    assert [result["status"] for result in results] == ["PASS"] * 4
    assert all(set(result) == {"case_id", "group", "status", "failed_assertions", "actual", "expected"} for result in results)


def test_profile_state_rejects_inferred_fields_and_wrong_values():
    outputs = {
        "GC-01": {
            "profile": {
                "passenger_count": 4,
                "budget_max_vnd": 700000001,
                "usage_modes": ["family", "city", "weekend_trip"],
                "home_charging": True,
            }
        },
        "GC-02": {
            "profile": {
                "budget_max_vnd": 600000000,
                "home_charging": True,
                "daily_distance_km": 20,
            }
        },
        "GC-06": {
            "profile": {
                "passenger_count": 5,
                "budget_max_vnd": 650000000,
                "primary_usage": "city",
                "daily_distance_km": 40,
            },
            "questions_asked": ["q1", "q2"],
        },
        "GC-12": {
            "profile": {"passenger_count": 5, "budget_max_vnd": 700000000},
            "shortlist_stale": False,
        },
    }

    results = evaluate_profile_state(outputs, _golden_path())

    assert all(result["status"] == "FAIL" for result in results)
    assert any("home_charging" in failure for failure in results[0]["failed_assertions"])
    assert any("budget_max_vnd" in failure for failure in results[0]["failed_assertions"])
    assert any("adaptive question" in failure for failure in results[1]["failed_assertions"])
    assert any("exactly one" in failure for failure in results[2]["failed_assertions"])
    assert any("shortlist_stale" in failure for failure in results[3]["failed_assertions"])


def test_profile_state_reports_error_for_missing_or_malformed_output():
    results = evaluate_profile_state({}, _golden_path())

    assert all(result["status"] == "ERROR" for result in results)
    assert all(result["failed_assertions"] for result in results)

"""Admin "Xu hướng dòng xe": per-model leads this period against the previous one."""

from datetime import UTC, date, datetime, timedelta

from src.models.lead import Lead, LeadVehicle, TestDriveRequest
from src.services.analytics import SHOWROOM_TZ, vehicle_trends
from tests.vinfast_catalog import VF6_ID, VF8_ECO_ID, VF8_ID

TODAY = date(2026, 10, 14)


def _at(days_ago: int) -> datetime:
    local = datetime.combine(TODAY - timedelta(days=days_ago), datetime.min.time(), SHOWROOM_TZ) + timedelta(hours=10)
    return local.astimezone(UTC)


def _lead(db, key: str, vehicle_id: str, days_ago: int, status: str = "new") -> Lead:
    lead = Lead(lead_id=f"lead-{key}", name=key, phone="0900000000", session_id=f"s-{key}", status=status,
                interested_vehicle_ids=[vehicle_id], created_at=_at(days_ago), updated_at=_at(days_ago))
    db.add(lead)
    db.add(LeadVehicle(lead_id=lead.lead_id, vehicle_id=vehicle_id))
    return lead


def test_vehicle_trends_compares_periods_and_buckets_weeks(seeded_catalog, db_session):
    # VF 8: 3 leads this period (one completed, one test drive), 1 the period before -> rising.
    _lead(db_session, "a", VF8_ID, 0, "completed")
    _lead(db_session, "b", VF8_ID, 8)
    _lead(db_session, "c", VF8_ID, 29)
    _lead(db_session, "d", VF8_ID, 40)
    # VF 6: nothing now, 2 the period before -> falling. Older than 60 days is ignored.
    _lead(db_session, "e", VF6_ID, 31)
    _lead(db_session, "f", VF6_ID, 59)
    _lead(db_session, "g", VF6_ID, 75)
    db_session.add(TestDriveRequest(id="drive-a", lead_id="lead-a", variant_id=VF8_ECO_ID,
                                    requested_date=TODAY, status="requested", created_at=_at(0)))
    db_session.commit()

    result = vehicle_trends(db_session, days=30, today=TODAY)
    by_id = {item["vehicle_id"]: item for item in result["vehicles"]}
    vf8, vf6 = by_id[VF8_ID], by_id[VF6_ID]
    assert (vf8["leads"], vf8["previous_leads"], vf8["change"], vf8["change_rate"]) == (3, 1, 2, 2.0)
    assert (vf8["completed"], vf8["test_drives"], vf8["share"]) == (1, 1, 1.0)
    assert (vf6["leads"], vf6["previous_leads"], vf6["change"], vf6["change_rate"]) == (0, 2, -2, -1.0)
    assert result["totals"] == {"leads": 3, "previous_leads": 3, "test_drives": 1, "completed": 1}
    # Six 5-day buckets from the first day of the period: 29 days ago, 8 days ago, today.
    assert (result["bucket_days"], len(result["bucket_starts"])) == (5, 6)
    assert vf8["series"] == [1, 0, 0, 0, 1, 1]
    assert result["period"] == {"start": "2026-09-15", "end": "2026-10-14"}

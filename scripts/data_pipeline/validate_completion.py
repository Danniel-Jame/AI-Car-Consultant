"""Native normalized-data guards for the explicit completion contract."""
import hashlib
from pathlib import Path

from scripts.data_pipeline.field_registry import FIELD_UNITS, canonical_field
from scripts.data_pipeline.feature_taxonomy import canonical_feature

ROOT = Path(__file__).resolve().parents[2]


def validate(facts, features, assets, root=ROOT):
    errors, identities, feature_keys, hashes = [], set(), set(), set()
    for fact in facts:
        field = canonical_field(fact["field"])
        identity = (fact["variant_id"], field)
        if identity in identities:
            errors.append(f"Duplicate canonical fact {identity}; preserve candidates in one conflict row")
        identities.add(identity)
        if field != fact["field"]:
            errors.append(f"Stale field alias {fact['field']}; normalize to {field}")
        if field in FIELD_UNITS and FIELD_UNITS[field] and fact.get("unit") != FIELD_UNITS[field]:
            errors.append(f"Wrong unit {fact['fact_id']}: expected {FIELD_UNITS[field]}")
        state = fact.get("verification_status")
        if state in {"CONFLICT", "CONFLICTED"} and fact.get("value") is not None:
            errors.append(f"Conflict scalar {fact['fact_id']}; retain candidates and set value NULL")
        if state == "VERIFIED" and (fact.get("value") is None or not fact.get("source_id") or not any((fact.get("source_locator") or {}).values())):
            errors.append(f"Incomplete verified fact {fact['fact_id']}; restore value and exact evidence")
    for feature in features:
        key = canonical_feature(feature["feature_id"])
        if key in feature_keys:
            errors.append(f"Duplicate canonical feature {key}; reconcile availability candidates")
        feature_keys.add(key)
        for variant, state in feature.get("availability", {}).items():
            if state.get("verification_status") == "VERIFIED" and (not state.get("source_id") or not any((state.get("source_locator") or {}).values())):
                errors.append(f"Verified feature lacks provenance {key}/{variant}")
            if state.get("verification_status") == "CONFLICT" and state.get("available") is not None:
                errors.append(f"Conflict feature scalar {key}/{variant}; set availability NULL")
    for asset in assets:
        path = root / "frontend/public" / asset["url"].lstrip("/")
        if path.exists():
            digest = hashlib.sha256(path.read_bytes()).hexdigest()
            identity = (asset["vehicle_id"], digest)
            if identity in hashes:
                errors.append(f"Duplicate image hash {asset['id']}; keep one asset and record additional roles")
            hashes.add(identity)
    return errors

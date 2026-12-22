# Data Quality

Quality checks are strictly enforced through automated validation and explicit missing-data semantics.

## Null Semantics & Hallucination Prevention
If a factual data point is missing from verified source documents, the value MUST remain `null`. 
- Do not infer charging power or wheel sizes.
- Do not guess feature availability.
- Do not copy specifications between variants or generations unless explicitly supported.
- Missing values will surface as structured states (`"status": "NOT_AVAILABLE_IN_VERIFIED_DATA"`) to the Agent so it can gracefully inform the user rather than hallucinate.

## Conflict Detection
If multiple sources yield differing facts, they will be logged in `data/quality/conflicts.json`.
- Conflicts are strictly resolved via explicit deterministic source-priority rules (e.g. Model specific brochure > Official Product Page > Official FAQ > Older Official material).
- Unresolved conflicts require manual review, they are not randomly picked by LLMs.

## Integrity Validation
Referential integrity is guaranteed through automated checks enforcing 0 orphan references across:
- vehicle <-> variants
- variants <-> prices/colors/features
- parts <-> features

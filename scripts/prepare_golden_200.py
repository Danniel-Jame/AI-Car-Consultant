import json, pathlib, datetime, sys

# ------------------------------------------------------------
# prepare_golden_200.py
# ------------------------------------------------------------
# This script replaces `clean_golden_200.py` + `fix_golden_200.py`.
# It loads `golden_cases_200.json`, removes malformed entries,
# normalises `expected_behavior` (list → comma‑separated string),
# adds required top‑level metadata (`dataset_version`, `created_at`,
# `total_cases`) and writes a ready‑to‑use dataset.
# ------------------------------------------------------------

ROOT = pathlib.Path(r'c:/Users/THANHCONG_Computers/P-088')
SRC = ROOT / 'eval/Golden/golden_cases_200.json'
OUT = ROOT / 'eval/Golden/golden_cases_200_prepared.json'

if not SRC.exists():
    sys.exit('Source file golden_cases_200.json not found')

with SRC.open(encoding='utf-8') as f:
    data = json.load(f)

clean_cases = []
for case in data.get('cases', []):
    # Discard cases missing mandatory fields
    if not case.get('user_message') or not case.get('expected_behavior'):
        continue
    # Normalise expected_behavior to a string
    eb = case['expected_behavior']
    if isinstance(eb, list):
        case['expected_behavior'] = ', '.join(str(item) for item in eb)
    clean_cases.append(case)

# Build the final dataset with required metadata
prepared = {
    'dataset_version': data.get('schema_version', '2.0'),
    'created_at': datetime.datetime.now().isoformat(),
    'total_cases': len(clean_cases),
    'categories': data.get('categories', {}),
    'cases': clean_cases,
    'reused_legacy_cases': data.get('reused_legacy_cases', []),
    'source_decision': 'Prepared golden_cases_200 (clean + metadata)'
}

OUT.parent.mkdir(parents=True, exist_ok=True)
with OUT.open('w', encoding='utf-8') as f:
    json.dump(prepared, f, ensure_ascii=False, indent=2)

print('Prepared golden_cases_200 written to', OUT)

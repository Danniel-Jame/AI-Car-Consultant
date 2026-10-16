import json, pathlib, datetime, sys
root = pathlib.Path(r'c:/Users/THANHCONG_Computers/P-088')
src = root / 'eval/Golden/golden_combined_mvp_fixed.json'
if not src.exists():
    print('Source missing'); sys.exit(1)
with src.open(encoding='utf-8') as f:
    data = json.load(f)
# Map keys to expected schema
fixed = {}
fixed['dataset_version'] = data.get('schema_version', '2.0')
# Use generated_at as created_at if present else now
fixed['created_at'] = data.get('generated_at') or datetime.datetime.now().isoformat()
fixed['total_cases'] = data.get('total_cases', len(data.get('cases', [])))
fixed['categories'] = data.get('categories', {})
fixed['cases'] = data.get('cases', [])
fixed['reused_legacy_cases'] = data.get('reused_legacy_cases', [])
fixed['source_decision'] = data.get('source_decision', '')
# Write ready file
out = root / 'eval/Golden/golden_combined_mvp_ready.json'
with out.open('w', encoding='utf-8') as f:
    json.dump(fixed, f, ensure_ascii=False, indent=2)
print('Ready dataset written to', out)

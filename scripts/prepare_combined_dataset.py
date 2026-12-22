import json, pathlib, datetime, sys, argparse

# ------------------------------------------------------------
# prepare_combined_dataset.py
# ------------------------------------------------------------
# Replaces combine_all_golden.py, combine_golden_mvp.py, fix_combine_mvp.py.
# It merges an arbitrary list of golden JSON sources into a single
# dataset that complies with the evaluator schema.
# Optional cleaning of golden_cases_200.json can be enabled via the
# --clean-200 flag (the same logic as prepare_golden_200.py).
# ------------------------------------------------------------

ROOT = pathlib.Path(r'c:/Users/THANHCONG_Computers/P-088')

def load_json(path: pathlib.Path):
    with path.open(encoding='utf-8') as f:
        return json.load(f)

def clean_golden_200(data: dict) -> dict:
    """Remove malformed cases and normalise expected_behavior.
    Mirrors the logic in prepare_golden_200.py.
    """
    clean_cases = []
    for case in data.get('cases', []):
        if not case.get('user_message') or not case.get('expected_behavior'):
            continue
        eb = case['expected_behavior']
        if isinstance(eb, list):
            case['expected_behavior'] = ', '.join(str(item) for item in eb)
        clean_cases.append(case)
    data['cases'] = clean_cases
    data['total_cases'] = len(clean_cases)
    return data

def merge_sources(source_paths, clean_200=False):
    merged_cases = []
    schema_version = '2.0'
    for p in source_paths:
        data = load_json(p)
        # Apply cleaning if the source is golden_cases_200.json and flag is set
        if clean_200 and p.name.startswith('golden_cases_200'):
            data = clean_golden_200(data)
        merged_cases.extend(data.get('cases', []))
        # Keep the last schema_version we encounter (usually all are the same)
        schema_version = data.get('schema_version', schema_version)
    # Build unified dataset
    combined = {
        'dataset_version': schema_version,
        'created_at': datetime.datetime.now().isoformat(),
        'total_cases': len(merged_cases),
        'categories': {},
        'cases': merged_cases,
        'reused_legacy_cases': [],
        'source_decision': 'Combined: ' + ', '.join(p.name for p in source_paths)
    }
    return combined

def main():
    parser = argparse.ArgumentParser(
        description='Merge multiple golden JSON files into a single dataset ready for evaluation.')
    parser.add_argument('sources', nargs='+',
        help='Paths to source JSON files (relative to workspace or absolute).')
    parser.add_argument('--out', required=True,
        help='Output JSON file path (e.g. eval/Golden/golden_full.json).')
    parser.add_argument('--clean-200', action='store_true',
        help='Apply cleaning logic to any golden_cases_200.json source.')
    args = parser.parse_args()

    # Resolve paths (allow both relative and absolute)
    src_paths = [ROOT / p if not pathlib.Path(p).is_absolute() else pathlib.Path(p) for p in args.sources]
    for sp in src_paths:
        if not sp.exists():
            sys.exit(f'Source file not found: {sp}')

    combined = merge_sources(src_paths, clean_200=args.clean_200)

    out_path = ROOT / args.out if not pathlib.Path(args.out).is_absolute() else pathlib.Path(args.out)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    with out_path.open('w', encoding='utf-8') as f:
        json.dump(combined, f, ensure_ascii=False, indent=2)
    print('Combined dataset written to', out_path)

if __name__ == '__main__':
    main()

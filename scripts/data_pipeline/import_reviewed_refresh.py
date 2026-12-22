"""Import source-checked, reviewed catalog additions without erasing conflicts."""

import argparse
import hashlib
import json
from html.parser import HTMLParser
from pathlib import Path

from scripts.data_pipeline.field_registry import FIELD_UNITS
from scripts.data_pipeline.normalize_completion_evidence import merge_fact

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / 'data'


class PageText(HTMLParser):
    def __init__(self):
        super().__init__()
        self.parts = []

    def handle_data(self, data):
        self.parts.append(data)


def compact(value):
    return ' '.join(str(value).split())


def check_excerpt(source, section, data):
    path = data / source['original_capture']
    if source.get('sha256') and hashlib.sha256(path.read_bytes()).hexdigest() != source['sha256']:
        raise ValueError(f'Source hash changed: {path}')
    if path.suffix == '.pdf':
        from pypdf import PdfReader
        text = PdfReader(path).pages[section['page'] - 1].extract_text()
    elif path.suffix == '.json':
        text = json.loads(path.read_text(encoding='utf-8'))
        for key in section['original_json_path'].split('.'):
            text = text[key]
    else:
        parser = PageText()
        parser.feed(path.read_text(encoding='utf-8'))
        text = ' '.join(parser.parts)
    if compact(section['excerpt']) not in compact(text):
        raise ValueError(f"Reviewed excerpt missing: {section['excerpt']} in {path}")
    return True


def merge_candidates(rows, candidates):
    indexed = {(r['variant_id'], r['field']): i for i, r in enumerate(rows)}
    for candidate in candidates:
        key = (candidate['variant_id'], candidate['field'])
        if key not in indexed:
            indexed[key] = len(rows)
            rows.append(candidate)
            continue
        index = indexed[key]
        old = rows[index]
        if old.get('value') == candidate['value'] and old.get('verification_status') == 'VERIFIED':
            continue
        if any(c.get('source_id') == candidate['source_id'] and
               c.get('value') == candidate['value'] for c in old.get('candidates', [])):
            continue
        rows[index] = merge_fact(old, candidate)
    return rows


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--file', type=Path, required=True)
    parser.add_argument('--dry-run', action='store_true')
    args = parser.parse_args()
    capture = json.loads(args.file.read_text(encoding='utf-8'))
    relative = args.file.resolve().relative_to(DATA.resolve()).as_posix()
    sources = {s['source_id']: s for s in capture['sources']}
    variants_doc = json.loads((DATA / 'normalized/variants.json').read_text(encoding='utf-8'))
    variants = {v['variant_id']: v for v in variants_doc['variants']}
    candidates = []
    for section in capture['sections']:
        source = sources[section['source_id']]
        check_excerpt(source, section, DATA)
        for variant_id, values in section['facts_by_variant'].items():
            variant = variants[variant_id]
            for field, value in values.items():
                if field not in FIELD_UNITS or value is None:
                    raise ValueError(f'Unknown field or empty reviewed value: {field}')
                candidates.append({
                    'fact_id': f'{variant_id}_{field}', 'vehicle_id': variant['vehicle_id'],
                    'variant_id': variant_id, 'field': field, 'value': value,
                    'unit': FIELD_UNITS[field], 'verification_status': 'VERIFIED',
                    'origin': 'CRAWLED_OFFICIAL', 'source_id': source['source_id'],
                    'source_locator': {'capture': relative, 'section': section['locator'],
                                       'original': source['original_capture']},
                    'source_context': source['edition'],
                    'retrieved_at': source['captured_at'], 'captured_at': source['captured_at'],
                    'effective_from': None, 'variant_applicability': [variant_id],
                    'measurement_standard': section.get('measurement_standard'),
                })
    facts_doc = json.loads((DATA / 'normalized/facts.json').read_text(encoding='utf-8'))
    before = len(facts_doc['facts'])
    merge_candidates(facts_doc['facts'], candidates)
    sources_doc = json.loads((DATA / 'normalized/sources.json').read_text(encoding='utf-8'))
    source_index = {s['source_id']: s for s in sources_doc['sources']}
    for source in sources.values():
        source_index[source['source_id']] = {
            **source, 'raw_capture': relative, 'title': source['edition'],
            'market': 'VN', 'language': 'vi', 'status': 'ARCHIVED_EVIDENCE',
            'source_type': 'reviewed_official_extraction',
        }
    sources_doc['sources'] = list(source_index.values())
    for candidate in candidates:
        ids = variants[candidate['variant_id']].setdefault('source_ids', [])
        if candidate['source_id'] not in ids:
            ids.append(candidate['source_id'])
    if not args.dry_run:
        for name, document in [('normalized/facts.json', facts_doc),
                               ('normalized/sources.json', sources_doc),
                               ('processed/sources.json', sources_doc),
                               ('normalized/variants.json', variants_doc)]:
            (DATA / name).write_text(json.dumps(document, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(json.dumps({'dry_run': args.dry_run, 'reviewed_candidates': len(candidates),
                      'new_fields': len(facts_doc['facts']) - before}))


if __name__ == '__main__':
    main()

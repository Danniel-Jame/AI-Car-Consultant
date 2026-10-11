import copy

import pytest

from scripts.data_pipeline import import_reviewed_refresh as refresh


def test_excerpt_must_exist_before_any_fact_is_accepted(tmp_path):
    (tmp_path / 'source.html').write_text('<p>Airbags: 0</p>', encoding='utf-8')
    source = {'original_capture': 'source.html'}
    assert refresh.check_excerpt(source, {'excerpt': 'Airbags: 0'}, tmp_path)
    with pytest.raises(ValueError, match='excerpt'):
        refresh.check_excerpt(source, {'excerpt': 'Airbags: 6'}, tmp_path)


def test_refresh_retains_conflicts_and_is_idempotent():
    old = {'variant_id': 'car', 'field': 'range_km', 'value': 300,
           'source_id': 'old', 'verification_status': 'VERIFIED'}
    candidate = {**old, 'value': 320, 'source_id': 'new'}
    rows = [copy.deepcopy(old)]
    refresh.merge_candidates(rows, [candidate])
    assert rows[0]['value'] is None
    assert rows[0]['verification_status'] == 'CONFLICT'
    assert [r['value'] for r in rows[0]['candidates']] == [300, 320]
    before = copy.deepcopy(rows)
    refresh.merge_candidates(rows, [candidate])
    assert rows == before


def test_missing_zero_is_filled_and_same_value_keeps_original_provenance():
    old = {'variant_id': 'car', 'field': 'range_km', 'value': 300,
           'source_id': 'old', 'verification_status': 'VERIFIED'}
    rows = [copy.deepcopy(old)]
    zero = {**old, 'field': 'airbag_count', 'value': 0, 'source_id': 'new'}
    refresh.merge_candidates(rows, [{**old, 'source_id': 'new'}, zero])
    assert rows[0] == old
    assert rows[1]['value'] == 0

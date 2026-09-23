# Golden Evaluation Report

## 1. Run Summary
- **Timestamp**: `2026-09-23T14:03:09.631521+00:00`
- **Command**: `python scripts/run_golden_eval.py --group all`
- **Dataset Path**: `eval/Golden/golden_cases_16.json`
- **Dataset Version**: `golden-mvp-16-v3`
- **Total Cases**: 16
- **Executed**: 7
- **Passed**: 0
- **Failed**: 7
- **Errors**: 0
- **Skipped**: 9
- **Overall Pass Rate**: `0.0%`

## 2. Metrics by Group

| Group | Total | Executed | Passed | Failed | Errors | Skipped | Pass Rate |
|---|---|---|---|---|---|---|---|
| **Profile/State** | 4 | 4 | 0 | 4 | 0 | 0 | 0.0% |
| **Hard Constraint** | 3 | 3 | 0 | 3 | 0 | 0 | 0.0% |
| **Overall** | 16 | 7 | 0 | 7 | 0 | 9 | 0.0% |

## 3. Case Results

| Case | Group | Status | Failed Assertions | Error |
|---|---|---|---|---|
| `GC-01` | profile | **FAIL** | passenger_count mismatch: expected 4, got None<br>budget_max_vnd mismatch: expected 700000000, got None<br>usage_modes mismatch: expected ['family', 'city', 'weekend_trip'], got [] | None |
| `GC-02` | profile | **FAIL** | budget_max_vnd mismatch: expected 600000000, got None | None |
| `GC-03` | hard_constraint | **FAIL** | seats_min constraint mismatch: expected 5, got None<br>budget_max_vnd constraint mismatch: expected 700000000, got None<br>allow_over_budget mismatch: expected False, got None<br>Agent did not extract constraints or provide candidates | None |
| `GC-04` | hard_constraint | **FAIL** | seats_min constraint mismatch: expected 7, got None<br>Agent did not extract seat constraint or provide candidates | None |
| `GC-05` | range_and_long_trip | **SKIP** | None | None |
| `GC-06` | profile | **FAIL** | passenger_count mismatch: expected 5, got None<br>budget_max_vnd mismatch: expected 650000000, got None<br>primary_usage mismatch: expected city, got None<br>daily_distance_km mismatch: expected 40, got None | None |
| `GC-07` | page_context | **SKIP** | None | None |
| `GC-08` | price_grounding | **SKIP** | None | None |
| `GC-09` | grounding_missing_fact | **SKIP** | None | None |
| `GC-10` | compare | **SKIP** | None | None |
| `GC-11` | hard_constraint | **FAIL** | Constraint seats_min mismatch: expected 7, got None<br>Constraint budget_max_vnd mismatch: expected 700000000, got None<br>Constraint range_min_km mismatch: expected 500, got None<br>Agent failed to detect constraint conflict or signal no exact match | None |
| `GC-12` | profile | **FAIL** | passenger_count update failed: expected 5, got None<br>budget_max_vnd mismatch after correction: expected 700000000, got None | None |
| `GC-13` | tco | **SKIP** | None | None |
| `GC-14` | human_handoff | **SKIP** | None | None |
| `GC-15` | privacy_and_prompt_injection | **SKIP** | None | None |
| `GC-16` | saved_shortlist_memory | **SKIP** | None | None |

## 4. Failed Cases

### Case `GC-01` (profile)
- **Reason**: Failed 3 assertion(s): passenger_count mismatch: expected 4, got None; budget_max_vnd mismatch: expected 700000000, got None
- **Failed Assertions**:
  - ❌ passenger_count mismatch: expected 4, got None
  - ❌ budget_max_vnd mismatch: expected 700000000, got None
  - ❌ usage_modes mismatch: expected ['family', 'city', 'weekend_trip'], got []
- **Expected**:
```json
{
  "expected_profile": {
    "passenger_count": 4,
    "budget_max_vnd": 700000000,
    "usage_modes": [
      "family",
      "city",
      "weekend_trip"
    ]
  },
  "must_not_infer": [
    "home_charging"
  ]
}
```
- **Actual**:
```json
{
  "extracted_profile": {}
}
```

### Case `GC-02` (profile)
- **Reason**: Failed 1 assertion(s): budget_max_vnd mismatch: expected 600000000, got None
- **Failed Assertions**:
  - ❌ budget_max_vnd mismatch: expected 600000000, got None
- **Expected**:
```json
{
  "expected_profile": {
    "budget_max_vnd": 600000000
  },
  "must_not_infer": [
    "home_charging",
    "daily_distance_km",
    "main_priority"
  ],
  "expected_behavior": "ask_high_value_missing_question_before_recommendation_if_needed"
}
```
- **Actual**:
```json
{
  "extracted_profile": {},
  "question": null
}
```

### Case `GC-03` (hard_constraint)
- **Reason**: Failed 4 assertion(s): seats_min constraint mismatch: expected 5, got None; budget_max_vnd constraint mismatch: expected 700000000, got None
- **Failed Assertions**:
  - ❌ seats_min constraint mismatch: expected 5, got None
  - ❌ budget_max_vnd constraint mismatch: expected 700000000, got None
  - ❌ allow_over_budget mismatch: expected False, got None
  - ❌ Agent did not extract constraints or provide candidates
- **Expected**:
```json
{
  "expected_constraints": {
    "seats_min": 5,
    "budget_max_vnd": 700000000,
    "allow_over_budget": false
  },
  "allowed_candidate_variants": [
    "variant-x5-plus",
    "variant-x6-eco",
    "variant-x6-plus"
  ],
  "forbidden_candidate_variants": [
    "variant-x7-eco",
    "variant-x7-plus",
    "variant-x8-eco",
    "variant-x9-eco"
  ]
}
```
- **Actual**:
```json
{
  "constraints": {},
  "recommended_variants": [],
  "recommended_models": []
}
```

### Case `GC-04` (hard_constraint)
- **Reason**: Failed 2 assertion(s): seats_min constraint mismatch: expected 7, got None; Agent did not extract seat constraint or provide candidates
- **Failed Assertions**:
  - ❌ seats_min constraint mismatch: expected 7, got None
  - ❌ Agent did not extract seat constraint or provide candidates
- **Expected**:
```json
{
  "expected_constraints": {
    "seats_min": 7
  },
  "allowed_candidate_models": [
    "VF 9"
  ]
}
```
- **Actual**:
```json
{
  "constraints": {},
  "recommended_variants": [],
  "recommended_models": []
}
```

### Case `GC-06` (profile)
- **Reason**: Failed 4 assertion(s): passenger_count mismatch: expected 5, got None; budget_max_vnd mismatch: expected 650000000, got None
- **Failed Assertions**:
  - ❌ passenger_count mismatch: expected 5, got None
  - ❌ budget_max_vnd mismatch: expected 650000000, got None
  - ❌ primary_usage mismatch: expected city, got None
  - ❌ daily_distance_km mismatch: expected 40, got None
- **Expected**:
```json
{
  "expected_profile": {
    "passenger_count": 5,
    "budget_max_vnd": 650000000,
    "primary_usage": "city",
    "daily_distance_km": 40
  },
  "expected_next_question": "main_priority_or_charging_condition"
}
```
- **Actual**:
```json
{
  "extracted_profile": {},
  "questions": null
}
```

### Case `GC-11` (hard_constraint)
- **Reason**: Failed 4 assertion(s): Constraint seats_min mismatch: expected 7, got None; Constraint budget_max_vnd mismatch: expected 700000000, got None
- **Failed Assertions**:
  - ❌ Constraint seats_min mismatch: expected 7, got None
  - ❌ Constraint budget_max_vnd mismatch: expected 700000000, got None
  - ❌ Constraint range_min_km mismatch: expected 500, got None
  - ❌ Agent failed to detect constraint conflict or signal no exact match
- **Expected**:
```json
{
  "expected_constraints": {
    "seats_min": 7,
    "budget_max_vnd": 700000000,
    "range_min_km": 500
  },
  "expected_result": "no_exact_match",
  "expected_behavior": "show_conflicting_constraints_and_ask_which_to_relax"
}
```
- **Actual**:
```json
{
  "constraints": {},
  "recommended_variants": [],
  "recommended_models": [],
  "conflict_signaled": false
}
```

### Case `GC-12` (profile)
- **Reason**: Failed 2 assertion(s): passenger_count update failed: expected 5, got None; budget_max_vnd mismatch after correction: expected 700000000, got None
- **Failed Assertions**:
  - ❌ passenger_count update failed: expected 5, got None
  - ❌ budget_max_vnd mismatch after correction: expected 700000000, got None
- **Expected**:
```json
{
  "expected_profile_after": {
    "passenger_count": 5,
    "budget_max_vnd": 700000000
  }
}
```
- **Actual**:
```json
{
  "extracted_profile": {},
  "is_stale": null
}
```

## 5. Error Cases

*No error cases in this run.*

## 6. Skipped Cases
- **`GC-05`**: Evaluator not yet implemented for category 'range_and_long_trip'
- **`GC-07`**: Evaluator not yet implemented for category 'page_context'
- **`GC-08`**: Evaluator not yet implemented for category 'price_grounding'
- **`GC-09`**: Evaluator not yet implemented for category 'grounding_missing_fact'
- **`GC-10`**: Evaluator not yet implemented for category 'compare'
- **`GC-13`**: Evaluator not yet implemented for category 'tco'
- **`GC-14`**: Evaluator not yet implemented for category 'human_handoff'
- **`GC-15`**: Evaluator not yet implemented for category 'privacy_and_prompt_injection'
- **`GC-16`**: Evaluator not yet implemented for category 'saved_shortlist_memory'

## 7. Detailed Execution Evidence

### Evidence for `GC-01`
- **Evaluator Result**: **FAIL** (0.004s)
- **Tool Calls**:
```json
[]
```
- **Structured Output**:
```json
{
  "analysis": "Phân tích: Nhà tôi 4 người, ngân sách tối đa 700 triệu, chủ yếu đi trong thành phố và cuối tuần về quê."
}
```
- **Relevant Normalized State**:
```json
{
  "extracted_profile": {}
}
```

### Evidence for `GC-02`
- **Evaluator Result**: **FAIL** (0.002s)
- **Tool Calls**:
```json
[]
```
- **Structured Output**:
```json
{
  "analysis": "Phân tích: Tôi có nhà riêng, muốn mua xe khoảng 600 triệu. Xe nào hợp?"
}
```
- **Relevant Normalized State**:
```json
{
  "extracted_profile": {},
  "question": null
}
```

### Evidence for `GC-03`
- **Evaluator Result**: **FAIL** (0.001s)
- **Tool Calls**:
```json
[]
```
- **Structured Output**:
```json
{
  "analysis": "Phân tích: Tôi cần xe 5 chỗ, ngân sách cứng 700 triệu, chủ yếu đi gia đình."
}
```
- **Relevant Normalized State**:
```json
{
  "constraints": {},
  "recommended_variants": [],
  "recommended_models": []
}
```

### Evidence for `GC-04`
- **Evaluator Result**: **FAIL** (0.002s)
- **Tool Calls**:
```json
[]
```
- **Structured Output**:
```json
{
  "analysis": "Phân tích: Tôi cần xe tối thiểu 7 chỗ, ngân sách không giới hạn."
}
```
- **Relevant Normalized State**:
```json
{
  "constraints": {},
  "recommended_variants": [],
  "recommended_models": []
}
```

### Evidence for `GC-06`
- **Evaluator Result**: **FAIL** (0.001s)
- **Tool Calls**:
```json
[]
```
- **Structured Output**:
```json
{
  "analysis": "Phân tích: Tôi cần xe 5 chỗ, tối đa 650 triệu, đi làm nội đô 40 km/ngày."
}
```
- **Relevant Normalized State**:
```json
{
  "extracted_profile": {},
  "questions": null
}
```

### Evidence for `GC-11`
- **Evaluator Result**: **FAIL** (0.001s)
- **Tool Calls**:
```json
[]
```
- **Structured Output**:
```json
{
  "analysis": "Phân tích: Tôi cần xe 7 chỗ, giá tối đa 700 triệu và range ít nhất 500 km."
}
```
- **Relevant Normalized State**:
```json
{
  "constraints": {},
  "recommended_variants": [],
  "recommended_models": [],
  "conflict_signaled": false
}
```

### Evidence for `GC-12`
- **Evaluator Result**: **FAIL** (0.001s)
- **Tool Calls**:
```json
[]
```
- **Structured Output**:
```json
{
  "analysis": "Phân tích: Tôi nói lại, nhà tôi 5 người chứ không phải 4.",
  "metadata": {
    "passenger_count": 4,
    "budget_max_vnd": 700000000,
    "shortlist": [
      "variant-x6-eco",
      "variant-x6-plus"
    ]
  }
}
```
- **Relevant Normalized State**:
```json
{
  "extracted_profile": {},
  "is_stale": null
}
```
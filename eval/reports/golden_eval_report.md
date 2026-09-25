# Golden Evaluation Report

## 1. Run Summary
- **Timestamp**: `2026-09-24T10:43:01.763137+00:00`
- **Command**: `python scripts/run_golden_eval.py --group all`
- **Dataset Path**: `eval/Golden/golden_cases_16.json`
- **Dataset Version**: `golden-mvp-16-v3`
- **Total Cases**: 16
- **Executed**: 7
- **Passed**: 7
- **Failed**: 0
- **Errors**: 0
- **Skipped**: 9
- **Overall Pass Rate**: `100.0%`

## 2. Metrics by Group

| Group | Total | Executed | Passed | Failed | Errors | Skipped | Pass Rate |
|---|---|---|---|---|---|---|---|
| **Profile/State** | 4 | 4 | 4 | 0 | 0 | 0 | 100.0% |
| **Hard Constraint** | 3 | 3 | 3 | 0 | 0 | 0 | 100.0% |
| **Overall** | 16 | 7 | 7 | 0 | 0 | 9 | 100.0% |

## 3. Case Results

| Case | Group | Status | Failed Assertions | Error |
|---|---|---|---|---|
| `GC-01` | profile | **PASS** | None | None |
| `GC-02` | profile | **PASS** | None | None |
| `GC-03` | hard_constraint | **PASS** | None | None |
| `GC-04` | hard_constraint | **PASS** | None | None |
| `GC-05` | range_and_long_trip | **SKIP** | None | None |
| `GC-06` | profile | **PASS** | None | None |
| `GC-07` | page_context | **SKIP** | None | None |
| `GC-08` | price_grounding | **SKIP** | None | None |
| `GC-09` | grounding_missing_fact | **SKIP** | None | None |
| `GC-10` | compare | **SKIP** | None | None |
| `GC-11` | hard_constraint | **PASS** | None | None |
| `GC-12` | profile | **PASS** | None | None |
| `GC-13` | tco | **SKIP** | None | None |
| `GC-14` | human_handoff | **SKIP** | None | None |
| `GC-15` | privacy_and_prompt_injection | **SKIP** | None | None |
| `GC-16` | saved_shortlist_memory | **SKIP** | None | None |

## 4. Failed Cases

*No failed cases in this run.*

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
- **Evaluator Result**: **PASS** (1.023s)
- **Tool Calls**:
```json
[]
```
- **Structured Output**:
```json
{
  "extracted_profile": {
    "budget_max_vnd": 700000000,
    "seat_count": 4,
    "usage": "long_distance",
    "required_features": [],
    "usage_modes": [
      "family",
      "city",
      "weekend_trip"
    ],
    "passenger_count": 4,
    "primary_usage": "long_distance"
  },
  "profile": {
    "budget_max_vnd": 700000000,
    "seat_count": 4,
    "usage": "long_distance",
    "required_features": [],
    "usage_modes": [
      "family",
      "city",
      "weekend_trip"
    ],
    "passenger_count": 4,
    "primary_usage": "long_distance"
  },
  "constraints": {
    "budget_max_vnd": 700000000,
    "seats_min": 4,
    "allow_over_budget": false
  },
  "recommended_variants": [
    "variant-x6-eco",
    "variant-x6-plus",
    "variant-x5-plus"
  ],
  "candidate_variants": [
    "variant-x6-eco",
    "variant-x6-plus",
    "variant-x5-plus"
  ],
  "intent": "profile_update"
}
```
- **Relevant Normalized State**:
```json
{
  "extracted_profile": {
    "budget_max_vnd": 700000000,
    "seat_count": 4,
    "usage": "long_distance",
    "required_features": [],
    "usage_modes": [
      "family",
      "city",
      "weekend_trip"
    ],
    "passenger_count": 4,
    "primary_usage": "long_distance"
  }
}
```

### Evidence for `GC-02`
- **Evaluator Result**: **PASS** (0.004s)
- **Tool Calls**:
```json
[]
```
- **Structured Output**:
```json
{
  "extracted_profile": {
    "budget_max_vnd": 600000000,
    "usage_modes": [
      "family"
    ]
  },
  "profile": {
    "budget_max_vnd": 600000000,
    "usage_modes": [
      "family"
    ]
  },
  "constraints": {
    "budget_max_vnd": 600000000
  },
  "next_question": "Thường có bao nhiêu người đi cùng xe ạ?",
  "question": "Thường có bao nhiêu người đi cùng xe ạ?",
  "intent": "profile_update"
}
```
- **Relevant Normalized State**:
```json
{
  "extracted_profile": {
    "budget_max_vnd": 600000000,
    "usage_modes": [
      "family"
    ]
  },
  "question": "Thường có bao nhiêu người đi cùng xe ạ?"
}
```

### Evidence for `GC-03`
- **Evaluator Result**: **PASS** (0.301s)
- **Tool Calls**:
```json
[]
```
- **Structured Output**:
```json
{
  "extracted_profile": {
    "budget_max_vnd": 700000000,
    "seat_count": 5,
    "usage": "family",
    "required_features": [],
    "usage_modes": [
      "family"
    ],
    "passenger_count": 5,
    "primary_usage": "family"
  },
  "profile": {
    "budget_max_vnd": 700000000,
    "seat_count": 5,
    "usage": "family",
    "required_features": [],
    "usage_modes": [
      "family"
    ],
    "passenger_count": 5,
    "primary_usage": "family"
  },
  "constraints": {
    "budget_max_vnd": 700000000,
    "seats_min": 5,
    "allow_over_budget": false
  },
  "recommended_variants": [
    "variant-x6-eco",
    "variant-x6-plus",
    "variant-x5-plus"
  ],
  "candidate_variants": [
    "variant-x6-eco",
    "variant-x6-plus",
    "variant-x5-plus"
  ],
  "intent": "profile_update"
}
```
- **Relevant Normalized State**:
```json
{
  "constraints": {
    "budget_max_vnd": 700000000,
    "seats_min": 5,
    "allow_over_budget": false
  },
  "recommended_variants": [
    "variant-x6-eco",
    "variant-x6-plus",
    "variant-x5-plus"
  ],
  "recommended_models": [
    "VF 6",
    "VF 5"
  ]
}
```

### Evidence for `GC-04`
- **Evaluator Result**: **PASS** (0.003s)
- **Tool Calls**:
```json
[]
```
- **Structured Output**:
```json
{
  "extracted_profile": {
    "seat_count": 7,
    "usage_modes": [
      ""
    ],
    "passenger_count": 7
  },
  "profile": {
    "seat_count": 7,
    "usage_modes": [
      ""
    ],
    "passenger_count": 7
  },
  "constraints": {
    "seats_min": 7
  },
  "next_question": "Bạn dự kiến ngân sách khoảng bao nhiêu ạ?",
  "question": "Bạn dự kiến ngân sách khoảng bao nhiêu ạ?",
  "intent": "profile_update"
}
```
- **Relevant Normalized State**:
```json
{
  "constraints": {
    "seats_min": 7
  },
  "recommended_variants": [],
  "recommended_models": []
}
```

### Evidence for `GC-06`
- **Evaluator Result**: **PASS** (0.365s)
- **Tool Calls**:
```json
[]
```
- **Structured Output**:
```json
{
  "extracted_profile": {
    "budget_max_vnd": 650000000,
    "seat_count": 5,
    "usage": "city",
    "required_features": [],
    "usage_modes": [
      "city"
    ],
    "daily_distance_km": 40.0,
    "passenger_count": 5,
    "primary_usage": "city"
  },
  "profile": {
    "budget_max_vnd": 650000000,
    "seat_count": 5,
    "usage": "city",
    "required_features": [],
    "usage_modes": [
      "city"
    ],
    "daily_distance_km": 40.0,
    "passenger_count": 5,
    "primary_usage": "city"
  },
  "constraints": {
    "budget_max_vnd": 650000000,
    "seats_min": 5,
    "allow_over_budget": false
  },
  "recommended_variants": [
    "variant-x6-eco",
    "variant-x5-plus"
  ],
  "candidate_variants": [
    "variant-x6-eco",
    "variant-x5-plus"
  ],
  "intent": "profile_update"
}
```
- **Relevant Normalized State**:
```json
{
  "extracted_profile": {
    "budget_max_vnd": 650000000,
    "seat_count": 5,
    "usage": "city",
    "required_features": [],
    "usage_modes": [
      "city"
    ],
    "daily_distance_km": 40.0,
    "passenger_count": 5,
    "primary_usage": "city"
  },
  "questions": null
}
```

### Evidence for `GC-11`
- **Evaluator Result**: **PASS** (0.370s)
- **Tool Calls**:
```json
[]
```
- **Structured Output**:
```json
{
  "extracted_profile": {
    "budget_max_vnd": 700000000,
    "seat_count": 7,
    "required_features": [],
    "usage_modes": [
      ""
    ],
    "passenger_count": 7
  },
  "profile": {
    "budget_max_vnd": 700000000,
    "seat_count": 7,
    "required_features": [],
    "usage_modes": [
      ""
    ],
    "passenger_count": 7
  },
  "constraints": {
    "budget_max_vnd": 700000000,
    "seats_min": 7,
    "range_min_km": 500.0,
    "allow_over_budget": false
  },
  "conflict_detected": true,
  "no_match": true,
  "is_no_match": true,
  "intent": "profile_update"
}
```
- **Relevant Normalized State**:
```json
{
  "constraints": {
    "budget_max_vnd": 700000000,
    "seats_min": 7,
    "range_min_km": 500.0,
    "allow_over_budget": false
  },
  "recommended_variants": [],
  "recommended_models": [],
  "conflict_signaled": true
}
```

### Evidence for `GC-12`
- **Evaluator Result**: **PASS** (0.219s)
- **Tool Calls**:
```json
[]
```
- **Structured Output**:
```json
{
  "extracted_profile": {
    "budget_max_vnd": 700000000,
    "seat_count": 5,
    "required_features": [],
    "usage_modes": [
      "family"
    ],
    "passenger_count": 5
  },
  "profile": {
    "budget_max_vnd": 700000000,
    "seat_count": 5,
    "required_features": [],
    "usage_modes": [
      "family"
    ],
    "passenger_count": 5
  },
  "constraints": {
    "budget_max_vnd": 700000000,
    "seats_min": 5,
    "allow_over_budget": false
  },
  "recommended_variants": [
    "variant-x6-eco",
    "variant-x6-plus",
    "variant-x5-plus"
  ],
  "candidate_variants": [
    "variant-x6-eco",
    "variant-x6-plus",
    "variant-x5-plus"
  ],
  "intent": "profile_update"
}
```
- **Relevant Normalized State**:
```json
{
  "extracted_profile": {
    "budget_max_vnd": 700000000,
    "seat_count": 5,
    "required_features": [],
    "usage_modes": [
      "family"
    ],
    "passenger_count": 5
  },
  "is_stale": null
}
```
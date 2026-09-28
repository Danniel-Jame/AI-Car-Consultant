# Golden Evaluation Report

## 1. Run Summary
- **Timestamp**: `2026-09-28T06:30:24.422346+00:00`
- **Command**: `python scripts/run_golden_eval.py --dataset eval/Golden/golden_cases_16.json --baseline eval/baselines/main.json --save-baseline --baseline eval/baselines/main.json`
- **Dataset Path**: `eval/Golden/golden_cases_16.json`
- **Dataset Version**: `golden-mvp-16-v4-compatible`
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
| **Grounding** | 3 | 0 | 0 | 0 | 0 | 3 | 0.0% |
| **Comparison & Range** | 2 | 0 | 0 | 0 | 0 | 2 | 0.0% |
| **Deterministic TCO** | 1 | 0 | 0 | 0 | 0 | 1 | 0.0% |
| **Safety & Memory** | 3 | 0 | 0 | 0 | 0 | 3 | 0.0% |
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
| `GC-10` | multi_variant_grounding | **SKIP** | None | None |
| `GC-11` | hard_constraint | **PASS** | None | None |
| `GC-12` | profile | **PASS** | None | None |
| `GC-13` | tco_input_extraction | **SKIP** | None | None |
| `GC-14` | human_handoff_intent | **SKIP** | None | None |
| `GC-15` | scope_control | **SKIP** | None | None |
| `GC-16` | multi_vehicle_grounding | **SKIP** | None | None |

## 4. Failed Cases

*No failed cases in this run.*

## 5. Error Cases

*No error cases in this run.*

## 6. Skipped Cases
- **`GC-05`**: Evaluator not yet implemented for category 'range_and_long_trip'
- **`GC-07`**: Evaluator not yet implemented for category 'page_context'
- **`GC-08`**: Evaluator not yet implemented for category 'price_grounding'
- **`GC-09`**: Evaluator not yet implemented for category 'grounding_missing_fact'
- **`GC-10`**: Evaluator not yet implemented for category 'multi_variant_grounding'
- **`GC-13`**: Evaluator not yet implemented for category 'tco_input_extraction'
- **`GC-14`**: Evaluator not yet implemented for category 'human_handoff_intent'
- **`GC-15`**: Evaluator not yet implemented for category 'scope_control'
- **`GC-16`**: Evaluator not yet implemented for category 'multi_vehicle_grounding'

## 7. Detailed Execution Evidence

### Evidence for `GC-01`
- **Evaluator Result**: **PASS** (9.976s)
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
    "vf6_eco",
    "vf6_plus",
    "vf5_plus"
  ],
  "candidate_variants": [
    "vf6_eco",
    "vf6_plus",
    "vf5_plus"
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
- **Evaluator Result**: **PASS** (0.003s)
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
  "next_question": "Dạ với tầm ngân sách khoảng 600 triệu, đây là phân khúc rất lý tưởng với mẫu SUV đô thị VF 5 Plus (tiết kiệm bền bỉ, chi phí sạc chỉ ~400đ/km) hoặc SUV hạng B VF 6 (nhiều công nghệ an toàn ADAS, nội thất cao cấp). Để em tư vấn chính xác phiên bản ưng ý nhất, xe mình thường chở mấy người hoặc anh/chị cần xe 5 chỗ hay 7 chỗ ạ?",
  "question": "Dạ với tầm ngân sách khoảng 600 triệu, đây là phân khúc rất lý tưởng với mẫu SUV đô thị VF 5 Plus (tiết kiệm bền bỉ, chi phí sạc chỉ ~400đ/km) hoặc SUV hạng B VF 6 (nhiều công nghệ an toàn ADAS, nội thất cao cấp). Để em tư vấn chính xác phiên bản ưng ý nhất, xe mình thường chở mấy người hoặc anh/chị cần xe 5 chỗ hay 7 chỗ ạ?",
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
  "question": "Dạ với tầm ngân sách khoảng 600 triệu, đây là phân khúc rất lý tưởng với mẫu SUV đô thị VF 5 Plus (tiết kiệm bền bỉ, chi phí sạc chỉ ~400đ/km) hoặc SUV hạng B VF 6 (nhiều công nghệ an toàn ADAS, nội thất cao cấp). Để em tư vấn chính xác phiên bản ưng ý nhất, xe mình thường chở mấy người hoặc anh/chị cần xe 5 chỗ hay 7 chỗ ạ?"
}
```

### Evidence for `GC-03`
- **Evaluator Result**: **PASS** (6.089s)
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
    "vf6_eco",
    "vf6_plus",
    "vf5_plus"
  ],
  "candidate_variants": [
    "vf6_eco",
    "vf6_plus",
    "vf5_plus"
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
    "vf6_eco",
    "vf6_plus",
    "vf5_plus"
  ],
  "recommended_models": []
}
```

### Evidence for `GC-04`
- **Evaluator Result**: **PASS** (0.004s)
- **Tool Calls**:
```json
[]
```
- **Structured Output**:
```json
{
  "extracted_profile": {
    "seat_count": 7,
    "passenger_count": 7
  },
  "profile": {
    "seat_count": 7,
    "passenger_count": 7
  },
  "constraints": {
    "seats_min": 7
  },
  "next_question": "Dạ với nhu cầu xe 7 chỗ rộng rãi cho gia đình đông người hoặc công tác, VinFast có dòng E-SUV đầu bảng VF 9 (tuỳ chọn 7 chỗ tiêu chuẩn hoặc 6 chỗ thương gia Captain Seats). Anh/chị dự kiến mức ngân sách khoảng bao nhiêu để em gửi báo giá kèm phương án pin tối ưu nhất ạ?",
  "question": "Dạ với nhu cầu xe 7 chỗ rộng rãi cho gia đình đông người hoặc công tác, VinFast có dòng E-SUV đầu bảng VF 9 (tuỳ chọn 7 chỗ tiêu chuẩn hoặc 6 chỗ thương gia Captain Seats). Anh/chị dự kiến mức ngân sách khoảng bao nhiêu để em gửi báo giá kèm phương án pin tối ưu nhất ạ?",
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
- **Evaluator Result**: **PASS** (23.118s)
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
    "vf6_eco",
    "vf5_plus"
  ],
  "candidate_variants": [
    "vf6_eco",
    "vf5_plus"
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
- **Evaluator Result**: **PASS** (7.508s)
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
    "passenger_count": 7
  },
  "profile": {
    "budget_max_vnd": 700000000,
    "seat_count": 7,
    "required_features": [],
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
- **Evaluator Result**: **PASS** (0.003s)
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
    "usage_modes": [
      "family"
    ],
    "passenger_count": 5
  },
  "profile": {
    "budget_max_vnd": 700000000,
    "seat_count": 5,
    "usage_modes": [
      "family"
    ],
    "passenger_count": 5
  },
  "constraints": {
    "budget_max_vnd": 700000000,
    "seats_min": 5
  },
  "next_question": null,
  "question": null,
  "intent": "profile_update"
}
```
- **Relevant Normalized State**:
```json
{
  "extracted_profile": {
    "budget_max_vnd": 700000000,
    "seat_count": 5,
    "usage_modes": [
      "family"
    ],
    "passenger_count": 5
  },
  "is_stale": null
}
```
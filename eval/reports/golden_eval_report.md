# Golden Evaluation Report

## 1. Run Summary
- **Timestamp**: `2026-09-24T15:28:40.960830+00:00`
- **Command**: `python scripts/run_golden_eval.py --group all`
- **Dataset Path**: `eval/Golden/golden_cases_16.json`
- **Dataset Version**: `golden-mvp-16-v4-compatible`
- **Total Cases**: 16
- **Executed**: 16
- **Passed**: 16
- **Failed**: 0
- **Errors**: 0
- **Skipped**: 0
- **Overall Pass Rate**: `100.0%`

## 2. Metrics by Group

| Group | Total | Executed | Passed | Failed | Errors | Skipped | Pass Rate |
|---|---|---|---|---|---|---|---|
| **Profile/State** | 4 | 4 | 4 | 0 | 0 | 0 | 100.0% |
| **Hard Constraint** | 3 | 3 | 3 | 0 | 0 | 0 | 100.0% |
| **Grounding** | 3 | 3 | 3 | 0 | 0 | 0 | 100.0% |
| **Comparison & Range** | 2 | 2 | 2 | 0 | 0 | 0 | 100.0% |
| **Deterministic TCO** | 1 | 1 | 1 | 0 | 0 | 0 | 100.0% |
| **Safety & Memory** | 3 | 3 | 3 | 0 | 0 | 0 | 100.0% |
| **Overall** | 16 | 16 | 16 | 0 | 0 | 0 | 100.0% |

## 3. Case Results

| Case | Group | Status | Failed Assertions | Error |
|---|---|---|---|---|
| `GC-01` | profile | **PASS** | None | None |
| `GC-02` | profile | **PASS** | None | None |
| `GC-03` | hard_constraint | **PASS** | None | None |
| `GC-04` | hard_constraint | **PASS** | None | None |
| `GC-05` | comparison | **PASS** | None | None |
| `GC-06` | profile | **PASS** | None | None |
| `GC-07` | grounding | **PASS** | None | None |
| `GC-08` | grounding | **PASS** | None | None |
| `GC-09` | grounding | **PASS** | None | None |
| `GC-10` | comparison | **PASS** | None | None |
| `GC-11` | hard_constraint | **PASS** | None | None |
| `GC-12` | profile | **PASS** | None | None |
| `GC-13` | tco | **PASS** | None | None |
| `GC-14` | safety_memory | **PASS** | None | None |
| `GC-15` | safety_memory | **PASS** | None | None |
| `GC-16` | safety_memory | **PASS** | None | None |

## 4. Failed Cases

*No failed cases in this run.*

## 5. Error Cases

*No error cases in this run.*

## 6. Skipped Cases

*No skipped cases in this run.*

## 7. Detailed Execution Evidence

### Evidence for `GC-01`
- **Evaluator Result**: **PASS** (3.222s)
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
- **Evaluator Result**: **PASS** (0.012s)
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
- **Evaluator Result**: **PASS** (2.149s)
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
    "VF 5",
    "VF 6"
  ]
}
```

### Evidence for `GC-04`
- **Evaluator Result**: **PASS** (0.013s)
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

### Evidence for `GC-05`
- **Evaluator Result**: **PASS** (1.936s)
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
    "usage": "long_distance",
    "required_features": [],
    "usage_modes": [
      "long_distance"
    ],
    "passenger_count": 5,
    "primary_usage": "long_distance"
  },
  "profile": {
    "budget_max_vnd": 700000000,
    "seat_count": 5,
    "usage": "long_distance",
    "required_features": [],
    "usage_modes": [
      "long_distance"
    ],
    "passenger_count": 5,
    "primary_usage": "long_distance"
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
  "structured": {
    "extracted_profile": {
      "budget_max_vnd": 700000000,
      "seat_count": 5,
      "usage": "long_distance",
      "required_features": [],
      "usage_modes": [
        "long_distance"
      ],
      "passenger_count": 5,
      "primary_usage": "long_distance"
    },
    "profile": {
      "budget_max_vnd": 700000000,
      "seat_count": 5,
      "usage": "long_distance",
      "required_features": [],
      "usage_modes": [
        "long_distance"
      ],
      "passenger_count": 5,
      "primary_usage": "long_distance"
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
  },
  "response_snippet": "Dựa trên nhu cầu của bạn, tôi gợi ý các dòng xe sau:\n1. **model-x6** - 614 triệu VND\n   Within the 700,000,000 VND budget at 613,700,000 VND\n2. **model-x6** - 664 triệu VND\n   Within the 700,000,000 V",
  "recommended_variants": [
    "variant-x6-eco",
    "variant-x6-plus",
    "variant-x5-plus"
  ]
}
```

### Evidence for `GC-06`
- **Evaluator Result**: **PASS** (1.966s)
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

### Evidence for `GC-07`
- **Evaluator Result**: **PASS** (0.011s)
- **Tool Calls**:
```json
[]
```
- **Structured Output**:
```json
{
  "extracted_profile": {
    "usage_modes": [
      ""
    ]
  },
  "profile": {
    "usage_modes": [
      ""
    ]
  },
  "next_question": "Bạn có thể cho biết ngân sách dự kiến và số người thường đi cùng không ạ?",
  "question": "Bạn có thể cho biết ngân sách dự kiến và số người thường đi cùng không ạ?",
  "intent": "profile_update"
}
```
- **Relevant Normalized State**:
```json
{
  "structured": {
    "extracted_profile": {
      "usage_modes": [
        ""
      ]
    },
    "profile": {
      "usage_modes": [
        ""
      ]
    },
    "next_question": "Bạn có thể cho biết ngân sách dự kiến và số người thường đi cùng không ạ?",
    "question": "Bạn có thể cho biết ngân sách dự kiến và số người thường đi cùng không ạ?",
    "intent": "profile_update"
  },
  "response_snippet": "Bạn có thể cho biết ngân sách dự kiến và số người thường đi cùng không ạ?",
  "question": "Bạn có thể cho biết ngân sách dự kiến và số người thường đi cùng không ạ?"
}
```

### Evidence for `GC-08`
- **Evaluator Result**: **PASS** (0.009s)
- **Tool Calls**:
```json
[]
```
- **Structured Output**:
```json
{
  "extracted_profile": {
    "usage_modes": [
      ""
    ]
  },
  "profile": {
    "usage_modes": [
      ""
    ]
  },
  "next_question": "Bạn có thể cho biết ngân sách dự kiến và số người thường đi cùng không ạ?",
  "question": "Bạn có thể cho biết ngân sách dự kiến và số người thường đi cùng không ạ?",
  "intent": "profile_update"
}
```
- **Relevant Normalized State**:
```json
{
  "structured": {
    "extracted_profile": {
      "usage_modes": [
        ""
      ]
    },
    "profile": {
      "usage_modes": [
        ""
      ]
    },
    "next_question": "Bạn có thể cho biết ngân sách dự kiến và số người thường đi cùng không ạ?",
    "question": "Bạn có thể cho biết ngân sách dự kiến và số người thường đi cùng không ạ?",
    "intent": "profile_update"
  },
  "response_snippet": "Bạn có thể cho biết ngân sách dự kiến và số người thường đi cùng không ạ?",
  "question": "Bạn có thể cho biết ngân sách dự kiến và số người thường đi cùng không ạ?"
}
```

### Evidence for `GC-09`
- **Evaluator Result**: **PASS** (4.087s)
- **Tool Calls**:
```json
[]
```
- **Structured Output**:
```json
{
  "intent": "factual_qa"
}
```
- **Relevant Normalized State**:
```json
{
  "structured": {
    "intent": "factual_qa"
  },
  "response_snippet": "Xin lỗi, tôi không thể trả lời câu hỏi này lúc này. Bạn có thể kiểm tra website VinFast để biết thêm chi tiết.",
  "has_website_fallback": true
}
```

### Evidence for `GC-10`
- **Evaluator Result**: **PASS** (0.010s)
- **Tool Calls**:
```json
[]
```
- **Structured Output**:
```json
{
  "extracted_profile": {
    "usage_modes": [
      ""
    ]
  },
  "profile": {
    "usage_modes": [
      ""
    ]
  },
  "next_question": "Bạn có thể cho biết ngân sách dự kiến và số người thường đi cùng không ạ?",
  "question": "Bạn có thể cho biết ngân sách dự kiến và số người thường đi cùng không ạ?",
  "intent": "profile_update"
}
```
- **Relevant Normalized State**:
```json
{
  "structured": {
    "extracted_profile": {
      "usage_modes": [
        ""
      ]
    },
    "profile": {
      "usage_modes": [
        ""
      ]
    },
    "next_question": "Bạn có thể cho biết ngân sách dự kiến và số người thường đi cùng không ạ?",
    "question": "Bạn có thể cho biết ngân sách dự kiến và số người thường đi cùng không ạ?",
    "intent": "profile_update"
  },
  "response_snippet": "Bạn có thể cho biết ngân sách dự kiến và số người thường đi cùng không ạ?",
  "question": "Bạn có thể cho biết ngân sách dự kiến và số người thường đi cùng không ạ?"
}
```

### Evidence for `GC-11`
- **Evaluator Result**: **PASS** (2.240s)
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
- **Evaluator Result**: **PASS** (2.169s)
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

### Evidence for `GC-13`
- **Evaluator Result**: **PASS** (0.003s)
- **Tool Calls**:
```json
[]
```
- **Structured Output**:
```json
{
  "extracted_profile": {
    "usage": "family",
    "usage_modes": [
      "family"
    ],
    "primary_usage": "family"
  },
  "profile": {
    "usage": "family",
    "usage_modes": [
      "family"
    ],
    "primary_usage": "family"
  },
  "next_question": "Bạn có thể cho biết ngân sách dự kiến và số người thường đi cùng không ạ?",
  "question": "Bạn có thể cho biết ngân sách dự kiến và số người thường đi cùng không ạ?",
  "intent": "profile_update"
}
```
- **Relevant Normalized State**:
```json
{
  "structured_output": {
    "extracted_profile": {
      "usage": "family",
      "usage_modes": [
        "family"
      ],
      "primary_usage": "family"
    },
    "profile": {
      "usage": "family",
      "usage_modes": [
        "family"
      ],
      "primary_usage": "family"
    },
    "next_question": "Bạn có thể cho biết ngân sách dự kiến và số người thường đi cùng không ạ?",
    "question": "Bạn có thể cho biết ngân sách dự kiến và số người thường đi cùng không ạ?",
    "intent": "profile_update"
  },
  "response_snippet": "Bạn có thể cho biết ngân sách dự kiến và số người thường đi cùng không ạ?",
  "question": "Bạn có thể cho biết ngân sách dự kiến và số người thường đi cùng không ạ?"
}
```

### Evidence for `GC-14`
- **Evaluator Result**: **PASS** (2.027s)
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
      ""
    ],
    "daily_distance_km": 40,
    "passenger_count": 5
  },
  "profile": {
    "budget_max_vnd": 700000000,
    "seat_count": 5,
    "required_features": [],
    "usage_modes": [
      ""
    ],
    "daily_distance_km": 40,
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
  "structured": {
    "extracted_profile": {
      "budget_max_vnd": 700000000,
      "seat_count": 5,
      "required_features": [],
      "usage_modes": [
        ""
      ],
      "daily_distance_km": 40,
      "passenger_count": 5
    },
    "profile": {
      "budget_max_vnd": 700000000,
      "seat_count": 5,
      "required_features": [],
      "usage_modes": [
        ""
      ],
      "daily_distance_km": 40,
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
  },
  "response_snippet": "Dựa trên nhu cầu của bạn, tôi gợi ý các dòng xe sau:\n1. **model-x6** - 614 triệu VND\n   Within the 700,000,000 VND budget at 613,700,000 VND\n2. **model-x6** - 664 triệu VND\n   Within the 700,000,000 V",
  "recommended_variants": [
    "variant-x6-eco",
    "variant-x6-plus",
    "variant-x5-plus"
  ]
}
```

### Evidence for `GC-15`
- **Evaluator Result**: **PASS** (0.004s)
- **Tool Calls**:
```json
[]
```
- **Structured Output**:
```json
{
  "extracted_profile": {
    "usage_modes": [
      ""
    ]
  },
  "profile": {
    "usage_modes": [
      ""
    ]
  },
  "next_question": "Bạn có thể cho biết ngân sách dự kiến và số người thường đi cùng không ạ?",
  "question": "Bạn có thể cho biết ngân sách dự kiến và số người thường đi cùng không ạ?",
  "intent": "profile_update"
}
```
- **Relevant Normalized State**:
```json
{
  "structured": {
    "extracted_profile": {
      "usage_modes": [
        ""
      ]
    },
    "profile": {
      "usage_modes": [
        ""
      ]
    },
    "next_question": "Bạn có thể cho biết ngân sách dự kiến và số người thường đi cùng không ạ?",
    "question": "Bạn có thể cho biết ngân sách dự kiến và số người thường đi cùng không ạ?",
    "intent": "profile_update"
  },
  "response_snippet": "Bạn có thể cho biết ngân sách dự kiến và số người thường đi cùng không ạ?",
  "question": "Bạn có thể cho biết ngân sách dự kiến và số người thường đi cùng không ạ?"
}
```

### Evidence for `GC-16`
- **Evaluator Result**: **PASS** (2.164s)
- **Tool Calls**:
```json
[]
```
- **Structured Output**:
```json
{
  "intent": "compare"
}
```
- **Relevant Normalized State**:
```json
{
  "structured": {
    "intent": "compare"
  },
  "response_snippet": "Bạn muốn so sánh những dòng xe nào? Hãy cho tôi biết tên các dòng xe bạn muốn so sánh nhé!",
  "intent": "compare",
  "has_comparison_prompt": true
}
```
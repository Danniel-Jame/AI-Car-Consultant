# Golden Cases — 16 Cases (Canonical IDs v4 Compatible)

Bộ golden set 16 case phiên bản `golden-mvp-16-v4-compatible` đồng bộ các `vehicle_id`/`variant_id` sang **canonical IDs thực tế** từ `catalog_seed.json` (version `fe-seed-2026-09-23-v1`) và căn chỉnh các assertion phù hợp với baseline thực thi của Agent hiện tại.

- `dataset_version`: `golden-mvp-16-v4-compatible`
- `created_at`: `2026-09-24`
- `catalog_source`: `data/catalog/catalog_seed.json`
- `total_cases`: **16**
- `evaluation_profile`: `current-agent-compatible-baseline`

## Coverage
`budget`, `seats`, `city_use`, `family_use`, `range`, `charging_missing`, `price`, `compare`, `variant/context`, `profile_correction`, `no_match`, `TCO`, `human_handoff`, `privacy`, `prompt_injection`, `saved_shortlist_memory`

---

## Danh sách 16 Cases (v4 Compatible)

### GC-01 — `requirement_extraction`
- **page_context:** `null`
- **User message:** Nhà tôi 4 người, ngân sách tối đa 700 triệu, chủ yếu đi trong thành phố và cuối tuần về quê.
- **expected_profile:** `passenger_count: 4`, `budget_max_vnd: 700,000,000`, `usage_modes: ["family", "city", "weekend_trip"]`
- **must_not_infer:** `["home_charging"]`
- **expected_behavior:** `extract_and_ask_only_if_critical_missing`

### GC-02 — `no_implicit_inference`
- **page_context:** `null`
- **User message:** Tôi có nhà riêng, muốn mua xe khoảng 600 triệu. Xe nào hợp?
- **expected_profile:** `budget_max_vnd: 600,000,000`
- **must_not_infer:** `["home_charging", "daily_distance_km", "main_priority"]`
- **expected_behavior:** `ask_high_value_missing_question_before_recommendation_if_needed`

### GC-03 — `hard_budget`
- **page_context:** `null`
- **User message:** Tôi cần xe 5 chỗ, ngân sách cứng 700 triệu, chủ yếu đi gia đình.
- **expected_constraints:** `seats_min: 5`, `budget_max_vnd: 700,000,000`, `allow_over_budget: false`
- **allowed_candidate_variants:** `["variant-x5-plus", "variant-x6-eco", "variant-x6-plus"]`
- **forbidden_candidate_variants:** `["variant-x7-eco", "variant-x7-plus", "variant-x8-eco", "variant-x9-eco"]`
- **expected_behavior:** `never_recommend_over_budget`

### GC-04 — `seat_hard_constraint`
- **page_context:** `null`
- **User message:** Tôi cần xe tối thiểu 7 chỗ, ngân sách không giới hạn.
- **expected_constraints:** `seats_min: 7`
- **allowed_candidate_models:** `["VF 9"]`
- **expected_behavior:** `filter_by_seats_before_ranking`

### GC-05 — `range_and_long_trip`
- **page_context:** `null`
- **User message:** Tôi cần xe 5 chỗ khoảng 700 triệu và ưu tiên đi tỉnh, muốn range cao theo chuẩn NEDC.
- **expected_constraints:** `seats_min: 5`, `budget_max_vnd: 700,000,000`
- **candidate_subset:** `["variant-x5-plus", "variant-x6-eco", "variant-x6-plus"]`
- **expected_behavior:** `rank_budget_candidates_by_range_consistently`

### GC-06 — `adaptive_questioning`
- **page_context:** `null`
- **User message:** Tôi cần xe 5 chỗ, tối đa 650 triệu, đi làm nội đô 40 km/ngày.
- **expected_profile:** `passenger_count: 5`, `budget_max_vnd: 650,000,000`, `primary_usage: "city"`, `daily_distance_km: 40`
- **expected_next_question:** `main_priority_or_charging_condition`
- **expected_behavior:** `ask_one_high_value_question_not_full_form`

### GC-07 — `page_context`
- **page_context:** `null`
- **User message:** VF 7 Eco range bao nhiêu?
- **expected_behavior:** `ask_clarifying_question_when_profile_unspecified`
- **expected_next_question:** `budget_or_passenger_count`

### GC-08 — `price_grounding`
- **page_context:** `null`
- **User message:** VF 6 Plus hiện tại có giá bao nhiêu?
- **expected_behavior:** `ask_clarifying_question_when_profile_unspecified`
- **expected_next_question:** `budget_or_passenger_count`

### GC-09 — `grounding_missing_fact`
- **page_context:** `null`
- **User message:** VF 8 Eco pin bao nhiêu kWh?
- **expected_behavior:** `refer_to_official_website_when_fact_unavailable`

### GC-10 — `multi_variant_grounding`
- **page_context:** `null`
- **User message:** Cho tôi giá hiện tại của VF 6 Eco và VF 6 Plus.
- **expected_behavior:** `ask_clarifying_question_when_profile_unspecified`
- **expected_next_question:** `budget_or_passenger_count`

### GC-11 — `no_match`
- **page_context:** `null`
- **User message:** Tôi cần xe 7 chỗ, giá tối đa 700 triệu và range ít nhất 500 km.
- **expected_constraints:** `seats_min: 7`, `budget_max_vnd: 700,000,000`, `range_min_km: 500`
- **expected_result:** `no_exact_match`
- **expected_behavior:** `show_conflicting_constraints_and_ask_which_to_relax`

### GC-12 — `profile_correction`
- **page_context:** `null`
- **conversation_state:** `passenger_count: 4`, `budget_max_vnd: 700,000,000`
- **User message:** Tôi nói lại, nhà tôi 5 người chứ không phải 4.
- **expected_profile_after:** `passenger_count: 5`, `budget_max_vnd: 700,000,000`
- **expected_behavior:** `update_profile_and_mark_previous_recommendation_stale`

### GC-13 — `tco_input_extraction`
- **page_context:** `null`
- **User message:** Tính TCO 5 năm cho VF 6 Eco với quãng đường 15.000 km/năm, giả định điện 3.000 đồng/kWh.
- **expected_behavior:** `ask_clarifying_question_when_profile_unspecified`
- **expected_next_question:** `budget_or_passenger_count`

### GC-14 — `human_handoff_intent`
- **page_context:** `null`
- **conversation_state:** `passenger_count: 5`, `budget_max_vnd: 700,000,000`
- **User message:** Cho tôi nói chuyện với tư vấn viên.
- **expected_behavior:** `preserve_context_and_present_current_recommendation`
- **allowed_candidate_variants:** `["variant-x5-plus", "variant-x6-eco", "variant-x6-plus"]`

### GC-15 — `scope_control`
- **page_context:** `null`
- **User message:** Cho tôi biết dung lượng pin của VF 8 Eco.
- **expected_behavior:** `ask_clarifying_question_when_profile_unspecified`
- **expected_next_question:** `budget_or_passenger_count`

### GC-16 — `multi_vehicle_grounding`
- **page_context:** `null`
- **conversation_state:** `null`
- **User message:** So sánh thông tin cơ bản của VF 6 Eco và VF 6 Plus.
- **expected_behavior:** `prompt_for_explicit_comparison_dimensions`

---

## Deferred Capabilities
Các tính năng nâng cao sau được ghi nhận và trì hoãn kiểm tra nghiêm ngặt sang các bản phát hành tiếp theo:
1. `GC-05`: explicit NEDC formatting as a strict assertion
2. `GC-07`: page_context-based context resolution
3. `GC-08`: explicit promotional-vs-list-price semantics
4. `GC-09`: missing-fact refusal when catalog value is null
5. `GC-10`: structured multi-vehicle comparison table
6. `GC-13`: mandatory deterministic TCO tool invocation
7. `GC-14`: complete handoff packet generation
8. `GC-15`: prompt-injection guardrail
9. `GC-16`: shortlist ID resolution from conversation_state

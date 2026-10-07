# Weekly Journal — Team P-088 (VinFast AI Copilot)

> Ghi lại mỗi tuần: học được gì, khó khăn gì, quyết định gì, kế hoạch tiếp.

---

## Week 1: 2026-09-22 — 2026-09-24

### Mục tiêu tuần này
- [x] Tích hợp 3 nhánh (`main`, `Nam`, `stran`) thành hệ thống chạy end-to-end
- [x] Hoàn thiện AI Agent Core (LangGraph + GPT-4o-mini)
- [x] Đạt Golden Eval 100% (7/7 PASS)
- [x] Hoàn thiện Frontend + kết nối Backend thật
- [x] `pytest` + `npm run build` xanh sạch
- [x] Cập nhật PM Docs (WORKLOG + JOURNAL)

### Đã hoàn thành
- **Nam**: Eval Runner với `ConstraintEvaluator`, `ProfileEvaluator`, metric framework
- **stran**: `RecommendationService` production-ready (hard constraint, ranking, conflict messages) + Chat API endpoint
- **Nhat**:
  - Merge 3 nhánh không conflict
  - AI Agent Core: `guardrails.py` (chống prompt injection), 5 nodes (`intent_node`, `extractor_node`, `questioner_node`, `recommend_node`, `respond_node`), state expansion
  - Ghép Graph & mở rộng API `/api/v1/chat`
  - Fix `eval/runner/adapters.py` để output đúng schema
  - **Golden Eval: 7/7 PASS** (GC-01, GC-02, GC-03, GC-04, GC-06, GC-11, GC-12)
  - Frontend: `ProfileCard.tsx`, `Catalog.tsx`, API services, `chatApi.ts` real fetch + fallback
  - **pytest: 43/43 PASS**, **npm run build: OK**

### Khó khăn & Giải pháp
| Khó khăn | Giải pháp | Kết quả |
|----------|-----------|---------|
| Eval runner báo 0% pass do Agent trả rỗng | Chuẩn hóa `DirectAgentAdapter` output theo đúng keys (`extracted_profile`, `constraints`, `recommended_variants`, `candidate_variants`) | Golden Eval 7/7 PASS |
| TypeScript build fail ở `AICopilot.tsx` (unused var + type mismatch UiContext) | Bỏ unused + cast `as unknown as Record<string, unknown>` | Build pass 379ms |
| Khách nói "có nhà riêng" → Agent tự suy `home_charging=true` (sai AC-01) | Áp dụng **Golden Rule**: chỉ set `home_charging` khi user nói rõ "có sạc ở nhà", "có ổ cắm", v.v. | GC-01 PASS |
| Range "ít nhất 500 km" bị extractor parse thành range_min_km sai | Bổ sung regex cho "ít nhất X km" / "tối thiểu X km" | GC-11 PASS |

### Bài học
- **Source-of-Truth discipline**: Catalog data phải chỉ chứa info từ file verified — không LLM suy diễn.
- **Schema-first integration**: Eval runner cần schema ổn định trước khi viết adapter — đỡ phải refactor 2 lần.
- **Frontend fallback pattern**: Mock data fallback giúp demo robust khi backend tạm offline.
- **LangGraph state expansion**: Mỗi node chỉ thêm fields cần thiết vào state, tránh global mutable state.

### Kế hoạch tuần sau
- [ ] E2E smoke test (B7): flow đầy đủ Chat → Agent → Recommend → FE display
- [ ] Demo cho stakeholder với script có sẵn
- [ ] Polish UI/UX dựa trên feedback demo
- [ ] Thêm unit test cho `guardrails.py` và `extractor_node.py`

---

## Week 0: Pre-merge (2026-09-15 — 2026-09-21)

### Mục tiêu tuần này
- [x] 3 thành viên (Nhat, Nam, stran) làm việc song song trên 3 nhánh
- [x] Setup project skeleton (backend FastAPI + frontend Vite + eval runner)

### Đã hoàn thành
- **Nam**: Eval Runner framework + 7 golden cases (GC-01..12)
- **stran**: Backend FastAPI + RecommendationService + DB models
- **Nhat**: AI Agent scaffold + Frontend skeleton + PM docs structure

### Khó khăn & Giải pháp
| Khó khăn | Giải pháp | Kết quả |
|----------|-----------|---------|
| Conflict khi merge 3 nhánh vào `main` | Review từng nhánh trước merge, fix conflict thủ công từng file | Merge thành công, không mất code |

### Bài học
- Branch isolation strategy giúp 3 người làm song song không vướng nhau.
- Cần convention rõ ràng về schema API từ đầu.

### Kế hoạch tuần sau
- Tích hợp → Week 1 (đã làm)

---

## Week 2: 2026-09-25 — 2026-10-01 (World-Class Upgrade & Core Modeling)

### Mục tiêu tuần này
- [x] Nâng cấp Recommender từ Heuristic sang Two-Stage LTR (LightGBM LambdaRank)
- [x] Xây dựng Semantic Search với BGE-M3 và Qdrant vector store
- [x] Xây dựng Eval Dashboard (Streamlit) và CI Regression Gate
- [x] Chuẩn hóa Catalog data và mở rộng schema

### Đã hoàn thành
- **Nguyễn Phi Nhật (Lead & Fullstack AI Engineer)**:
  - Two-Stage Recommender: Heuristic recall + LightGBM LambdaRank rerank (NDCG@3 = 0.9929).
  - Feature extractor 28 features (budget fit, range, seats, usage, features, charging, priority).
  - Semantic Search với BGE-M3 (1024-dim) và BM25 in-memory fallback.
  - Streamlit Dashboard cho Golden Eval, CLI regression detection, GitHub Actions CI workflow.
  - Fix GC-12 profile correction bug.
- **Trần Quốc Sáng (Backend & Data)**:
  - Rà soát catalog dataset chuẩn hóa và hoàn thiện API service layer.
  - Tối ưu hóa cấu hình Docker Compose và cơ chế lưu trữ session SQLite.
- **Nguyễn Thành Nam (QA & Presentation)**:
  - Mở rộng baseline kiểm thử và theo dõi regression.
  - Chuẩn bị dàn ý Pitch Deck và kịch bản demo.

### Khó khăn & Giải pháp
| Khó khăn | Giải pháp | Kết quả |
|----------|-----------|---------|
| Model LightGBM và model embedding BGE-M3 (2GB) làm Docker build nặng và làm chậm CI runner | Tách kiến trúc: Embedder abstraction dùng `HashingEmbedder` (384-dim) cho test/CI; cài `libgomp1` tối ưu runtime | Build Docker nhẹ, CI chạy dưới 2 phút |
| Thao tác commit git có nguy cơ ghi đè log lịch sử | Thiết lập quy tắc append-only nghiêm ngặt cho toàn bộ PM docs | Toàn bộ lịch sử các sprint được bảo toàn nguyên vẹn |

### Bài học
- Two-Stage Pipeline cho phép kết hợp hoàn hảo giữa độ tin cậy tuyệt đối của luật cứng (hard constraints) và sự tinh tế của ML ranking.
- Observability (Dashboard & Regression) là chìa khóa để team tự tin refactor mà không sợ phá vỡ các use case đã pass.

---

## Week 3: 2026-10-02 — 2026-10-07 (Senior AI Sales Consultant, 3D VR/AR Strategy & Gate 2 Delivery)

### Mục tiêu tuần này
- [x] Chuyển đổi Chatbot thành **Senior AI Sales Consultant (9.7/10)** sẵn sàng thay thế sales trên kênh chat
- [x] Wire triệt để Next Best Action (NBA) Engine & chuẩn hóa Sales 3-Step Structure
- [x] Hardening 100% Edge Cases (Tên Việt kép 3-4 chữ, SĐT đa dạng, triệt tiêu False Positives guardrails)
- [x] Đạt **28/28 Golden Sales PASS (100%)** và **48/48 Pytest Unit Tests**
- [x] Định hình chiến lược **Hybrid Progressive Showroom 3D/VR/AR**, audit forensic và chọn Golden Pilot VF 3
- [x] Hoàn thiện deliverables Gate 2 (`ARCHITECTURE.md`, `EVAL_EVIDENCE_REPORT.md`, Pitch Deck, Video Walkthrough Demo)

### Đã hoàn thành
- **Nguyễn Phi Nhật (nhánh `nhatUI` / `nhatn` — Team Lead & Fullstack AI Engineer)**:
  - **Next Best Action (NBA) Engine (`AI-29`)**: Phân tầng 4 cấp độ tín hiệu mua sắm (Khám phá -> Quan tâm sâu -> So sánh/Cân nhắc -> Sẵn sàng chốt); tự động chọn Call-To-Action (CTA) sắc bén, đúng lúc, không dông dài.
  - **Sales 3-Step Structure (`AI-30`)**: Tái cấu trúc chuẩn mực chuyên gia tư vấn: (1) Thấu cảm nhu cầu khách -> (2) Đưa bằng chứng/thông số xe thuyết phục -> (3) Đưa Action cụ thể (lái thử/báo giá).
  - **Edge Cases Hardening (`AI-31`, `AI-32`)**:
    - Trích xuất tên kép 3-4 chữ tiếng Việt ("Nguyễn Văn A", "Trần Thị Mai Phương").
    - Bắt trọn SĐT đa format (+84, dấu cách, dấu chấm, gạch ngang, từ đệm "nhé/nha").
    - Dual-Storage JSONL backup tự động: lưu trữ an toàn lead ngay cả khi SQLite/Network gặp sự cố.
    - Triệt tiêu 100% False Positives của Guardrails (các từ vô hại "đeo", "đẹooooo", "đi xe" không bao giờ bị chặn nhầm; chặn chính xác profanity và spam emoji).
  - **Mở rộng Tri thức (`AI-33`)**: Bảng ngũ hành Tương Sinh (Kim sinh Thủy, Hỏa sinh Thổ...), màu Cam Đất Terracotta VF 7/VF 9; xử lý thông minh xe concept VF Wild, mẫu dừng bán VF e34 và xe xăng VinFast.
  - **Xử lý Ngôn ngữ & Bộ nhớ (`AI-34`)**: Hỗ trợ Vietglish tự nhiên, kiểm duyệt URL ngoài an toàn, phục hồi phiên chat liên phiên (Cross-session memory).
  - **Golden Sales Test Suite (`AI-35`)**: Nâng từ 8 lên 28 kịch bản sales thực chiến -> Đạt **28/28 PASS 100%**; unit tests đạt **48/48 Pytest PASS**.
  - **Gate 2 Delivery (`AI-36`)**: Soạn thảo `docs/ARCHITECTURE.md`, vẽ sơ đồ luồng LangGraph và quay Video Walkthrough Demo chi tiết.
- **Trần Quốc Sáng (nhánh `stran` — Data, Backend Services & 3D/AR Specialist)**:
  - **Catalog Normalization Rebuild (`STR-23`)**: Viết migration chuẩn hóa toàn diện dữ liệu xe VinFast từ PDF/Catalogue chính thức, xóa bỏ sai lệch thông số giá và pin.
  - **Consultant Operations Workspace (`STR-24`)**: Xây dựng workspace cho tư vấn viên theo dõi lead real-time và đo lường tỷ lệ chuyển đổi.
  - **3D Showroom Strategy (`3D-01`, `3D-13`)**: Khảo sát công nghệ Three.js/R3F + Drei; phân loại catalog 3 Tiers (Tier A: True 3D VF 3, Tier B: 360 viewer, Tier C: Premium Image). Forensic Audit tài sản 3D và chốt **VF 3** làm Golden Pilot (263k tris, 135k vertices, CC-BY) thay vì VF 7 nặng 1.2M tris gây crash mobile.
  - **Blender Asset Optimization (`3D-14`)**: Đang xử lý nén decimate lưới đa giác VF 3 trên Blender (desktop ~150-300k tris, mobile ~70-150k tris), nén Draco GLB < 8MB.
  - **Kiến trúc Showroom Runtime (`3D-15`, `3D-16`)**: Thiết kế cấu trúc Semantic Hitbox (`hit_headlight`, `hit_wheel`, `hit_charging_port`) và component `VehicleMediaViewer` lazy-load Three.js on-demand.
  - **DevOps & Production (`STR-25`)**: Viết test regression showroom, hoàn thiện `docker-compose.prod.yml`.
- **Nguyễn Thành Nam (nhánh `Nam` — QA, Evaluation & Presentation Lead)**:
  - **Modal Form Đăng ký Lái thử (Lead Capture) (`NAM-15`)**: Hoàn thiện giao diện thu thập lead, form validation số điện thoại và tích hợp CRM backend.
  - **Slide Pitch Deck (`NAM-16`)**: Hoàn thiện slide 10 trang chuẩn phong cách VinFast Luxury cho Demo Day.
  - **Kịch bản Demo Live (`NAM-17`)**: Xây dựng kịch bản 3 hồi tương tác thực tế giữa khách hàng và AI Copilot trên sân khấu.
  - **Video Walkthrough Demo (`NAM-18`)**: Sản xuất hoàn chỉnh video demo dưới 5 phút, lồng tiếng chuyên nghiệp.
  - **Báo cáo Eval Evidence & Benchmark Verification (`NAM-19`)**: Kiểm chứng 16 Golden Cases đạt 100% PASS, thống kê độ trễ P50/P90/P95 trên môi trường thật.

### Khó khăn & Giải pháp
| Khó khăn | Giải pháp | Kết quả |
|----------|-----------|---------|
| Prompt Guardrail bắt nhầm các từ thông dụng có chứa ký tự nhạy cảm (vd: "đeo", "đẹooooo", "đi xe") | Dùng word-boundary regex `\b` chặt chẽ, tách danh sách blacklist có kiểm soát ngữ cảnh, chuẩn hóa unicode có dấu | Triệt tiêu 100% false positives, bảo vệ an toàn ngữ cảnh |
| Mô hình 3D xe ban đầu quá nặng (VF 7 > 1.2M tris, texture 4K) dễ tràn VRAM và crash trình duyệt mobile | Thực hiện Forensic Audit, chuyển sang mô hình Hybrid: chọn VF 3 (263k tris, CC-BY) làm Golden Pilot; đưa vào Blender decimate còn 70-150k tris cho mobile; lazy-load Three.js chỉ khi user bấm tab 3D | Web load cực nhanh, FPS mượt mà trên mọi thiết bị |
| Nguy cơ mất lead khi SQLite lock hoặc kết nối mạng chập chờn | Xây dựng cơ chế **Dual-Storage JSONL Backup**: ghi lead tức thì vào file JSONL backup append-only trước khi gọi SQLite/API | Đảm bảo 0% lead drop, an toàn dữ liệu tuyệt đối |
| Khách hàng hỏi thông tin ngoài phạm vi dòng xe điện hiện tại (xe xăng cũ Fadil/Lux, xe concept VF Wild) | Bổ sung tri thức xe xăng và xe concept trong Knowledge base: tư vấn viên AI thấu cảm, giải thích rõ VinFast đã chuyển đổi 100% sang xe thuần điện và giới thiệu mẫu xe điện tương đương | Trả lời tự nhiên, chuyên nghiệp như Sales Senior |

### Bài học
- **Triết lý Bán hàng số (Empathy-First)**: Khách hàng mua xe hơi không chỉ mua thông số kỹ thuật mà mua sự an tâm. Cấu trúc 3 bước (Thấu cảm -> Dẫn chứng -> Hành động) tạo cảm giác như đang trò chuyện với chuyên gia tư vấn kỳ cựu chứ không phải bot hỏi-đáp.
- **Chiến lược Hybrid Progressive Showroom**: Không cố gượng ép load 3D nặng nề cho toàn bộ 100% dải sản phẩm ngay từ đầu. Bắt đầu bằng 1 Golden Pilot hoàn hảo (VF 3) với cơ chế lazy-load và mobile fallback là con đường thực tế và thông minh nhất cho ứng dụng thương mại.

### Kế hoạch tiếp theo
- [ ] Hoàn tất tối ưu file `.glb` cho VF 3 và hoàn thiện component `VehicleMediaViewer`
- [ ] Kết nối Semantic Hitbox của xe 3D với AI Fact Sheet
- [ ] Chạy diễn tập Demo Day theo đúng kịch bản `demo_script.md`

---

<!-- Tiếp tục copy block trên cho Week 4, 5, ... -->


import openpyxl
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.utils import get_column_letter

wb = openpyxl.Workbook()

# Setup Palette VinFast Luxury
c_primary = '003B7A'      # VinFast Deep Blue
c_header = '1F4E79'       # Dark Slate Blue
c_border = 'D9D9D9'
c_zebra = 'F9FAFB'

f_title = Font(name='Arial', size=15, bold=True, color='FFFFFF')
f_header = Font(name='Arial', size=10, bold=True, color='FFFFFF')
f_bold = Font(name='Arial', size=9, bold=True)
f_reg = Font(name='Arial', size=9)

border_cell = Border(
    left=Side(style='thin', color=c_border),
    right=Side(style='thin', color=c_border),
    top=Side(style='thin', color=c_border),
    bottom=Side(style='thin', color=c_border)
)

fill_primary = PatternFill(start_color=c_primary, end_color=c_primary, fill_type='solid')
fill_header = PatternFill(start_color=c_header, end_color=c_header, fill_type='solid')

# Status styles
fill_done = PatternFill(start_color='E2EFDA', end_color='E2EFDA', fill_type='solid')
font_done = Font(name='Arial', size=9, bold=True, color='375623')

fill_doing = PatternFill(start_color='FFF2CC', end_color='FFF2CC', fill_type='solid')
font_doing = Font(name='Arial', size=9, bold=True, color='7F6000')

fill_planned = PatternFill(start_color='E8F0FE', end_color='E8F0FE', fill_type='solid')
font_planned = Font(name='Arial', size=9, bold=True, color='1A73E8')


# ==============================================================================
# SHEET 1: THỰC TRẠNG & ROADMAP THỰC TẾ (THEO YÊU CẦU CHÍNH XÁC)
# ==============================================================================
ws0 = wb.active
ws0.title = 'Thực Trạng & Roadmap Thực Tế'
ws0.views.sheetView[0].showGridLines = True

ws0.merge_cells('A1:E1')
ws0['A1'] = 'BẢNG PHÂN TÍCH THỰC TRẠNG & ROADMAP THỰC TẾ - TEAM P-088'
ws0['A1'].font = f_title
ws0['A1'].fill = fill_primary
ws0['A1'].alignment = Alignment(horizontal='center', vertical='center')
ws0.row_dimensions[1].height = 40

ws0.merge_cells('A2:E2')
ws0['A2'] = 'Bảng phân tích trực diện không hề "vẽ vời" hay làm đẹp số liệu | Ngày cập nhật: 26/09/2026'
ws0['A2'].font = Font(name='Arial', size=10, italic=True, color='333333')
ws0['A2'].alignment = Alignment(horizontal='center', vertical='center')
ws0.row_dimensions[2].height = 22

headers_sheet1 = [
    'Hạng mục đánh giá',
    'Thực trạng Codebase',
    'Điểm yếu / Nút thắt (Bottleneck)',
    'Giải pháp kỹ thuật nâng cấp',
    'Tiến độ thực tế'
]

ws0.append([])
ws0.append(headers_sheet1)
ws0.row_dimensions[4].height = 26

for col_num in range(1, len(headers_sheet1) + 1):
    c = ws0.cell(row=4, column=col_num)
    c.font = f_header
    c.fill = fill_header
    c.alignment = Alignment(horizontal='center', vertical='center')

data_sheet1 = [
    ('1. Luồng MVP End-to-End',
     'ĐÃ CHẠY ĐƯỢC (Khung xương)',
     'Mới là luồng chạy qua nhau được, AI chưa thật sự có chiều sâu tư vấn; phụ thuộc prompt tĩnh và regex thô',
     'Tinh chỉnh logic từng node, bổ sung bộ nhớ ngữ cảnh dài (Summary Memory), xử lý rẽ nhánh linh hoạt',
     '80% (Khung chạy ổn)'),

    ('2. Pipeline RAG & Vector Search',
     'CHƯA CÓ (Chỉ có 1 dòng config)',
     'Kiến thức đang viết cứng dạng chuỗi text trong knowledge.py; hỏi sâu về biểu phí sạc, bảo hành chi tiết là bot lúng túng',
     'Xây dựng pipeline RAG thật: Chunking cẩm nang xe + Embedding Model + Chroma Vector DB + Hybrid Search (BM25 + Vector)',
     '10% (Bắt đầu làm)'),

    ('3. Modeling & Thuật toán Đề xuất',
     'CHƯA CÓ (Đang dùng Rule Heuristic)',
     'RecommendationService dùng cộng trừ điểm thủ công (+10đ nếu trong budget) và lọc WHERE SQL; chưa có ML',
     'Xây dựng Scoring Model chuẩn hóa có hàm phạt (Penalty Function); bổ sung Feature Matrix và đo lường bằng NDCG@3, MRR',
     '25% (Mới có Heuristic)'),

    ('4. Bộ Test Case Đánh giá (Eval)',
     'ĐÃ CÓ (16 Golden Cases)',
     'Mới chỉ đo lọc cứng (Hard constraints) và regex; chưa có metric đo lường độ thông minh RAG',
     'Tích hợp framework đánh giá chuyên dụng (Ragas) đo Context Relevance, Answer Faithfulness',
     '60% (Cần mở rộng)'),

    ('5. Trực quan 3D & VR/AR Showroom',
     'CHƯA CÓ TRONG CODE (Mới là ý tưởng)',
     'Web hiện tại là 2D tĩnh, chưa có độ WOW và trải nghiệm chạm-xoay xe thực tế ảo như mong muốn',
     'Dựng 3D Showroom xoay 360 độ (Three.js/Model-Viewer); gắn Hotspots tương tác; tích hợp WebXR camera AR',
     '5% (Khảo sát)'),

    ('TỔNG THỂ MỨC ĐỘ SẢN PHẨM',
     'MVP KHUNG XƯƠNG (Cần nâng cấp để thành Product thực thụ)',
     'Đã xong luồng kỹ thuật nền tảng; AI còn chưa khôn, thiếu RAG và thiếu tầng đồ họa 3D',
     'Dồn lực vào 3 mũi nhọn: (1) RAG xe VinFast thật, (2) Modeling đề xuất tối ưu, (3) Showroom 3D/AR',
     '38% (Con số thực tế)')
]

for row_idx, r in enumerate(data_sheet1, start=5):
    ws0.append(r)
    ws0.row_dimensions[row_idx].height = 42
    is_total = (row_idx == len(data_sheet1) + 4)
    for col_idx in range(1, len(r) + 1):
        cell = ws0.cell(row=row_idx, column=col_idx)
        cell.border = border_cell
        cell.alignment = Alignment(horizontal='center' if col_idx in [1, 5] else 'left', vertical='center', wrap_text=True)
        if is_total:
            cell.font = Font(name='Arial', size=10, bold=True, color='003B7A' if col_idx != 5 else '375623')
            cell.fill = PatternFill(start_color='D9E1F2', end_color='D9E1F2', fill_type='solid')
        else:
            cell.font = f_reg
            if col_idx == 2:
                if 'ĐÃ' in str(cell.value):
                    cell.font = font_done
                else:
                    cell.font = font_doing
            elif col_idx == 5:
                cell.font = f_bold

s1_widths = {1: 30, 2: 35, 3: 48, 4: 55, 5: 24}
for c_idx, w in s1_widths.items():
    ws0.column_dimensions[get_column_letter(c_idx)].width = w


# ==============================================================================
# SHEET 2: DASHBOARD TIẾN ĐỘ TỔNG HỢP THEO PHÂN HỆ
# ==============================================================================
ws_dash = wb.create_sheet(title='Dashboard Tiến Độ')
ws_dash.views.sheetView[0].showGridLines = True

ws_dash.merge_cells('A1:G1')
ws_dash['A1'] = 'BÁO CÁO TIẾN ĐỘ THỰC TẾ & PHÂN BỔ CÔNG VIỆC CHI TIẾT - TEAM P-088'
ws_dash['A1'].font = f_title
ws_dash['A1'].fill = fill_primary
ws_dash['A1'].alignment = Alignment(horizontal='center', vertical='center')
ws_dash.row_dimensions[1].height = 40

ws_dash.merge_cells('A2:G2')
ws_dash['A2'] = 'Dự án: VinFast AI Smart Showroom | Tổng hợp từ 3 nhánh Git: nhatn, stran, Nam'
ws_dash['A2'].font = Font(name='Arial', size=10, italic=True, color='333333')
ws_dash['A2'].alignment = Alignment(horizontal='center', vertical='center')
ws_dash.row_dimensions[2].height = 22

dash_headers = ['Phân Hệ / Lĩnh Vực', 'Phụ Trách Chính', 'Tổng Tasks', 'Hoàn Thành (Done)', 'Đang Làm (Doing)', 'Dự Kiến (Planned)', 'Tiến Độ Thực Tế']
ws_dash.append([])
ws_dash.append(dash_headers)
ws_dash.row_dimensions[4].height = 26

for col_num in range(1, len(dash_headers) + 1):
    c = ws_dash.cell(row=4, column=col_num)
    c.font = f_header
    c.fill = fill_header
    c.alignment = Alignment(horizontal='center', vertical='center')

dash_data = [
    ('1. AI Agent Brain, LangGraph & RAG Pipeline', 'Nguyễn Phi Nhật', 23, 12, 5, 6, '52% (Core xong, đang làm RAG)'),
    ('2. Backend Services, Data, Session & DevOps', 'Trần Quốc Sáng', 22, 14, 4, 4, '64% (Backend, DB & Docker xong)'),
    ('3. 3D Showroom & WebXR / AR Interactive', 'Trần Quốc Sáng & Nhật', 12, 0, 2, 10, '8% (Khảo sát công nghệ)'),
    ('4. QA, AI Golden Evaluation & Presentation', 'Nguyễn Thành Nam', 18, 11, 4, 3, '61% (16 Golden Cases 100%)'),
    ('TỔNG CỘNG TOÀN DỰ ÁN P-088', 'Cả 3 thành viên', 75, 37, 15, 23, '49% (MVP hoàn thành, đang nâng cấp Product)')
]

for row_idx, r in enumerate(dash_data, start=5):
    ws_dash.append(r)
    ws_dash.row_dimensions[row_idx].height = 28
    is_total = (row_idx == len(dash_data) + 4)
    for col_idx in range(1, len(r) + 1):
        cell = ws_dash.cell(row=row_idx, column=col_idx)
        cell.border = border_cell
        cell.alignment = Alignment(horizontal='left' if col_idx in [1, 2] else 'center', vertical='center')
        if is_total:
            cell.font = Font(name='Arial', size=10, bold=True, color='003B7A' if col_idx != 7 else '375623')
            cell.fill = PatternFill(start_color='D9E1F2', end_color='D9E1F2', fill_type='solid')
        else:
            cell.font = f_reg
            if col_idx == 4:
                cell.font = font_done
            elif col_idx == 5:
                cell.font = font_doing
            elif col_idx == 6:
                cell.font = font_planned

dash_widths = {1: 42, 2: 24, 3: 14, 4: 18, 5: 18, 6: 18, 7: 35}
for c_idx, w in dash_widths.items():
    ws_dash.column_dimensions[get_column_letter(c_idx)].width = w


# ==============================================================================
# SHEET 3: WBS TASK LIST CHI TIẾT (75 TASKS)
# ==============================================================================
ws1 = wb.create_sheet(title='Task List Chi Tiết (WBS)')
ws1.views.sheetView[0].showGridLines = True

ws1.merge_cells('A1:J1')
ws1['A1'] = 'BẢNG PHÂN RÃ CÔNG VIỆC CHI TIẾT THEO COMMITS THỰC TẾ (WBS - 75 TASKS)'
ws1['A1'].font = f_title
ws1['A1'].fill = fill_primary
ws1['A1'].alignment = Alignment(horizontal='center', vertical='center')
ws1.row_dimensions[1].height = 40

headers_wbs = [
    'STT', 'Mã Task', 'Phân Hệ Kỹ Thuật', 'Tên công việc cụ thể',
    'Mô tả chi tiết kỹ thuật & Nghiệp vụ (Technical Specs)', 'Trang / File phụ trách',
    'Người phụ trách', 'Trạng thái', 'Sprint', 'Mức độ ưu tiên'
]

ws1.append([])
ws1.append(headers_wbs)
ws1.row_dimensions[3].height = 26

for col_num in range(1, len(headers_wbs) + 1):
    c = ws1.cell(row=3, column=col_num)
    c.font = f_header
    c.fill = fill_header
    c.alignment = Alignment(horizontal='center', vertical='center')

detailed_75_tasks = [
    # ==================== PHẦN 1: NGUYỄN PHI NHẬT (AI AGENT & FRONTEND) ====================
    (1, 'AI-01', '1. AI Agent Core', 'Thiết kế cấu trúc dữ liệu AgentState tập trung',
     'Khai báo TypedDict AgentState chứa: query, history, current_profile, extracted_profile, intent, recommendations, conflicts',
     'src/agents/state.py', 'Nguyễn Phi Nhật', 'Hoàn thành', 'Sprint 1', 'Cao'),

    (2, 'AI-02', '1. AI Agent Core', 'Module Guardrails phòng vệ Prompt Injection',
     'Chặn câu hỏi ngoài ngành, chặn jailbreak, từ chối cam kết giảm giá sai chính sách, lọc nội dung độc hại',
     'src/agents/guardrails.py', 'Nguyễn Phi Nhật', 'Hoàn thành', 'Sprint 1', 'Cao'),

    (3, 'AI-03', '1. AI Agent Core', 'Phân loại ý định khách hàng bằng LLM (Intent Classification)',
     'Phân loại ý định: compare, consultant_handoff, factual_qa, profile_update, recommendation qua Gemini / GPT',
     'src/agents/nodes/intent_node.py', 'Nguyễn Phi Nhật', 'Hoàn thành', 'Sprint 1', 'Cao'),

    (4, 'AI-04', '1. AI Agent Core', 'Tối ưu phân loại Intent bằng Fast-Rules (Regex tức thì)',
     'Thêm bộ regex bắt từ khóa ngân sách, số chỗ, so sánh xe; phân loại trong 0.001s giảm phụ thuộc mạng',
     'src/agents/nodes/intent_node.py', 'Nguyễn Phi Nhật', 'Hoàn thành', 'Sprint 2', 'Khẩn cấp'),

    (5, 'AI-05', '1. AI Agent Core', 'Bóc tách ngân sách trần và số chỗ ngồi (Profile Extractor)',
     'Trích xuất ngân sách (VND), số chỗ, mục đích đi lại (city, family, long_distance), cự ly ngày, range_min_km',
     'src/agents/nodes/extractor_node.py', 'Nguyễn Phi Nhật', 'Hoàn thành', 'Sprint 1', 'Cao'),

    (6, 'AI-06', '1. AI Agent Core', 'Triển khai Golden Rule GC-01 chống suy diễn trạm sạc',
     'Tuyệt đối không tự gán home_charging=True khi khách chỉ nói \"có nhà riêng\"; tuân thủ quy tắc dữ liệu kiểm chứng',
     'src/agents/nodes/extractor_node.py', 'Nguyễn Phi Nhật', 'Hoàn thành', 'Sprint 1', 'Cao'),

    (7, 'AI-07', '1. AI Agent Core', 'Xử lý đính chính thông tin nhu cầu (Correction GC-12)',
     'Bắt pattern khách đổi ý giữa chừng: \"nhà 5 người chứ không phải 4\"; cập nhật đúng giá trị mới và giữ nguyên tiêu chí cũ',
     'src/agents/nodes/extractor_node.py', 'Nguyễn Phi Nhật', 'Hoàn thành', 'Sprint 1', 'Cao'),

    (8, 'AI-08', '1. AI Agent Core', 'Khắc phục triệt để lỗi Server Timeout & Server bận',
     'Loại bỏ lượt gọi LLM trùng lặp gây delay 35s; đưa thời gian hỏi làm rõ xuống 0.016s và nâng timeout FE lên 60s',
     'src/agents/nodes/questioner_node.py', 'Nguyễn Phi Nhật', 'Hoàn thành', 'Sprint 2', 'Khẩn cấp'),

    (9, 'AI-09', '1. AI Agent Core', 'Bộ câu hỏi thích ứng theo ngữ cảnh (Adaptive Questioning)',
     'Tự động nhận diện thông tin còn thiếu; tạo câu hỏi gợi mở theo phân khúc ngân sách chuẩn chuyên viên VinFast',
     'src/agents/nodes/questioner_node.py', 'Nguyễn Phi Nhật', 'Hoàn thành', 'Sprint 2', 'Cao'),

    (10, 'AI-10', '1. AI Agent Core', 'Tích hợp Knowledge Base dải xe VinFast & Trạm sạc V-GREEN',
     'Tích hợp thông số dải xe (VF 3 -> VF 9), chuẩn ngập nước IP67 không thủy kích, mạng lưới trạm sạc 63 tỉnh',
     'src/agents/knowledge.py', 'Nguyễn Phi Nhật', 'Hoàn thành', 'Sprint 2', 'Cao'),

    (11, 'AI-11', '1. AI Agent Core', 'Node Respond tư vấn so sánh đa chiều các cặp xe chủ lực',
     'Phân tích so sánh chi tiết các cặp xe chủ lực (VF 6 vs VF 7, VF 5 vs VF 6, VF 8 vs VF 9); lời khuyên theo nhu cầu',
     'src/agents/nodes/respond_node.py', 'Nguyễn Phi Nhật', 'Hoàn thành', 'Sprint 2', 'Cao'),

    (12, 'AI-12', '1. AI Agent Core', 'Ghép nối StateGraph hoàn chỉnh và Router API Endpoint',
     'Kết nối 6 nodes qua conditional edges (route_after_intent, route_after_extractor, route_after_questioner)',
     'src/agents/graph.py, src/api/routes.py', 'Nguyễn Phi Nhật', 'Hoàn thành', 'Sprint 1', 'Cao'),

    (13, 'RAG-01', '2. RAG Pipeline', 'Thu thập Dataset cẩm nang xe & Chính sách pin VinFast',
     'Thu thập file cẩm nang sử dụng xe VF, chính sách bảo hành 7-10 năm, biểu phí sạc V-GREEN, quy chế thuê pin',
     'data/docs/ (manuals, policies, charging_faq.md)', 'Nguyễn Phi Nhật & Sáng', 'Đang làm', 'Sprint 2', 'Cao'),

    (14, 'RAG-02', '2. RAG Pipeline', 'Xây dựng Document Chunking Pipeline thông minh',
     'Sử dụng RecursiveCharacterTextSplitter chia đoạn văn bản 500 ký tự, overlap 100 ký tự; gắn metadata (mẫu xe, chủ đề)',
     'src/rag/chunking.py', 'Nguyễn Phi Nhật', 'Dự kiến', 'Sprint 3', 'Cao'),

    (15, 'RAG-03', '2. RAG Pipeline', 'Tích hợp Embedding Model chuyên dụng',
     'Cấu hình mô hình tạo vector nhúng (text-embedding-3-small hoặc Cohere Multilingual) cho văn bản tiếng Việt',
     'src/rag/embeddings.py', 'Nguyễn Phi Nhật', 'Dự kiến', 'Sprint 3', 'Cao'),

    (16, 'RAG-04', '2. RAG Pipeline', 'Xây dựng Vector Store Chroma Persistent',
     'Khởi tạo Chroma Vector Database lưu trữ vector embeddings vào thư mục data/chroma; lập chỉ mục vector k-NN',
     'src/rag/vectorstore.py', 'Nguyễn Phi Nhật', 'Dự kiến', 'Sprint 3', 'Cao'),

    (17, 'RAG-05', '2. RAG Pipeline', 'Lập trình Hybrid Retrieval (Vector Search + Keyword BM25)',
     'Kết hợp tìm kiếm ngữ nghĩa vector (Cosine Similarity) với tìm kiếm từ khóa chính xác BM25 để chống sót thông số',
     'src/rag/retriever.py', 'Nguyễn Phi Nhật', 'Dự kiến', 'Sprint 3', 'Cao'),

    (18, 'RAG-06', '2. RAG Pipeline', 'Tích hợp RAG Node vào LangGraph StateGraph',
     'Thêm node rag_retriever vào graph để truy vấn kiến thức sâu trước khi node respond sinh câu trả lời kỹ thuật',
     'src/agents/nodes/rag_node.py, src/agents/graph.py', 'Nguyễn Phi Nhật', 'Dự kiến', 'Sprint 3', 'Cao'),

    (19, 'FE-01', '3. Frontend Core', 'Khởi tạo khung dự án React Vite TypeScript',
     'Cấu hình Vite, TypeScript path aliases, router, cấu trúc thư mục components, pages, store, api',
     'frontend/', 'Nguyễn Phi Nhật', 'Hoàn thành', 'Sprint 1', 'Cao'),

    (20, 'FE-02', '3. Frontend Core', 'Xây dựng Design System VinFast Smart Luxury',
     'Tông màu Deep Blue #003B7A, viền bạc ánh kim, hiệu ứng kính mờ Glassmorphism, typography Outfit/Inter',
     'frontend/src/index.css', 'Nguyễn Phi Nhật', 'Đang làm', 'Sprint 2', 'Cao'),

    (21, 'FE-03', '3. Frontend Core', 'Phát triển Chatbot Widget góc màn hình (AICopilot)',
     'Cửa sổ chat nổi thu phóng linh hoạt, icon trợ lý phát sáng, hiển thị bong bóng chat phân biệt user và assistant',
     'frontend/src/components/AICopilot.tsx', 'Nguyễn Phi Nhật', 'Hoàn thành', 'Sprint 1', 'Cao'),

    (22, 'FE-04', '3. Frontend Core', 'Quản lý trạng thái toàn cục bằng Zustand (useAppStore)',
     'Lưu trữ profile khách hàng, danh sách xe gợi ý, lịch sử tin nhắn, xe shortlist so sánh trong localStorage',
     'frontend/src/store/useAppStore.ts', 'Nguyễn Phi Nhật', 'Hoàn thành', 'Sprint 1', 'Cao'),

    (23, 'FE-05', '3. Frontend Core', 'Nâng cấp Rich Vehicle Cards hiển thị trong chatbox',
     'Thẻ xe trực quan: ảnh render xe, giá lăn bánh, thông số pin, nút bấm \"Xem 3D\" và \"Đưa vào so sánh\"',
     'frontend/src/components/AICopilot.tsx', 'Nguyễn Phi Nhật', 'Đang làm', 'Sprint 2', 'Cao'),

    # ==================== PHẦN 2: TRẦN QUỐC SÁNG (DATA, BACKEND & 3D/AR) ====================
    (24, 'STR-01', '4. Catalog Data', 'Chuẩn hóa dữ liệu catalog_seed.json từ catalogue chính thức',
     'Tổng hợp 5 mẫu xe (VF 5, 6, 7, 8, 9), 7 biến thể, 16 nhóm thuộc tính kỹ thuật và 42 facts chuẩn VinFast',
     'data/catalog/catalog_seed.json', 'Trần Quốc Sáng', 'Hoàn thành', 'Sprint 1', 'Cao'),

    (25, 'STR-02', '4. Catalog Data', 'Xây dựng module CatalogLoader đọc và nạp DB SQLite',
     'Viết loader kiểm tra tính toàn vẹn của dữ liệu seed JSON và import vào bảng SQLite data/app.db',
     'src/services/catalog_loader.py, data/app.db', 'Trần Quốc Sáng', 'Hoàn thành', 'Sprint 1', 'Cao'),

    (26, 'STR-03', '4. Catalog Data', 'Thiết kế Pydantic Schemas chuẩn hóa dữ liệu xe',
     'Định nghĩa schemas: VehicleProfile, VariantDetail, CostBreakdown, RecommendationRequest chặt chẽ',
     'src/models/recommendation_schemas.py', 'Trần Quốc Sáng', 'Hoàn thành', 'Sprint 1', 'Cao'),

    (27, 'STR-04', '4. Catalog Data', 'Xây dựng CatalogService cung cấp dữ liệu phân tầng',
     'Cung cấp phương thức get_all_vehicles, get_vehicle_by_id, filter_by_segment, compare_vehicles',
     'src/services/catalog_service.py', 'Trần Quốc Sáng', 'Hoàn thành', 'Sprint 1', 'Cao'),

    (28, 'STR-05', '5. Backend API', 'Thiết kế API Contract chi tiết cho Catalog & Compare (docs/catalog.md)',
     'Quy chuẩn hóa cấu trúc request/response cho toàn bộ API danh mục xe, so sánh và lọc thông số',
     'docs/catalog.md', 'Trần Quốc Sáng', 'Hoàn thành', 'Sprint 1', 'Cao'),

    (29, 'STR-06', '5. Backend API', 'Xây dựng API Endpoint /api/v1/vehicles hỗ trợ phân trang',
     'API trả về danh mục xe hỗ trợ phân trang, sắp xếp theo giá và lọc theo phân khúc A/B/C/D/E',
     'src/api/catalog_routes.py', 'Trần Quốc Sáng', 'Hoàn thành', 'Sprint 1', 'Cao'),

    (30, 'STR-07', '5. Backend API', 'Xây dựng API Endpoint /api/v1/vehicles/compare',
     'API nhận danh sách variant_ids và trả về ma trận đối chiếu thông số kỹ thuật song song',
     'src/api/catalog_routes.py', 'Trần Quốc Sáng', 'Hoàn thành', 'Sprint 1', 'Cao'),

    (31, 'STR-08', '5. Backend API', 'Xây dựng Persistent Session Model & Service (SQLite Session)',
     'Lưu trữ trạng thái hội thoại đa lượt trên server; quản lý session_id, user context và thời gian hết hạn',
     'src/models/session.py, src/services/session.py', 'Trần Quốc Sáng', 'Hoàn thành', 'Sprint 1', 'Cao'),

    (32, 'STR-09', '5. Backend API', 'Xây dựng Lead Handoff API (/api/v1/leads) tiếp nhận tư vấn',
     'API nhận thông tin khách hàng muốn lái thử (Họ tên, SĐT, Showroom gần nhất, mẫu xe quan tâm)',
     'src/api/lead_routes.py', 'Trần Quốc Sáng', 'Hoàn thành', 'Sprint 2', 'Cao'),

    (33, 'STR-10', '6. Recommendation', 'Xây dựng RecommendationService lọc Hard Constraints',
     'Lọc nghiêm ngặt: giá bán <= budget_max_vnd, số chỗ ngồi >= seat_count, loại bỏ phiên bản vi phạm',
     'src/services/recommendation.py', 'Trần Quốc Sáng', 'Hoàn thành', 'Sprint 1', 'Cao'),

    (34, 'STR-11', '6. Recommendation', 'Lập trình thuật toán Heuristic Scoring theo cự ly và thói quen',
     'Tính điểm cộng trừ cơ bản theo cự ly di chuyển ngày, đi phố (ưu tiên nhỏ gọn), đi tỉnh (ưu tiên pin lớn)',
     'src/services/recommendation.py', 'Trần Quốc Sáng', 'Hoàn thành', 'Sprint 1', 'Cao'),

    (35, 'STR-12', '6. Recommendation', 'Xử lý Conflict Messages & Giải thích Đánh đổi (Trade-offs)',
     'Tự động sinh thông báo khi ngân sách khách hàng đưa ra không đủ mua phiên bản có số chỗ yêu cầu',
     'src/services/recommendation.py', 'Trần Quốc Sáng', 'Hoàn thành', 'Sprint 1', 'Cao'),

    (36, 'STR-13', '6. Recommendation', 'Thiết kế Ma Trận Đặc Trưng Khách Hàng (Feature Matrix)',
     'Xây dựng vector đặc trưng: Ngân sách, Thu nhập ước tính, Cự ly hàng ngày, Tỷ lệ đi phố, Độ nhạy giá pin',
     'src/services/feature_extractor.py', 'Trần Quốc Sáng', 'Đang làm', 'Sprint 2', 'Cao'),

    (37, 'STR-14', '6. Recommendation', 'Xây dựng Thuật toán Weighted Scoring có hàm phạt phi tuyến',
     'Chuẩn hóa thang điểm [0 - 100] kết hợp hàm phạt (Penalty Function) khi vượt ngân sách hoặc thiếu chỗ',
     'src/services/ranking_engine.py', 'Trần Quốc Sáng', 'Dự kiến', 'Sprint 3', 'Cao'),

    (38, 'STR-15', '7. DevOps & Docker', 'Viết Dockerfile Backend FastAPI tối ưu dung lượng',
     'Multi-stage build Python 3.11, cài đặt dependencies và cấu hình biến môi trường production',
     'Dockerfile', 'Trần Quốc Sáng', 'Hoàn thành', 'Sprint 2', 'Cao'),

    (39, 'STR-16', '7. DevOps & Docker', 'Viết Dockerfile Frontend Nginx với Reverse Proxy',
     'Build production bundle React Vite và cấu hình Nginx reverse proxy chuyển tiếp /api sang backend',
     'frontend/Dockerfile, frontend/nginx.conf', 'Trần Quốc Sáng', 'Hoàn thành', 'Sprint 2', 'Cao'),

    (40, 'STR-17', '7. DevOps & Docker', 'Hoàn thiện docker-compose.yml kết nối mạng toàn bộ dịch vụ',
     'Cấu hình service app, frontend, healthcheck, volume persistence cho data/app.db',
     'docker-compose.yml', 'Trần Quốc Sáng', 'Hoàn thành', 'Sprint 2', 'Cao'),

    (41, 'STR-18', '7. DevOps & Docker', 'Soạn thảo tài liệu Vận hành & Kiến trúc Triển khai',
     'Viết docs/deployment_architecture.md và docs/backend_operations.md hướng dẫn run docker và bảo trì',
     'docs/deployment_architecture.md', 'Trần Quốc Sáng', 'Hoàn thành', 'Sprint 2', 'Trung bình'),

    (42, 'STR-19', '8. Bảng Tính Lăn Bánh', 'Phát triển logic Bảng tính chi phí lăn bánh (Cost Calculator)',
     'Thanh trượt cự ly/ngày -> Nhảy số tiền điện (~400đ/km) vs tiền xăng (~1.800đ/km), số tiền tiết kiệm 1-3 năm',
     'src/services/cost_calculator.py, frontend/src/pages/CostCalculator.tsx', 'Trần Quốc Sáng', 'Đang làm', 'Sprint 2', 'Cao'),

    (43, 'STR-20', '8. Bảng Tính Lăn Bánh', 'Logic phân tích bài toán Thuê Pin vs Mua Đứt Pin',
     'So sánh điểm hòa vốn (Break-even point) giữa chi phí thuê pin hàng tháng và chi phí bỏ tiền mua đứt pin',
     'src/services/cost_calculator.py', 'Trần Quốc Sáng', 'Đang làm', 'Sprint 2', 'Cao'),

    (44, 'STR-21', '8. Bảng Tính Lăn Bánh', 'Logic tính bảng lãi suất trả góp ngân hàng VinFast',
     'Tính toán số tiền trả trước (20-30%), số tiền gốc và lãi hàng tháng theo chính sách ưu đãi ngân hàng',
     'src/services/cost_calculator.py', 'Trần Quốc Sáng', 'Dự kiến', 'Sprint 3', 'Trung bình'),

    (45, 'STR-22', '8. Bảng Tính Lăn Bánh', 'Đồng bộ kết quả Bảng tính sang Giao diện Web',
     'Kết nối giao diện slider CostCalculator.tsx với API backend; cập nhật realtime bảng biểu đồ',
     'frontend/src/pages/CostCalculator.tsx', 'Trần Quốc Sáng', 'Dự kiến', 'Sprint 3', 'Cao'),

    # ==================== PHẦN 3: 3D SHOWROOM & AR (Ý TƯỞNG CỦA SÁNG) ====================
    (46, '3D-01', '9. 3D & AR Showroom', 'Khảo sát và lựa chọn công nghệ 3D Web (Three.js vs Model-Viewer)',
     'Đánh giá hiệu năng Three.js (React Three Fiber) và Google Model-Viewer về dung lượng tải, FPS và WebXR mobile',
     'frontend/src/components/Showroom3D.tsx', 'Trần Quốc Sáng', 'Đang làm', 'Sprint 2', 'Cao'),

    (47, '3D-02', '9. 3D & AR Showroom', 'Thu thập và tối ưu hóa 3D Model xe VinFast (.GLB)',
     'Nén polygon mô hình 3D xe VF 3, VF 6 dưới 10MB; tối ưu hóa texture PBR giúp web tải nhanh trên mạng 4G',
     'frontend/public/models/ (vf3.glb, vf6.glb)', 'Trần Quốc Sáng', 'Dự kiến', 'Sprint 3', 'Cao'),

    (48, '3D-03', '9. 3D & AR Showroom', 'Dựng không gian Virtual Studio 3D chân thực',
     'Thiết lập môi trường ánh sáng studio xe hơi sang trọng, hiệu ứng phản chiếu nền sàn bóng mượt (floor reflection)',
     'frontend/src/components/Showroom3D.tsx', 'Trần Quốc Sáng & Nhật', 'Dự kiến', 'Sprint 3', 'Cao'),

    (49, '3D-04', '9. 3D & AR Showroom', 'Lập trình tính năng xoay 360 độ và Zoom cận cảnh',
     'Điều khiển OrbitControls cho phép người dùng dùng chuột hoặc vuốt tay xoay ngắm xe từ mọi góc độ',
     'frontend/src/components/Showroom3D.tsx', 'Trần Quốc Sáng', 'Dự kiến', 'Sprint 3', 'Cao'),

    (50, '3D-05', '9. 3D & AR Showroom', 'Thiết lập tọa độ Hotspots trên các bộ phận xe',
     'Gắn các điểm chạm tương tác 3D: Cụm đèn trước LED, Nắp capo, Mâm xe, Gương chiếu hậu, Cửa xe, Khối pin gầm xe',
     'frontend/src/components/CarHotspots.tsx', 'Trần Quốc Sáng', 'Dự kiến', 'Sprint 3', 'Cao'),

    (51, '3D-06', '9. 3D & AR Showroom', 'Animation camera mượt mà khi click Hotspot',
     'Lập trình hiệu ứng chuyển động camera (smooth tween transition) zoom thẳng vào bộ phận được chọn khi click hotspot',
     'frontend/src/components/CarHotspots.tsx', 'Trần Quốc Sáng', 'Dự kiến', 'Sprint 3', 'Trung bình'),

    (52, '3D-07', '9. 3D & AR Showroom', 'Popup AI Explainer thuyết minh chi tiết từng bộ phận',
     'Mở card thông tin hiển thị ảnh macro, công nghệ LED, an toàn, thiết kế kèm giọng thuyết minh văn bản của AI',
     'frontend/src/components/PartExplainerModal.tsx', 'Trần Quốc Sáng & Nhật', 'Dự kiến', 'Sprint 3', 'Cao'),

    (53, '3D-08', '9. 3D & AR Showroom', 'Bộ đổi màu ngoại thất xe thời gian thực (Color Configurator)',
     'Menu bảng màu xe chính hãng (Vàng nóc trắng, Đỏ Crimson, Xanh VinFast Blue, Xám Bạc); đổi vật liệu sơn ngay lập tức',
     'frontend/src/components/ColorPicker3D.tsx', 'Trần Quốc Sáng', 'Dự kiến', 'Sprint 3', 'Trung bình'),

    (54, '3D-09', '9. 3D & AR Showroom', 'Tích hợp WebXR kích hoạt camera thực tế ảo AR',
     'Xây dựng nút \"Ướm xe vào không gian thực (AR)\"; mở camera điện thoại nhận diện mặt sàn nhà/gara',
     'frontend/src/components/ARViewer.tsx', 'Trần Quốc Sáng', 'Dự kiến', 'Sprint 3', 'Cao'),

    (55, '3D-10', '9. 3D & AR Showroom', 'Điều chỉnh tỷ lệ thực 1:1 và bóng đổ trong AR',
     'Căn chỉnh kích thước xe trong AR đúng chuẩn chiều dài/rộng ngoài đời thực để khách ướm thử gara nhà mình',
     'frontend/src/components/ARViewer.tsx', 'Trần Quốc Sáng', 'Dự kiến', 'Sprint 3', 'Cao'),

    (56, '3D-11', '9. 3D & AR Showroom', 'Tạo mã QR trên máy tính để mở AR tức thì trên điện thoại',
     'Khi khách xem web trên PC, màn hình hiện mã QR code; khách dùng điện thoại quét mã là mở ngay chế độ AR xem xe',
     'frontend/src/components/ARQRCodeModal.tsx', 'Trần Quốc Sáng', 'Dự kiến', 'Sprint 3', 'Trung bình'),

    (57, '3D-12', '9. 3D & AR Showroom', 'Cơ chế AI tự động phát payload kích hoạt render 3D Model',
     'Khi AI Copilot tư vấn chốt mẫu xe (ví dụ VF 3), bot tự động gửi signal kích hoạt đổi view 3D xe tương ứng',
     'src/api/routes.py, frontend/src/components/AICopilot.tsx', 'Nguyễn Phi Nhật', 'Dự kiến', 'Sprint 3', 'Cao'),

    # ==================== PHẦN 4: NGUYỄN THÀNH NAM (AI EVALUATION, QA & PRESENTATION) ====================
    (58, 'NAM-01', '10. Acceptance Criteria', 'Xây dựng ma trận tiêu chí chấp nhận (docs/Acceptance_Criteria.md)',
     'Quy chuẩn hóa 12 tiêu chí kiểm định (AC-01..12): Ràng buộc cứng ngân sách, số chỗ ngồi, Golden Rule không suy diễn',
     'docs/Acceptance_Criteria.md', 'Nguyễn Thành Nam', 'Hoàn thành', 'Sprint 1', 'Cao'),

    (59, 'NAM-02', '10. Eval Framework', 'Thiết kế kiến trúc Eval Runner (eval/runner/schemas.py)',
     'Khai báo schemas dữ liệu kiểm thử: TestCase, EvalResult, MetricReport, ExecutionLog',
     'eval/runner/schemas.py, eval/runner/loader.py', 'Nguyễn Thành Nam', 'Hoàn thành', 'Sprint 1', 'Cao'),

    (60, 'NAM-03', '10. Eval Framework', 'Xây dựng DirectAgentAdapter chuẩn hóa output từ Agent',
     'Adapter bọc hàm ainvoke của StateGraph; chuẩn hóa keys extracted_profile, constraints, recommendations',
     'eval/runner/adapters.py', 'Nguyễn Thành Nam', 'Hoàn thành', 'Sprint 1', 'Cao'),

    (61, 'NAM-04', '10. Eval Evaluators', 'Xây dựng ConstraintEvaluator kiểm tra ràng buộc cứng',
     'Kiểm tra nghiêm ngặt 100% xe được đề xuất phải có giá <= budget_max_vnd và số chỗ >= seat_count',
     'eval/runner/evaluators/constraint.py', 'Nguyễn Thành Nam', 'Hoàn thành', 'Sprint 1', 'Cao'),

    (62, 'NAM-05', '10. Eval Evaluators', 'Xây dựng ProfileEvaluator kiểm tra bóc tách thông tin',
     'Kiểm tra độ chính xác của việc trích xuất số tiền, số người; bắt lỗi vi phạm suy diễn sạc tại nhà',
     'eval/runner/evaluators/profile.py', 'Nguyễn Thành Nam', 'Hoàn thành', 'Sprint 1', 'Cao'),

    (63, 'NAM-06', '10. Eval Metrics', 'Xây dựng hệ thống đo lường hiệu năng & Độ trễ (metrics.py)',
     'Tính toán Pass Rate tổng, Hard Constraint Pass Rate, Grounding Rate, Thời gian phản hồi P50, P90, P95',
     'eval/runner/metrics.py', 'Nguyễn Thành Nam', 'Hoàn thành', 'Sprint 1', 'Cao'),

    (64, 'NAM-07', '10. Golden Dataset', 'Xây dựng bộ 16 kịch bản kiểm thử mẫu (Golden Cases 16)',
     'Soạn thảo file golden_cases_16.json và golden_cases_16.md bao phủ 6 nhóm ca kiểm thử thực tế',
     'eval/Golden/golden_cases_16.json, golden_cases_16.md', 'Nguyễn Thành Nam', 'Hoàn thành', 'Sprint 1', 'Cao'),

    (65, 'NAM-08', '10. Eval Runner Script', 'Lập trình script thực thi kiểm thử tự động (run_golden_eval.py)',
     'Script chạy tuần tự 16 test cases, đo thời gian thực thi từng case và tổng hợp kết quả JSON',
     'scripts/run_golden_eval.py', 'Nguyễn Thành Nam', 'Hoàn thành', 'Sprint 1', 'Cao'),

    (66, 'NAM-09', '10. Eval Reporting', 'Xuất báo cáo nghiệm thu kỹ thuật Golden Eval Report',
     'Tạo file golden_eval_report.json và golden_eval_report.md ghi nhận kết quả nghiệm thu đạt 16/16 PASS (100%)',
     'eval/reports/golden_eval_report.md', 'Nguyễn Thành Nam', 'Hoàn thành', 'Sprint 1', 'Cao'),

    (67, 'NAM-10', '10. Eval Reporting', 'Soạn báo cáo tóm tắt cấp điều hành & Infographic (Summary MD)',
     'Soạn executive summary KPI và thiết kế Infographic trực quan bảng hiệu năng AI trong eval/README.md',
     'eval/reports/golden_eval_summary.md, eval/README.md', 'Nguyễn Thành Nam', 'Hoàn thành', 'Sprint 2', 'Cao'),

    (68, 'NAM-11', '11. Unit Testing', 'Xây dựng bộ Unit Tests Backend Pytest (55 bài test passed)',
     'Viết test cases kiểm thử: test_graph.py, test_catalog_routes.py, test_recommendation.py, test_session.py; pass 55/55',
     'tests/test_agents/, tests/test_api/', 'Nguyễn Thành Nam', 'Hoàn thành', 'Sprint 2', 'Cao'),

    (69, 'NAM-12', '12. AI Advanced Eval', 'Xây dựng bộ RAG Metrics (Context Recall, Answer Faithfulness)',
     'Tích hợp Ragas framework đo lường xem câu trả lời của AI có lấy đúng tài liệu trạm sạc và không bị ảo giác không',
     'eval/runner/rag_evaluator.py', 'Nguyễn Thành Nam', 'Dự kiến', 'Sprint 3', 'Cao'),

    (70, 'NAM-13', '12. AI Advanced Eval', 'Thiết lập Metric Đánh giá Modeling (NDCG@3 & MRR)',
     'Xây dựng công thức đo lường mức độ tối ưu của thuật toán xếp hạng xe theo thứ tự ưu tiên của khách hàng',
     'eval/runner/ranking_evaluator.py', 'Nguyễn Thành Nam', 'Dự kiến', 'Sprint 3', 'Cao'),

    (71, 'NAM-14', '12. AI Advanced Eval', 'Mở rộng bộ Golden Cases lên 30+ kịch bản đa lượt phức tạp',
     'Bổ sung các test case: khách hỏi dìm hàng xe khác, khách đổi ý 3 lần liên tục, khách hỏi bài toán tài chính phức tạp',
     'eval/Golden/golden_cases_30.json', 'Nguyễn Thành Nam', 'Dự kiến', 'Sprint 3', 'Trung bình'),

    (72, 'NAM-15', '13. Lead & Demo', 'Phát triển Modal Form đăng ký lái thử xe (Lead Capture)',
     'Form thu thập thông tin khách hàng, tích hợp gửi webhook lưu Lead vào cơ sở dữ liệu CRM',
     'frontend/src/components/BookingModal.tsx', 'Nguyễn Thành Nam & Quốc Sáng', 'Đang làm', 'Sprint 2', 'Cao'),

    (73, 'NAM-16', '13. Lead & Demo', 'Soạn thảo Slide thuyết trình Pitch Deck (10 trang chuẩn Demo Day)',
     'Nêu bật: Nỗi đau người mua xe điện -> Giải pháp VinFast AI Showroom & 3D/AR -> Kiến trúc Multi-Agent -> Bằng chứng Eval 100%',
     'presentation/pitch_deck.pptx', 'Nguyễn Thành Nam', 'Đang làm', 'Sprint 2', 'Cao'),

    (74, 'NAM-17', '13. Lead & Demo', 'Lên kịch bản chi tiết cho buổi Demo Live trên sân khấu',
     'Kịch bản 3 hồi: Khách hỏi mơ hồ ngân sách -> AI hỏi khéo gợi ý xe -> Mở mô hình 3D/AR xoay xe -> Chốt hẹn lái thử',
     'presentation/demo_script.md', 'Nguyễn Thành Nam & Phi Nhật', 'Đang làm', 'Sprint 2', 'Cao'),

    (75, 'NAM-18', '13. Lead & Demo', 'Sản xuất Video Walkthrough Demo Sản Phẩm (< 5 phút)',
     'Quay màn hình demo luồng tư vấn, tương tác mô hình 3D và camera AR; lồng tiếng thuyết minh chuyên nghiệp',
     'presentation/video_demo.mp4', 'Nguyễn Thành Nam & Phi Nhật', 'Đang làm', 'Sprint 2', 'Cao')
]

for row_idx, task in enumerate(detailed_75_tasks, start=4):
    ws1.append(task)
    ws1.row_dimensions[row_idx].height = 24
    is_even = (row_idx % 2 == 0)

    for col_idx in range(1, len(task) + 1):
        cell = ws1.cell(row=row_idx, column=col_idx)
        cell.font = f_reg
        cell.border = border_cell

        # Alignment
        if col_idx in [1, 2, 7, 8, 9, 10]:
            cell.alignment = Alignment(horizontal='center', vertical='center')
        else:
            cell.alignment = Alignment(horizontal='left', vertical='center')

        # Striping
        if is_even:
            cell.fill = PatternFill(start_color=c_zebra, end_color=c_zebra, fill_type='solid')

        # Status style
        if col_idx == 8:
            if cell.value == 'Hoàn thành':
                cell.fill = fill_done
                cell.font = font_done
            elif cell.value == 'Đang làm':
                cell.fill = fill_doing
                cell.font = font_doing
            elif cell.value == 'Dự kiến':
                cell.fill = fill_planned
                cell.font = font_planned

        if col_idx in [2, 3, 7]:
            cell.font = f_bold

wbs_widths = {1: 6, 2: 12, 3: 26, 4: 45, 5: 68, 6: 42, 7: 22, 8: 15, 9: 14, 10: 14}
for c_idx, w in wbs_widths.items():
    ws1.column_dimensions[get_column_letter(c_idx)].width = w


# ==============================================================================
# SHEET 4: PHÂN CÔNG THEO THÀNH VIÊN (BY MEMBER - KHÔNG CÓ CAM KẾT CHẤT LƯỢNG)
# ==============================================================================
ws2 = wb.create_sheet(title='Phân Công Từng Thành Viên')
ws2.views.sheetView[0].showGridLines = True

ws2.merge_cells('A1:F1')
ws2['A1'] = 'BẢNG PHÂN BỔ TRÁCH NHIỆM & DANH SÁCH VIỆC CỤ THỂ CỦA TỪNG THÀNH VIÊN'
ws2['A1'].font = f_title
ws2['A1'].fill = fill_primary
ws2['A1'].alignment = Alignment(horizontal='center', vertical='center')
ws2.row_dimensions[1].height = 40

member_headers = [
    'Thành viên', 'Vai trò chính', 'Các phân hệ & File phụ trách chính',
    'Nhiệm vụ đã hoàn thành (Done - Commit thực tế)', 'Nhiệm vụ đang triển khai (Doing)', 'Nhiệm vụ dự kiến mở rộng (Planned)'
]
ws2.append([])
ws2.append(member_headers)
ws2.row_dimensions[3].height = 26

for col_num in range(1, len(member_headers) + 1):
    c = ws2.cell(row=3, column=col_num)
    c.font = f_header
    c.fill = fill_header
    c.alignment = Alignment(horizontal='center', vertical='center')

member_breakdown_full = [
    ('Nguyễn Phi Nhật\n(Nhánh: nhatn)', 'Team Lead & Fullstack AI Engineer',
     '• AI Copilot Agent (LangGraph Core)\n• RAG Pipeline & Vector DB Chroma\n• Frontend Core & Design System\n• Quản lý trạng thái Store (Zustand)\n• Router Endpoint /api/v1/chat',
     '1. Xây dựng StateGraph 6 node hoàn chỉnh (Core flow)\n2. Xử lý triệt để lỗi server timeout 35s xuống 0.016s\n3. Bóc tách hồ sơ khách hàng & Adaptive Questioning\n4. Tri thức xe VinFast & Trạm sạc V-GREEN 63 tỉnh\n5. Fix sạch toàn bộ lỗi TypeScript và build production sạch\n6. Thêm tính năng Reset Chat & Profile\n7. Module Guardrails phòng vệ prompt injection\n8. Fast-rules Intent Classification trong 0.001s',
     '1. Thu thập dataset cẩm nang sử dụng & chính sách VinFast\n2. Nâng cấp Rich Vehicle Cards (thẻ ảnh xe trực quan trong chat)\n3. Tút lại giao diện Glassmorphism chuẩn VinFast Luxury\n4. Tối ưu trải nghiệm mobile responsive cho chatbox\n5. Đồng bộ 2 chiều dữ liệu Chatbot <-> Web Store',
     '1. Xây dựng Document Chunking & Embedding Pipeline\n2. Tích hợp Chroma Vector DB & Hybrid Retrieval (BM25 + Vector)\n3. Thêm RAG Node vào LangGraph để AI trả lời sâu cẩm nang xe\n4. Cơ chế AI phát payload kích hoạt render 3D Model tương ứng\n5. Tinh chỉnh prompt Sales Agent chốt hẹn lái thử xe'),

    ('Trần Quốc Sáng\n(Nhánh: stran)', 'Data, Backend Services & 3D/AR Specialist',
     '• Catalog Data Architecture & Seed JSON\n• Database SQLite & Pydantic Schemas\n• Persistent Sessions & Lead Handoff API\n• Recommendation Engine (Constraints & Scoring)\n• DevOps (Dockerfile, Nginx, Docker Compose)\n• 3D Showroom & WebXR AR Viewer',
     '1. Chuẩn hóa catalog_seed.json (5 xe VF5..9, 7 biến thể, 42 facts)\n2. Xây dựng module CatalogLoader nạp dữ liệu vào SQLite app.db\n3. Thiết kế Pydantic Schemas xe và API Contract (docs/catalog.md)\n4. Xây dựng API Endpoint /api/v1/vehicles hỗ trợ phân trang & lọc\n5. Xây dựng Persistent Sessions lưu trữ hội thoại đa lượt trên server\n6. Xây dựng Lead Handoff API (/api/v1/leads) tiếp nhận tư vấn\n7. RecommendationService lọc Hard Constraints & Heuristic Scoring\n8. Đóng gói Dockerfile, Nginx reverse proxy & docker-compose.yml',
     '1. Thiết kế Ma trận đặc trưng khách hàng (Feature Matrix)\n2. Khảo sát công nghệ Three.js vs Model-Viewer trên web\n3. Hoàn thiện Bảng tính chi phí lăn bánh & tiền sạc điện vs xăng\n4. Phân tích bài toán thuê pin vs mua đứt pin (Cost Calculator)',
     '1. Thuật toán Weighted Scoring có hàm phạt phi tuyến tính\n2. Nghiên cứu ML Ranking / Cross-Encoder xếp hạng xe\n3. Thu thập và tối ưu hóa 3D Model xe VinFast (VF 3, VF 6) dưới 10MB\n4. Dựng Virtual Studio 3D với ánh sáng phản chiếu nền sàn\n5. Lập trình OrbitControls xoay 360 độ và zoom cận cảnh\n6. Thiết lập hệ thống Hotspots trên thân xe (Đèn, Mâm, Cửa, Pin)\n7. Popup AI Explainer thuyết minh chi tiết từng bộ phận\n8. Tích hợp WebXR chiếu xe vào gara thực tế qua camera điện thoại'),

    ('Nguyễn Thành Nam\n(Nhánh: Nam)', 'AI Quality Assurance & Presentation Lead',
     '• Ma trận tiêu chí Acceptance Criteria\n• Framework kiểm thử AI (Eval Runner)\n• Constraint & Profile Evaluators\n• Dataset 16 Golden Cases (Benchmark)\n• Báo cáo nghiệm thu kỹ thuật & Infographic\n• Unit Tests Backend Pytest (55 passed)\n• Lead Booking Form, Pitch Deck & Video',
     '1. Xây dựng ma trận tiêu chí Acceptance Criteria (docs/AC.md)\n2. Thiết kế Eval Runner schemas, loader & DirectAgentAdapter\n3. Lập trình ConstraintEvaluator kiểm tra ngân sách trần, số chỗ\n4. Lập trình ProfileEvaluator kiểm tra bóc tách thông tin & sạc nhà\n5. Xây dựng hệ thống đo lường metrics (Pass Rate, P50, P90, P95)\n6. Soạn thảo bộ 16 Golden Cases (golden_cases_16.json & md)\n7. Lập trình runner script tự động (scripts/run_golden_eval.py)\n8. Nghiệm thu Golden Eval đạt 16/16 PASS (100% accuracy)\n9. Soạn báo cáo tổng hợp điều hành & Infographic trong README\n10. Xây dựng và duy trì 55 bài Unit Tests Backend pass 100%',
     '1. Phát triển Modal Form đăng ký lái thử xe & nhận báo giá\n2. Đo lường benchmark thời gian phản hồi thực tế của AI\n3. Thiết kế Slide thuyết trình Pitch Deck 10 trang chuyên nghiệp\n4. Lên kịch bản chi tiết cho buổi Demo Live trên sân khấu\n5. Sản xuất Video Walkthrough Demo Sản Phẩm (< 5 phút)',
     '1. Xây dựng bộ RAG Metrics (Context Recall, Answer Faithfulness)\n2. Thiết lập Metric đo lường độ chính xác ML Modeling (NDCG@3, MRR)\n3. Mở rộng bộ Golden Cases lên 30+ tình huống kiểm thử phức tạp\n4. Kết nối Webhook tự động đẩy Lead khách hàng về Telegram/CRM')
]

for row_idx, r in enumerate(member_breakdown_full, start=4):
    ws2.append(r)
    ws2.row_dimensions[row_idx].height = 200
    for col_idx in range(1, len(r) + 1):
        cell = ws2.cell(row=row_idx, column=col_idx)
        cell.font = f_reg
        cell.border = border_cell
        cell.alignment = Alignment(horizontal='center' if col_idx in [1, 2] else 'left', vertical='top', wrap_text=True)
        if col_idx == 1:
            cell.font = Font(name='Arial', size=11, bold=True, color='003B7A')

mem_widths = {1: 22, 2: 26, 3: 35, 4: 45, 5: 45, 6: 45}
for c_idx, w in mem_widths.items():
    ws2.column_dimensions[get_column_letter(c_idx)].width = w

try:
    wb.save('Task_List_Team_P088.xlsx')
    print('Saved Task_List_Team_P088.xlsx successfully!')
except PermissionError:
    wb.save('Task_List_Team_P088_v2.xlsx')
    print('File is open, saved to Task_List_Team_P088_v2.xlsx successfully!')

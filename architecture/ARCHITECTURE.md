# Architecture Document

## System Overview

VinFast AI Car Consultant (P-088) là một hệ thống modular monolith sử dụng FastAPI ở Backend và React (Vite) ở Frontend, kết hợp với PostgreSQL làm cơ sở dữ liệu chính. Lõi xử lý AI được xây dựng bằng LangGraph, đóng vai trò như một AI Agent in-process giúp thu thập nhu cầu, phân loại ý định và tư vấn dòng xe phù hợp cho khách hàng dựa trên dữ liệu thật của VinFast.

---

## 1. HÌNH 1: TỔNG QUAN KIẾN TRÚC HỆ THỐNG (System Architecture)

![System Architecture](./system_architecture.png)

*Mã nguồn Mermaid để render sơ đồ trên:*
```mermaid
graph TB
    subgraph Frontend
        UI[React/Vite UI]
    end

    subgraph Backend[FastAPI Backend]
        API[API Routes]
        Agent[LangGraph Agent]
        LLM[LLM Service]
        Tools[Agent Tools]
    end

    subgraph Data[Data Layer]
        DB[(PostgreSQL)]
        Vector[ChromaDB Vector Store]
    end

    UI -->|HTTP/REST| API
    API --> Agent
    Agent --> LLM
    Agent --> Tools
    Agent --> Vector
    Tools --> DB
    API --> DB
```

### 1. Frontend (Giao diện người dùng)
- **Công nghệ sử dụng:** ReactJS kết hợp Vite (giúp build và render siêu tốc). Quản lý trạng thái (State Management) bằng Zustand.
- **Chức năng chính:** Đây là điểm chạm đầu tiên của khách hàng. Nó cung cấp một giao diện Web Showroom hiện đại bao gồm các tính năng:
  - **Customer Showroom:** Nơi khách hàng xem thông tin chi tiết các dòng xe VinFast.
  - **AI Copilot Chat:** Khung chat trực tiếp với AI Agent được tích hợp ngay trên màn hình.
  - **Consultant Dashboard:** Giao diện quản trị dành riêng cho nhân viên tư vấn thực (Sale) để theo dõi lịch sử chat của khách và tiếp nhận các yêu cầu lái thử (Lead Management).
  - **TCO Calculator:** Công cụ tính toán chi phí lăn bánh, trả góp và nuôi xe thực tế.

### 2. Backend (Máy chủ xử lý logic)
- **Công nghệ sử dụng:** FastAPI (Python) - framework mạnh mẽ về xử lý bất đồng bộ (Asynchronous I/O), tốc độ cực nhanh và tự động sinh tài liệu chuẩn OpenAPI.
- **Chức năng chính:** Đóng vai trò là "bộ não" trung chuyển dữ liệu.
  - Tiếp nhận các request từ Frontend gửi xuống (như gửi tin nhắn, lưu thông tin khách hàng).
  - Điều phối và gọi (trigger) lõi AI Agent hoạt động.
  - Kết nối và truy vấn dữ liệu từ Database.
- **Bảo mật:** Quản lý an toàn các API Key (OpenAI, Gemini), phân quyền CORS chặt chẽ chỉ cho phép Frontend hợp lệ truy cập.

### 3. AI Agent (Lõi Trí tuệ Nhân tạo)
- **Công nghệ sử dụng:** Xây dựng trên nền tảng LangGraph, thiết kế theo cấu trúc State Machine (Máy trạng thái) và Workflow Graph thay vì gọi API ChatGPT đơn thuần.
- **Chức năng chính:** Agent hoạt động như một nhân viên sale thực thụ với các Node (bước xử lý) thông minh:
  - **Guardrails Node:** Lớp khiên bảo vệ, chặn đứng các câu hỏi độc hại, prompt injection hoặc lạc đề (như hỏi về chính trị, nấu ăn).
  - **Intent Node:** Phân loại ý định khách hàng (Họ đang muốn hỏi kiến thức chung? So sánh xe? Hay nhờ tư vấn mua xe?).
  - **Extractor Node:** Khả năng tự động đọc hiểu và bóc tách dữ liệu khách hàng (Ngân sách bao nhiêu? Nhà mấy người? Đi xa hay gần?) để lưu vào bộ nhớ. Nếu thiếu, AI sẽ chủ động hỏi lại.
  - **Recommend & Respond Node:** Dựa vào dữ liệu thu thập được, AI sẽ gọi Database để lấy ra chiếc xe phù hợp nhất và sinh ra câu trả lời tự nhiên, thân thiện.

### 4. Data Layer (Lớp Lưu trữ Dữ liệu)
Hệ thống sử dụng kiến trúc lưu trữ kép để tối ưu hoá việc đọc hiểu dữ liệu:
- **PostgreSQL (Database truyền thống):** Lưu trữ toàn bộ dữ liệu mang tính cấu trúc và chính xác tuyệt đối như: Danh mục xe (Catalog), Bảng giá, Thông số kỹ thuật, và Thông tin Khách hàng tiềm năng (Leads/Sessions). Đảm bảo AI không bao giờ "bịa" ra giá xe sai.
- **ChromaDB (Vector Store):** Cơ sở dữ liệu Vector dùng công nghệ Embeddings.
- **Mục đích:** Hỗ trợ tính năng tìm kiếm theo ngữ nghĩa (Semantic Search - RAG). Giúp AI có thể tìm nhanh các tài liệu hướng dẫn sử dụng, cẩm nang xử lý tình huống, hoặc hiểu được các câu hỏi diễn đạt mập mờ của khách hàng để lấy ra kiến thức trả lời chuẩn xác.

---

## 2. HÌNH 2: LUỒNG XỬ LÝ CỦA TRÍ TUỆ NHÂN TẠO (AI Agent Flow)

![Agent Flow](./agent_flow.png)

*Mã nguồn Mermaid để render sơ đồ trên:*
```mermaid
graph LR
    START --> Guard[Guardrails]
    Guard --> Intent[Intent Node]
    Intent -->|Recommend| Extract[Extractor Node]
    Extract --> Rec[Recommend Node]
    Rec --> Resp[Respond Node]
    Intent -->|Compare| Comp[Compare Node]
    Comp --> Resp
    Resp --> END
```

Hệ thống AI không trả lời ngay lập tức mà đi qua một chu trình (workflow) được thiết kế tinh gọn để đảm bảo tính chính xác và an toàn.

### 1. START (Điểm bắt đầu)
- **Trạng thái kích hoạt:** Ngay khi khách hàng nhấn nút gửi tin nhắn trên khung chat.
- **Chức năng chính:** Hệ thống khởi tạo bộ nhớ tạm (Agent State) chứa tin nhắn mới nhất, lịch sử chat cũ và thông tin người dùng hiện tại để chuẩn bị cho chu trình xử lý.

### 2. Guardrails (Lớp khiên bảo vệ)
- **Cơ chế hoạt động:** Chạy qua các bộ lọc Regex và Rule-based tốc độ cao.
- **Chức năng chính:** Đây là cổng an ninh số 1. Nhiệm vụ của nó là quét sạch các câu hỏi độc hại, những nỗ lực bẻ khóa (Jailbreak / Prompt Injection) hoặc các câu hỏi hoàn toàn lạc đề (như hỏi công thức nấu ăn, chính trị). Nếu không an toàn, tin nhắn bị chặn lại ngay lập tức.

### 3. Intent Node (Bộ phận phân loại ý định)
- **Cơ chế hoạt động:** Đóng vai trò như một "Cảnh sát giao thông" điều hướng luồng dữ liệu.
- **Chức năng chính:** Dựa vào ngữ cảnh, nó phân loại xem người dùng đang thực sự muốn gì để rẽ nhánh phù hợp. Có 2 luồng chính:
  - **Nhánh Recommend (Tư vấn mua xe):** Dành cho khách muốn tìm xe theo tầm giá hoặc nhu cầu.
  - **Nhánh Compare (So sánh):** Dành cho khách yêu cầu đặt lên bàn cân 2 mẫu xe cụ thể.

### 4. Extractor Node & Recommend Node (Bộ phận bóc tách và đề xuất)
- **Chức năng chính:** Xử lý chuyên sâu luồng Tư vấn mua xe.
  - **Extractor Node:** AI đóng vai trò như một thám tử, đọc tin nhắn để nhặt ra các "từ khóa vàng" (Ngân sách, số chỗ ngồi, mục đích đi lại). Nếu khách chưa nói đủ thông tin, AI lưu lại trạng thái để lát nữa chủ động hỏi thêm.
  - **Recommend Node:** Mang các từ khóa vàng đó chọc thẳng vào Database để lọc ra chính xác mẫu xe VinFast tối ưu nhất.

### 5. Compare Node (Bộ phận so sánh)
- **Chức năng chính:** Xử lý chuyên sâu luồng So sánh xe. Nó sẽ truy xuất dữ liệu kỹ thuật từ Catalog của cả 2 xe (ví dụ: VF 6 và VF 7) để tổng hợp ra các điểm khác biệt về tầm hoạt động, động cơ, không gian.

### 6. Respond Node & END (Khâu tổng hợp và kết thúc)
- **Công nghệ sử dụng:** Gọi mô hình ngôn ngữ lớn (LLM - Gemini/OpenAI).
- **Chức năng chính:** 
  - **Respond Node:** Gom tất cả kết quả từ các bước trên (thông số xe, kết quả so sánh) trộn cùng "Giọng điệu tư vấn viên VinFast" để LLM gọt giũa thành một câu trả lời hoàn chỉnh, tự nhiên và thuyết phục nhất.
  - **END:** Đóng chu trình, gửi câu trả lời về Frontend cho khách hàng và lưu lại lịch sử.

---

## 3. HÌNH 3: KIẾN TRÚC TRIỂN KHAI MÁY CHỦ (Deployment Architecture)

![Deployment Architecture](./deployment.png)

*Mã nguồn Mermaid để render sơ đồ trên:*
```mermaid
graph LR
    subgraph Docker["Docker Host (Containerized Modular Monolith)"]
        FE["Frontend Container<br/>(React / Nginx)"]
        
        subgraph BE_Box["Backend Container (FastAPI)"]
            BE["FastAPI + LangGraph Agent"]
            CHROMA[("ChromaDB<br/>Embedded Store")]
            BE <--> CHROMA
        end
        
        DB_C[("PostgreSQL Container<br/>(Relational DB)")]
    end

    FE -->|HTTP / REST| BE
    BE -->|SQL Query| DB_C
```

**Mô hình triển khai:** **Containerized Modular Monolith** (Kiến trúc Monolith dạng Module được đóng gói bằng Docker Container). Hệ thống phân tách rõ ràng trách nhiệm giữa Tầng Giao diện (Presentation), Tầng Ứng dụng & Trí tuệ (Application & AI Logic), và Tầng Dữ liệu Quan hệ (Relational Data), sẵn sàng vận hành trên môi trường thực tế (Production).

### 1. Frontend Container (Máy chủ Giao diện)
- **Công nghệ sử dụng:** Docker Image tối ưu hóa với Nginx phục vụ ứng dụng React tĩnh.
- **Chức năng chính:** Chạy độc lập hoàn toàn chỉ để phục vụ việc render giao diện UI cho người dùng cuối. Khi có người dùng truy cập web, container này sẽ trả về bộ source code React tĩnh một cách nhanh nhất với độ trễ tối thiểu.

### 2. Backend Container (Máy chủ Xử lý Logic & Trí tuệ)
- **Công nghệ sử dụng:** Docker Image đóng gói môi trường Python 3.11+ chạy máy chủ ASGI Uvicorn / FastAPI.
- **Chức năng chính:** Đóng gói toàn bộ logic nghiệp vụ, các RESTful API endpoints và Workflow máy trạng thái của LangGraph AI Agent chạy **in-process**. Nhờ chạy trong Container, lõi AI không bị phụ thuộc vào môi trường máy chủ vật lý, đảm bảo tính nhất quán tuyệt đối giữa môi trường dev và production.
- **Tích hợp ChromaDB (Embedded In-Process Vector Store):** Để tối ưu hóa hiệu năng và triệt tiêu hoàn toàn độ trễ truyền dẫn mạng (Zero Network Latency), cơ sở dữ liệu Vector ChromaDB được nhúng trực tiếp trong tiến trình backend và lưu trữ dữ liệu bền vững (persistence) vào Docker Volume (`./data/chroma`). Điều này giúp hệ thống không cần vận hành thêm một container ChromaDB riêng biệt, giảm thiểu tiêu hao tài nguyên và đơn giản hóa việc bảo trì.

### 3. PostgreSQL Container (Máy chủ Cơ sở dữ liệu Quan hệ)
- **Công nghệ sử dụng:** Official PostgreSQL 16 Alpine Docker Image.
- **Chức năng chính:** Tách biệt hoàn toàn nơi lưu trữ dữ liệu quan hệ có cấu trúc (Catalog xe, giá niêm yết, thông số kỹ thuật, Leads, Sessions) với nơi xử lý logic. Dữ liệu được cô lập và gắn với Docker Volume chuyên biệt (`postgres_data`) để đảm bảo toàn vẹn dữ liệu ngay cả khi Backend Container cần cập nhật hoặc khởi động lại.

### 4. Mũi tên kết nối & Bảo mật phân tầng (Docker Bridge Network)
- **Quy tắc bảo mật:** Các Container giao tiếp qua một mạng nội bộ ảo khép kín (`backend-net`).
- **Mô hình bảo vệ đa tầng (Tier Isolation):**
  - Chỉ duy nhất Frontend Container mở cổng ra ngoài Internet để người dùng truy cập web.
  - Backend Container chỉ tiếp nhận request từ Frontend qua mạng nội bộ.
  - PostgreSQL Container và kho vector ChromaDB được cô lập hoàn toàn, chỉ cho phép truy vấn có xác thực từ Backend Container.
  - Ngăn chặn triệt để nguy cơ hacker từ bên ngoài Internet tấn công trực tiếp vào cơ sở dữ liệu của hệ thống.


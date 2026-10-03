# Architecture Document

## System Overview

VinFast AI Car Consultant (P-088) là một hệ thống modular monolith sử dụng FastAPI ở Backend và React (Vite) ở Frontend, kết hợp với PostgreSQL làm cơ sở dữ liệu chính. Lõi xử lý AI được xây dựng bằng LangGraph, đóng vai trò như một AI Agent in-process giúp thu thập nhu cầu, phân loại ý định và tư vấn dòng xe phù hợp cho khách hàng dựa trên dữ liệu thật của VinFast.

## Architecture Diagram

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

## Components

### 1. Frontend (React/Vite)
- **Purpose:** Cung cấp giao diện tương tác cho khách hàng (Showroom, AI Chat) và nhân viên tư vấn (Dashboard).
- **Key Features:** Customer Showroom, AI Copilot Chat, Vehicle Comparison, Consultant Dashboard, Lead Management.
- **State Management:** Zustand để quản lý state toàn cục (cart, session).

### 2. Backend (FastAPI)
- **Purpose:** Xử lý logic nghiệp vụ, quản lý data pipeline, và điều phối AI Agent.
- **API Design:** RESTful API chuẩn OpenAPI.
- **Authentication:** Mở (None) cho MVP, sẽ tích hợp JWT ở phase sau.

### 3. AI Agent (LangGraph)
- **Agent Type:** Workflow Graph / State Machine (Routing based on Intent).
- **State:** Lưu trữ context hội thoại, extracted profile (budget, seats, usage), và flag trạng thái.
- **Nodes:** `intent_node` (phân loại ý định), `extractor_node` (trích xuất thông tin khách hàng), `recommend_node` (đề xuất xe), `respond_node` (giao tiếp tự nhiên).
- **Tools:** Vehicle semantic search, Feature compare.
- **Flow:**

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

### 4. Database
- **Type:** PostgreSQL.
- **Tables:** vehicles, variants, leads, sessions, chats.
- **Migrations:** Alembic.

### 5. Vector Store
- **Type:** ChromaDB.
- **Embeddings:** Tích hợp BGE-M3 (local pool) hoặc OpenAI embeddings.
- **Purpose:** Semantic Search (tìm kiếm ngữ nghĩa) cho features xe và RAG retrieval.

## Data Flow

1. User gửi request dạng chat từ Frontend qua `/api/v1/chat`.
2. API route tiếp nhận, validate bằng Pydantic và khởi tạo state vào LangGraph.
3. Node `guardrails` kiểm tra an toàn, sau đó `intent_node` phân loại ý định (Recommend/Compare/General).
4. Nếu là gợi ý mua xe, `extractor_node` cập nhật profile (ngân sách, số chỗ) vào state.
5. LLM kết hợp với Database/Vector store query để tìm ra mẫu xe phù hợp nhất.
6. `respond_node` format câu trả lời và trả về JSON cho Frontend render lên UI.

## Deployment Architecture

```mermaid
graph LR
    subgraph Docker
        FE[Frontend Container]
        BE[Backend Container]
        DB_C[PostgreSQL Container]
    end
    FE --> BE --> DB_C
```

## Security

- API keys (OpenAI, LangSmith) được lưu trữ qua file `.env` (đã có `.gitignore`).
- Input validation và Type checking nghiêm ngặt qua Pydantic schemas.
- Xử lý race-condition và command injection cho Backend.
- CORS policies config chỉ cho phép truy cập từ đúng origin của Frontend.

## Design Decisions

| Decision | Choice | Reason |
|----------|--------|--------|
| Framework | FastAPI | Asynchronous I/O cực nhanh, tự động tạo OpenAPI docs, Type-safe với Python 3.11+. |
| Agent | LangGraph | State management linh hoạt, dễ debug và tách bạch các node logic rõ ràng. |
| Database | PostgreSQL | Ổn định, hỗ trợ schema quan hệ phức tạp và tối ưu truy vấn cho dữ liệu xe cộ. |
| Frontend | React + Vite | Build và render siêu tốc, kiến trúc component-based dễ bảo trì và làm việc nhóm. |

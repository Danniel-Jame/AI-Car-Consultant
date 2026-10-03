# VinFast AI Car Consultant

<div align="center">
  <img src="https://img.shields.io/badge/VinFast-AI%20Consultant-146cff?style=for-the-badge" alt="VinFast AI">
  <img src="https://img.shields.io/badge/Python-3.11+-3776AB?style=for-the-badge&logo=python" alt="Python">
  <img src="https://img.shields.io/badge/FastAPI-0.115+-009688?style=for-the-badge&logo=fastapi" alt="FastAPI">
  <img src="https://img.shields.io/badge/LangGraph-Agent-FF6B6B?style=for-the-badge" alt="LangGraph">
  <img src="https://img.shields.io/badge/React-18-61DAFB?style=for-the-badge&logo=react" alt="React">
</div>

## 🎯 Tổng quan sản phẩm

**VinFast AI Car Consultant** là ứng dụng tư vấn mua xe điện thông minh, sử dụng AI để hiểu nhu cầu khách hàng và gợi ý các dòng xe VinFast phù hợp nhất.

Current milestone: backend, data and database. AR is deferred. See
[backend scope and AWS deployment](docs/backend_scope_and_aws.md) for the
data coverage, known gaps and production rollout order.
Phase 4 auth, profile, agent states and tool behavior are documented in
[Phase 4 agent core](docs/phase4_agent_core.md).

P-088 runs as a FastAPI modular monolith backed by PostgreSQL. Redis is
provisioned as optional cache infrastructure; the current business services do
not use it as a source of truth. The LangGraph agent remains an in-process
backend module because it does not yet have an independent runtime.

### ✨ Tính năng chính

| Tính năng | Mô tả |
|------------|-------|
| 🤖 **AI Copilot** | Chat tự nhiên để khai thác nhu cầu |
| 🔍 **So sánh xe** | So sánh chi tiết 2-3 dòng xe |
| 📊 **Hồ sơ thông minh** | Trích xuất tự động từ cuộc trò chuyện |
| 📝 **Chuyển tư vấn** | Kết nối với đội ngũ VinFast |
| 👨‍💼 **Dashboard Advisor** | Quản lý leads cho tư vấn viên |

## 🚀 Bắt đầu nhanh

### Yêu cầu

- Python 3.11+
- Node.js 18+
- Docker (tùy chọn)

### 1. Backend (API + AI Agent)

```bash
# Clone repo
cd P-088

# Copy và cấu hình biến môi trường
cp .env.example .env

# ⚠️ LƯU Ý QUAN TRỌNG: Bạn cần điền các biến môi trường sau vào file .env:
# - OPENAI_API_KEY: Bắt buộc để LLM hoạt động.
# - DATABASE_URL: Connect string kết nối database.
# - LANGCHAIN_API_KEY: Bắt buộc để xem log AI (LangSmith).
# - AI_LOG_API_KEY: Key hệ thống AI logs của khóa học.

# Cài đặt dependencies
python -m venv .venv
source .venv/bin/activate  # Windows: .venv\Scripts\activate
pip install -r requirements.txt

# Chạy server
uvicorn src.main:app --reload --port 8000
```

#### Docker & Database Backend:

```bash
docker compose up --build -d
python -m scripts.data_pipeline.run_pipeline --all
```

Open the API at <http://localhost:8000> and Swagger at
<http://localhost:8000/docs>. Useful operations:

```bash
docker compose run --rm migrate
docker compose exec backend python -m scripts.load_leads --file data/leads_seed.json
python -m pytest -q
python -m scripts.smoke_phase4
docker compose logs -f backend
docker compose down
```

`docker compose down` preserves the `postgres_data` volume. Do not use
`docker compose down -v` in the normal workflow because it deletes the local
database. See [deployment architecture](docs/deployment_architecture.md) for
the local topology and future AWS mapping.

### 2. Frontend (React + Vite)

```bash
# Terminal mới
cd frontend
npm install
npm run dev
```

### 3. Docker (Full Stack)

```bash
# Build và chạy
docker compose up --build -d

# Load catalog data
docker compose exec backend python -m scripts.load_catalog --file data/catalog/catalog_seed.json

# Load sample leads
docker compose exec backend python -m scripts.load_leads --file data/leads_seed.json
```

### 4. Truy cập

| Service | URL |
|---------|-----|
| Frontend | http://localhost:5173 |
| API | http://localhost:8000 |
| Swagger Docs | http://localhost:8000/docs |
| API Health | http://localhost:8000/api/v1/status |

## 🏗️ Kiến trúc

```
┌─────────────────────────────────────────────────────────────┐
│                        Frontend (React)                      │
│  ┌─────────────┐  ┌──────────────┐  ┌──────────────────┐   │
│  │ Home Page   │  │ Catalog Page │  │ AI Copilot Drawer │   │
│  └─────────────┘  └──────────────┘  └──────────────────┘   │
│  ┌─────────────┐  ┌──────────────┐  ┌──────────────────┐   │
│  │ Compare Page│  │Profile Confirm│  │ Consultant Dashboard│  │
│  └─────────────┘  └──────────────┘  └──────────────────┘   │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│                    Backend (FastAPI)                        │
│  ┌─────────────┐  ┌──────────────┐  ┌──────────────────┐   │
│  │ Chat API    │  │ Catalog API  │  │ Lead API          │   │
│  │ /chat       │  │ /vehicles   │  │ /leads           │   │
│  └─────────────┘  └──────────────┘  └──────────────────┘   │
│                              │                              │
│                              ▼                              │
│  ┌─────────────────────────────────────────────────────┐   │
│  │              LangGraph Agent                         │   │
│  │  guardrails → intent → extractor → recommend → respond │
│  └─────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│                    Data Layer                              │
│  ┌─────────────────┐        ┌─────────────────────────┐   │
│  │  PostgreSQL     │        │  VinFast Catalog        │   │
│  │  - leads        │        │  - vehicles.json       │   │
│  │  - sessions     │        │  - variants            │   │
│  └─────────────────┘        └─────────────────────────┘   │
└─────────────────────────────────────────────────────────────┘
```

## 📁 Cấu trúc thư mục

```
P-088/
├── frontend/                    # React frontend
│   ├── src/
│   │   ├── api/               # API clients
│   │   ├── components/         # Reusable components
│   │   │   ├── AICopilot.tsx  # AI chat drawer
│   │   │   ├── HandoffModal.tsx# Lead capture form
│   │   │   └── ProfileCard.tsx # Profile summary
│   │   ├── pages/
│   │   │   ├── Catalog.tsx     # Vehicle listing
│   │   │   ├── Compare.tsx     # Vehicle comparison
│   │   │   ├── Profile.tsx     # Profile confirmation
│   │   │   └── Consultant.tsx  # Advisor dashboard
│   │   ├── store/             # Zustand state
│   │   └── services/          # API services
│   └── index.css              # Design system
│
├── src/                        # Python backend
│   ├── agents/                # LangGraph agent
│   │   ├── graph.py          # State graph
│   │   ├── state.py          # State schema
│   │   └── nodes/            # Agent nodes
│   │       ├── intent_node.py       # Intent classification
│   │       ├── extractor_node.py    # Profile extraction
│   │       ├── recommend_node.py    # Vehicle recommendation
│   │       └── respond_node.py      # Response generation
│   ├── api/                   # FastAPI routes
│   │   ├── routes.py         # Chat endpoint
│   │   ├── catalog_routes.py # Vehicle data
│   │   └── lead_routes.py    # Lead management
│   ├── services/              # Business logic
│   ├── models/               # Pydantic schemas
│   └── config.py             # Settings
│
├── data/
│   └── catalog/
│       └── vehicles.json     # VinFast vehicle data
│
├── tests/                    # Unit tests
├── docs/                    # Documentation
├── docker-compose.yml       # Container orchestration
└── Dockerfile              # Backend image
```

## 🔧 API Endpoints

### Chat API

**Sample cURL Request:**
```bash
curl -X POST "http://localhost:8000/api/v1/chat" \
     -H "Content-Type: application/json" \
     -d '{
           "message": "Tôi cần xe cho gia đình 5 người, ngân sách 700 triệu",
           "current_profile": {},
           "ui_context": {"page": "catalog"}
         }'
```

**JSON Payload:**
```http
POST /api/v1/chat
Content-Type: application/json

{
  "message": "Tôi cần xe cho gia đình 5 người, ngân sách 700 triệu",
  "current_profile": {...},
  "ui_context": {"page": "catalog"}
}
```

**Response:**
```json
{
  "response": "Dựa trên nhu cầu của bạn, tôi gợi ý các dòng xe sau...",
  "intent": "recommendation",
  "extracted_profile": {
    "budget_max_vnd": 700000000,
    "seat_count": 5,
    "usage": "family"
  },
  "recommendations": [...]
}
```

### Catalog API

| Method | Endpoint | Mô tả |
|--------|----------|-------|
| GET | `/api/v1/catalog/vehicles` | Danh sách xe |
| GET | `/api/v1/catalog/vehicles/{id}` | Chi tiết xe |
| GET | `/api/v1/catalog/compare?ids=x,y` | So sánh xe |

### Lead API

| Method | Endpoint | Mô tả |
|--------|----------|-------|
| POST | `/api/v1/leads` | Tạo lead mới |
| GET | `/api/v1/leads` | Danh sách leads |
| PATCH | `/api/v1/leads/{id}` | Cập nhật lead |

## 🎨 Design System

### Color Palette

```css
--navy: #071d3f        /* Primary dark */
--blue: #146cff       /* Primary accent */
--blue-light: #58a1ff /* Secondary accent */
--green: #16864b      /* Success */
--amber: #ad6800      /* Warning */
--red: #c53939        /* Error */
--ink: #0c1729        /* Text primary */
--muted: #657184      /* Text secondary */
```

### Typography

- **Font**: Inter (Google Fonts)
- **Headings**: 800 weight, -0.5px letter-spacing
- **Body**: 400 weight, 1.5 line-height

## 📊 Evaluation

Chạy golden case evaluation:

```bash
python scripts/run_golden_eval.py
```

Kết quả xem tại `eval/reports/golden_eval_report.md`

## 👥 Đội ngũ phát triển

| Thành viên | Vai trò | Phần việc |
|------------|---------|-----------|
| Nhật (PM) | Frontend Lead | UI/UX, AI Copilot, Compare Page |
| Sáng | Backend Lead | Lead API, Session, Docker |
| Nam | PO/Eval Lead | Golden Cases, Evaluation |

## 📄 License

MIT License - Sử dụng cho mục đích giáo dục.

---

<div align="center">
  <p>Made with ❤️ by Team P-088 for VinUni AI20K Build Phase</p>
</div>

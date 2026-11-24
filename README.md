# SolarMind AI — AI-Powered Solar Energy Analytics & Physics Platform

[![TypeScript](https://img.shields.io/badge/TypeScript-5.3-blue.svg)](https://www.typescriptlang.org/)
[![React](https://img.shields.io/badge/React-18.2-61dafb.svg)](https://reactjs.org/)
[![Node.js](https://img.shields.io/badge/Node.js-20.x-green.svg)](https://nodejs.org/)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.109-009688.svg)](https://fastapi.tiangolo.com/)
[![PyTorch](https://img.shields.io/badge/PyTorch-TorchVision-ee4c2c.svg)](https://pytorch.org/)
[![License](https://img.shields.io/badge/License-MIT-purple.svg)](LICENSE)

**SolarMind AI** is a portfolio-grade, interdisciplinary engineering platform integrating **Computer Vision**, **Photovoltaic Physics**, **Node.js Systems Architecture**, and a **Modern Bilingual React Web Client** (English & Arabic with full RTL layout) into one coherent product.

Rather than offering only a static presentation or prototype landing page, SolarMind AI is built as a complete full-stack monorepo featuring a real Node.js REST API, SQLite/PostgreSQL persistence via Prisma ORM, a dedicated Python AI/Physics microservice, rigorous physical equation solvers, testing suites, and containerized Docker Compose deployment.

---

## 1. Research Background & Context

The platform classifies photovoltaic module surface states into six standardized categories:

1. **Clean**: Nominal glass surface free of obstruction.
2. **Bird-Drop**: Localized organic fouling inducing hot-spot cell stress.
3. **Dusty**: Particulate soiling causing optical transmission attenuation.
4. **Snow-Covered**: Cryogenic blockage reducing power output to near zero.
5. **Electrical-Damage**: Internal junction anomalies, bypass diode faults, or PID.
6. **Physical-Damage**: Mechanical cell cracks, glass fractures, or delamination.

### Comparative Research Benchmarks
Evaluated on the *Solar Panel Images Clean and Faulty Images* dataset ([Kaggle Notebook](https://www.kaggle.com/code/alasaar/notebook6e9dbe5991)):

- **Fine-Tuned ResNet-50**: Reported validation accuracy **91.38%**
- **Soft Voting Ensemble**: Reported validation accuracy **90.23%**
- **Fine-Tuned EfficientNet-B0**: Reported validation accuracy **87.93%**
- **Tuned SVM**: Reported validation accuracy **71.84%**
- **Tuned XGBoost**: Reported validation accuracy **69.54%**
- **Tuned Random Forest**: Reported validation accuracy **67.24%**
- **Custom CNN (From Scratch)**: Reported validation accuracy **51.15%**

> [!NOTE]
> **Preserving Evaluation Context**: These figures reflect reported validation split exploration metrics from the author's research notebook. SolarMind AI preserves this context and never fabricates unverified test accuracy or confusion matrices when model artifacts are in development. When model weights are missing from `./weights/`, the platform runs in an explicitly labeled **`DEMO_MOCK_MODE`**.

---

## 2. Product Architecture & Workflow

```mermaid
graph TD
    User["Solar Operations Engineer / Technician"]
    
    subgraph Frontend ["Web Client (apps/web - Port 5173)"]
        UI["React 18 + Vite + Tailwind CSS"]
        I18n["Bilingual Localization (EN / AR with RTL)"]
        Charts["Recharts (I-V Curves, Diurnal Power, Defect Distribution)"]
    end

    subgraph Backend ["Node.js API Gateway (apps/api - Port 4000)"]
        Express["Express REST API"]
        Auth["JWT Authentication & RBAC"]
        Prisma["Prisma ORM"]
        Uploads["Validated File Storage (/uploads)"]
    end

    subgraph AIService ["AI & Physics Service (services/ai-physics - Port 8000)"]
        FastAPI["FastAPI Microservice"]
        Vision["PyTorch ResNet-50 / EfficientNet Pipeline"]
        Physics["First-Principles PV Physics Engine"]
        Mock["Transparent Fallback Mock Provider"]
    end

    subgraph Database ["Persistence Layer"]
        DB[(PostgreSQL / SQLite Storage)]
    end

    User --> UI
    UI --> Express
    Express --> Prisma
    Prisma --> DB
    Express --> FastAPI
    FastAPI --> Vision
    FastAPI --> Physics
    FastAPI --> Mock
```

---

## 3. Technology Stack

| Layer | Technologies |
|:---|:---|
| **Web Frontend** | React 18, TypeScript, Vite, Tailwind CSS, Recharts, Lucide Icons, React Router v6 |
| **Node.js API** | Node.js, Express, TypeScript, Prisma ORM, JWT, bcryptjs, Zod, Multer |
| **AI & Physics** | Python 3.11+, FastAPI, PyTorch, torchvision, Pillow, Pydantic, NumPy |
| **Database** | SQLite (Zero-config local development) / PostgreSQL 16 (Production) |
| **DevOps** | Docker, Docker Compose, Nginx, GitHub Actions CI readiness |

---

## 4. Key Functional Modules

### A. Professional Landing Page (`/`)
- Scientific value proposition, 6-class visual taxonomy, workflow architecture, and first-principles formula showcase.

### B. Overview Dashboard (`/dashboard`)
- Real-time asset counts, completed inspections, class distribution bar charts, system status indicators, and recent inspection log.
- Explicit labeling of simulated vs. measured telemetry.

### C. AI Inspection Studio (`/studio`)
- Drag-and-drop panel image upload (JPEG, PNG, WEBP, up to 10MB).
- Model selector: ResNet-50, Soft Ensemble, EfficientNet-B0.
- Optional coupled sensor input (Voltage, Current, Irradiance, Ambient Temperature).
- Class confidence visualization with probabilities breakdown for all 6 classes.
- Clear diagnostic disclaimer.

### D. Model Lab (`/models`)
- Comprehensive benchmark matrix of all 7 evaluated models.
- Accuracy comparisons, architectural parameters, input resolutions, and link to Kaggle code.

### E. Physics Lab (`/physics`)
- Interactive photovoltaic calculator implementing:
  1. $P = V \times I$ (Electrical Output Power)
  2. $P_{in} = G \times A$ (Incident Solar Radiant Power)
  3. $\eta = (P / P_{in}) \times 100\%$ (Conversion Efficiency)
  4. $T_{cell} = T_{amb} + ((NOCT - 20)/800) \times G$ (NOCT Cell Temperature Model)
  5. $P_{derated} = P \times [1 + \gamma \times (T_{cell} - 25)]$ (Thermal Derating)
- Parametric I-V and P-V curve visualization.
- Boundary sanity checks and Shockley-Queisser limit warnings (~33.7%).

### F. Solar Asset Management (`/assets`)
- Solar site registration (geographic coordinates, MW capacity).
- Panel module registration (manufacturer, STC power, surface area, temperature coefficient).
- Search and filtering across the module fleet.

### G. Performance Analytics (`/analytics`)
- Diurnal time-series graphs (Power vs Irradiance, Efficiency vs Cell Temperature).
- CSV export for on-site auditing.

### H. Inspection Reports (`/reports` & `/reports/:id`)
- Printable, formal engineering inspection sheet with unique identifiers, asset specs, AI diagnostics, physical calculations, recommendations, and legal engineering disclaimers.

### I. Settings & System Health (`/settings`)
- Microservice health probes, user session manager, API endpoint catalog, and instructions for deploying PyTorch weight files.

### J. Backend Highlights (`apps/api`)
- Versioned REST API under `/api/v1` with auth, sites, panels, inspections, analytics, physics, models and reports routes, plus a health endpoint that reports AI microservice status.
- Auth with bcrypt-hashed passwords, JWT tokens (7-day expiry) and a role field (ADMIN, ENGINEER, VIEWER). Request bodies are validated with Zod.
- Prisma relational model: users, solar sites, panels, inspections, predictions, measurements and maintenance records, with cascade deletes.
- Inspection upload pipeline: Multer with a 10MB limit and an image type allow-list (JPEG, PNG, WEBP, BMP), panel lookup, cleanup of rejected uploads, a call to the AI/physics service, and persisted results.
- Jest and Supertest test setup. Docker Compose for local deployment.

> **Demo scope:** this is a portfolio demo. Image classification runs in `DEMO_MOCK_MODE` when model weights are absent. Authentication and access settings (a development JWT secret fallback, roles chosen at registration, open CORS) are demo-grade and have not been hardened. This project is not production-ready.

---

## 5. Quickstart & Installation

### Prerequisites
- **Node.js** v18+ and **npm** v9+
- **Python** 3.10+ (optional if using Docker)
- **Docker & Docker Compose** (for containerized deployment)

### Option A: Local Development (Fastest)

#### 1. Setup Environment
```bash
cp .env.example .env
```

#### 2. Install & Run Node.js API
```bash
cd apps/api
npm install
npx prisma db push
npx tsx prisma/seed.ts
npm run dev
# API running on http://localhost:4000
```

#### 3. Install & Run Python AI/Physics Service (in a second terminal)
```bash
cd services/ai-physics
pip install -r requirements.txt
uvicorn app.main:app --port 8000 --reload
# Microservice running on http://localhost:8000
```

#### 4. Install & Run Web Client (in a third terminal)
```bash
cd apps/web
npm install
npm run dev
# Client running on http://localhost:5173
```

Open your browser to `http://localhost:5173`.

---

### Option B: Docker Compose Deployment

To build and run all services (Web, Node.js API, Python Microservice, and PostgreSQL) with a single command:

```bash
docker-compose up --build
```

- Web Client: `http://localhost`
- Node.js API: `http://localhost:4000`
- Python AI Service: `http://localhost:8000`
- API Health Check: `http://localhost:4000/api/v1/health`

---

## 6. Running Tests

### Node.js API Integration Tests
```bash
cd apps/api
npm test
```

### Python Physics & Vision Tests
```bash
cd services/ai-physics
pytest
```

---

## 7. Portfolio Case Study Summary

- **The Problem**: Solar operations managers frequently struggle to bridge high-resolution visual drone inspections with actual electrical production and physical performance losses.
- **Technical Decisions**:
  - A decoupled monorepo prevents blocking user traffic during heavy compute tensor evaluations.
  - A dual-language interface (English and Arabic with genuine RTL support) demonstrates global enterprise readiness.
  - Zero-dependency local fallback allows the UI to operate smoothly even before starting the Python service.
- **Scientific Foundation**: First-principles photovoltaic equations ensure that visual defect detection is always contextualized by actual solar irradiance, cell temperatures, and thermodynamic limits.
- **Limitations & Future Work**:
  - Incorporating edge TensorRT compilation for direct drone microcontroller deployment.
  - Adding automated infrared (IR) thermography stream alignment.

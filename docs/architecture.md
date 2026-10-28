# SolarMind AI — System Architecture & Engineering Blueprint

SolarMind AI is engineered as an interdisciplinary, decoupled monorepo designed to balance high-throughput mathematical & computer vision inference with secure enterprise REST APIs and a responsive scientific user interface.

---

## 1. High-Level System Architecture

The following diagram illustrates the interaction between clients, API gateways, database persistence, and Python microservices.

```mermaid
graph TD
    Client["React 18 + Vite Web Client<br/>(Bilingual EN/AR, Recharts, RTL)"]
    
    subgraph CoreBackend ["Node.js Application Gateway (Port 4000)"]
        API["Express Router & Controller Layer"]
        AuthMiddleware["JWT Authentication & RBAC"]
        ZodValidator["Zod Schema Validation Engine"]
        PrismaORM["Prisma Client ORM"]
        LocalStorage["Local / S3 Upload Directory"]
        API --> AuthMiddleware
        API --> ZodValidator
        API --> PrismaORM
        API --> LocalStorage
    end

    subgraph AIPrivateService ["Python AI & Physics Microservice (Port 8000)"]
        FastAPIApp["FastAPI Engine"]
        TorchPipeline["PyTorch Preprocessing & Tensor Pipeline<br/>(ResNet-50 / EfficientNet)"]
        PhysicsEngine["First-Principles PV Physics Engine<br/>(P=VI, Pin=GA, NOCT Derating)"]
        MockProvider["Transparent Mock/Demo Provider<br/>(Explicitly labeled when weights absent)"]
        FastAPIApp --> TorchPipeline
        FastAPIApp --> PhysicsEngine
        FastAPIApp --> MockProvider
    end

    subgraph DataTier ["Persistence Tier"]
        DB[(PostgreSQL / SQLite Storage)]
    end

    Client -->|HTTPS REST / Multi-part Uploads| API
    PrismaORM -->|SQL Queries & Migrations| DB
    API -->|Internal HTTP Orchestration| FastAPIApp
```

---

## 2. Service Responsibilities

### Web Application (`apps/web`)
- **Technology**: React 18, TypeScript, Vite, Tailwind CSS, Recharts, React Router v6.
- **Visual Identity**: Deep Navy (`#092328`), Teal (`#1AAE9F`), Light Gray (`#F4F7F8`), and Restrained Amber (`#F59E0B`).
- **Core Functionality**:
  - Full bilingual localization (English and Arabic) with bidirectional layout (`ltr` and `rtl`).
  - Interactive AI inspection studio with drag-and-drop image preview.
  - Photovoltaic physics lab with real-time recalculation of efficiency and I-V / P-V curve visualization.
  - Solar site and panel asset management.
  - Diurnal time-series analytics and CSV export.
  - Downloadable and printable formal engineering inspection reports.

### Node.js REST API (`apps/api`)
- **Technology**: Node.js, Express, TypeScript, Prisma ORM, JWT, bcryptjs, Zod.
- **Core Functionality**:
  - User authentication and role-based access control (Admin, Engineer, Viewer).
  - Asset management CRUD for solar sites, panel modules, and maintenance logs.
  - Safe multi-part image upload handling with mime-type and file-size constraints.
  - Orchestration with the Python AI microservice with transparent fallback if the service is unreachable.
  - Database schema migrations and deterministic data seeding.

### Python AI & Physics Microservice (`services/ai-physics`)
- **Technology**: Python 3.11+, FastAPI, PyTorch, torchvision, Pillow, Pydantic, NumPy.
- **Core Functionality**:
  - Deep learning computer vision inference across 6 standardized classes.
  - Automatic detection of model weight files in `./weights/`. If weights are missing, transparent execution in explicitly labeled `DEMO_MOCK_MODE`.
  - Rigorous physics calculations:
    - Electrical power ($P = V \times I$)
    - Radiant optical input ($P_{in} = G \times A$)
    - Conversion efficiency ($\eta = (P / P_{in}) \times 100\%$)
    - Thermal derating using King/NOCT method ($T_{cell} = T_{amb} + ((NOCT - 20) / 800) \times G$)
    - Shockley-Queisser thermodynamic boundary limit validation (~33.7%).

---

## 3. Data Integrity & Trust Model

In accordance with strict engineering standards:
1. **Measured Real-World Data**: Acquired from verified on-site field measurements.
2. **User-Entered Data**: Parameters input into simulation or inspection forms.
3. **Simulated / Demo Data**: Clearly tagged with `<DemoBadge type="simulated" />` or `<DemoBadge type="demo" />`.
4. **AI Predictions**: Indicated as decision-support heuristics, never presented as electrical safety warranties.
5. **Calculated Quantities**: Stored with explicit physical SI units ($V$, $A$, $W/m^2$, $m^2$, $W$, $kW$, $\%$).

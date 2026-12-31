# SolarMind AI

![SolarMind AI dashboard](docs/screenshots/dashboard-postgres.png)

[![TypeScript](https://img.shields.io/badge/TypeScript-5.3-3178c6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![React](https://img.shields.io/badge/React-18-61dafb?logo=react&logoColor=white)](https://react.dev/)
[![Node.js](https://img.shields.io/badge/Node.js-20-339933?logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.109-009688?logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16+-4169e1?logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![Prisma](https://img.shields.io/badge/Prisma-ORM-2d3748?logo=prisma&logoColor=white)](https://www.prisma.io/)

**Know what each panel is losing, and what it costs, before the output curve shows it.** SolarMind reads a photo of a module, names the surface condition, prices the loss in your own currency, and turns it into a work order with a date on it.

**[Live demo](https://solarmind-virid.vercel.app)** · **[API health](https://solarmind-virid.vercel.app/api/v1/health)** · **[API docs](docs/api.md)**

---

## The problem

Output can fall for weeks before anyone can say why. The inverter portal shows that a string is underperforming. It does not say whether that is dust, a cracked module or a loose connector, which module to send a technician to, or whether cleaning this week pays for itself.

So cleaning runs on a fixed calendar, technicians go to the loudest alarm instead of the costliest fault, and nobody can put a number on what the delay cost. That number is what the cleaning and fault screens in this product exist to produce.

---

## Screenshots

| AI Inspection Studio | Field inspection report |
|---|---|
| ![Inspection studio](docs/screenshots/ai-inspection-studio.png) | ![Inspection report](docs/screenshots/inspection-report.png) |

| Performance analytics | Overview dashboard |
|---|---|
| ![Analytics](docs/screenshots/analytics.png) | ![Dashboard](docs/screenshots/dashboard.png) |

---

## What it does

- **Asset registry** — solar sites with location and capacity, and panels with STC ratings, surface area and temperature coefficient. Every record belongs to the account that created it.
- **Inspection studio** — upload a panel photo (JPEG, PNG, WEBP, up to 10 MB), optionally attach live electrical readings, and get a condition classification plus the coupled physics calculation.
- **Cleaning decision** — how far each module sits from its own best observed output, the revenue lost per day, the cleaning interval that pays for itself, and the yearly cost of your current interval against that one. The gap is an indicator of soiling, not a measured soiling loss: that needs a clean reference module beside the array, and the screen says so.
- **Fault priorities** — every open defect priced from the day it was found, ranked by money, so the top row is the one to fix first. A defect stops costing money when the work order that fixes it is verified or cancelled.
- **Work orders** — created from a priority row, with an owner and a date, so the list reflects what was actually done rather than what was reported.
- **Companies and roles** — owner, admin, engineer and technician, each company's sites and records separate from every other company's.
- **Formal inspection reports** — a printable engineering sheet with the asset specification, the classification, the physical telemetry and the resulting efficiency.
- **Performance analytics** — power against irradiance, efficiency against cell temperature, and CSV export for offline analysis.
- **Physics lab** — an interactive photovoltaic calculator: `P = V·I`, `P_in = G·A`, `η = P/P_in × 100`, the NOCT cell-temperature model, thermal derating with the module coefficient, and I-V / P-V curve plotting.
- **Model lab** — the architectures explored during research, with the status of each in this build.
- **Bilingual interface** — English and Arabic with a real RTL layout, switchable at any time.

### The six surface conditions

| Condition | Meaning |
|---|---|
| Clean | Nominal glass, no obstruction |
| Bird-Drop | Localised organic fouling, hot-spot risk |
| Dusty | Particulate soiling, transmission loss |
| Snow-Covered | Coverage that drops output to near zero |
| Electrical-Damage | Junction, bypass-diode or PID faults |
| Physical-Damage | Cell cracks, glass fracture, delamination |

---

## Who it is for

- **O&M contractors** carrying availability or performance-ratio commitments: the tool protects a contractual number and produces the evidence when the owner asks why output dropped.
- **Asset owners** who need to audit what they pay an O&M provider for: is the cleaning interval right, is a fault being fixed or only being reported.
- **EPC and installers** who need a per-array condition record at handover.
- **Single-site operators** who need to know what to fix first, without a SCADA analyst.

---

## Architecture

```mermaid
flowchart TD
    U[Operations engineer] --> W

    subgraph W["Web client · apps/web · React + Vite"]
        UI[Dashboard, Studio, Reports, Analytics]
        I18N[EN / AR with RTL]
    end

    subgraph A["API · apps/api · Node.js + Express"]
        REST[REST /api/v1]
        AUTH[JWT auth + tenant scoping]
        ORM[Prisma ORM]
        UP[Validated upload pipeline]
    end

    subgraph P["AI and physics · services/ai-physics · FastAPI"]
        CLS[Image classification service]
        PHY[Photovoltaic physics engine]
    end

    DB[(PostgreSQL)]

    W -->|JSON + multipart| REST
    REST --> AUTH
    REST --> ORM
    REST --> UP
    ORM --> DB
    REST -->|HTTP| CLS
    REST -->|HTTP| PHY
```

Three services, one repository:

| Service | Path | Runtime | Port |
|---|---|---|---|
| Web client | `apps/web` | React 18, Vite, Tailwind, Recharts | 5173 |
| REST API | `apps/api` | Node.js 20, Express, Prisma | 4000 |
| AI and physics | `services/ai-physics` | Python 3.11, FastAPI, onnxruntime | 8000 |

The API owns the database and all access rules. The Python service is stateless: it classifies an image and solves the physics equations, and the API persists whatever comes back.

---

## Tech stack

| Layer | Stack |
|---|---|
| Frontend | React 18, TypeScript, Vite, Tailwind CSS, Recharts, React Router |
| API | Node.js 20, Express, TypeScript, Prisma ORM, Zod, Multer, JWT, bcrypt |
| Database | PostgreSQL (a free Neon database is enough) |
| AI and physics | Python 3.11, FastAPI, PyTorch, torchvision, Pillow, NumPy, Pydantic |
| Tests | Jest + Supertest (API), pytest (AI and physics) |
| Deployment | Docker Compose locally, Vercel for the live demo |

---

## Run it locally

**Prerequisites:** Node.js 18+, npm 9+, Python 3.10+, and a PostgreSQL database. A free [Neon](https://neon.tech) database works; copy its pooled connection string.

### 1. Environment

```bash
cp .env.example .env
```

Set at least:

```dotenv
DATABASE_URL="postgresql://user:password@host/solarmind?sslmode=require"
JWT_SECRET=<openssl rand -hex 32>
```

The API refuses to start without `JWT_SECRET`, and refuses keys that were ever published in this repository.

### 2. API

```bash
cd apps/api
npm install
npm run prisma:migrate      # prisma migrate deploy
npm run prisma:seed         # optional demo users
npm run dev                 # http://localhost:4000
```

### 3. AI and physics service

```bash
cd services/ai-physics
pip install -r requirements.txt
uvicorn app.main:app --port 8000 --reload
```

The classifier is a trained MobileNetV3-Small exported to ONNX and served through
`onnxruntime`, so the service runs inside a 512 MB free-tier container without
PyTorch. The weights and their model card live in `services/ai-physics/weights/`:

- `solarmind_mobilenetv3_small_v3.onnx` — the trained model (~6.4 MB); `solarmind_mobilenetv3_small_v2.onnx` is kept beside it for rollback
- `model_card.json` — classes, dataset, licence, split sizes and the measured
  validation/test metrics the API reports

`GET /health` says whether the model actually loaded (`model_available`,
`model_version`, `inference_runtime`). If the ONNX file is missing or fails to
load, `/predict` answers with `is_mock: true` and a status explaining why, and
never presents the heuristic fallback as a model prediction.

#### Retraining

```bash
cd services/ai-physics
# 1. Download the dataset (CC0, 6 classes) from
#    https://www.kaggle.com/datasets/ucimachinelearning/solar-panel-fault-dataset
#    and unzip it so the class folders sit under one directory.
# 1. Hash every source image, then build a deduplicated corpus across sources
python training/compute_hashes.py --source uci=/path/to/Solar_Panel_Fault_Dataset \
    --source roboflow=/path/to/roboflow_export --source hassan=/path/to/Faulty_solar_panel
python training/build_corpus.py --out corpus.json
# 2. Train (in-domain) and measure on the held-out split
python training/train.py --corpus corpus.json --out run --epochs 10
# 3. Export ONNX and rewrite the model card with the measured metrics
python training/export_onnx.py --run run --corpus corpus.json --out weights
```

`training/build_corpus.py` merges the sources and removes duplicates (MD5 plus
dHash distance 4), `training/train.py` writes a stratified 70/15/15 split and only
selects checkpoints on validation, and `training/export_onnx.py` exports the model
and writes `model_card.json` with the held-out numbers. `--mode cross` in
`training/train.py` trains without one source and tests on it, which is the honest
field estimate.

### 4. Web client

```bash
cd apps/web
npm install
npm run dev                 # http://localhost:5173
```

### Or with Docker Compose

```bash
docker-compose up --build
```

Web on `http://localhost`, API on `http://localhost:4000`, AI service on `http://localhost:8000`.

---

## Tests

```bash
# API: 36 integration tests (needs its own PostgreSQL database)
cd apps/api
TEST_DATABASE_URL="postgresql://user:password@host/solarmind_test?sslmode=require" npm test

# AI and physics
cd services/ai-physics && pytest
```

The API suite runs `prisma migrate deploy` against `TEST_DATABASE_URL` and writes only there; it never touches the development or production database. The tests cover registration and login rules, tenant isolation across every record type, the upload pipeline, and token handling.

---

## API overview

Base path: `/api/v1`. All routes except the public ones need `Authorization: Bearer <token>`.

| Method | Route | Purpose |
|---|---|---|
| `GET` | `/health` | API status plus AI service reachability |
| `POST` | `/auth/register` | Create an account (always the lowest role) |
| `POST` | `/auth/login` | Sign in, returns a JWT |
| `GET` | `/auth/me` | The signed-in account |
| `GET` `POST` | `/sites` | List or create solar sites |
| `GET` `PUT` `DELETE` | `/sites/:id` | Read, update or delete one site |
| `GET` `POST` | `/panels` | List or register panels |
| `GET` `PUT` | `/panels/:id` | Read or update one panel |
| `GET` `POST` | `/inspections` | List inspections, or upload one (multipart) |
| `GET` | `/inspections/:id` | One inspection with its prediction and measurements |
| `GET` | `/inspections/:id/image` | The stored photo, authenticated and ownership-checked |
| `GET` | `/reports/inspection/:id` | The engineering report for an inspection |
| `GET` | `/analytics/overview` | Counts, class distribution, system status |
| `GET` | `/analytics/time-series` | Telemetry series for the charts |
| `POST` | `/physics/calculate` | Efficiency, cell temperature, derated output |
| `POST` | `/physics/simulate-curves` | I-V and P-V curves |
| `GET` | `/models` | Model catalogue and its status |

Full request and response shapes: [`docs/api.md`](docs/api.md).

---

## Security

Multi-company by design: one account cannot reach another account's data.

- **Sign-in** — bcrypt password hashing, JWT access tokens with a unique `jti` and a 12-hour lifetime, and a minimum password length of 10 with a blocklist of published passwords.
- **Identity on every request** — the token proves the signature; the account row supplies the identity and role, so a deleted account or a changed role takes effect immediately.
- **Tenant isolation** — every site, panel, inspection, report and analytics query is scoped to the caller. A record outside that scope answers `404`, so existence is never leaked.
- **Registration cannot escalate** — a requested role is ignored; self-registration always creates the lowest-privileged account.
- **Rate limits** on sign-in and sign-up, per IP and per account.
- **Uploads are not public** — photos are served only by the authenticated, ownership-checked image route, after MIME and size validation.
- **CORS is an allowlist** from `CORS_ORIGINS`, never a wildcard, and the API sends standard security headers.
- **Secrets stay in the environment** — no default JWT key, no credentials in the repository or in the logs.

---

## Honest status

- **The deployed classifier ships with trained weights.** `services/ai-physics/weights/solarmind_mobilenetv3_small_v3.onnx` (6.4 MB, MobileNetV3-Small, ONNX opset 17) is served through `onnxruntime`; `GET /health` reports whether it loaded, and `/predict` answers with `is_mock: true` and a stated reason when it did not.
- **The numbers it reports are measured, not estimated.** v3 is trained on 3,756 deduplicated clusters of real photographs and scores 80.8% on the 99-image held-out in-domain split (macro F1 78.7%), 74.4% on the 117 images of a source it never saw (macro F1 60.6%), 83.4% on 374 held-out clean/dirty soiling photos, and 91.1% Clean recall on 45 held-out photographs of real clean installations. The last two are the ones that describe field behaviour; v2 scored 44.1% and 46.7% on them. Per-class metrics are in `services/ai-physics/weights/model_card.json`.
- **Published figures are labelled as published.** The Model Lab also lists third-party results from the original Kaggle study (ResNet-50 91.38%, soft-voting ensemble 90.23%, EfficientNet-B0 87.93%, SVM 71.84%, custom CNN 51.15%). They are context from another study on the same dataset, not measurements of this deployment.
- **The physics is real.** Every efficiency, cell-temperature and derating value comes from the equations above, computed from the numbers that were actually submitted.
- **Telemetry is simulated** where the interface says so; the analytics screen is labelled "Simulated Telemetry".

## Roadmap

- Retrain on a target site's own photos: the cross-source baseline is 74.4%, and site-specific imagery is how that goes higher.
- Chain results across the step-by-step pages so each step builds on the previous one.
- Compare an inspection against the previous one for the same panel and flag degradation over time.
- Add an infrared (IR) thermography view alongside the visible-light inspection.
- Edge export (TensorRT) for drone-side inference.

---

## Author

**Hady Sleam** — full-stack developer, computer vision and photovoltaic systems.

- GitHub: [@hadysleam-afk](https://github.com/hadysleam-afk)
- Portfolio: [hady-portfolio.pages.dev](https://hady-portfolio.pages.dev)

A working product with a public demo, a real classifier and a real database. It has not yet run on a customer's site; the first one-month pilot on a single site is the next step.

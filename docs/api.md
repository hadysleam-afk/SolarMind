# SolarMind AI — REST API Documentation

The SolarMind AI platform exposes a standardized RESTful API via the Node.js Express application gateway (Default: `http://localhost:4000/api/v1`), which coordinates with the internal Python AI & Physics Microservice (Default: `http://localhost:8000`).

---

## 1. Authentication Endpoints

### Register User
- **Endpoint**: `POST /api/v1/auth/register`
- **Body**:
  ```json
  {
    "name": "Hady Sleam (demo)",
    "email": "engineer@solarmind.ai",
    "password": "secure_password_123",
    "role": "ENGINEER"
  }
  ```
- **Response**: `201 Created` with JWT Bearer Token and User metadata.

### User Login
- **Endpoint**: `POST /api/v1/auth/login`
- **Body**:
  ```json
  {
    "email": "engineer@solarmind.ai",
    "password": "secure_password_123"
  }
  ```
- **Response**: `200 OK` with session token.

---

## 2. Inspections & AI Prediction Endpoints

### Submit Inspection Image & Run Inference
- **Endpoint**: `POST /api/v1/inspections`
- **Content-Type**: `multipart/form-data`
- **Parameters**:
  - `image` (File, required): Supported formats: JPEG, PNG, WEBP (Max 10 MB).
  - `panelId` (String, required): Target SolarPanel ID.
  - `modelName` (String, optional): `resnet50`, `ensemble`, or `efficientnet_b0` (Default: `resnet50`).
  - `notes` (String, optional): Inspector observation notes.
  - `voltage` (Float, optional): Operating DC voltage in Volts.
  - `current` (Float, optional): Operating DC current in Amperes.
  - `irradiance` (Float, optional): Solar plane-of-array irradiance in W/m².
  - `ambientTemp` (Float, optional): Ambient air temperature in °C.
- **Response**: `201 Created` containing persisted Inspection, Prediction, and optional Measurement records.

### List Inspections
- **Endpoint**: `GET /api/v1/inspections`
- **Query Params**: `panelId`, `predictedClass`, `status`, `page`, `limit`.
- **Response**: `200 OK` with paginated inspection items.

### Inspection Detail
- **Endpoint**: `GET /api/v1/inspections/:id`
- **Response**: `200 OK` with detailed prediction breakdown and telemetry.

---

## 3. Photovoltaic Physics Endpoints

### Calculate PV Physics
- **Endpoint**: `POST /api/v1/physics/calculate`
- **Content-Type**: `application/json`
- **Body**:
  ```json
  {
    "voltage": 34.5,
    "current": 8.0,
    "irradiance": 850.0,
    "panel_area": 1.95,
    "ambient_temp": 38.0,
    "noct": 45.0,
    "temp_coefficient": -0.38,
    "rated_power_watts": 400.0
  }
  ```
  `rated_power_watts` is the module's datasheet Pmax at STC. It is optional: without it the
  endpoint still answers, it just cannot report expected power or a performance ratio.
- **Response**: `200 OK`
  ```json
  {
    "success": true,
    "data": {
      "electrical_power_watts": 276.0,
      "electrical_power_kw": 0.276,
      "solar_input_power_watts": 1657.5,
      "solar_input_power_kw": 1.6575,
      "instantaneous_efficiency_percent": 16.65,
      "cell_temperature_celsius": 64.6,
      "temperature_factor": 0.8497,
      "stc_equivalent_power_watts": 324.83,
      "stc_equivalent_efficiency_percent": 19.6,
      "thermal_loss_watts": 48.83,
      "expected_power_watts": 288.89,
      "performance_ratio": 0.955,
      "is_physically_viable": true,
      "exceeds_shockley_queisser": false,
      "notes": [
        "Cell temperature estimated at 64.6°C (+39.6°C above STC). The measurement already lost about 48.8W to that heat (equivalent to 324.8W at 25°C cells).",
        "Performance ratio 0.955: the module is producing 4.5% less than its own datasheet predicts at 850 W/m² and 64.6°C. Soiling, shading, mismatch and degradation all sit inside that gap; separating them needs a clean reference module."
      ]
    }
  }
  ```

  **How the temperature figures are derived.** `V × I` is the power the module produces
  *at its current cell temperature*, so the thermal effect is already inside the
  measurement. The temperature factor `f_T = 1 + γ/100 × (T_cell − 25)` normalises the
  measurement back to 25 °C cells by **dividing**: `stc_equivalent_power_watts = P_out / f_T`,
  and `thermal_loss_watts` is the difference. Multiplying `P_out` by `f_T` would subtract the
  same heat twice and report a power the module never made. `expected_power_watts` is what
  the rated module should produce at this irradiance and cell temperature, and
  `performance_ratio` is the measured power over it.

### Parametric I-V / P-V Curves
- **Endpoint**: `POST /api/v1/physics/simulate-curves`
- **Body**:
  ```json
  {
    "v_oc": 49.5,
    "i_sc": 13.8,
    "v_mp": 41.2,
    "i_mp": 12.8,
    "irradiance": 1000.0,
    "num_points": 50
  }
  ```
- **Response**: `200 OK` with curve coordinates array.

---

## 4. Asset Management Endpoints

- `GET /api/v1/sites`: List registered solar sites.
- `POST /api/v1/sites`: Create solar site.
- `GET /api/v1/sites/:id`: Get site detail and modules.
- `GET /api/v1/panels`: List solar panels with site and status filters.
- `POST /api/v1/panels`: Register new photovoltaic module.

---

## 5. Analytics & Reports Endpoints

- `GET /api/v1/analytics/overview`: High-level operations metrics, class distribution, and health.
- `GET /api/v1/analytics/time-series`: Diurnal electrical and meteorological telemetry series.
- `GET /api/v1/reports/inspection/:id`: Formal structured engineering inspection report data.
- `GET /api/v1/models`: Catalog of evaluated benchmark models and runtime status.
- `GET /api/v1/health`: Real-time health check across Node.js API, database, and Python microservice.

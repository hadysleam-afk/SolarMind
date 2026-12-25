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
    "voltage": 41.2,
    "current": 12.8,
    "irradiance": 1000.0,
    "panel_area": 2.58,
    "ambient_temp": 30.0,
    "noct": 45.0,
    "temp_coefficient": -0.38
  }
  ```
- **Response**: `200 OK`
  ```json
  {
    "success": true,
    "data": {
      "electrical_power_watts": 527.36,
      "electrical_power_kw": 0.5274,
      "solar_input_power_watts": 2580.0,
      "solar_input_power_kw": 2.58,
      "instantaneous_efficiency_percent": 20.44,
      "cell_temperature_celsius": 61.2,
      "temp_adjusted_power_watts": 454.85,
      "temp_adjusted_efficiency_percent": 17.63,
      "thermal_loss_watts": 72.51,
      "is_physically_viable": true,
      "exceeds_shockley_queisser": false,
      "notes": [
        "Cell temperature estimated at 61.2°C (+36.2°C above STC), causing 72.5W thermal power derating."
      ]
    }
  }
  ```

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

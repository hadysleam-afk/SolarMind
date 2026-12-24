"""
SolarMind AI - AI and Physics Microservice
==========================================
FastAPI application providing:
1. Deep learning computer vision inference for solar panel fault classification
2. First-principles photovoltaic physics calculations
3. Physical I-V and P-V curve modeling
4. Model benchmarks and transparent system health checks
"""

import os
import math
from typing import Dict, Any, List, Optional
from fastapi import FastAPI, UploadFile, File, Form, HTTPException, Query, status
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from app.physics import (
    PhysicsInput,
    PhysicsResult,
    calculate_photovoltaics
)
from app.classifier import (
    classifier_instance,
    CLASSES,
    PredictionResult,
    ONNX_AVAILABLE,
    MODEL_FILE,
)

app = FastAPI(
    title="SolarMind AI - AI & Physics Service",
    description=(
        "Production-grade microservice combining deep learning computer vision "
        "and first-principles photovoltaic physics analytics."
    ),
    version="1.0.0",
    docs_url="/docs",
    redoc_url="/redoc"
)

# CORS: an explicit allowlist, never a wildcard with credentials.
#
# The Node API calls this service server-to-server, so it needs no browser origin at
# all. Set CORS_ORIGINS to a comma-separated list only if a browser must call this
# service directly. Without it, local development origins are allowed and a deployed
# environment allows none.
def _cors_origins() -> List[str]:
    configured = [origin.strip() for origin in os.environ.get("CORS_ORIGINS", "").split(",") if origin.strip()]
    if configured:
        return configured
    if os.environ.get("NODE_ENV", "").lower() == "production":
        return []
    return ["http://localhost:5173", "http://127.0.0.1:5173", "http://localhost:4000"]


app.add_middleware(
    CORSMiddleware,
    allow_origins=_cors_origins(),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

MAX_UPLOAD_SIZE_BYTES = 10 * 1024 * 1024  # 10 MB
ALLOWED_MIME_TYPES = ["image/jpeg", "image/png", "image/webp", "image/bmp"]


class HealthResponse(BaseModel):
    status: str
    service: str
    version: str
    supported_classes: List[str]
    model_available: bool
    model_version: str
    model_file: str
    model_bytes: int
    inference_runtime: str
    onnxruntime_available: bool
    load_error: Optional[str] = None
    trained_at: Optional[str] = None
    dataset: Optional[str] = None
    license: Optional[str] = None
    measured_test_accuracy: Optional[float] = None
    measured_test_macro_f1: Optional[float] = None
    measured_test_samples: Optional[int] = None
    mock_fallback_enabled: bool = True
    # Backwards-compatible aliases kept for older clients.
    torch_available: bool = False
    weights_available: Dict[str, bool] = {}


class CurveSimulationInput(BaseModel):
    v_oc: float = Field(48.5, description="Open-circuit voltage (V)")
    i_sc: float = Field(11.2, description="Short-circuit current (A)")
    v_mp: float = Field(40.8, description="Maximum power voltage (V)")
    i_mp: float = Field(10.5, description="Maximum power current (A)")
    irradiance: float = Field(1000.0, description="Plane of array irradiance (W/m²)")
    num_points: int = Field(50, description="Number of curve points to generate (20-100)")


class CurveDataPoint(BaseModel):
    voltage: float
    current: float
    power: float


class CurveSimulationResult(BaseModel):
    v_oc: float
    i_sc: float
    v_mp: float
    i_mp: float
    p_max: float
    fill_factor_percent: float
    is_simulated: bool
    points: List[CurveDataPoint]


@app.get("/health", response_model=HealthResponse)
def get_health():
    """Service health plus the live state of the trained classifier."""
    info = classifier_instance.health_info()
    return HealthResponse(
        status="healthy",
        service="SolarMind AI Physics & Vision Service",
        version="1.1.0",
        supported_classes=classifier_instance.classes,
        torch_available=False,
        weights_available={MODEL_FILE: info["model_available"]},
        mock_fallback_enabled=True,
        **info,
    )


@app.get("/models")
def get_model_benchmarks():
    """
    The classifier actually deployed here, with the metrics measured on the
    held-out test split, plus external published benchmarks for context.
    """
    info = classifier_instance.health_info()
    card = classifier_instance.card or {}
    metrics = card.get("metrics", {}) or {}
    test = metrics.get("test", {}) or {}
    val = metrics.get("val", {}) or {}

    deployed = {
        # Derived from the model card, so a new version cannot leave a stale key behind.
        "key": f"solarmind_mobilenetv3_small_{str(info['model_version']).rsplit('-', 1)[-1]}",
        "name": card.get("name", "SolarMind MobileNetV3-Small (6-class)"),
        "architecture": card.get("architecture", "MobileNetV3-Small (ImageNet pre-trained, fine-tuned)"),
        "runtime": "onnxruntime",
        "weights_file": MODEL_FILE,
        "weights_present": info["model_available"],
        "status": "DEPLOYED" if info["model_available"] else "MISSING_WEIGHTS",
        "model_version": info["model_version"],
        "input_resolution": f"{card.get('input_size', 224)}x{card.get('input_size', 224)} RGB",
        "parameters": card.get("parameters"),
        "model_bytes": info["model_bytes"],
        "trained_at": card.get("trained_at"),
        "dataset": card.get("dataset"),
        "license": card.get("license"),
        "license_note": card.get("license_note"),
        "splits": card.get("splits"),
        "measured_val_accuracy": val.get("accuracy"),
        "measured_test_accuracy": test.get("accuracy"),
        "measured_test_macro_f1": test.get("macro_f1"),
        "measured_test_samples": test.get("samples"),
        "per_class_test": test.get("per_class"),
        "confusion_matrix_test": test.get("confusion_matrix"),
        # Measured on a whole source the model never saw in training (see the model card).
        "cross_dataset": metrics.get("cross_dataset"),
        "evaluation_note": card.get("evaluation_note"),
    }

    return {
        "count": 1,
        "classes": classifier_instance.classes,
        "deployed_model": deployed,
        "models": [deployed],
        "external_benchmarks": card.get("external_benchmarks", []),
        "evaluation_dataset_note": (
            "The deployed model's figures are measured by the training pipeline on a "
            "held-out test split that was never used for training or model selection. "
            "External benchmarks are published third-party results on similar data and "
            "are not measurements of this deployment."
        ),
    }


@app.get("/model-card")
def get_model_card():
    """Raw model card for the deployed classifier (empty when no model is installed)."""
    if not classifier_instance.card:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No model card found next to the ONNX weights.",
        )
    return classifier_instance.card


@app.post("/predict", response_model=PredictionResult)
async def predict_image(
    file: UploadFile = File(...),
    model: str = Form("resnet50")
):
    """
    Upload an inspection image and obtain fault classification predictions.

    Runs the trained ONNX model through onnxruntime and reports its version in
    `model_version`. When the model file is absent or fails to load, the response
    is explicitly labelled `is_mock: true` with a status explaining why.
    """
    if file.content_type not in ALLOWED_MIME_TYPES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unsupported file format '{file.content_type}'. Allowed formats: JPEG, PNG, WEBP, BMP."
        )

    contents = await file.read()
    if len(contents) > MAX_UPLOAD_SIZE_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"Uploaded file size ({len(contents) / (1024*1024):.2f} MB) exceeds maximum limit of 10 MB."
        )

    try:
        result = classifier_instance.predict(contents, model_name=model)
        return result
    except ValueError as ve:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(ve))
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Inference execution failure: {str(e)}"
        )


@app.post("/physics/calculate", response_model=PhysicsResult)
def calculate_physics(payload: PhysicsInput):
    """
    Computes rigorous photovoltaic physics metrics:
    - Electrical power (P = V * I)
    - Solar radiant input power (P_in = G * A)
    - Instantaneous conversion efficiency (eta)
    - NOCT-based cell temperature derating
    - Physical validity and Shockley-Queisser checks
    """
    try:
        return calculate_photovoltaics(payload)
    except ZeroDivisionError as zde:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(zde))
    except ValueError as ve:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(ve))
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Physics computation error: {str(e)}"
        )


@app.post("/physics/simulate-curves", response_model=CurveSimulationResult)
def simulate_iv_pv_curves(payload: CurveSimulationInput):
    """
    Simulates physical Current-Voltage (I-V) and Power-Voltage (P-V) characteristic
    curves using standard photovoltaic parametric equations.
    """
    if payload.v_oc <= payload.v_mp:
        raise HTTPException(status_code=400, detail="Open circuit voltage (Voc) must be strictly greater than Vmp.")
    if payload.i_sc <= payload.i_mp:
        raise HTTPException(status_code=400, detail="Short circuit current (Isc) must be strictly greater than Imp.")

    p_max = payload.v_mp * payload.i_mp
    fill_factor = (p_max / (payload.v_oc * payload.i_sc)) * 100.0

    points: List[CurveDataPoint] = []
    num_steps = max(20, min(100, payload.num_points))

    # Single-diode approximation curve modeling
    # Irradiance scaling factor (relative to 1000 W/m² STC)
    g_ratio = max(0.1, payload.irradiance / 1000.0)
    effective_isc = payload.i_sc * g_ratio

    # Knee sharpness parameter based on fill factor
    knee_exponent = max(3.0, min(12.0, fill_factor / 8.0))

    for step in range(num_steps + 1):
        v = (step / num_steps) * payload.v_oc
        
        # Characteristic solar cell equation approximation:
        # I(V) approx I_sc * [1 - (V/V_oc)^m]
        v_ratio = v / payload.v_oc
        i_val = max(0.0, effective_isc * (1.0 - math.pow(v_ratio, knee_exponent)))
        p_val = v * i_val

        points.append(CurveDataPoint(
            voltage=round(v, 2),
            current=round(i_val, 3),
            power=round(p_val, 2)
        ))

    return CurveSimulationResult(
        v_oc=round(payload.v_oc, 2),
        i_sc=round(effective_isc, 3),
        v_mp=round(payload.v_mp, 2),
        i_mp=round(payload.i_mp * g_ratio, 3),
        p_max=round(p_max * g_ratio, 2),
        fill_factor_percent=round(fill_factor, 2),
        is_simulated=True,
        points=points
    )

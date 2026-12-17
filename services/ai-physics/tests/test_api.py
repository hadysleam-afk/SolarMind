"""
SolarMind AI - FastAPI Integration Tests
"""

import io
from fastapi.testclient import TestClient
from PIL import Image
from app.main import app
from app.classifier import classifier_instance

client = TestClient(app)

CLASS_NAMES = [
    "Clean", "Bird-Drop", "Dusty", "Snow-Covered", "Electrical-Damage", "Physical-Damage"
]


def _jpeg(color=(30, 45, 90)):
    img = Image.new("RGB", (224, 224), color=color)
    buf = io.BytesIO()
    img.save(buf, format="JPEG")
    buf.seek(0)
    return buf


def test_health_endpoint():
    response = client.get("/health")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "healthy"
    assert data["supported_classes"] == CLASS_NAMES
    assert data["inference_runtime"] in ("onnxruntime", "none")
    # A model can only be reported as available if onnxruntime actually loaded it.
    if data["model_available"]:
        assert data["inference_runtime"] == "onnxruntime"
        assert data["model_version"] != "none"


def test_models_endpoint_reports_deployed_model():
    response = client.get("/models")
    assert response.status_code == 200
    data = response.json()
    deployed = data["deployed_model"]
    assert deployed["weights_file"].endswith(".onnx")
    assert deployed["status"] in ("DEPLOYED", "MISSING_WEIGHTS")
    if deployed["weights_present"]:
        # Numbers are only ever reported from the model card written by training.
        assert deployed["measured_test_accuracy"] is not None
        assert 0.0 < deployed["measured_test_accuracy"] <= 1.0
    else:
        assert deployed["measured_test_accuracy"] is None


def test_model_card_endpoint():
    response = client.get("/model-card")
    assert response.status_code in (200, 404)
    if response.status_code == 200:
        card = response.json()
        assert card["classes"] == CLASS_NAMES


def test_physics_calculate_endpoint():
    payload = {
        "voltage": 38.5,
        "current": 9.8,
        "irradiance": 950.0,
        "panel_area": 1.95,
        "ambient_temp": 28.0,
        "noct": 45.0,
        "temp_coefficient": -0.38
    }
    response = client.post("/physics/calculate", json=payload)
    assert response.status_code == 200
    data = response.json()
    assert data["electrical_power_watts"] == round(38.5 * 9.8, 2)
    assert data["instantaneous_efficiency_percent"] > 0
    assert "cell_temperature_celsius" in data


def test_predict_reports_truthful_mode():
    response = client.post(
        "/predict",
        files={"file": ("test_panel.jpg", _jpeg(), "image/jpeg")},
        data={"model": "default"}
    )
    assert response.status_code == 200
    data = response.json()
    assert data["predicted_class"] in CLASS_NAMES
    assert len(data["probabilities"]) == 6
    assert 0.0 < data["confidence"] <= 1.0
    assert data["inference_time_ms"] >= 0.0

    if data["is_mock"]:
        assert data["status"].startswith("DEMO_MOCK_MODE")
        assert data["model_version"] == "none"
        assert data["runtime"] == "none"
    else:
        assert data["status"] == "REAL_INFERENCE"
        assert data["runtime"] == "onnxruntime"
        assert data["model_version"] != "none"
        assert data["weights_available"] is True


def test_predict_is_deterministic_when_model_is_loaded():
    if not classifier_instance.model_available:
        return  # nothing to assert in demo mode
    first = client.post("/predict", files={"file": ("a.jpg", _jpeg((120, 130, 140)), "image/jpeg")}).json()
    second = client.post("/predict", files={"file": ("b.jpg", _jpeg((120, 130, 140)), "image/jpeg")}).json()
    assert first["predicted_class"] == second["predicted_class"]
    assert first["probabilities"] == second["probabilities"]

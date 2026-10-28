"""
SolarMind AI - FastAPI Integration Tests
"""

import io
from fastapi.testclient import TestClient
from PIL import Image
from app.main import app

client = TestClient(app)


def test_health_endpoint():
    response = client.get("/health")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "healthy"
    assert "supported_classes" in data
    assert len(data["supported_classes"]) == 6


def test_models_endpoint():
    response = client.get("/models")
    assert response.status_code == 200
    data = response.json()
    assert "models" in data
    assert len(data["models"]) >= 7
    # Verify ResNet-50 has 91.38 reported accuracy
    resnet = next(m for m in data["models"] if m["key"] == "resnet50")
    assert resnet["reported_val_accuracy"] == 91.38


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


def test_predict_image_demo_fallback():
    # Create simple dummy RGB image in memory
    img = Image.new("RGB", (224, 224), color=(30, 45, 90))
    img_byte_arr = io.BytesIO()
    img.save(img_byte_arr, format="JPEG")
    img_byte_arr.seek(0)

    response = client.post(
        "/predict",
        files={"file": ("test_panel.jpg", img_byte_arr, "image/jpeg")},
        data={"model": "resnet50"}
    )
    assert response.status_code == 200
    data = response.json()
    assert data["predicted_class"] in [
        "Clean", "Bird-Drop", "Dusty", "Snow-Covered", "Electrical-Damage", "Physical-Damage"
    ]
    assert data["confidence"] > 0.0
    assert len(data["probabilities"]) == 6
    # Note: When weights are missing, is_mock must be True
    assert data["is_mock"] is True
    assert "DEMO_MOCK_MODE" in data["status"]

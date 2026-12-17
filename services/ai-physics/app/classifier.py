"""
SolarMind AI - Computer Vision Classifier
=========================================
Classifies solar panel inspection images into the 6 canonical surface classes:
Clean, Bird-Drop, Dusty, Snow-Covered, Electrical-Damage, Physical-Damage.

The deployed model is a MobileNetV3-Small backbone fine-tuned on the 6 classes and
exported to ONNX (see weights/model_card.json for the exact version, training data,
split sizes and measured metrics). Inference runs through onnxruntime, so the
service fits a 512 MB container without PyTorch.

Honesty rules enforced here:
- Real inference is reported only when the ONNX model actually loaded and ran.
- If the model file is missing or fails to load, the service answers in an
  explicitly labelled DEMO_MOCK mode (is_mock=True) and never presents a
  heuristic output as a model prediction.
- Accuracy figures come from the model card, which is written by the training
  pipeline from the held-out test split. Nothing is hardcoded here.
"""

import io
import json
import os
import time
from typing import Any, Dict, List, Optional, Tuple

from PIL import Image, ImageOps
import numpy as np
from pydantic import BaseModel

# Canonical class order. Index i of this list is the model's output index i.
CLASSES: List[str] = [
    "Clean",
    "Bird-Drop",
    "Dusty",
    "Snow-Covered",
    "Electrical-Damage",
    "Physical-Damage",
]

CLASS_DESCRIPTIONS: Dict[str, str] = {
    "Clean": "Nominal operational state. Panel surface is free of major obstruction or physical damage.",
    "Bird-Drop": "Localized organic fouling causing hot-spot risk and localized cell bypass activation.",
    "Dusty": "Uniform or scattered particulate deposition causing irradiance attenuation and optical reflectance.",
    "Snow-Covered": "Cryospheric accumulation obstructing incident photons and reducing power generation to near zero.",
    "Electrical-Damage": "Internal electrical anomaly, potential bypass diode failure, PID, or hot-spot cell degradation.",
    "Physical-Damage": "Mechanical fracture, glass breakage, cell crack, microcracking, or delamination.",
}

MODEL_FILE = "solarmind_mobilenetv3_small_v1.onnx"
CARD_FILE = "model_card.json"

# weights/ sits at the service root, next to app/.
_SERVICE_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DEFAULT_MODEL_DIR = os.environ.get("MODEL_DIR") or os.path.join(_SERVICE_ROOT, "weights")

ONNX_AVAILABLE = False
try:  # onnxruntime is the only runtime needed in production
    import onnxruntime as ort

    ONNX_AVAILABLE = True
except ImportError:  # pragma: no cover - exercised only when the dep is absent
    ort = None  # type: ignore


class PredictionResult(BaseModel):
    model_name: str
    model_architecture: str
    model_version: str
    model_file: Optional[str] = None
    runtime: str
    requested_model: str
    predicted_class: str
    class_index: int
    confidence: float
    probabilities: Dict[str, float]
    class_description: str
    inference_time_ms: float
    is_mock: bool
    status: str
    weights_available: bool
    diagnostic_disclaimer: str = (
        "SolarMind AI image classification is a decision-support indicator, "
        "not a certified electrical diagnostic system. Physical measurements and on-site "
        "inspections are required to confirm operational safety."
    )


class SolarClassifier:
    def __init__(self, model_dir: Optional[str] = None):
        self.model_dir = model_dir or DEFAULT_MODEL_DIR
        self.model_path = os.path.join(self.model_dir, MODEL_FILE)
        self.card: Dict[str, Any] = self._load_card()
        self.classes: List[str] = list(self.card.get("classes") or CLASSES)
        self.session: Any = None
        self.load_error: Optional[str] = None
        self.input_size: int = int(self.card.get("input_size") or 224)
        self.mean = np.array([0.485, 0.456, 0.406], dtype=np.float32)
        self.std = np.array([0.229, 0.224, 0.225], dtype=np.float32)
        self._load_model()

    # ------------------------------------------------------------------ setup
    def _load_card(self) -> Dict[str, Any]:
        path = os.path.join(self.model_dir, CARD_FILE)
        try:
            with open(path, "r", encoding="utf-8") as fh:
                return json.load(fh)
        except Exception:
            return {}

    def _load_model(self) -> None:
        if not ONNX_AVAILABLE:
            self.load_error = "onnxruntime is not installed"
            return
        if not os.path.isfile(self.model_path):
            self.load_error = f"model file not found: {os.path.basename(self.model_path)}"
            return
        try:
            so = ort.SessionOptions()
            so.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_ALL
            self.session = ort.InferenceSession(
                self.model_path, sess_options=so, providers=["CPUExecutionProvider"]
            )
        except Exception as exc:  # corrupt file, unsupported ops, OOM...
            self.session = None
            self.load_error = f"failed to load ONNX model: {exc}"

    def reload(self) -> Dict[str, Any]:
        """Re-scan the weights directory (used by the health endpoint)."""
        self.card = self._load_card()
        self.classes = list(self.card.get("classes") or CLASSES)
        self.input_size = int(self.card.get("input_size") or 224)
        self.session = None
        self.load_error = None
        self._load_model()
        return self.health_info()

    @property
    def model_available(self) -> bool:
        return self.session is not None

    @property
    def model_version(self) -> str:
        return str(self.card.get("version") or ("unversioned" if self.model_available else "none"))

    @property
    def model_name(self) -> str:
        return str(self.card.get("name") or "SolarMind MobileNetV3-Small (6-class)")

    @property
    def model_architecture(self) -> str:
        return str(self.card.get("architecture") or "MobileNetV3-Small (ONNX)")

    def health_info(self) -> Dict[str, Any]:
        metrics = self.card.get("metrics", {}) or {}
        test = metrics.get("test", {}) or {}
        return {
            "model_available": self.model_available,
            "model_version": self.model_version if self.model_available else "none",
            "model_file": MODEL_FILE,
            "model_bytes": os.path.getsize(self.model_path) if os.path.isfile(self.model_path) else 0,
            "onnxruntime_available": ONNX_AVAILABLE,
            "load_error": self.load_error,
            "inference_runtime": "onnxruntime" if self.model_available else "none",
            "trained_at": self.card.get("trained_at"),
            "dataset": self.card.get("dataset"),
            "license": self.card.get("license"),
            "measured_test_accuracy": test.get("accuracy"),
            "measured_test_macro_f1": test.get("macro_f1"),
            "measured_test_samples": test.get("samples"),
        }

    # -------------------------------------------------------------- inference
    def preprocess_image(self, image_bytes: bytes) -> Image.Image:
        try:
            image = Image.open(io.BytesIO(image_bytes))
            image.verify()
            image = Image.open(io.BytesIO(image_bytes))
            image = ImageOps.exif_transpose(image).convert("RGB")
            return image
        except Exception as exc:
            raise ValueError(f"Invalid or corrupted image format: {exc}")

    def _to_tensor(self, image: Image.Image) -> np.ndarray:
        """Resize shorter side -> center crop -> ImageNet normalisation.

        Kept deliberately identical to the preprocessing used to produce the
        measured metrics in weights/model_card.json.
        """
        size = self.input_size
        w, h = image.size
        short = int(round(size * 1.14))  # 255 for 224
        if w <= h:
            nw, nh = short, max(short, int(round(h * short / w)))
        else:
            nh, nw = short, max(short, int(round(w * short / h)))
        image = image.resize((nw, nh), Image.BILINEAR)
        left = (nw - size) // 2
        top = (nh - size) // 2
        image = image.crop((left, top, left + size, top + size))
        arr = np.asarray(image, dtype=np.float32) / 255.0
        arr = (arr - self.mean) / self.std
        arr = np.transpose(arr, (2, 0, 1))[None, ...]
        return np.ascontiguousarray(arr, dtype=np.float32)

    def predict(self, image_bytes: bytes, model_name: str = "default") -> PredictionResult:
        start = time.perf_counter()
        image = self.preprocess_image(image_bytes)
        requested = model_name or "default"

        if self.model_available:
            try:
                tensor = self._to_tensor(image)
                logits = self.session.run(None, {self.session.get_inputs()[0].name: tensor})[0][0]
                probs_arr = self._softmax(np.asarray(logits, dtype=np.float64))
                idx = int(np.argmax(probs_arr))
                elapsed = (time.perf_counter() - start) * 1000.0
                probs = {self.classes[i]: round(float(probs_arr[i]), 4) for i in range(len(self.classes))}
                predicted = self.classes[idx]
                return PredictionResult(
                    model_name=self.model_name,
                    model_architecture=self.model_architecture,
                    model_version=self.model_version,
                    model_file=MODEL_FILE,
                    runtime="onnxruntime",
                    requested_model=requested,
                    predicted_class=predicted,
                    class_index=idx,
                    confidence=round(float(probs_arr[idx]), 4),
                    probabilities=probs,
                    class_description=CLASS_DESCRIPTIONS.get(predicted, ""),
                    inference_time_ms=round(elapsed, 2),
                    is_mock=False,
                    status="REAL_INFERENCE",
                    weights_available=True,
                )
            except Exception as exc:  # never fake a result on inference failure
                self.load_error = f"inference failed: {exc}"

        # Explicit, clearly labelled fallback. No model claims are made here.
        probs, idx = self._generate_transparent_mock_probabilities(image)
        elapsed = (time.perf_counter() - start) * 1000.0
        predicted = CLASSES[idx]
        reason = self.load_error or "no trained model file present"
        return PredictionResult(
            model_name="DEMO heuristic (no trained model loaded)",
            model_architecture="Colour-histogram heuristic, not a trained network",
            model_version="none",
            model_file=None,
            runtime="none",
            requested_model=requested,
            predicted_class=predicted,
            class_index=idx,
            confidence=round(probs[predicted], 4),
            probabilities={k: round(v, 4) for k, v in probs.items()},
            class_description=CLASS_DESCRIPTIONS[predicted],
            inference_time_ms=round(elapsed, 2),
            is_mock=True,
            status=f"DEMO_MOCK_MODE ({reason})",
            weights_available=False,
        )

    @staticmethod
    def _softmax(x: np.ndarray) -> np.ndarray:
        e = np.exp(x - np.max(x))
        return e / e.sum()

    # ------------------------------------------------------------ demo branch
    def _generate_transparent_mock_probabilities(
        self, image: Image.Image
    ) -> Tuple[Dict[str, float], int]:
        """Deterministic colour heuristics used only when no model is loaded.

        Every response built from this path is flagged is_mock=True.
        """
        small = image.resize((64, 64))
        arr = np.asarray(small, dtype=np.float64)
        avg_r, avg_g, avg_b = arr[..., 0].mean(), arr[..., 1].mean(), arr[..., 2].mean()
        luminance = 0.299 * avg_r + 0.587 * avg_g + 0.114 * avg_b

        scores = [0.1] * len(CLASSES)
        if luminance > 190 and avg_b > 180:
            scores[3] += 1.8  # Snow-Covered
        elif avg_r > 120 and avg_g > 100 and avg_b < 90:
            scores[2] += 1.6  # Dusty
        elif luminance < 80 and avg_b > avg_r:
            scores[0] += 1.7  # Clean
        elif avg_r > avg_b + 30:
            scores[4] += 1.5  # Electrical-Damage
        elif (avg_r + avg_g + avg_b) % 2 == 0:
            scores[1] += 1.3  # Bird-Drop
        else:
            scores[5] += 1.4  # Physical-Damage

        probs = self._softmax(np.array(scores, dtype=np.float64))
        idx = int(np.argmax(probs))
        return {CLASSES[i]: float(probs[i]) for i in range(len(CLASSES))}, idx


classifier_instance = SolarClassifier()

# Shipping the trained classifier

What changed, and what each service needs for the real model to be live.

## What ships in the repository

| Path | What it is |
|:---|:---|
| `services/ai-physics/weights/solarmind_mobilenetv3_small_v3.onnx` | The trained model (~6.4 MB). `..._v2.onnx` stays beside it for a one-line rollback |
| `services/ai-physics/weights/model_card.json` | Classes, dataset, licence, splits and the measured metrics |
| `services/ai-physics/app/classifier.py` | onnxruntime inference, model version, honest fallback |
| `services/ai-physics/app/main.py` | `/health`, `/models` and `/model-card` now report the real model |
| `services/ai-physics/training/` | `train.py` and `eval_export.py`, so the numbers are reproducible |
| `apps/api/src/routes/models.routes.ts` | Model Lab returns the deployed model plus clearly labelled external benchmarks |
| `apps/api/src/services/aiService.ts` | Prediction timeout raised to 60 s so a cold free-tier start does not silently fall back |

## Deploy order

1. **AI service** (`solarmind-ai`, Render, Python 3, Free). It builds from this
   repository's `main` branch, so a merge deploys it. No new environment
   variables are needed; the weights sit next to the app and `onnxruntime` is in
   `requirements.txt`. First build after the merge takes a few minutes because
   `onnxruntime` has to install.
2. **API service** (`solarmind-api-d2vs`). Only the model catalogue and the
   prediction timeout changed, but it still needs a redeploy to pick them up.
   This service lives in a different Render account than the AI service.
3. **Web** (`solarmind-web`, static). Rebuilds from `main`; it shows the new
   Model Lab copy.

## How to verify it is real

```bash
curl https://solarmind-ai-sq9n.onrender.com/health
# expect: "model_available": true, "inference_runtime": "onnxruntime",
#         "model_version": "solarmind-mobilenetv3-small-v3",
#         "measured_test_accuracy": <number from the model card>

curl -F "file=@panel.jpg" https://solarmind-ai-sq9n.onrender.com/predict
# expect: "is_mock": false, "status": "REAL_INFERENCE", "model_version": ...
```

If `/health` reports `model_available: false`, the ONNX file did not reach the
container; `/predict` will say `DEMO_MOCK_MODE (...)` and must not be presented
as a model prediction.

## Free-tier caveat

The AI service sleeps when idle and takes about 50 seconds to wake. The API now
waits up to 60 seconds for a prediction, so the first inspection after a quiet
period is slow but real. Keeping the service warm with an uptime pinger costs
instance hours from the shared free allowance (750 h/month for the account).

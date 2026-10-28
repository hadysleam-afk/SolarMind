# SolarMind AI — Computer Vision Model Evaluation & Benchmark Analysis

This document details the machine learning and computer vision architectures evaluated on the **Solar Panel Images Clean and Faulty Images** dataset, originally explored in research benchmarks on Kaggle.

---

## 1. Defect Classification Taxonomy

The platform standardizes on six operational surface classes:

| Class Index | Class Name | Description | Optical & Physical Impact |
|:---:|:---|:---|:---|
| 0 | **Clean** | Nominal panel surface free of obstruction or cracks | Maximum optical transmission (~92-96%); baseline STC generation. |
| 1 | **Bird-Drop** | Localized, high-opacity organic bird fouling | Causes severe localized current mismatch, activating sub-string bypass diodes and creating hot-spot degradation risks. |
| 2 | **Dusty** | Uniform or gradient atmospheric particulate deposition | Induces photon scattering and diffuse reflection, typically causing 5% to 30% uniform string output attenuation. |
| 3 | **Snow-Covered** | Complete or partial cryospheric snow blanket | Blocks photon penetration, reducing generated string current to near zero. |
| 4 | **Electrical-Damage** | Internal cell degradation, PID, or hot-spot burn | Internal resistance anomaly; risk of thermal runaway and junction failure. |
| 5 | **Physical-Damage** | Mechanical glass fracture, cell crack, or delamination | Exposes internal silicon to moisture ingress, corrosion, and ground-fault hazards. |

---

## 2. Experimental Benchmark Comparison

The following table summarizes the comparative architectures evaluated in the research study:

| Architecture | Model Family | Reported Val. Accuracy | Input Dimensions | Weights File | Tradeoffs & Evaluation Notes |
|:---|:---|:---:|:---:|:---|:---|
| **Fine-Tuned ResNet-50** | Deep Residual CNN | **91.38%** | 224×224 RGB | `resnet50_solar.pth` | **Recommended Primary Model**. Deep bottleneck skip connections enable capture of fine crack textures. |
| **Soft Voting Ensemble** | Ensemble (ResNet + EffNet) | **90.23%** | 224×224 RGB | `ensemble_weights.pth` | Averages softmax probability outputs. Reduces variance on ambiguous dusty vs clean samples. |
| **Fine-Tuned EfficientNet-B0** | Compound Scaled CNN | **87.93%** | 224×224 RGB | `efficientnet_b0_solar.pth` | Compute-efficient with depthwise convolutions. Optimal for low-power edge drone payloads. |
| **Tuned SVM** | Support Vector Machine | **71.84%** | Color/Texture Stats | `svm_model.joblib` | RBF kernel on handcrafted descriptors. Non-neural baseline; vulnerable to cloud shading shifts. |
| **Tuned XGBoost** | Gradient Boosted Trees | **69.54%** | Tabular Histograms | `xgboost_model.json` | 500 gradient boosted trees. Fast training, but discards spatial neighborhood pixel relationships. |
| **Tuned Random Forest** | Bagged Decision Trees | **67.24%** | Tabular Histograms | `rf_model.joblib` | 200 estimators. Resistant to overfitting on small feature spaces, but inadequate for high-risk defect triage. |
| **Custom CNN (From Scratch)** | 4-Layer ConvNet | **51.15%** | 150×150 RGB | `custom_cnn.pth` | Random initialization without transfer learning. Severely overfits due to small sample size. |

---

## 3. Evaluation Context & Integrity Guidelines

> [!IMPORTANT]
> **Preserving Evaluation Context**:
> The accuracy values tabulated above represent **reported validation split figures** from Kaggle experimental exploration, not independently verified production test guarantees. In strict compliance with engineering ethics:
> - Precision, recall, and confusion matrix figures are **not** fabricated or hallucinated when absent from active model files.
> - When PyTorch weights files are absent, the platform executes in an explicitly labeled `DEMO_MOCK_MODE` with clear visual badges.
> - A high confidence score (e.g. 96%) indicates mathematical model output, not a guarantee of defect absence or electrical safety.

---

## 4. How to Deploy Real Trained Weights

To activate real PyTorch inference:
1. Export model weights trained on the 6 classes to a PyTorch state dictionary (`.pth`).
2. Place the file in the weights directory:
   ```bash
   cp resnet50_solar.pth services/ai-physics/weights/
   ```
3. Restart or trigger health check on `http://localhost:8000/health`. The microservice will detect the file and set:
   ```json
   {
     "weights_available": {
       "resnet50": true
     }
   }
   ```
4. Future inference calls will automatically run PyTorch tensor transformations on CPU or CUDA device.

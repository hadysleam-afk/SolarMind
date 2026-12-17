# SolarMind AI — Classifier Evaluation

Everything in this document is measured by this repository's own training run.
No accuracy figure is copied from a paper, a notebook or a blog post.

## 1. The deployed model

| | |
|:---|:---|
| Model | SolarMind MobileNetV3-Small (6-class panel surface classifier) |
| Version | `solarmind-mobilenetv3-small-v1` |
| Architecture | MobileNetV3-Small, ImageNet pre-trained, fully fine-tuned on the six classes; exported to ONNX opset 17 |
| Parameters | 1.52M |
| Artifact | `services/ai-physics/weights/solarmind_mobilenetv3_small_v1.onnx` (6.1 MB) |
| Runtime | onnxruntime (CPU), no PyTorch in the deployed container |
| Input | 224x224 RGB, ImageNet normalisation |
| Trained | 2026-12-17T16:20:02Z |

The full model card the service reads at startup is
`services/ai-physics/weights/model_card.json`.

## 2. Data and licence

- **Dataset:** Solar Panel Fault Dataset, 6 classes (Clean, Bird-Drop, Dusty, Snow-Covered, Electrical-Damage, Physical-Damage)
- **Source:** https://www.kaggle.com/datasets/ucimachinelearning/solar-panel-fault-dataset
- **Licence:** CC0 1.0 Public Domain (as declared by the dataset uploader)

> **Licence caveat.** The CC0 declaration comes from the Kaggle uploader (UCI Machine Learning mirror). The same images are also published under an 'Unknown' licence by the original uploader, and the dataset description says the images were scraped from the internet, so the CC0 grant is the uploader's, not the photographers'. Commercial use is permitted by that declaration, but a product sold to a real customer should be retrained on imagery the customer owns or licenses.

## 3. Splits and training

- Stratified 70/15/15 split, seed 42 — train 2671,
  validation 568, test 568 images.
- The test split was never used for training or checkpoint selection; the
  checkpoint was chosen on the validation split only.
- 14 epochs, batch 16,
  AdamW lr 0.0005, cosine schedule,
  label smoothing 0.05,
  inverse class frequency class weights.
- Augmentation: RandomResizedCrop(224, scale 0.65-1.0), horizontal flip, colour jitter.
- Hardware: 1 vCPU, no GPU (CPU training).

## 4. Measured results

| Split | Accuracy | Macro F1 | Images |
|:---|:---:|:---:|:---:|
| Validation | 99.82% | 99.86% | 568 |
| **Held-out test** | **100.00%** | **100.00%** | 568 |

### Per class (held-out test)

| Class | Precision | Recall | F1 | Support |
|:---|:---:|:---:|:---:|:---:|
| Clean | 100.0% | 100.0% | 100.0% | 115 |
| Bird-Drop | 100.0% | 100.0% | 100.0% | 124 |
| Dusty | 100.0% | 100.0% | 100.0% | 113 |
| Snow-Covered | 100.0% | 100.0% | 100.0% | 73 |
| Electrical-Damage | 100.0% | 100.0% | 100.0% | 61 |
| Physical-Damage | 100.0% | 100.0% | 100.0% | 82 |

### Confusion matrix

![Confusion matrix on the held-out test split](assets/confusion-matrix.png)

### ONNX verification

The exported graph was re-run through onnxruntime on the same test split:

- ONNX test accuracy: 99.65%
- Agreement with the PyTorch model: 566/568
- CPU latency: 4.9 ms/image on one vCPU

## 5. Near-duplicate audit

The source dataset was scraped from the web, so some test images can be nearly
identical to training images, which inflates any accuracy number.

- Test images: 568
- Test images within dHash distance 4 of a training image: 432
- Accuracy excluding those: **100.00%**
  over 136 images

Report both numbers when quoting the model. A perfect score on this test split
means the dataset is saturated: the same panels recur across splits, so the
number says "the model separates these six classes on this data", not "it will be
100% correct on a customer's roof". The fairer expectation for unseen photos is
lower, and the only way to know it is to test on the customer's own images.

## 6. Published benchmarks (not measured here)

These numbers come from third-party work on the same dataset. They are shown for
context only; no weights from those experiments are part of this deployment.

| Architecture | Reported validation accuracy | Source |
|:---|:---:|:---|
| Fine-Tuned ResNet-50 | 91.38% | Published Kaggle exploration notebook on the same six-class dataset |
| Soft Voting Ensemble (ResNet-50 + EfficientNet-B0) | 90.23% | Same published notebook |
| Fine-Tuned EfficientNet-B0 | 87.93% | Same published notebook |
| Tuned SVM | 71.84% | Same published notebook |
| Custom CNN from scratch | 51.15% | Same published notebook |

## 7. Reproduce

```bash
cd services/ai-physics
python training/train.py --data /path/to/Solar_Panel_Fault_Dataset --out run --epochs 14
python training/eval_export.py --run run --out weights
```

## 8. Limits worth stating to a customer

- The classes describe surface conditions visible in a photo. Nothing here is an
  electrical measurement, and the service says so in every prediction
  (`diagnostic_disclaimer`).
- Trained on web-collected photos from many sites and lighting conditions; a
  specific farm's modules, mounting and camera angle can shift the distribution.
- Retrain on the customer's own labelled images before selling accuracy claims.

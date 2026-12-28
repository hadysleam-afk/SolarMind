# SolarMind AI — Classifier Evaluation (v3)

Every number here was measured by this repository's own training run. Nothing is
copied from a paper or a notebook.

## 1. The deployed model

| | |
|:---|:---|
| Model | SolarMind MobileNetV3-Small v3 (6-class panel surface classifier) |
| Version | `solarmind-mobilenetv3-small-v3` |
| Architecture | MobileNetV3-Small, ImageNet pre-trained, fine-tuned on a deduplicated multi-source corpus of real photographs; exported to ONNX opset 17 |
| Parameters | 1.52M |
| Artifact | `services/ai-physics/weights/solarmind_mobilenetv3_small_v3.onnx` (6.4 MB) |
| Previous | `solarmind_mobilenetv3_small_v2.onnx` stays in the weights directory for a one-line rollback |
| Runtime | onnxruntime on CPU (no PyTorch in the container) |
| Input | 224x224 RGB, ImageNet normalisation |

v3 exists because v2 was wrong on the case that matters most: given a real
photograph of a clean installation it labelled 53% of them as something else,
mostly Dusty. The fix was data, not architecture - more real photographs of real
panels, across countries, angles, lighting and camera quality, plus a large
clean/dirty soiling set to teach the Clean-Dusty boundary.

## 2. Data

Five public sources of real photographs. No synthetic or rendered images.

| Source | Licence | Images | Role |
|:---|:---|:---:|:---|
| Solar Panel Fault Dataset (Kaggle/UCI, 6 classes) | CC0 1.0 as declared by the uploader | 885 | training + in-domain test |
| Hassan Faulty_solar_panel (Kaggle) | Apache 2.0 | 811 | cross-source test only, never trained on |
| Wikimedia Commons installations | free licences per file (CC BY / CC BY-SA / CC0 / PD) | 460 | training + field test |
| Clean/dirty soiling set A (Kaggle dust detection mirror) | not declared on the mirror | 842 | training + soiling test |
| Clean/dirty soiling set B (Garladinne farm, Kaggle dust detection) | not declared on the mirror | 2,562 | training + soiling test |

The Commons images were not taken on trust. 5,038 candidate files from 289
categories were screened with CLIP zero-shot first, then 733 survivors were
reviewed by eye; 460 were kept. The rejects were signs, technical diagrams,
thermal images, empty lots, buildings and gadgets - images that would have taught
the model that "anything" is Clean.

### Duplicate removal

- Method: MD5 for identical bytes plus dHash (64-bit, Hamming distance <= 4)
  union-find across all sources; clusters with conflicting labels and no 70%
  majority dropped.
- Clusters kept: **3756**
- Ambiguous clusters dropped: 70

### Splits (by near-duplicate cluster, so no duplicate of a test image sits in training)

| Split | Images | What it is |
|:---|:---:|:---|
| Train | 2623 | Clean 1649 / Dusty 743 / Snow 76 / Bird-Drop 62 / Electrical 57 / Physical 36 |
| Validation | 498 | mixed sources |
| In-domain test | 99 | UCI held-out, 6 classes |
| Field test | 45 | held-out Commons photos of real clean installations |
| Soiling test | 374 | held-out clean/dirty photos (Clean 251 / Dusty 123) |
| Cross-source test | 117 | Hassan, a source never seen in training |

> **Licence caveat.** Every source is a collection of images gathered from the
> web. Where an uploader declared a licence it is the uploader's, not the
> photographers', and two soiling mirrors declare none. A model sold to a paying
> customer should be retrained on that customer's own imagery; treat this model as
> a strong starting point, not as cleared training data for a commercial guarantee.

## 3. Training

- 20 epochs, batch 16, AdamW lr 0.0007, weight decay 0.02, cosine schedule,
  label smoothing 0.05.
- Class weights: softened inverse frequency (sqrt, clamped 0.35-3.0), because
  Clean is 63% of the training data.
- Augmentation: RandomResizedCrop(224, scale 0.4-1.0), horizontal flip, 8 degree
  rotation, RandAugment(2 ops, magnitude 9), colour jitter, random erasing p=0.25.
- Hardware: 1 vCPU, no GPU (CPU training).

## 4. Results

| Split | Accuracy | Macro F1 | Images |
|:---|:---:|:---:|:---:|
| Validation | 83.94% | 67.40% | 498 |
| In-domain held-out test | 80.81% | 78.72% | 99 |
| Field test (real clean photos) | 91.11% | - | 45 |
| Soiling test (clean vs dirty) | 83.42% | - | 374 |
| Cross-source test (unseen source) | 74.36% | 60.58% | 117 |

ONNX agreement with PyTorch: 261/261 on the held-out test images; CPU latency
1.8 ms/image on one vCPU.

### In-domain held-out test (99 images)

| Class | Precision | Recall | F1 | Support |
|:---|:---:|:---:|:---:|:---:|
| Clean | 83.9% | 96.3% | 89.7% | 27 |
| Bird-Drop | 66.7% | 33.3% | 44.4% | 12 |
| Dusty | 68.8% | 84.6% | 75.9% | 26 |
| Snow-Covered | 100.0% | 86.7% | 92.9% | 15 |
| Electrical-Damage | 88.9% | 66.7% | 76.2% | 12 |
| Physical-Damage | 87.5% | 100.0% | 93.3% | 7 |

![Held-out test confusion matrix](assets/confusion-matrix-v3-indomain.png)

### Cross-source test - Hassan, never seen in training (117 images)

| Class | Precision | Recall | F1 | Support |
|:---|:---:|:---:|:---:|:---:|
| Clean | 76.2% | 86.5% | 81.0% | 37 |
| Bird-Drop | 100.0% | 44.0% | 61.1% | 25 |
| Dusty | 65.5% | 95.0% | 77.5% | 20 |
| Snow-Covered | 85.7% | 90.0% | 87.8% | 20 |
| Physical-Damage | 70.0% | 46.7% | 56.0% | 15 |

![Cross-dataset confusion matrix](assets/confusion-matrix-v3-cross-dataset.png)

### Field test - 45 real photographs of clean installations

| Metric | v2 | v3 |
|:---|:---:|:---:|
| Clean recall | 46.7% | **91.1%** |
| Clean precision | 100.0% | 100.0% |

### Soiling test - 374 held-out clean/dirty photos

| Metric | v2 | v3 |
|:---|:---:|:---:|
| Accuracy | 44.1% | **83.4%** |
| Clean recall | 47.0% | 90.4% |
| Dusty recall | 38.2% | 69.1% |
| Dusty precision | 50.5% | 79.4% |

## 5. v2 vs v3 on the same held-out sets

| Split | v2 accuracy | v3 accuracy |
|:---|:---:|:---:|
| Validation | 53.41% | 83.94% |
| In-domain test | 96.97% | 80.81% |
| Field test (Clean recall) | 46.7% | 91.1% |
| Soiling test | 44.12% | 83.42% |
| Cross-source test | 70.94% | 74.36% |

v3 is better on everything that looks like a real photograph from a real site, and
worse on the one split drawn from the same source v2 trained on with far more of
that data: v2's model card reports 1,578 UCI images in its corpus, while the only
free mirrors of that set reachable here hold 885, of which 485 end up in v3's
training split. That points at a data-volume effect on a single source family
rather than a capability v2 has and v3 lacks - but the exact size of v2's copy of
that source could not be verified, so treat the explanation as the likely one.

## 6. What still gets confused

- **Bird-Drop** is the weakest class: 62 training images, and droppings on a panel
  are easily read as localised dust.
- **Electrical-Damage** (57 training images) and **Physical-Damage** (36) are thin;
  physical damage recall on the unseen source is 46.7%.
- **Clean vs Dusty at low soiling**: 9% of held-out clean photos still come back
  Dusty (v2: 53%), and 31% of held-out dusty photos come back Clean (v2: 62%).
- Wide shots where the panel is a small part of the frame remain the hardest case.

## 7. What to tell a customer

About 74% accuracy on imagery from a source the model has never seen, and about
91% Clean recall on real photographs of clean installations. Retrain on the target
site's own photos to go higher.

Neither figure is a certification: the service labels every prediction as a
decision-support indicator, not an electrical diagnostic.

## 8. Published benchmarks (not measured here)

| Architecture | Reported validation accuracy | Source |
|:---|:---:|:---|
| Fine-Tuned ResNet-50 | 91.38% | Published Kaggle notebook on the same six-class dataset |
| Soft Voting Ensemble (ResNet-50 + EfficientNet-B0) | 90.23% | Same published notebook |
| Fine-Tuned EfficientNet-B0 | 87.93% | Same published notebook |
| Tuned SVM | 71.84% | Same published notebook |
| Custom CNN from scratch | 51.15% | Same published notebook |

## 9. Limits

- Surface conditions visible in a photo only; no electrical measurement.
- Six coarse classes; a panel can carry several conditions at once and the model
  returns one label.
- Trained on web-collected photos; a specific farm's modules, mounting and camera
  angle shift the distribution.
- Retrain on the customer's labelled images before quoting accuracy to them.

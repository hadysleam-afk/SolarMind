# SolarMind AI — Classifier Evaluation (v2)

Every number here was measured by this repository's own training run. Nothing is
copied from a paper or a notebook.

## 1. The deployed model

| | |
|:---|:---|
| Model | SolarMind MobileNetV3-Small v2 (6-class panel surface classifier) |
| Version | `solarmind-mobilenetv3-small-v2` |
| Architecture | MobileNetV3-Small, ImageNet pre-trained, fine-tuned on a deduplicated multi-source corpus; exported to ONNX opset 17 |
| Parameters | 1.52M |
| Artifact | `services/ai-physics/weights/solarmind_mobilenetv3_small_v2.onnx` (6.1 MB) |
| Runtime | onnxruntime on CPU (no PyTorch in the container) |
| Input | 224x224 RGB, ImageNet normalisation |

## 2. Data

Three public sources, all declaring a licence that permits commercial use:

| Source | Licence | Images kept | Note |
|:---|:---|:---:|:---|
| Solar Panel Fault Dataset (Kaggle, UCI Machine Learning mirror) | CC0 1.0 Public Domain (declared by the uploader) | 1578 | Same images are also published under an 'Unknown' licence by the original uploader (pythonafroz) and were scraped from the internet, so the CC0 grant is the uploader's, not the photographers'. |
| Solar Panel Fault Detection Dataset - Hassan (Kaggle) | Apache 2.0 | 151 | 885 images; 79.8% of them are near-duplicates of the UCI source, so only 151 unique images were added. |
| Solar panel defect dataset (Roboflow Universe export) | CC BY 4.0 (declared in the Roboflow dataset metadata) | 1015 | 1,368 images with bounding boxes over 7 classes; mapped to the six classes by image-level rule, 39 ambiguous images dropped. Only 18.2% overlapped the UCI source, which makes it the independent test source. |

### Duplicate removal

The public "solar panel defect" datasets are largely the same scraped photos
re-uploaded, so merging them naively inflates every metric.

- Method: MD5 for identical bytes plus dHash (64-bit, Hamming distance <= 4) union-find across all sources; clusters whose members carried conflicting labels and no 70% majority were dropped
- Candidates: **6021** images
- Unique images after dedupe: **2744** (2751 clusters,
  26 clusters had conflicting labels,
  22 ambiguous images dropped)
- Kept per source: {'uci': 1578, 'roboflow_uzai': 1015, 'hassan': 151}

> **Licence caveat.** Every source declares a licence that permits commercial use, but all three are collections of images gathered from the web. The CC0/Apache/CC BY grants are the uploaders', not the photographers'. A model sold to a paying customer should be retrained on that customer's own imagery; treat this model as a strong starting point, not as cleared training data for a commercial guarantee.

## 3. Training

- Split: train 1926 / validation 409 / test 409,
  seed 42, stratified, split **after** dedupe.
- 10 epochs, batch 16,
  AdamW lr 0.0005, weight decay 0.02,
  cosine schedule, label smoothing 0.05,
  inverse class frequency class weights.
- Augmentation: RandomResizedCrop(224, scale 0.55-1.0), horizontal flip, RandAugment(2 ops, magnitude 9), colour jitter, random erasing p=0.25.
- Hardware: 1 vCPU, no GPU (CPU training).

## 4. Results on held-out data from the same sources

| Split | Accuracy | Macro F1 | Images |
|:---|:---:|:---:|:---:|
| Validation | 95.35% | 95.19% | 409 |
| **Held-out test** | **94.13%** | **93.63%** | 409 |
| Same test through ONNX | 93.89% | — | 409 |

ONNX agreement with PyTorch: 404/409; CPU latency
7.1 ms/image on one vCPU.

| Class | Precision | Recall | F1 | Support |
|:---|:---:|:---:|:---:|:---:|
| Clean | 98.7% | 92.6% | 95.5% | 81 |
| Bird-Drop | 86.0% | 90.7% | 88.3% | 54 |
| Dusty | 93.2% | 91.9% | 92.5% | 74 |
| Snow-Covered | 87.8% | 100.0% | 93.5% | 43 |
| Electrical-Damage | 90.5% | 100.0% | 95.0% | 38 |
| Physical-Damage | 100.0% | 94.1% | 97.0% | 119 |

![Held-out test confusion matrix](assets/confusion-matrix-v2-indomain.png)

## 5. Results on a source the model never saw (cross-dataset)

This is the number that matters for a real installation. The model was trained
with no image from the Roboflow source and then tested on all of it.

**Train on the UCI + Hassan sources only (1,578 images), test on the entire Roboflow source (1,015 images) that the model never saw in any form.**

| Metric | Value |
|:---|:---:|
| **Accuracy** | **75.67%** |
| Macro F1 | 72.90% |
| Images | 1015 |

| Class | Precision | Recall | F1 | Support |
|:---|:---:|:---:|:---:|:---:|
| Clean | 86.9% | 85.6% | 86.2% | 139 |
| Bird-Drop | 50.9% | 80.9% | 62.5% | 68 |
| Dusty | 74.4% | 83.7% | 78.7% | 104 |
| Snow-Covered | 38.0% | 98.3% | 54.8% | 58 |
| Electrical-Damage | 63.9% | 95.0% | 76.4% | 80 |
| Physical-Damage | 97.4% | 66.1% | 78.7% | 566 |

![Cross-dataset confusion matrix](assets/confusion-matrix-v2-cross-dataset.png)

Where it fails: Snow-Covered precision is only
38% (it over-predicts snow) and
Physical-Damage recall is 66%,
so roughly a third of real physical damage on a new source is missed. For an
inspection product that is the error that costs the most, and it should be fixed
with site-specific images before any customer relies on the output.

## 6. What to tell a customer

About 76% accuracy on imagery from a new source; retrain on the target site's own photos to go higher.

The in-domain figure (94.13%) describes performance on imagery
that looks like the training data. The cross-dataset figure
(75.67%) is the honest expectation for a new site, camera or
lighting setup. Neither is a certification: the service labels every prediction as
a decision-support indicator, not an electrical diagnostic.

## 7. Published benchmarks (not measured here)

| Architecture | Reported validation accuracy | Source |
|:---|:---:|:---|
| Fine-Tuned ResNet-50 | 91.38% | Published Kaggle notebook on the same six-class dataset |
| Soft Voting Ensemble (ResNet-50 + EfficientNet-B0) | 90.23% | Same published notebook |
| Fine-Tuned EfficientNet-B0 | 87.93% | Same published notebook |
| Tuned SVM | 71.84% | Same published notebook |
| Custom CNN from scratch | 51.15% | Same published notebook |

## 8. Reproduce

```bash
cd services/ai-physics
python training/compute_hashes.py --source uci=/data/uci --source roboflow=/data/roboflow --source hassan=/data/hassan --out hashes.json
python training/build_corpus.py --hashes hashes.json --roboflow-source roboflow --dir-source uci=/data/uci --dir-source hassan=/data/hassan --out corpus.json
python training/train.py --corpus corpus.json --out run --epochs 10
python training/train.py --corpus corpus.json --mode cross --test-source roboflow --out run_cross --epochs 10
python training/export_onnx.py --run run --corpus corpus.json --out weights
```

## 9. Limits

- Surface conditions visible in a photo only; no electrical measurement.
- Six coarse classes; a panel can carry several conditions at once and the model
  returns one label.
- Trained on web-collected photos; a specific farm's modules, mounting and camera
  angle shift the distribution.
- Retrain on the customer's labelled images before quoting accuracy to them.

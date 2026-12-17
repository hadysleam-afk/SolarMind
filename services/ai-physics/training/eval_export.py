"""
Evaluate a trained checkpoint on the held-out test split, export ONNX, and
write the model card that the service reads at startup.

Usage (after training/train.py has finished):
    python training/eval_export.py --run run --out weights

Everything reported here is measured on splits.json's test list, which the
training loop never touches.
"""
import argparse
import datetime
import json
import os
import sys

import numpy as np
import torch
from PIL import Image
from torch.utils.data import DataLoader

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
_REPO_ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
from train import CLASSES, DS, make_model, tf_eval  # noqa: E402


def run_eval(model, loader):
    preds, ys = [], []
    with torch.no_grad():
        for x, y in loader:
            preds += model(x).argmax(1).tolist()
            ys += y.tolist()
    return np.array(preds), np.array(ys)


def metrics(preds, ys, classes=CLASSES):
    n = len(classes)
    cm = np.zeros((n, n), dtype=int)
    for t, p in zip(ys, preds):
        cm[t, p] += 1
    per = {}
    for i, c in enumerate(classes):
        tp = cm[i, i]
        fp = cm[:, i].sum() - tp
        fn = cm[i, :].sum() - tp
        prec = tp / (tp + fp) if tp + fp else 0.0
        rec = tp / (tp + fn) if tp + fn else 0.0
        f1 = 2 * prec * rec / (prec + rec) if prec + rec else 0.0
        per[c] = {"precision": round(float(prec), 4), "recall": round(float(rec), 4),
                  "f1": round(float(f1), 4), "support": int(cm[i, :].sum())}
    return {"accuracy": round(float((preds == ys).mean()), 4),
            "macro_f1": round(float(np.mean([v["f1"] for v in per.values()])), 4),
            "per_class": per, "confusion_matrix": cm.tolist()}


def dhash(path, hs=8):
    im = Image.open(path).convert("L").resize((hs + 1, hs), Image.BILINEAR)
    a = np.asarray(im, dtype=np.int16)
    bits = (a[:, 1:] > a[:, :-1]).flatten()
    v = 0
    for b in bits:
        v = (v << 1) | int(b)
    return v


def hamming(a, b):
    return bin(a ^ b).count("1")


def _total_epochs(run_dir, ck):
    hist_path = os.path.join(run_dir, "history.json")
    if os.path.exists(hist_path):
        try:
            hist = json.load(open(hist_path))
            if hist:
                return hist[-1]["epoch"]
        except Exception:
            pass
    return ck.get("epoch")


def plot_confusion(matrix, classes, title, path):
    try:
        import matplotlib
        matplotlib.use("Agg")
        import matplotlib.pyplot as plt
        cm = np.array(matrix)
        fig, ax = plt.subplots(figsize=(7, 6))
        im = ax.imshow(cm, cmap="Blues")
        ax.set_xticks(range(len(classes)))
        ax.set_yticks(range(len(classes)))
        ax.set_xticklabels(classes, rotation=45, ha="right")
        ax.set_yticklabels(classes)
        ax.set_xlabel("Predicted")
        ax.set_ylabel("Actual")
        ax.set_title(title)
        for i in range(len(classes)):
            for j in range(len(classes)):
                ax.text(j, i, str(cm[i, j]), ha="center", va="center",
                        color="white" if cm[i, j] > cm.max() / 2 else "black")
        fig.colorbar(im)
        fig.tight_layout()
        os.makedirs(os.path.dirname(path), exist_ok=True)
        fig.savefig(path, dpi=130)
        print("wrote", path)
    except Exception as exc:  # matplotlib is optional
        print("confusion matrix plot skipped:", exc)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--run", required=True, help="training output dir (best.pt, splits.json)")
    ap.add_argument("--out", required=True, help="weights dir for the ONNX file and model card")
    ap.add_argument("--onnx-name", default="solarmind_mobilenetv3_small_v1.onnx")
    ap.add_argument("--dataset-url", default="https://www.kaggle.com/datasets/ucimachinelearning/solar-panel-fault-dataset")
    a = ap.parse_args()

    torch.set_num_threads(1)
    os.makedirs(a.out, exist_ok=True)
    splits = json.load(open(os.path.join(a.run, "splits.json")))
    ck = torch.load(os.path.join(a.run, "best.pt"), map_location="cpu")
    model = make_model(len(CLASSES), pretrained=False)
    model.load_state_dict(ck["model"])
    model.eval()
    size = ck["size"]
    print(f"checkpoint epoch {ck['epoch']} val_acc {ck['val_acc']:.4f}")

    te = DataLoader(DS(splits["test"], tf_eval(size)), batch_size=16, shuffle=False)
    va = DataLoader(DS(splits["val"], tf_eval(size)), batch_size=16, shuffle=False)
    vp, vy = run_eval(model, va)
    tp, ty = run_eval(model, te)
    val_m, test_m = metrics(vp, vy), metrics(tp, ty)
    print("VAL ", val_m["accuracy"], val_m["macro_f1"])
    print("TEST", test_m["accuracy"], test_m["macro_f1"])

    # Near-duplicate audit: the source dataset was scraped from the web, so some
    # test images can be near-identical to training images. Report both numbers.
    h_tr = [dhash(p) for p, _ in splits["train"]]
    h_te = [dhash(p) for p, _ in splits["test"]]
    dups = [i for i, h in enumerate(h_te) if any(hamming(h, t) <= 4 for t in h_tr)]
    mask = np.ones(len(ty), dtype=bool)
    mask[dups] = False
    clean_acc = float((tp[mask] == ty[mask]).mean()) if mask.sum() else None
    dup_audit = {"test_images": int(len(ty)), "near_duplicates_of_train_dhash_le_4": len(dups),
                 "test_accuracy_excluding_near_dups": round(clean_acc, 4) if clean_acc is not None else None,
                 "n_excluding": int(mask.sum())}
    print("dup audit", dup_audit)

    # ONNX export + runtime verification
    onnx_path = os.path.join(a.out, a.onnx_name)
    torch.onnx.export(model, torch.randn(1, 3, size, size), onnx_path,
                      input_names=["input"], output_names=["logits"], opset_version=17,
                      do_constant_folding=True,
                      dynamic_axes={"input": {0: "batch"}, "logits": {0: "batch"}})
    import onnxruntime as ort
    sess = ort.InferenceSession(onnx_path, providers=["CPUExecutionProvider"])
    mean = np.array([0.485, 0.456, 0.406], dtype=np.float32)
    std = np.array([0.229, 0.224, 0.225], dtype=np.float32)

    def ort_predict(path):
        im = Image.open(path).convert("RGB")
        w, h = im.size
        short = int(round(size * 1.14))
        if w <= h:
            nw, nh = short, max(short, int(round(h * short / w)))
        else:
            nh, nw = short, max(short, int(round(w * short / h)))
        im = im.resize((nw, nh), Image.BILINEAR)
        left, top = (nw - size) // 2, (nh - size) // 2
        im = im.crop((left, top, left + size, top + size))
        arr = (np.asarray(im, dtype=np.float32) / 255.0 - mean) / std
        arr = np.transpose(arr, (2, 0, 1))[None].astype(np.float32)
        logits = sess.run(None, {"input": arr})[0][0]
        e = np.exp(logits - logits.max())
        return int(np.argmax(e / e.sum()))

    import time
    t0 = time.time()
    ort_preds = np.array([ort_predict(p) for p, _ in splits["test"]])
    per_img_ms = (time.time() - t0) / len(splits["test"]) * 1000
    agree = int((ort_preds == tp).sum())
    ort_m = metrics(ort_preds, ty)
    print("ONNX", ort_m["accuracy"], "agreement", agree, "/", len(ty), "ms/img", round(per_img_ms, 1))

    plot_confusion(test_m["confusion_matrix"], CLASSES,
                   f"MobileNetV3-Small - held-out test (n={len(ty)}), acc={test_m['accuracy']*100:.2f}%",
                   os.path.join(_REPO_ROOT, "docs", "assets", "confusion-matrix.png"))

    params = sum(p.numel() for p in model.parameters())
    card = {
        "version": "solarmind-mobilenetv3-small-v1",
        "name": "SolarMind MobileNetV3-Small (6-class panel surface classifier)",
        "architecture": "MobileNetV3-Small, ImageNet pre-trained, fully fine-tuned on the six classes; exported to ONNX opset 17",
        "framework": "PyTorch 2.5.1 CPU (training) -> ONNX (serving via onnxruntime)",
        "input_size": size,
        "classes": CLASSES,
        "parameters": f"{params/1e6:.2f}M",
        "onnx_file": a.onnx_name,
        "onnx_bytes": os.path.getsize(onnx_path),
        "trained_at": datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "dataset": "Solar Panel Fault Dataset, 6 classes (Clean, Bird-Drop, Dusty, Snow-Covered, Electrical-Damage, Physical-Damage)",
        "dataset_url": a.dataset_url,
        "license": "CC0 1.0 Public Domain (as declared by the dataset uploader)",
        "license_note": ("The CC0 declaration comes from the Kaggle uploader (UCI Machine Learning mirror). The same "
                         "images are also published under an 'Unknown' licence by the original uploader, and the "
                         "dataset description says the images were scraped from the internet, so the CC0 grant is the "
                         "uploader's, not the photographers'. Commercial use is permitted by that declaration, but a "
                         "product sold to a real customer should be retrained on imagery the customer owns or licenses."),
        "splits": {"train": len(splits["train"]), "val": len(splits["val"]), "test": len(splits["test"]),
                   "seed": 42, "stratified": True,
                   "note": "The test split was held out and never used for training or checkpoint selection."},
        "training": {"epochs": _total_epochs(a.run, ck), "batch_size": 16, "optimizer": "AdamW", "lr": 5e-4,
                     "weight_decay": 0.01, "schedule": "cosine annealing", "label_smoothing": 0.05,
                     "class_weights": "inverse class frequency",
                     "augmentation": "RandomResizedCrop(224, scale 0.65-1.0), horizontal flip, colour jitter",
                     "hardware": "1 vCPU, no GPU (CPU training)"},
        "metrics": {
            "val": {"accuracy": val_m["accuracy"], "macro_f1": val_m["macro_f1"],
                    "samples": len(vy), "per_class": val_m["per_class"]},
            "test": {"accuracy": test_m["accuracy"], "macro_f1": test_m["macro_f1"],
                     "samples": len(ty), "per_class": test_m["per_class"],
                     "confusion_matrix": test_m["confusion_matrix"]},
            "onnx_runtime_test_accuracy": ort_m["accuracy"],
            "onnx_torch_agreement": f"{agree}/{len(ty)}",
            "onnx_latency_ms_per_image_cpu": round(per_img_ms, 1),
        },
        "near_duplicate_audit": dup_audit,
        "evaluation_note": ("All figures are measured by this training run on the held-out test split; nothing is "
                            "copied from published papers. The near_duplicate_audit field reports how many test images "
                            "are within dHash distance 4 of a training image, because the source dataset was scraped "
                            "from the web and near-duplicates inflate accuracy; the accuracy excluding those images is "
                            "reported beside it."),
        "external_benchmarks": [
            {"name": "Fine-Tuned ResNet-50", "reported_val_accuracy": 91.38,
             "source": "Published Kaggle exploration notebook on the same six-class dataset",
             "note": "Not measured on this deployment; no weights shipped."},
            {"name": "Soft Voting Ensemble (ResNet-50 + EfficientNet-B0)", "reported_val_accuracy": 90.23,
             "source": "Same published notebook", "note": "Not measured on this deployment."},
            {"name": "Fine-Tuned EfficientNet-B0", "reported_val_accuracy": 87.93,
             "source": "Same published notebook", "note": "Not measured on this deployment."},
            {"name": "Tuned SVM", "reported_val_accuracy": 71.84,
             "source": "Same published notebook", "note": "Not measured on this deployment."},
            {"name": "Custom CNN from scratch", "reported_val_accuracy": 51.15,
             "source": "Same published notebook", "note": "Not measured on this deployment."},
        ],
    }
    json.dump(card, open(os.path.join(a.out, "model_card.json"), "w"), indent=1, ensure_ascii=False)
    json.dump({"val": val_m, "test": test_m, "onnx": ort_m, "dup_audit": dup_audit},
              open(os.path.join(a.run, "metrics.json"), "w"), indent=1)
    print("wrote", os.path.join(a.out, "model_card.json"))


if __name__ == "__main__":
    main()

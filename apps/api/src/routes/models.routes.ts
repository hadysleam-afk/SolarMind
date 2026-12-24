import { Router, Request, Response, NextFunction } from 'express';
import { aiService } from '../services/aiService';

const router = Router();

/**
 * Published third-party results on datasets of the same kind. These are NOT
 * measurements of this deployment; they are kept for context only and are
 * labelled as external everywhere they are shown.
 */
const EXTERNAL_BENCHMARKS = [
  {
    key: 'literature_resnet50',
    name: 'Fine-Tuned ResNet-50 (published)',
    architecture: 'ResNet-50 (Residual CNN)',
    reportedValAccuracy: 91.38,
    inputResolution: '224x224 RGB',
    weightsFile: 'not shipped',
    parameters: '25.6M',
    description:
      'Published validation accuracy from the original Kaggle exploration notebook on the same six-class dataset. Weights are not part of this deployment.',
    strengths: 'Strong texture features for fine cracks and dust gradients in the published study.',
    limitations: 'Heavier than the deployed model; not runnable on a 512 MB free-tier container without a paid plan.',
    status: 'EXTERNAL_LITERATURE',
  },
  {
    key: 'literature_ensemble',
    name: 'Soft Voting Ensemble (published)',
    architecture: 'ResNet-50 + EfficientNet-B0',
    reportedValAccuracy: 90.23,
    inputResolution: '224x224 RGB',
    weightsFile: 'not shipped',
    parameters: '30.9M combined',
    description: 'Published soft-voting ensemble result on the same dataset. Not part of this deployment.',
    strengths: 'Reduces variance between dusty and clean borderline cases in the published study.',
    limitations: 'Double inference cost; no weights available here.',
    status: 'EXTERNAL_LITERATURE',
  },
  {
    key: 'literature_efficientnet_b0',
    name: 'Fine-Tuned EfficientNet-B0 (published)',
    architecture: 'EfficientNet-B0 (Compound Scaling)',
    reportedValAccuracy: 87.93,
    inputResolution: '224x224 RGB',
    weightsFile: 'not shipped',
    parameters: '5.3M',
    description: 'Published EfficientNet-B0 result on the same dataset. Not part of this deployment.',
    strengths: 'Good accuracy per parameter in the published study.',
    limitations: 'Not deployed here.',
    status: 'EXTERNAL_LITERATURE',
  },
  {
    key: 'literature_svm',
    name: 'Tuned SVM (published)',
    architecture: 'RBF Kernel SVM on engineered descriptors',
    reportedValAccuracy: 71.84,
    inputResolution: 'Color histograms + texture',
    weightsFile: 'not shipped',
    parameters: 'N/A (kernel)',
    description: 'Classical baseline from the published study.',
    strengths: 'Interpretable, no GPU required.',
    limitations: 'Sensitive to lighting variation in the published results.',
    status: 'EXTERNAL_LITERATURE',
  },
  {
    key: 'literature_custom_cnn',
    name: 'Custom CNN from scratch (published)',
    architecture: '4-layer convolutional network',
    reportedValAccuracy: 51.15,
    inputResolution: '150x150 RGB',
    weightsFile: 'not shipped',
    parameters: '1.2M',
    description: 'Published from-scratch baseline, showing how much transfer learning matters on this dataset size.',
    strengths: 'Illustrates the value of pre-training.',
    limitations: 'Underfits the six classes.',
    status: 'EXTERNAL_LITERATURE',
  },
];

// GET /api/v1/models
router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const health = await aiService.checkHealth();
    const aiDetails: any = health.details || {};
    const deployedRaw: any = await aiService.getDeployedModel();

    const deployed = deployedRaw
      ? {
          // The key follows the model the AI service is actually serving.
          key: `solarmind_mobilenetv3_small_${String(deployedRaw.model_version || 'v2').split('-').pop()}`,
          name: deployedRaw.name || 'SolarMind MobileNetV3-Small',
          architecture: deployedRaw.architecture || 'MobileNetV3-Small (fine-tuned, ONNX)',
          // Measured on the held-out test split by the training pipeline.
          reportedValAccuracy:
            deployedRaw.measured_test_accuracy != null
              ? Number((deployedRaw.measured_test_accuracy * 100).toFixed(2))
              : 0,
          measuredTestAccuracy:
            deployedRaw.measured_test_accuracy != null
              ? Number((deployedRaw.measured_test_accuracy * 100).toFixed(2))
              : null,
          measuredTestMacroF1:
            deployedRaw.measured_test_macro_f1 != null
              ? Number((deployedRaw.measured_test_macro_f1 * 100).toFixed(2))
              : null,
          measuredTestSamples: deployedRaw.measured_test_samples ?? null,
          inputResolution: deployedRaw.input_resolution || '224x224 RGB',
          weightsFile: deployedRaw.weights_file || 'solarmind_mobilenetv3_small_v2.onnx',
          parameters: deployedRaw.parameters || '~2.5M',
          description:
            'The classifier actually serving /predict: MobileNetV3-Small fine-tuned on six surface classes and exported to ONNX. Metrics are measured on a held-out test split never used for training or model selection.',
          strengths: 'Small ONNX artifact, CPU inference on a 512 MB container, measured on held-out data.',
          limitations:
            'Trained on a public dataset of web-collected panel photos; field photos from a specific site may differ. Not a certified electrical diagnostic.',
          weightsPresent: Boolean(deployedRaw.weights_present),
          runtimeMode: deployedRaw.weights_present ? 'REAL_ONNX_MODEL' : 'DEMO_MOCK_FALLBACK',
          status: deployedRaw.status || (deployedRaw.weights_present ? 'DEPLOYED' : 'MISSING_WEIGHTS'),
          evaluationSource: 'MEASURED_HELD_OUT_TEST',
          modelVersion: deployedRaw.model_version || 'none',
          dataset: deployedRaw.dataset || null,
          license: deployedRaw.license || null,
          licenseNote: deployedRaw.license_note || null,
          perClassTest: deployedRaw.per_class_test || null,
          // Measured on a whole source the model never saw in training. Absent on older
          // API builds; the web app then shows the held-out figure only.
          crossDataset: deployedRaw.cross_dataset
            ? {
                accuracy:
                  deployedRaw.cross_dataset.accuracy != null
                    ? Number((deployedRaw.cross_dataset.accuracy * 100).toFixed(1))
                    : null,
                macroF1:
                  deployedRaw.cross_dataset.macro_f1 != null
                    ? Number((deployedRaw.cross_dataset.macro_f1 * 100).toFixed(1))
                    : null,
                samples: deployedRaw.cross_dataset.samples ?? null,
                description: deployedRaw.cross_dataset.description || null,
              }
            : null,
        }
      : null;

    const external = EXTERNAL_BENCHMARKS.map(m => ({
      ...m,
      weightsPresent: false,
      runtimeMode: 'NOT_DEPLOYED',
      evaluationSource: 'EXTERNAL_LITERATURE',
    }));

    return res.json({
      success: true,
      data: {
        models: deployed ? [deployed, ...external] : external,
        // The deployed entry is the only one measured on this deployment. When the AI service
        // does not answer there is no such entry, and the list holds published third-party
        // figures only; the web app must say so instead of presenting them as ours.
        metricsState: deployed ? 'AVAILABLE' : 'DEPLOYED_UNAVAILABLE',
        metricsUnavailableReason: deployed
          ? null
          : 'The AI service did not answer, so the deployed classifier has no measured metrics to show right now. The published figures are third-party results on similar data, not measurements of this deployment.',
        deployedModel: deployed,
        aiServiceOnline: health.isOnline,
        aiModelVersion: aiDetails.model_version || 'none',
        evaluationDataset: {
          name: 'Solar Panel Fault Dataset (Kaggle, CC0) — six surface classes',
          classes: [
            'Clean',
            'Bird-Drop',
            'Dusty',
            'Snow-Covered',
            'Electrical-Damage',
            'Physical-Damage',
          ],
          totalClasses: 6,
          evaluationContext:
            'The deployed model entry carries metrics measured on a held-out test split by the training pipeline. Entries marked EXTERNAL_LITERATURE are published third-party results and are not measurements of this deployment.',
        },
      },
    });
  } catch (err) {
    next(err);
  }
});

export default router;

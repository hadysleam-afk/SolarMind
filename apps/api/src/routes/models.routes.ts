import { Router, Request, Response, NextFunction } from 'express';
import { prisma } from '../lib/prisma';
import { aiService } from '../services/aiService';

const router = Router();

const BENCHMARK_MODELS = [
  {
    key: 'resnet50',
    name: 'Fine-Tuned ResNet-50',
    architecture: 'ResNet-50 (Residual Networks with 50 layers)',
    reportedValAccuracy: 91.38,
    inputResolution: '224x224 RGB',
    weightsFile: 'resnet50_solar.pth',
    parameters: '25.6M',
    description: 'Deep residual network initialized with ImageNet weights and fine-tuned with cross-entropy loss on 6-class solar panel dataset.',
    strengths: 'Excellent feature extraction for fine surface textures like hairline cracks and subtle dust gradients.',
    limitations: 'Heavier memory footprint during real-time edge drone inference.',
    status: 'ACTIVE_CANDIDATE',
  },
  {
    key: 'ensemble',
    name: 'Soft Voting Ensemble',
    architecture: 'Soft Voting Ensemble (ResNet-50 + EfficientNet-B0)',
    reportedValAccuracy: 90.23,
    inputResolution: '224x224 RGB',
    weightsFile: 'ensemble_weights.pth',
    parameters: '30.9M combined',
    description: 'Weighted probability averaging combining ResNet-50 feature representations with EfficientNet-B0 scaling.',
    strengths: 'Reduced prediction variance across borderline dusty vs clean cases.',
    limitations: 'Requires dual inference latency.',
    status: 'ACTIVE_CANDIDATE',
  },
  {
    key: 'efficientnet_b0',
    name: 'Fine-Tuned EfficientNet-B0',
    architecture: 'EfficientNet-B0 (Compound Scaling)',
    reportedValAccuracy: 87.93,
    inputResolution: '224x224 RGB',
    weightsFile: 'efficientnet_b0_solar.pth',
    parameters: '5.3M',
    description: 'Highly compute-efficient CNN using depthwise separable convolutions and compound depth/width scaling.',
    strengths: 'Fast inference (~15ms on modern CPU), ideal for embedded edge inspection cameras.',
    limitations: 'Slightly reduced discrimination between snow-covered and heavy bird-drop edge boundaries.',
    status: 'ACTIVE_CANDIDATE',
  },
  {
    key: 'svm',
    name: 'Tuned Support Vector Machine',
    architecture: 'RBF Kernel SVM on Engineered Descriptors',
    reportedValAccuracy: 71.84,
    inputResolution: 'Color Histograms + Haralick Texture',
    weightsFile: 'svm_model.joblib',
    parameters: 'N/A (Kernel)',
    description: 'Classical machine learning baseline using handcrafted statistical color and texture features.',
    strengths: 'Interpretable decision boundaries with zero GPU requirement.',
    limitations: 'Struggles with non-linear lighting variations and shadowing.',
    status: 'BASELINE_BENCHMARK',
  },
  {
    key: 'xgboost',
    name: 'Tuned XGBoost Classifier',
    architecture: 'Gradient Boosted Decision Trees',
    reportedValAccuracy: 69.54,
    inputResolution: 'Extracted Feature Vectors',
    weightsFile: 'xgboost_model.json',
    parameters: '500 Trees',
    description: 'Ensemble gradient boosted tree classifier trained on extracted image statistics.',
    strengths: 'Fast tabular evaluation and feature importance ranking.',
    limitations: 'Loses spatial structural relationships inherent in pixel neighborhoods.',
    status: 'BASELINE_BENCHMARK',
  },
  {
    key: 'random_forest',
    name: 'Tuned Random Forest',
    architecture: 'Random Forest (200 Estimators)',
    reportedValAccuracy: 67.24,
    inputResolution: 'Extracted Feature Vectors',
    weightsFile: 'rf_model.joblib',
    parameters: '200 Trees',
    description: 'Bagged ensemble of decision trees trained on color moments and local binary patterns (LBP).',
    strengths: 'Resistant to feature collinearity and fast training.',
    limitations: 'Sub-70% validation accuracy insufficient for high-consequence defect screening.',
    status: 'BASELINE_BENCHMARK',
  },
  {
    key: 'custom_cnn',
    name: 'Custom CNN (From Scratch)',
    architecture: '4-Layer Convolutional Network',
    reportedValAccuracy: 51.15,
    inputResolution: '150x150 RGB',
    weightsFile: 'custom_cnn.pth',
    parameters: '1.2M',
    description: 'Baseline convolutional architecture trained from random initialization without transfer learning.',
    strengths: 'Lightweight architecture demonstrating the critical necessity of pre-training.',
    limitations: 'Severe overfitting on limited training sample sizes, yielding only 51.15% validation accuracy.',
    status: 'BASELINE_BENCHMARK',
  },
];

// GET /api/v1/models
router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const health = await aiService.checkHealth();
    const weightsStatus = health.details?.weights_available || {};

    const models = BENCHMARK_MODELS.map(m => ({
      ...m,
      weightsPresent: Boolean(weightsStatus[m.key]),
      runtimeMode: weightsStatus[m.key] ? 'REAL_TORCH_WEIGHTS' : 'DEMO_MOCK_FALLBACK',
    }));

    return res.json({
      success: true,
      data: {
        models,
        evaluationDataset: {
          name: 'Solar Panel Clean and Faulty Images Dataset',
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
            'Reported accuracy values are based on validation split evaluations from Kaggle research experiments. They represent empirical comparative benchmarks, not unverified production test guarantees.',
        },
      },
    });
  } catch (err) {
    next(err);
  }
});

export default router;

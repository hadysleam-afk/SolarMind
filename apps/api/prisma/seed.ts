import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';

const prisma = new PrismaClient();

/**
 * Seed passwords come from the environment. When a variable is unset the seed
 * generates a strong random password and prints it once, so no fixed password
 * lives in this repository.
 */
function resolveSeedPassword(envVar: string): { password: string; generated: boolean } {
  const fromEnv = process.env[envVar]?.trim();
  if (fromEnv) {
    if (fromEnv.length < 12) {
      console.warn(`[seed] ${envVar} is shorter than 12 characters. Use a longer password.`);
    }
    return { password: fromEnv, generated: false };
  }
  return { password: crypto.randomBytes(24).toString('base64url'), generated: true };
}

async function main() {
  console.log('Seeding SolarMind AI database with realistic baseline & demo data...');

  // 1. Clean existing records in correct foreign key order
  await prisma.maintenanceRecord.deleteMany();
  await prisma.measurement.deleteMany();
  await prisma.prediction.deleteMany();
  await prisma.inspection.deleteMany();
  await prisma.solarPanel.deleteMany();
  await prisma.solarSite.deleteMany();
  await prisma.modelVersion.deleteMany();
  await prisma.user.deleteMany();

  // 2. Create Users
  const adminPassword = resolveSeedPassword('SEED_ADMIN_PASSWORD');
  const engineerPassword = resolveSeedPassword('SEED_ENGINEER_PASSWORD');

  const admin = await prisma.user.create({
    data: {
      email: 'admin@solarmind.ai',
      name: 'Dr. Elena Vance (Lead Solar Scientist)',
      passwordHash: await bcrypt.hash(adminPassword.password, 10),
      role: 'ADMIN',
    },
  });

  const engineer = await prisma.user.create({
    data: {
      email: 'engineer@solarmind.ai',
      name: 'Tariq Al-Mansoor (PV Field Engineer)',
      passwordHash: await bcrypt.hash(engineerPassword.password, 10),
      role: 'ENGINEER',
    },
  });

  console.log('Created users: admin@solarmind.ai, engineer@solarmind.ai');

  const generated = [
    { label: 'admin@solarmind.ai', result: adminPassword },
    { label: 'engineer@solarmind.ai', result: engineerPassword },
  ].filter(entry => entry.result.generated);

  if (generated.length > 0) {
    console.log('');
    console.log('=== ONE-TIME SEED PASSWORDS (shown only now, not stored anywhere) ===');
    for (const entry of generated) {
      console.log(`  ${entry.label}: ${entry.result.password}`);
    }
    console.log('Save them now, or re-run the seed with SEED_ADMIN_PASSWORD / SEED_ENGINEER_PASSWORD set.');
    console.log('====================================================================');
    console.log('');
  }

  // 3. Create Model Versions Catalog
  const models = [
    {
      modelKey: 'resnet50',
      name: 'Fine-Tuned ResNet-50',
      architecture: 'ResNet-50',
      reportedValAccuracy: 91.38,
      description: 'ImageNet pre-trained ResNet-50 with replaced classification head fine-tuned on solar panel fault dataset.',
      weightsFile: 'resnet50_solar.pth',
      isLoaded: false,
    },
    {
      modelKey: 'ensemble',
      name: 'Soft Voting Ensemble',
      architecture: 'ResNet-50 + EfficientNet-B0',
      reportedValAccuracy: 90.23,
      description: 'Averaged softmax probabilities across deep residual and compound scaled CNN architectures.',
      weightsFile: 'ensemble_weights.pth',
      isLoaded: false,
    },
    {
      modelKey: 'efficientnet_b0',
      name: 'Fine-Tuned EfficientNet-B0',
      architecture: 'EfficientNet-B0',
      reportedValAccuracy: 87.93,
      description: 'Compute-efficient CNN balancing width, depth, and resolution for edge deployments.',
      weightsFile: 'efficientnet_b0_solar.pth',
      isLoaded: false,
    },
    {
      modelKey: 'svm',
      name: 'Tuned Support Vector Machine',
      architecture: 'RBF Kernel SVM',
      reportedValAccuracy: 71.84,
      description: 'Classical ML baseline on color histograms and texture moments.',
      weightsFile: 'svm_model.joblib',
      isLoaded: false,
    },
    {
      modelKey: 'xgboost',
      name: 'Tuned XGBoost Classifier',
      architecture: 'Gradient Boosted Trees',
      reportedValAccuracy: 69.54,
      description: 'Gradient boosted decision trees on statistical image features.',
      weightsFile: 'xgboost_model.json',
      isLoaded: false,
    },
    {
      modelKey: 'random_forest',
      name: 'Tuned Random Forest',
      architecture: 'Random Forest (200 Trees)',
      reportedValAccuracy: 67.24,
      description: 'Bagged decision tree ensemble on tabular feature extractions.',
      weightsFile: 'rf_model.joblib',
      isLoaded: false,
    },
    {
      modelKey: 'custom_cnn',
      name: 'Custom CNN (From Scratch)',
      architecture: '4-Layer ConvNet',
      reportedValAccuracy: 51.15,
      description: 'Baseline convolutional model trained without transfer learning, demonstrating pretraining benefits.',
      weightsFile: 'custom_cnn.pth',
      isLoaded: false,
    },
  ];

  for (const m of models) {
    await prisma.modelVersion.create({ data: m });
  }

  // 4. Create Solar Sites
  const site1 = await prisma.solarSite.create({
    data: {
      name: 'Helios Array Phase 1',
      location: 'Mojave Desert, Nevada, USA',
      latitude: 35.84,
      longitude: -115.39,
      capacityKw: 5200.0,
      installationDate: new Date('2023-04-15'),
      notes: 'High-irradiance utility-scale single-axis tracking facility.',
      userId: admin.id,
    },
  });

  const site2 = await prisma.solarSite.create({
    data: {
      name: 'Noor Oasis Solar Complex',
      location: 'Dubai South Innovation Hub, UAE',
      latitude: 24.89,
      longitude: 55.28,
      capacityKw: 12500.0,
      installationDate: new Date('2024-01-10'),
      notes: 'Bifacial utility installation with automated robotic dry-cleaning trials.',
      userId: engineer.id,
    },
  });

  const site3 = await prisma.solarSite.create({
    data: {
      name: 'Telemark Solvorn Field',
      location: 'Vestfold og Telemark, Norway',
      latitude: 59.42,
      longitude: 9.06,
      capacityKw: 1800.0,
      installationDate: new Date('2022-09-20'),
      notes: 'Sub-arctic fixed-tilt installation experiencing seasonal snow coverage.',
      userId: engineer.id,
    },
  });

  console.log('Created 3 solar sites across varying climates.');

  // 5. Create Solar Panels
  const panelsData = [
    {
      siteId: site1.id,
      panelCode: 'HEL-STR01-MOD01',
      manufacturer: 'LONGi Solar',
      modelNumber: 'LR5-72HBD-540M',
      ratedPowerWatts: 540.0,
      ratedVmp: 41.65,
      ratedImp: 12.97,
      ratedVoc: 49.5,
      ratedIsc: 13.85,
      surfaceAreaM2: 2.58,
      tempCoeffPmax: -0.35,
      status: 'ACTIVE',
    },
    {
      siteId: site1.id,
      panelCode: 'HEL-STR01-MOD02',
      manufacturer: 'LONGi Solar',
      modelNumber: 'LR5-72HBD-540M',
      ratedPowerWatts: 540.0,
      ratedVmp: 41.65,
      ratedImp: 12.97,
      ratedVoc: 49.5,
      ratedIsc: 13.85,
      surfaceAreaM2: 2.58,
      tempCoeffPmax: -0.35,
      status: 'ACTIVE',
    },
    {
      siteId: site2.id,
      panelCode: 'NOOR-BLK-A04',
      manufacturer: 'JinkoSolar',
      modelNumber: 'Tiger Pro 72HC-BDVP-535',
      ratedPowerWatts: 535.0,
      ratedVmp: 40.94,
      ratedImp: 13.07,
      ratedVoc: 49.34,
      ratedIsc: 13.79,
      surfaceAreaM2: 2.56,
      tempCoeffPmax: -0.35,
      status: 'ACTIVE',
    },
    {
      siteId: site2.id,
      panelCode: 'NOOR-BLK-B12',
      manufacturer: 'JinkoSolar',
      modelNumber: 'Tiger Pro 72HC-BDVP-535',
      ratedPowerWatts: 535.0,
      ratedVmp: 40.94,
      ratedImp: 13.07,
      ratedVoc: 49.34,
      ratedIsc: 13.79,
      surfaceAreaM2: 2.56,
      tempCoeffPmax: -0.35,
      status: 'MAINTENANCE',
    },
    {
      siteId: site3.id,
      panelCode: 'TEL-SEC3-MOD19',
      manufacturer: 'Canadian Solar',
      modelNumber: 'BiHiKu7 CS7N-650MB-AG',
      ratedPowerWatts: 650.0,
      ratedVmp: 37.9,
      ratedImp: 17.16,
      ratedVoc: 45.1,
      ratedIsc: 18.28,
      surfaceAreaM2: 3.11,
      tempCoeffPmax: -0.34,
      status: 'DEGRADED',
    },
  ];

  const createdPanels = [];
  for (const p of panelsData) {
    const created = await prisma.solarPanel.create({ data: p });
    createdPanels.push(created);
  }
  console.log(`Created ${createdPanels.length} solar panel assets.`);

  // 6. Create Seed Inspections, Predictions, and Measurements
  // Representative demonstration inspections covering distinct classes
  const sampleInspections = [
    {
      panel: createdPanels[0], // Clean
      predictedClass: 'Clean',
      confidence: 0.942,
      probabilities: {
        Clean: 0.942,
        'Bird-Drop': 0.021,
        Dusty: 0.024,
        'Snow-Covered': 0.003,
        'Electrical-Damage': 0.005,
        'Physical-Damage': 0.005,
      },
      status: 'COMPLETED',
      voltage: 41.2,
      current: 12.8,
      irradiance: 1010.0,
      ambientTemp: 26.5,
      notes: 'Routine baseline quarterly drone aerial scan. Clean anti-reflective glass surface.',
    },
    {
      panel: createdPanels[1], // Dusty
      predictedClass: 'Dusty',
      confidence: 0.887,
      probabilities: {
        Clean: 0.041,
        'Bird-Drop': 0.015,
        Dusty: 0.887,
        'Snow-Covered': 0.004,
        'Electrical-Damage': 0.028,
        'Physical-Damage': 0.025,
      },
      status: 'REVIEW_NEEDED',
      voltage: 39.1,
      current: 11.2,
      irradiance: 980.0,
      ambientTemp: 32.0,
      notes: 'Fine desert dust layer after haboob dust storm event. Noticeable optical reflection.',
    },
    {
      panel: createdPanels[2], // Bird-Drop
      predictedClass: 'Bird-Drop',
      confidence: 0.915,
      probabilities: {
        Clean: 0.012,
        'Bird-Drop': 0.915,
        Dusty: 0.038,
        'Snow-Covered': 0.002,
        'Electrical-Damage': 0.021,
        'Physical-Damage': 0.012,
      },
      status: 'REVIEW_NEEDED',
      voltage: 38.4,
      current: 11.0,
      irradiance: 950.0,
      ambientTemp: 34.0,
      notes: 'Localized organic bird soiling on quadrant 2 cell 14. Bypass diode triggered.',
    },
    {
      panel: createdPanels[3], // Electrical-Damage
      predictedClass: 'Electrical-Damage',
      confidence: 0.863,
      probabilities: {
        Clean: 0.005,
        'Bird-Drop': 0.022,
        Dusty: 0.041,
        'Snow-Covered': 0.001,
        'Electrical-Damage': 0.863,
        'Physical-Damage': 0.068,
      },
      status: 'FLAGGED',
      voltage: 27.5, // Significant voltage drop
      current: 9.1,
      irradiance: 920.0,
      ambientTemp: 38.0,
      notes: 'Abnormal discoloration and sub-string bypass activation detected. Possible hot-spot.',
    },
    {
      panel: createdPanels[4], // Snow-Covered
      predictedClass: 'Snow-Covered',
      confidence: 0.978,
      probabilities: {
        Clean: 0.002,
        'Bird-Drop': 0.001,
        Dusty: 0.004,
        'Snow-Covered': 0.978,
        'Electrical-Damage': 0.008,
        'Physical-Damage': 0.007,
      },
      status: 'REVIEW_NEEDED',
      voltage: 12.0,
      current: 0.8,
      irradiance: 420.0,
      ambientTemp: -4.0,
      notes: 'Full winter snow blanket over lower two-thirds of module glass.',
    },
  ];

  for (let idx = 0; idx < sampleInspections.length; idx++) {
    const item = sampleInspections[idx];
    const ins = await prisma.inspection.create({
      data: {
        panelId: item.panel.id,
        userId: engineer.id,
        imagePath: `/uploads/sample-panel-inspection-${idx + 1}.jpg`,
        originalFilename: `field_survey_module_${idx + 1}.jpg`,
        notes: item.notes,
        status: item.status,
      },
    });

    await prisma.prediction.create({
      data: {
        inspectionId: ins.id,
        modelName: 'Fine-Tuned ResNet-50',
        modelArchitecture: 'ResNet-50',
        predictedClass: item.predictedClass,
        classIndex: idx,
        confidence: item.confidence,
        probabilitiesJson: JSON.stringify(item.probabilities),
        inferenceTimeMs: 14.5 + idx * 1.2,
        isMock: true, // Transparently labeled as demo seed
        statusNote: 'DEMO_MOCK_MODE (Pre-seeded demonstration inspection record)',
      },
    });

    const pOut = item.voltage * item.current;
    const pIn = item.irradiance * item.panel.surfaceAreaM2;
    const eta = (pOut / pIn) * 100.0;
    const tCell = item.ambientTemp + ((45.0 - 20.0) / 800.0) * item.irradiance;

    await prisma.measurement.create({
      data: {
        panelId: item.panel.id,
        inspectionId: ins.id,
        voltage: item.voltage,
        current: item.current,
        irradiance: item.irradiance,
        ambientTemp: item.ambientTemp,
        cellTemp: Math.round(tCell * 10) / 10,
        electricalPower: Math.round(pOut * 10) / 10,
        solarInputPower: Math.round(pIn * 10) / 10,
        efficiencyPercent: Math.round(eta * 10) / 10,
        isSimulated: true, // Transparently labeled as simulated seed
        notes: `Simulated physical telemetry for ${item.predictedClass} demonstration condition.`,
      },
    });

    // Add time-series historical points for the first panel
    if (idx === 0) {
      for (let h = 1; h <= 12; h++) {
        const histDate = new Date(Date.now() - h * 3600 * 1000 * 2);
        const sunFactor = Math.sin((h / 12) * Math.PI);
        const irr = Math.max(100, Math.round(980 * sunFactor));
        const v = 40.5 + Math.random() * 1.5;
        const i = Math.max(0.5, Math.round(12.5 * sunFactor * 10) / 10);
        const p = v * i;
        const pin = irr * item.panel.surfaceAreaM2;
        const eff = (p / pin) * 100;

        await prisma.measurement.create({
          data: {
            panelId: item.panel.id,
            voltage: Math.round(v * 10) / 10,
            current: Math.round(i * 10) / 10,
            irradiance: irr,
            ambientTemp: 25.0 + sunFactor * 8,
            cellTemp: Math.round((25.0 + sunFactor * 8 + (25 / 800) * irr) * 10) / 10,
            electricalPower: Math.round(p * 10) / 10,
            solarInputPower: Math.round(pin * 10) / 10,
            efficiencyPercent: Math.min(22.5, Math.max(12.0, Math.round(eff * 10) / 10)),
            isSimulated: true,
            measuredAt: histDate,
          },
        });
      }
    }
  }

  // 7. Maintenance Record
  await prisma.maintenanceRecord.create({
    data: {
      panelId: createdPanels[3].id,
      userId: engineer.id,
      actionTaken: 'On-site bypass diode and junction box thermal inspection scheduled.',
      findings: 'Infrared scan confirmed 18°C localized delta T on middle string diode.',
      resolvedStatus: 'IN_PROGRESS',
    },
  });

  console.log('Seeding completed successfully with transparent demo & physical baseline data.');
}

main()
  .catch(e => {
    console.error('Seeding error:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

// =============================================
// Scoring Engine — Risk Prediction System
// =============================================

/**
 * Default weights for the scoring model.
 * These can be adjusted via the UI sliders.
 */
const DEFAULT_WEIGHTS = {
  cumulativeDPD: 0.55,      // Heaviest weight
  rateOfChange: 0.25,       // Trend acceleration
  paymentMethodChanges: 0.20 // Financial instability signal
};

/**
 * Sigmoid activation function.
 * Maps any real number to (0, 1) range — simulates logistic regression output.
 */
function sigmoid(x) {
  return 1 / (1 + Math.exp(-x));
}

/**
 * Normalize a value to [0, 1] given min/max bounds.
 */
function normalize(value, min, max) {
  if (max === min) return 0;
  return Math.max(0, Math.min(1, (value - min) / (max - min)));
}

/**
 * Compute risk score for a single account.
 *
 * Scoring Matrix (simulated logistic regression / ANN back-propagation):
 *
 * 1. Normalize each feature to [0, 1]
 * 2. Compute weighted linear combination: z = w1*f1 + w2*f2 + w3*f3
 * 3. Apply sigmoid activation: score = sigmoid(z * scale + bias)
 * 4. Return as percentage
 *
 * The scale and bias parameters shape the score distribution curve.
 * - Scale controls the steepness of the sigmoid curve
 * - Bias shifts the decision boundary
 */
function computeRiskScore(account, weights, normBounds) {
  // Feature 1: Cumulative Days Past Due
  const f1 = normalize(account.cumulativeDPD, normBounds.dpdMin, normBounds.dpdMax);

  // Feature 2: Rate of change in payment delays (trend slope)
  const f2 = normalize(account.rateOfChange, normBounds.rocMin, normBounds.rocMax);

  // Feature 3: Frequency of payment method switches
  const f3 = normalize(account.paymentMethodChanges, normBounds.pmcMin, normBounds.pmcMax);

  // Normalize weights to sum to 1
  const totalWeight = weights.cumulativeDPD + weights.rateOfChange + weights.paymentMethodChanges;
  const w1 = weights.cumulativeDPD / totalWeight;
  const w2 = weights.rateOfChange / totalWeight;
  const w3 = weights.paymentMethodChanges / totalWeight;

  // Linear combination (pre-activation)
  const z = w1 * f1 + w2 * f2 + w3 * f3;

  // Apply sigmoid with tuned scale and bias
  // Scale = 10 gives a good spread; bias = -4 shifts midpoint
  const SCALE = 10;
  const BIAS = -4;
  const rawScore = sigmoid(z * SCALE + BIAS);

  // Convert to percentage, round to 1 decimal
  return Math.round(rawScore * 1000) / 10;
}

/**
 * Determine risk tier from score.
 */
function getRiskTier(score) {
  if (score >= 65) return 'HIGH';
  if (score >= 35) return 'MEDIUM';
  return 'LOW';
}

/**
 * Process all accounts: compute scores and assign tiers.
 * Returns computed normalization bounds for transparency.
 */
function scoreAllAccounts(accounts, weights = DEFAULT_WEIGHTS) {
  // Compute normalization bounds from the dataset
  const normBounds = {
    dpdMin: 0,
    dpdMax: Math.max(...accounts.map(a => a.cumulativeDPD), 1),
    rocMin: Math.min(...accounts.map(a => a.rateOfChange)),
    rocMax: Math.max(...accounts.map(a => a.rateOfChange), 1),
    pmcMin: 0,
    pmcMax: Math.max(...accounts.map(a => a.paymentMethodChanges), 1)
  };

  accounts.forEach(account => {
    account.riskScore = computeRiskScore(account, weights, normBounds);
    account.riskTier = getRiskTier(account.riskScore);
  });

  return normBounds;
}

/**
 * Compute aggregate metrics from scored accounts.
 */
function computeMetrics(accounts) {
  const total = accounts.length;
  const highRisk = accounts.filter(a => a.riskTier === 'HIGH').length;
  const mediumRisk = accounts.filter(a => a.riskTier === 'MEDIUM').length;
  const lowRisk = accounts.filter(a => a.riskTier === 'LOW').length;

  const avgRisk = total > 0
    ? Math.round(accounts.reduce((s, a) => s + a.riskScore, 0) / total * 10) / 10
    : 0;

  const delinquentRate = total > 0
    ? Math.round((accounts.filter(a => a.currentDPD > 30).length / total) * 1000) / 10
    : 0;

  const totalExposure = accounts.reduce((s, a) => s + a.loanAmount, 0);
  const highRiskExposure = accounts.filter(a => a.riskTier === 'HIGH').reduce((s, a) => s + a.loanAmount, 0);

  return {
    total,
    highRisk,
    mediumRisk,
    lowRisk,
    avgRisk,
    delinquentRate,
    totalExposure,
    highRiskExposure
  };
}

/**
 * Simple K-Means clustering implementation.
 * Groups accounts into 3 clusters based on normalized currentDPD, loanAmount, and riskScore.
 */
function runKMeans(accounts, k = 3) {
  if (accounts.length === 0) return [];
  
  const maxDPD = Math.max(...accounts.map(a => a.currentDPD), 1);
  const maxLoan = Math.max(...accounts.map(a => a.loanAmount), 1);
  const maxScore = 100;
  
  const data = accounts.map(a => ({
    account: a,
    features: [
      a.currentDPD / maxDPD,
      a.loanAmount / maxLoan,
      a.riskScore / maxScore
    ]
  }));

  // Initialize centroids deterministically for stability
  let centroids = [];
  for (let i = 0; i < k; i++) {
    const idx = Math.floor((i + 0.5) * (data.length / k)) % data.length;
    centroids.push([...data[idx].features]);
  }

  const maxIterations = 20;
  let assignments = new Array(data.length).fill(-1);

  for (let iter = 0; iter < maxIterations; iter++) {
    let changed = false;
    
    // Assign points to nearest centroid
    for (let i = 0; i < data.length; i++) {
      let minDist = Infinity;
      let closestCluster = 0;
      for (let c = 0; c < k; c++) {
        let dist = 0;
        for (let f = 0; f < 3; f++) {
          dist += Math.pow(data[i].features[f] - centroids[c][f], 2);
        }
        if (dist < minDist) {
          minDist = dist;
          closestCluster = c;
        }
      }
      if (assignments[i] !== closestCluster) {
        assignments[i] = closestCluster;
        changed = true;
      }
    }

    if (!changed) break;

    // Recalculate centroids
    let newCentroids = Array.from({ length: k }, () => [0, 0, 0]);
    let counts = new Array(k).fill(0);

    for (let i = 0; i < data.length; i++) {
      const c = assignments[i];
      counts[c]++;
      for (let f = 0; f < 3; f++) {
        newCentroids[c][f] += data[i].features[f];
      }
    }

    for (let c = 0; c < k; c++) {
      if (counts[c] > 0) {
        centroids[c] = newCentroids[c].map(v => v / counts[c]);
      }
    }
  }

  // Group accounts by cluster
  const clusters = Array.from({ length: k }, (_, i) => ({
    id: i,
    accounts: [],
    avgDPD: 0,
    avgLoan: 0,
    avgRisk: 0,
    name: ''
  }));

  for (let i = 0; i < data.length; i++) {
    clusters[assignments[i]].accounts.push(data[i].account);
  }

  // Calculate stats
  clusters.forEach(c => {
    const count = c.accounts.length;
    if (count > 0) {
      c.avgDPD = Math.round(c.accounts.reduce((s, a) => s + a.currentDPD, 0) / count * 10) / 10;
      c.avgLoan = Math.round(c.accounts.reduce((s, a) => s + a.loanAmount, 0) / count);
      c.avgRisk = Math.round(c.accounts.reduce((s, a) => s + a.riskScore, 0) / count * 10) / 10;
    }
  });

  // Sort clusters by avgRisk to name them logically
  clusters.sort((a, b) => a.avgRisk - b.avgRisk);
  
  if (clusters[0]) clusters[0].name = "Stable / Low Risk Cohort";
  if (clusters[1]) clusters[1].name = "Moderate / Sporadic Risk Cohort";
  if (clusters[2]) clusters[2].name = "High Delinquency Risk Cohort";

  return clusters;
}

// Export
window.ScoringEngine = {
  DEFAULT_WEIGHTS,
  computeRiskScore,
  getRiskTier,
  scoreAllAccounts,
  computeMetrics,
  normalize,
  sigmoid,
  runKMeans
};

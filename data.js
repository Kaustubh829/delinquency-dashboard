// =============================================
// Mock Dataset Generator — Auto Loan Accounts
// Enhanced: 12-month detailed payment history
// =============================================

const FIRST_NAMES = [
  'James', 'Maria', 'Robert', 'Patricia', 'David', 'Jennifer', 'Michael', 'Linda',
  'William', 'Elizabeth', 'Richard', 'Barbara', 'Joseph', 'Susan', 'Thomas', 'Jessica',
  'Charles', 'Sarah', 'Christopher', 'Karen', 'Daniel', 'Nancy', 'Matthew', 'Lisa',
  'Anthony', 'Betty', 'Mark', 'Margaret', 'Donald', 'Sandra', 'Steven', 'Ashley',
  'Andrew', 'Dorothy', 'Paul', 'Kimberly', 'Joshua', 'Emily', 'Kenneth', 'Donna',
  'Kevin', 'Michelle', 'Brian', 'Carol', 'George', 'Amanda', 'Timothy', 'Melissa',
  'Ronald', 'Deborah', 'Jason', 'Stephanie', 'Edward', 'Rebecca', 'Jeffrey', 'Sharon',
  'Ryan', 'Laura', 'Jacob', 'Cynthia', 'Gary', 'Kathleen', 'Nicholas', 'Amy',
  'Eric', 'Angela', 'Jonathan', 'Shirley', 'Stephen', 'Anna', 'Larry', 'Brenda',
  'Justin', 'Pamela', 'Scott', 'Emma', 'Brandon', 'Nicole', 'Benjamin', 'Helen',
  'Samuel', 'Samantha', 'Raymond', 'Katherine', 'Gregory', 'Christine', 'Frank', 'Debra',
  'Alexander', 'Rachel', 'Patrick', 'Carolyn', 'Jack', 'Janet', 'Dennis', 'Catherine'
];

const LAST_NAMES = [
  'Smith', 'Johnson', 'Williams', 'Brown', 'Jones', 'Garcia', 'Miller', 'Davis',
  'Rodriguez', 'Martinez', 'Hernandez', 'Lopez', 'Gonzalez', 'Wilson', 'Anderson',
  'Thomas', 'Taylor', 'Moore', 'Jackson', 'Martin', 'Lee', 'Perez', 'Thompson',
  'White', 'Harris', 'Sanchez', 'Clark', 'Ramirez', 'Lewis', 'Robinson', 'Walker',
  'Young', 'Allen', 'King', 'Wright', 'Scott', 'Torres', 'Nguyen', 'Hill', 'Flores',
  'Green', 'Adams', 'Nelson', 'Baker', 'Hall', 'Rivera', 'Campbell', 'Mitchell',
  'Carter', 'Roberts', 'Gomez', 'Phillips', 'Evans', 'Turner', 'Diaz', 'Parker',
  'Cruz', 'Edwards', 'Collins', 'Reyes', 'Stewart', 'Morris', 'Morales', 'Murphy',
  'Cook', 'Rogers', 'Gutierrez', 'Ortiz', 'Morgan', 'Cooper', 'Peterson', 'Bailey',
  'Reed', 'Kelly', 'Howard', 'Ramos', 'Kim', 'Cox', 'Ward', 'Richardson', 'Watson',
  'Brooks', 'Chavez', 'Wood', 'James', 'Bennett', 'Gray', 'Mendoza', 'Ruiz', 'Hughes',
  'Price', 'Alvarez', 'Castillo', 'Sanders', 'Patel', 'Myers', 'Long', 'Ross', 'Foster'
];

const STATUSES = ['Pending Review', 'Contacted', 'Escalated', 'Resolved'];

const PAYMENT_METHODS = ['Bank Transfer', 'Credit Card', 'Debit Card', 'UPI', 'Check', 'Auto-Debit'];

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function seededRandom(seed) {
  let s = seed;
  return function () {
    s = (s * 16807 + 0) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/**
 * Generate detailed 12-month payment history for an account.
 * Each record has: month, dueDate, paidDate, amountDue, amountPaid, daysLate, status, paymentMethod
 */
function generatePaymentHistory(rng, profile, loanAmount) {
  const history = [];
  const emi = Math.round(loanAmount / 48); // 4-year loan EMI
  const now = new Date(2026, 6, 1); // July 2026
  let currentMethod = PAYMENT_METHODS[Math.floor(rng() * PAYMENT_METHODS.length)];

  for (let m = 11; m >= 0; m--) {
    const payMonth = new Date(now.getFullYear(), now.getMonth() - m - 1, 1);
    const dueDay = 5; // Due on the 5th of each month
    const dueDate = new Date(payMonth.getFullYear(), payMonth.getMonth(), dueDay);

    let daysLate = 0;
    let amountPaid = emi;
    let status = 'On-Time';
    let paidDate = new Date(dueDate);

    if (profile === 'high') {
      // High risk: increasing delays, occasional misses
      const monthIndex = 11 - m; // 0 = oldest, 11 = newest
      if (rng() < 0.12) {
        // Missed payment
        daysLate = null;
        amountPaid = 0;
        status = 'Missed';
        paidDate = null;
      } else {
        daysLate = Math.round(rng() * 12 + monthIndex * (2 + rng() * 4));
        daysLate = Math.max(0, daysLate);
        if (daysLate > 0) {
          status = 'Late';
          paidDate = new Date(dueDate.getTime() + daysLate * 86400000);
          // Sometimes partial payment
          if (rng() < 0.15) {
            amountPaid = Math.round(emi * (0.5 + rng() * 0.4));
            status = 'Late';
          }
        }
      }
    } else if (profile === 'medium') {
      // Medium risk: sporadic delays
      if (rng() < 0.05) {
        daysLate = null;
        amountPaid = 0;
        status = 'Missed';
        paidDate = null;
      } else if (rng() > 0.45) {
        daysLate = Math.round(rng() * 18);
        if (daysLate > 0) {
          status = 'Late';
          paidDate = new Date(dueDate.getTime() + daysLate * 86400000);
        }
      }
    } else {
      // Low risk: mostly on time
      if (rng() > 0.85) {
        daysLate = Math.round(rng() * 6);
        if (daysLate > 0) {
          status = 'Late';
          paidDate = new Date(dueDate.getTime() + daysLate * 86400000);
        }
      }
    }

    // Payment method changes
    if (rng() < (profile === 'high' ? 0.25 : profile === 'medium' ? 0.1 : 0.03)) {
      const newMethod = PAYMENT_METHODS[Math.floor(rng() * PAYMENT_METHODS.length)];
      if (newMethod !== currentMethod) currentMethod = newMethod;
    }

    history.push({
      month: MONTH_NAMES[payMonth.getMonth()] + ' ' + payMonth.getFullYear(),
      dueDate: formatDate(dueDate),
      paidDate: paidDate ? formatDate(paidDate) : null,
      amountDue: emi,
      amountPaid: amountPaid,
      daysLate: daysLate,
      status: status,
      paymentMethod: currentMethod
    });
  }

  return history;
}

function formatDate(date) {
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const yyyy = date.getFullYear();
  return `${yyyy}-${mm}-${dd}`;
}

function generateAccounts(count = 200) {
  const rng = seededRandom(42);
  const accounts = [];

  for (let i = 0; i < count; i++) {
    const id = `AF-${String(100000 + i).slice(0)}`;
    const firstName = FIRST_NAMES[Math.floor(rng() * FIRST_NAMES.length)];
    const lastName = LAST_NAMES[Math.floor(rng() * LAST_NAMES.length)];
    const name = `${firstName} ${lastName}`;

    // Loan amount: $8,000 — $65,000
    const loanAmount = Math.round((8000 + rng() * 57000) / 100) * 100;

    // Risk profile selection (weighted: ~30% high-risk, ~35% medium, ~35% low)
    const profileRoll = rng();
    let profile;
    if (profileRoll < 0.30) profile = 'high';
    else if (profileRoll < 0.65) profile = 'medium';
    else profile = 'low';

    // Generate 12-month detailed payment history
    const paymentHistory = generatePaymentHistory(rng, profile, loanAmount);

    // Extract last 6 months of delays for the existing scoring system
    const last6 = paymentHistory.slice(-6);
    const paymentDelays = last6.map(p => p.daysLate === null ? 30 : p.daysLate); // missed = 30 days

    // Count of late payments (delay > 0)
    const latePaymentCount = paymentDelays.filter(d => d > 0).length;

    // Cumulative DPD
    const cumulativeDPD = paymentDelays.reduce((a, b) => a + b, 0);

    // Current DPD (most recent month)
    const currentDPD = paymentDelays[5];

    // Payment method changes (count unique methods in history)
    const methods = paymentHistory.map(p => p.paymentMethod);
    let paymentMethodChanges = 0;
    for (let j = 1; j < methods.length; j++) {
      if (methods[j] !== methods[j - 1]) paymentMethodChanges++;
    }

    // Rate of change in payment delays (slope of the trend)
    let rateOfChange = 0;
    if (paymentDelays.length >= 2) {
      const n = paymentDelays.length;
      const xMean = (n - 1) / 2;
      const yMean = paymentDelays.reduce((a, b) => a + b, 0) / n;
      let num = 0, den = 0;
      for (let j = 0; j < n; j++) {
        num += (j - xMean) * (paymentDelays[j] - yMean);
        den += (j - xMean) * (j - xMean);
      }
      rateOfChange = den !== 0 ? num / den : 0;
    }

    // Status assignment
    let status;
    if (profile === 'high') {
      const sr = rng();
      status = sr < 0.4 ? 'Pending Review' : sr < 0.7 ? 'Contacted' : sr < 0.9 ? 'Escalated' : 'Resolved';
    } else if (profile === 'medium') {
      const sr = rng();
      status = sr < 0.5 ? 'Pending Review' : sr < 0.8 ? 'Contacted' : 'Resolved';
    } else {
      status = rng() < 0.6 ? 'Pending Review' : 'Resolved';
    }

    accounts.push({
      id,
      name,
      loanAmount,
      paymentDelays,         // Array[6]: days late per month (M-6 to M-1)
      paymentHistory,        // Array[12]: detailed payment records
      latePaymentCount,
      cumulativeDPD,
      currentDPD,
      paymentMethodChanges,
      rateOfChange,          // Slope of delay trend
      riskScore: 0,          // Computed dynamically
      riskTier: '',          // Computed dynamically
      status,
      profile                // Internal reference
    });
  }

  return accounts;
}

// Counter for new account IDs
let nextAccountId = 100200;

/**
 * Create a new account from user input.
 */
function createAccount(data) {
  const id = `AF-${nextAccountId++}`;
  const loanAmount = parseInt(data.loanAmount) || 20000;
  const emi = Math.round(loanAmount / 48);

  // Generate empty payment history (new account)
  const paymentHistory = [];
  const now = new Date(2026, 6, 1);
  for (let m = 11; m >= 0; m--) {
    const payMonth = new Date(now.getFullYear(), now.getMonth() - m - 1, 1);
    paymentHistory.push({
      month: MONTH_NAMES[payMonth.getMonth()] + ' ' + payMonth.getFullYear(),
      dueDate: formatDate(new Date(payMonth.getFullYear(), payMonth.getMonth(), 5)),
      paidDate: formatDate(new Date(payMonth.getFullYear(), payMonth.getMonth(), 5)),
      amountDue: emi,
      amountPaid: emi,
      daysLate: 0,
      status: 'On-Time',
      paymentMethod: 'Auto-Debit'
    });
  }

  return {
    id,
    name: data.name || 'New Customer',
    loanAmount,
    paymentDelays: [0, 0, 0, 0, 0, 0],
    paymentHistory,
    latePaymentCount: 0,
    cumulativeDPD: 0,
    currentDPD: 0,
    paymentMethodChanges: 0,
    rateOfChange: 0,
    riskScore: 0,
    riskTier: '',
    status: 'Pending Review',
    profile: 'low'
  };
}

// Export for use
window.DataModule = {
  generateAccounts,
  createAccount,
  STATUSES,
  PAYMENT_METHODS
};

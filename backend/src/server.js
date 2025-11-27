// Get current account balance for a customer
// ...existing code...
// Deposit endpoint
// ...existing code...
// ...existing code...
import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import mysql from "mysql2/promise";
// ...existing code...
// ...existing code...

dotenv.config();

const app = express();
app.use(cors());
app.use(express.json());

// MySQL pool connection
export const pool = mysql.createPool({
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASS,
  database: process.env.DB_NAME,
  waitForConnections: true,
  connectionLimit: 10,
});

// Helpers: generate account number and Luhn-valid card number
function generateAccountNumber() {
  // simple 12-digit account number, random
  const part = Math.floor(100000000000 + Math.random() * 900000000000);
  return String(part);
}

function luhnChecksumDigit(numberWithoutCheck) {
  const digits = numberWithoutCheck.split('').map(d => parseInt(d, 10));
  let sum = 0;
  for (let i = digits.length - 1, j = 0; i >= 0; i--, j++) {
    let d = digits[i];
    if (j % 2 === 0) {
      d = d * 2;
      if (d > 9) d -= 9;
    }
    sum += d;
  }
  const mod = sum % 10;
  return (10 - mod) % 10;
}

function generateCardNumber() {
  // generate 15 random digits and compute Luhn check digit => 16-digit card
  let prefix = '4'; // start with 4 (Visa-like) to look realistic
  let body = '';
  // make total length 15 before check digit
  while ((prefix + body).length < 15) {
    body += Math.floor(Math.random() * 10).toString();
  }
  const partial = prefix + body; // 15 digits
  const check = luhnChecksumDigit(partial);
  return partial + String(check);
}

// Derive preferred card_id from account_id last digit (e.g., A-1001 -> 1)
function deriveCardIdFromAccountId(accountId) {
  const aid = String(accountId || '').trim();
  const m = aid.match(/(\d+)$/);
  if (!m || !m[1]) return null;
  const digits = m[1];
  const last = digits[digits.length - 1];
  const num = Number(last);
  return Number.isFinite(num) ? num : null;
}

// Choose an available integer card_id, preferring last digit; fall back to larger numeric variants or random
async function pickAvailableCardId(conn, accountId) {
  const tryIds = [];
  const aidStr = String(accountId || '').trim();
  const digitsOnly = (aidStr.match(/(\d+)$/) || [null, ''])[1];
  const lastDigit = deriveCardIdFromAccountId(accountId);
  if (lastDigit !== null) tryIds.push(lastDigit);
  if (digitsOnly) {
    // try full numeric part and then last two/three digits
    const full = Number(digitsOnly);
    if (Number.isFinite(full)) tryIds.push(full);
    if (digitsOnly.length >= 2) tryIds.push(Number(digitsOnly.slice(-2)));
    if (digitsOnly.length >= 3) tryIds.push(Number(digitsOnly.slice(-3)));
  }
  // a few random fallbacks
  for (let i = 0; i < 5; i++) tryIds.push(Math.floor(100 + Math.random() * 900));

  for (const cand of tryIds) {
    try {
      const [rows] = await conn.query('SELECT card_id FROM Cards WHERE card_id = ? LIMIT 1', [cand]);
      if (!Array.isArray(rows) || rows.length === 0) return cand;
    } catch (_) { /* ignore probe errors and try next */ }
  }
  // last resort
  return Math.floor(1000 + Math.random() * 9000);
}

function generateInternalAccountId() {
  // predictable but unique: AC + timestamp + 3 random digits
  return 'AC' + Date.now().toString().slice(-10) + Math.floor(100 + Math.random() * 900).toString();
}

function generateAccountIdForColumn(isNumeric, maxLen) {
  if (isNumeric) {
    // produce a numeric id that fits common integer types
    // prefer 32-bit signed range for INT columns
    // if maxLen suggests BIGINT we can return a larger number
    // Use safe bounds: INT max ~2147483647, BIGINT max is large
    const intMax = 2147483647;
    const bigMax = 9007199254740991; // JS safe integer upper bound
    // choose a number in a reasonable range
    const base = Math.floor(Math.random() * 900000000) + 100000000; // 9- or 10-digit
    // ensure it doesn't overflow JS safe integer limit
    const val = base;
    if (val > intMax) return String(intMax - Math.floor(Math.random() * 1000));
    return String(val);
  }
  // string column: ensure length <= maxLen (fallback to 16)
  const max = (maxLen && Number(maxLen) > 4) ? Number(maxLen) : 16;
  // start with prefix and fill with digits
  const prefix = 'AC';
  const need = Math.max(0, max - prefix.length);
  let digits = '';
  while (digits.length < need) digits += Math.floor(Math.random() * 10).toString();
  return (prefix + digits).slice(0, max);
}

// Generate a simple account_id that matches pattern A-<digit> (per CHECK '^A-[0-9]')
// Tries A-1 .. A-9 and returns the first free one. Falls back to a random digit if query fails.
async function generateAccountIdSimple(conn) {
  try {
    const [rows] = await conn.query("SELECT account_id FROM Accounts WHERE account_id LIKE 'A-%'");
    const used = new Set(Array.isArray(rows) ? rows.map(r => String(r.account_id || '')) : []);
    for (let d = 1; d <= 9; d++) {
      const id = `A-${d}`;
      if (!used.has(id)) return id;
    }
    // All taken; pick A-9 (will likely fail due to PK), but return anyway
    return 'A-9';
  } catch (_e) {
    // If we cannot read Accounts, just pick a random digit
    const d = Math.floor(1 + Math.random() * 9);
    return `A-${d}`;
  }
}

// Derive account_id from a customer_id like C-1005 -> A-1005
// Ensures uniqueness; falls back to generateAccountIdSimple if taken or not derivable
async function deriveAccountIdFromCustomer(conn, customerId) {
  try {
    const cid = String(customerId || '').trim();
    let digits = null;
    const m = cid.match(/^C-(\d+)/i);
    if (m && m[1]) digits = m[1];
    if (!digits) {
      const onlyDigits = cid.replace(/\D+/g, '');
      if (onlyDigits) digits = onlyDigits;
    }
    if (!digits) return await generateAccountIdSimple(conn);
    const candidate = `A-${digits}`;
    const [rows] = await conn.query('SELECT account_id FROM Accounts WHERE account_id = ? LIMIT 1', [candidate]);
    if (Array.isArray(rows) && rows.length > 0) {
      // already exists, fallback to simple generator
      return await generateAccountIdSimple(conn);
    }
    return candidate;
  } catch (_e) {
    return await generateAccountIdSimple(conn);
  }
}

// Get last digit from customer id, e.g., C-1001 -> 1
function deriveBranchIdFromCustomerId(customerId) {
  const cid = String(customerId || '').trim();
  const m = cid.match(/(\d+)$/);
  if (!m || !m[1]) return null;
  const digits = m[1];
  const last = digits[digits.length - 1];
  const num = Number(last);
  return Number.isFinite(num) ? num : null;
}

// Ensure the derived branch id exists in Branches; otherwise return null
async function resolveBranchId(conn, customerId) {
  try {
    const cand = deriveBranchIdFromCustomerId(customerId);
    if (cand === null) return null;
    const [rows] = await conn.query('SELECT branch_id FROM Branches WHERE branch_id = ? LIMIT 1', [cand]);
    return (Array.isArray(rows) && rows.length) ? cand : null;
  } catch (_e) {
    return null;
  }
}

// Create the derived branch if it doesn't exist, then return its id
async function resolveOrCreateBranchId(conn, customerId) {
  const cand = deriveBranchIdFromCustomerId(customerId);
  if (cand === null) return null;
  // If exists, return
  try {
    const [rows] = await conn.query('SELECT branch_id FROM Branches WHERE branch_id = ? LIMIT 1', [cand]);
    if (Array.isArray(rows) && rows.length) return cand;
  } catch (_e) { /* will try to insert */ }
  // Try to insert minimal row; attempt with (branch_id, name), then fallback to (branch_id)
  try {
    await conn.query('INSERT IGNORE INTO Branches (branch_id, name) VALUES (?, ?)', [cand, `Auto Branch ${cand}`]);
  } catch (_e1) {
    try {
      await conn.query('INSERT IGNORE INTO Branches (branch_id) VALUES (?)', [cand]);
    } catch (_e2) {
      // give up on creating; return null so caller can fallback
    }
  }
  try {
    const [rows2] = await conn.query('SELECT branch_id FROM Branches WHERE branch_id = ? LIMIT 1', [cand]);
    return (Array.isArray(rows2) && rows2.length) ? cand : null;
  } catch (_e3) {
    return null;
  }
}

// Ensure LoanRequests table exists (keeps schema lightweight for requests)
(async function ensureLoanRequests() {
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS LoanRequests (
        request_id INT AUTO_INCREMENT PRIMARY KEY,
        customer_id VARCHAR(50) NOT NULL,
        loan_type VARCHAR(50),
        amount DECIMAL(12,2),
        status VARCHAR(20) DEFAULT 'pending',
        request_date DATETIME DEFAULT CURRENT_TIMESTAMP,
        approved_date DATETIME DEFAULT NULL,
        FOREIGN KEY (customer_id) REFERENCES Customers(customer_id)
      ) ENGINE=InnoDB;
    `);
    console.log('LoanRequests table checked/created');
  } catch (e) {
    console.warn('Could not ensure LoanRequests table:', e.message);
  }
})();

// Ensure Deposits.created_at exists so transfers can record timestamps and UI shows date/time
(async function ensureDepositsCreatedAt() {
  try {
    // Try modern ALTER TABLE with IF NOT EXISTS (MySQL 8+)
    await pool.query("ALTER TABLE Deposits ADD COLUMN IF NOT EXISTS created_at DATETIME DEFAULT CURRENT_TIMESTAMP;");
    console.log('Deposits.created_at column checked/created');
  } catch (e) {
    // Fallback: check information_schema and ALTER if missing (works on older MySQL)
    try {
      const [cols] = await pool.query("SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'Deposits' AND COLUMN_NAME = 'created_at'", [process.env.DB_NAME]);
      if (cols.length === 0) {
        await pool.query("ALTER TABLE Deposits ADD COLUMN created_at DATETIME DEFAULT CURRENT_TIMESTAMP;");
        console.log('Deposits.created_at column added (fallback)');
      } else {
        console.log('Deposits.created_at column already present (fallback)');
      }
    } catch (inner) {
      console.warn('Could not ensure Deposits.created_at column:', inner.message);
    }
  }
})();

// Ensure TransactionRequests table exists (stores pending deposit/withdraw requests)
(async function ensureTransactionRequests() {
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS TransactionRequests (
        request_id INT AUTO_INCREMENT PRIMARY KEY,
        customer_id VARCHAR(50) NOT NULL,
        card_id VARCHAR(50) DEFAULT NULL,
        tx_type VARCHAR(20) NOT NULL,
        amount DECIMAL(12,2) NOT NULL,
        status VARCHAR(20) DEFAULT 'pending',
        request_date DATETIME DEFAULT CURRENT_TIMESTAMP,
        approved_date DATETIME DEFAULT NULL,
        approver_employee_id VARCHAR(50) DEFAULT NULL,
        FOREIGN KEY (customer_id) REFERENCES Customers(customer_id)
      ) ENGINE=InnoDB;
    `);
    console.log('TransactionRequests table checked/created');
  } catch (e) {
    console.warn('Could not ensure TransactionRequests table:', e.message);
  }
})();

// Ensure Cards has a card_password column so card password endpoints don't fail
(async function ensureCardPasswordColumn() {
  try {
    // MySQL 8.0+ supports ADD COLUMN IF NOT EXISTS; this is a lightweight check/alter
    await pool.query("ALTER TABLE Cards ADD COLUMN IF NOT EXISTS card_password VARCHAR(255) DEFAULT NULL;");
    console.log('Cards.card_password column checked/created');
  } catch (e) {
    // If ALTER TABLE with IF NOT EXISTS isn't supported, try a safe information_schema check as fallback
    try {
      const [cols] = await pool.query("SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'Cards' AND COLUMN_NAME = 'card_password'", [process.env.DB_NAME]);
      if (cols.length === 0) {
        await pool.query("ALTER TABLE Cards ADD COLUMN card_password VARCHAR(255) DEFAULT NULL;");
      }
      console.log('Cards.card_password column checked/created (fallback)');
    } catch (inner) {
      console.warn('Could not ensure Cards.card_password column:', inner.message);
    }
  }
})();

// Try to make Loans.loan_id AUTO_INCREMENT so approvals can insert without specifying loan_id
// ALTER TABLE Loans block removed: schema is now correct, no need to modify loan_id

// Health check route
app.get("/health", async (_req, res) => {
  try {
    const [rows] = await pool.query("SELECT 1 AS ok");
    res.json({ status: "ok", db: rows[0].ok === 1 });
  } catch (e) {
    // In development allow a relaxed healthy response so frontend can verify connectivity
    if (process.env.NODE_ENV !== 'production') {
      return res.json({ status: 'ok', db: false, note: 'db-unavailable-dev' });
    }
    res.status(500).json({ status: "error", error: e.message });
  }
});

// Signup route
app.post('/signup', async (req, res) => {
  const { username, password, role, customer_id, employee_id } = req.body;
  if (!username || !password || !role) return res.status(400).json({ error: 'missing-fields' });

  try {
    // Check role-specific id exists
    if (role === 'customer') {
      if (!customer_id) return res.status(400).json({ error: 'missing-customer-id' });
      const [rows] = await pool.query('SELECT customer_id FROM Customers WHERE customer_id = ?', [customer_id]);
      if (rows.length === 0) return res.status(400).json({ error: 'customer-not-found' });
    } else if (role === 'employee') {
      if (!employee_id) return res.status(400).json({ error: 'missing-employee-id' });
      const [rows] = await pool.query('SELECT employee_id FROM Employees WHERE employee_id = ?', [employee_id]);
      if (rows.length === 0) return res.status(400).json({ error: 'employee-not-found' });
    } else {
      return res.status(400).json({ error: 'invalid-role' });
    }

    // Check username availability
    const [existing] = await pool.query('SELECT user_id FROM Users WHERE username = ?', [username]);
    if (existing.length > 0) return res.status(400).json({ error: 'username-taken' });

    const hashed = await bcrypt.hash(password, 10);
    const insertSql = `INSERT INTO Users (username,password,role,customer_id,employee_id) VALUES (?,?,?,?,?)`;
    await pool.query(insertSql, [username, hashed, role, customer_id || null, employee_id || null]);
    res.json({ status: 'ok' });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'server-error', detail: e.message });
  }
});

// Customer: create a loan request
app.post('/loan/request', async (req, res) => {
  const { customer_id, loan_type, amount } = req.body;
  if (!customer_id || !amount) return res.status(400).json({ error: 'missing-fields' });
  if (Number(amount) >= 20000) return res.status(400).json({ error: 'amount-limit', message: 'Amount must be less than 20000' });
  try {
    // verify customer exists
    const [cust] = await pool.query('SELECT customer_id FROM Customers WHERE customer_id = ?', [customer_id]);
    if (cust.length === 0) return res.status(400).json({ error: 'customer-not-found' });

    await pool.query('INSERT INTO LoanRequests (customer_id, loan_type, amount) VALUES (?,?,?)', [customer_id, loan_type || null, amount]);
    res.json({ status: 'ok', message: 'loan-request-sent' });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'server-error', detail: e.message });
  }
});

// Employee: list pending loan requests
app.get('/loan/requests', async (req, res) => {
  try {
    // Try to include customer name if available
    let rows;
    try {
      const [r] = await pool.query("SELECT lr.request_id, lr.customer_id, lr.loan_type, lr.amount, lr.request_date, c.name AS customer_name FROM LoanRequests lr LEFT JOIN Customers c ON lr.customer_id = c.customer_id WHERE lr.status = 'pending'");
      rows = r;
    } catch (inner) {
      const [r] = await pool.query("SELECT request_id, customer_id, loan_type, amount, request_date FROM LoanRequests WHERE status = 'pending'");
      rows = r;
    }
    res.json({ status: 'ok', requests: rows });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'server-error', detail: e.message });
  }
});

// Employee: approve a loan request -> create entry in Loans and mark request approved
app.post('/loan/approve', async (req, res) => {
  const { request_id, approver_employee_id } = req.body;
  if (!request_id || !approver_employee_id) return res.status(400).json({ error: 'missing-fields' });
  try {
    // fetch request
    const [rows] = await pool.query('SELECT * FROM LoanRequests WHERE request_id = ? AND status = "pending"', [request_id]);
    if (rows.length === 0) return res.status(400).json({ error: 'request-not-found-or-not-pending' });
    const reqrow = rows[0];

    // insert into Loans table and rely on AUTO_INCREMENT for loan_id
    try {
      await pool.query('INSERT INTO Loans (customer_id, loan_type, amount, status, issue_date) VALUES (?,?,?,?,CURDATE())', [reqrow.customer_id, reqrow.loan_type, reqrow.amount, 'approved']);
    } catch (insErr) {
      // If insertion fails for any reason, log and continue marking the request approved.
      console.warn('Could not insert into Loans table:', insErr.message);
    }

    await pool.query('UPDATE LoanRequests SET status = ?, approved_date = NOW() WHERE request_id = ?', ['approved', request_id]);
    res.json({ status: 'ok', message: 'loan-approved' });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'server-error', detail: e.message });
  }
});

// Customer: list own loan requests
app.get('/loan/my-requests', async (req, res) => {
  const customer_id = req.query.customer_id;
  if (!customer_id) return res.status(400).json({ error: 'missing-customer-id' });
  try {
  const [rows] = await pool.query('SELECT request_id, loan_type, amount, status, request_date, approved_date FROM LoanRequests WHERE customer_id = ? ORDER BY request_date DESC', [customer_id]);
    res.json({ status: 'ok', requests: rows });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'server-error', detail: e.message });
  }
});

// Customer: create a transaction request (deposit or withdraw)
app.post('/transaction/request', async (req, res) => {
  const { customer_id, card_id, tx_type, amount } = req.body;
  if (!customer_id || !tx_type || !amount) return res.status(400).json({ error: 'missing-fields' });
  if (!['deposit', 'withdraw'].includes(tx_type)) return res.status(400).json({ error: 'invalid-tx-type' });
  try {
    // verify customer exists
    const [cust] = await pool.query('SELECT customer_id FROM Customers WHERE customer_id = ?', [customer_id]);
    if (cust.length === 0) return res.status(400).json({ error: 'customer-not-found' });
    await pool.query('INSERT INTO TransactionRequests (customer_id, card_id, tx_type, amount) VALUES (?,?,?,?)', [customer_id, card_id || null, tx_type, amount]);
    res.json({ status: 'ok', message: 'transaction-request-sent' });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'server-error', detail: e.message });
  }
});

// Employee: list pending transaction requests
app.get('/transaction/requests', async (req, res) => {
  try {
    const [rows] = await pool.query("SELECT tr.request_id, tr.customer_id, tr.card_id, tr.tx_type, tr.amount, tr.request_date, c.name AS customer_name FROM TransactionRequests tr LEFT JOIN Customers c ON tr.customer_id = c.customer_id WHERE tr.status = 'pending'");
    res.json({ status: 'ok', requests: rows });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'server-error', detail: e.message });
  }
});

// Employee: approve a transaction request -> perform the transaction and mark request approved
app.post('/transaction/approve', async (req, res) => {
  const { request_id, approver_employee_id } = req.body;
  if (!request_id || !approver_employee_id) return res.status(400).json({ error: 'missing-fields' });
  const conn = await pool.getConnection();
  try {
    const [rows] = await conn.query('SELECT * FROM TransactionRequests WHERE request_id = ? AND status = "pending"', [request_id]);
    if (rows.length === 0) {
      conn.release();
      return res.status(400).json({ error: 'request-not-found-or-not-pending' });
    }
    const reqrow = rows[0];
    await conn.beginTransaction();
    // For withdraw, ensure sufficient funds
    if (reqrow.tx_type === 'withdraw') {
      const [accRows] = await conn.query('SELECT balance, account_id FROM Accounts WHERE customer_id = ? ORDER BY opened_date LIMIT 1', [reqrow.customer_id]);
      if (!accRows.length || accRows[0].balance < reqrow.amount) {
        await conn.rollback();
        conn.release();
        return res.status(400).json({ error: 'insufficient-funds' });
      }
      await conn.query('UPDATE Accounts SET balance = balance - ? WHERE account_id = ?', [reqrow.amount, accRows[0].account_id]);
    } else {
      // deposit
      await conn.query('UPDATE Accounts SET balance = balance + ? WHERE customer_id = ? ORDER BY opened_date LIMIT 1', [reqrow.amount, reqrow.customer_id]);
    }
    await conn.query('UPDATE TransactionRequests SET status = ?, approved_date = NOW(), approver_employee_id = ? WHERE request_id = ?', ['approved', approver_employee_id, request_id]);
    await conn.commit();
    res.json({ status: 'ok', message: 'transaction-approved' });
  } catch (e) {
    await conn.rollback();
    console.error(e);
    res.status(500).json({ error: 'server-error', detail: e.message });
  } finally {
    conn.release();
  }
});

// Login route
app.post('/login', async (req, res) => {
  const { username, password, role } = req.body;
  if (!username || !password || !role) return res.status(400).json({ error: 'missing-fields' });

  try {
  const [rows] = await pool.query('SELECT user_id, username, password, role, customer_id, employee_id FROM Users WHERE username = ? AND role = ?', [username, role]);
    if (rows.length === 0) return res.status(400).json({ error: 'invalid-credentials' });
    const user = rows[0];
    const ok = await bcrypt.compare(password, user.password);
    if (!ok) return res.status(400).json({ error: 'invalid-credentials' });
    // Return minimal user info (no token yet)
  res.json({ status: 'ok', user: { user_id: user.user_id, username: user.username, role: user.role, customer_id: user.customer_id || null, employee_id: user.employee_id || null } });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'server-error', detail: e.message });
  }
});


// Deposit endpoint (requires card_id)
app.post('/deposit', async (req, res) => {
  const { customer_id, card_id, deposit_type, amount, start_date, maturity_date, interest_rate } = req.body;
  if (!customer_id || !card_id || !amount) return res.status(400).json({ error: 'missing-fields' });
  if (Number(amount) >= 20000) return res.status(400).json({ error: 'amount-limit', message: 'Amount must be less than 20000' });
  const conn = await pool.getConnection();
  try {
    // Check card ownership
    const [cardRows] = await conn.query('SELECT Cards.card_id FROM Cards JOIN Accounts ON Cards.account_id = Accounts.account_id WHERE Cards.card_id = ? AND Accounts.customer_id = ?', [card_id, customer_id]);
    if (!cardRows.length) {
      conn.release();
      return res.status(400).json({ error: 'invalid-card', message: 'Card does not belong to this customer' });
    }
    await conn.beginTransaction();
    // Insert deposit record (try to set created_at if table supports it, fallback otherwise)
    try {
      await conn.query(
        'INSERT INTO Deposits (customer_id, deposit_type, amount, start_date, maturity_date, interest_rate, created_at) VALUES (?, ?, ?, ?, ?, ?, NOW())',
        [customer_id, deposit_type || 'ATM', amount, start_date || null, maturity_date || null, interest_rate || null]
      );
    } catch (e) {
      // fallback for older schema
      await conn.query(
        'INSERT INTO Deposits (customer_id, deposit_type, amount, start_date, maturity_date, interest_rate) VALUES (?, ?, ?, ?, ?, ?)',
        [customer_id, deposit_type || 'ATM', amount, start_date || null, maturity_date || null, interest_rate || null]
      );
    }
    // Update account balance
    await conn.query(
      'UPDATE Accounts SET balance = balance + ? WHERE customer_id = ? ORDER BY opened_date LIMIT 1',
      [amount, customer_id]
    );
    await conn.commit();
    res.json({ status: 'ok', message: 'deposit-success' });
  } catch (e) {
    await conn.rollback();
    console.error(e);
    res.status(500).json({ error: 'server-error', detail: e.message });
  } finally {
    conn.release();
  }
});


// Withdraw endpoint (requires card_id)
app.post('/withdraw', async (req, res) => {
  const { customer_id, card_id, deposit_type, amount, start_date, maturity_date, interest_rate } = req.body;
  if (!customer_id || !card_id || !amount) return res.status(400).json({ error: 'missing-fields' });
  if (Number(amount) >= 20000) return res.status(400).json({ error: 'amount-limit', message: 'Amount must be less than 20000' });
  const conn = await pool.getConnection();
  try {
    // Check card ownership
    const [cardRows] = await conn.query('SELECT Cards.card_id FROM Cards JOIN Accounts ON Cards.account_id = Accounts.account_id WHERE Cards.card_id = ? AND Accounts.customer_id = ?', [card_id, customer_id]);
    if (!cardRows.length) {
      conn.release();
      return res.status(400).json({ error: 'invalid-card', message: 'Card does not belong to this customer' });
    }
    await conn.beginTransaction();
    // Insert withdrawal record (negative amount) — try to set created_at and fallback
    try {
      await conn.query(
        'INSERT INTO Deposits (customer_id, deposit_type, amount, start_date, maturity_date, interest_rate, created_at) VALUES (?, ?, ?, ?, ?, ?, NOW())',
        [customer_id, deposit_type || 'ATM', -Math.abs(amount), start_date || null, maturity_date || null, interest_rate || null]
      );
    } catch (e) {
      await conn.query(
        'INSERT INTO Deposits (customer_id, deposit_type, amount, start_date, maturity_date, interest_rate) VALUES (?, ?, ?, ?, ?, ?)',
        [customer_id, deposit_type || 'ATM', -Math.abs(amount), start_date || null, maturity_date || null, interest_rate || null]
      );
    }
    // Update account balance
    const [rows] = await conn.query('SELECT balance FROM Accounts WHERE customer_id = ? ORDER BY opened_date LIMIT 1', [customer_id]);
    if (!rows.length || rows[0].balance < amount) {
      await conn.rollback();
      return res.status(400).json({ error: 'insufficient-funds' });
    }
    await conn.query(
      'UPDATE Accounts SET balance = balance - ? WHERE customer_id = ? ORDER BY opened_date LIMIT 1',
      [amount, customer_id]
    );
    await conn.commit();
    res.json({ status: 'ok', message: 'withdraw-success' });
  } catch (e) {
    await conn.rollback();
    console.error(e);
    res.status(500).json({ error: 'server-error', detail: e.message });
  } finally {
    conn.release();
  }
});

// Get current account balance for a customer. card_id is optional; if omitted return first account balance
app.get('/account/balance', async (req, res) => {
  const { customer_id, card_id } = req.query;
  if (!customer_id) return res.status(400).json({ error: 'missing-customer-id' });
  try {
    if (card_id) {
      // Check card ownership and return linked account balance
      const [cardRows] = await pool.query(
        'SELECT Cards.card_id, Accounts.account_id, Accounts.balance FROM Cards JOIN Accounts ON Cards.account_id = Accounts.account_id WHERE Cards.card_id = ? AND Accounts.customer_id = ?',
        [card_id, customer_id]
      );
      if (!cardRows.length) return res.status(400).json({ error: 'invalid-card', message: 'Card does not belong to this customer' });
      return res.json({ balance: cardRows[0].balance });
    }

    // Fallback: return the first account balance for the customer
    const [rows] = await pool.query('SELECT account_id, balance FROM Accounts WHERE customer_id = ? ORDER BY opened_date LIMIT 1', [customer_id]);
    if (!rows.length) return res.status(400).json({ error: 'no-account', message: 'No account found for this customer' });
    res.json({ balance: rows[0].balance });
  } catch (e) {
    res.status(500).json({ error: 'server-error', detail: e.message });
  }
});

// Get customer account summary and transaction history
app.get('/account/transactions', async (req, res) => {
  const { customer_id } = req.query;
  if (!customer_id) return res.status(400).json({ error: 'missing-customer-id' });
  try {
    // Get primary account (first opened) balance
    const [accRows] = await pool.query('SELECT account_id, balance FROM Accounts WHERE customer_id = ? ORDER BY opened_date LIMIT 1', [customer_id]);
    const account = accRows.length ? accRows[0] : null;

    // Gather transactions from Deposits table (which is used for both deposits and withdrawals in this schema)
    let depositRows = [];
    try {
      // Try a few queries to be resilient to schema differences (created_at vs start_date)
      let rawRows = null;
      try {
        const [d] = await pool.query('SELECT deposit_id, customer_id, amount, deposit_type, created_at FROM Deposits WHERE customer_id = ? ORDER BY created_at DESC LIMIT 100', [customer_id]);
        rawRows = d;
      } catch (firstErr) {
        // created_at might not exist; try start_date as fallback
        try {
          const [d] = await pool.query('SELECT deposit_id, customer_id, amount, deposit_type, start_date FROM Deposits WHERE customer_id = ? ORDER BY start_date DESC LIMIT 100', [customer_id]);
          // normalize field name to created_at for mapping below
          rawRows = d.map(r => ({ ...r, created_at: r.start_date }));
        } catch (secondErr) {
          // Last resort: select without any timestamp column
          const [d] = await pool.query('SELECT deposit_id, customer_id, amount, deposit_type FROM Deposits WHERE customer_id = ? LIMIT 100', [customer_id]);
          rawRows = d.map(r => ({ ...r, created_at: null }));
        }
      }

      // Prefer explicit deposit_type when present so transfer-in/transfer-out are preserved
      depositRows = Array.isArray(rawRows) ? rawRows.map(r => {
        const dtype = (r.deposit_type || '').toLowerCase();
        // If deposit_type encodes transfer direction, use it; otherwise infer from amount sign
        const ttype = (dtype === 'transfer-in' || dtype === 'transfer-out') ? dtype : (Number(r.amount) >= 0 ? 'deposit' : 'withdraw');
        return {
          id: r.deposit_id,
          type: ttype,
          amount: Number(r.amount),
          method: r.deposit_type,
          // do NOT fabricate a timestamp here; allow null so UI can show '-' instead of the same time for all rows
          date: r.created_at || r.start_date || null,
          // expose source so frontend can show 'atm' when deposit_type indicates ATM
          source: dtype === 'atm' ? 'atm' : (dtype || 'deposit')
        };
      }) : [];
    } catch (e) {
      // Deposits table might be absent or different; ignore error and continue
      depositRows = [];
    }

    // Gather approved transaction requests
    let txReqRows = [];
    try {
      const [t] = await pool.query("SELECT request_id, tx_type, amount, approved_date, request_date FROM TransactionRequests WHERE customer_id = ? AND status = 'approved' ORDER BY approved_date DESC LIMIT 100", [customer_id]);
      txReqRows = t.map(r => ({
        id: r.request_id,
        type: r.tx_type,
        amount: Number(r.amount),
        date: r.approved_date || r.request_date || null,
        source: 'request'
      }));
    } catch (e) {
      txReqRows = [];
    }

    // Merge and sort transactions by date desc
    const merged = [...depositRows, ...txReqRows];
    merged.sort((a,b) => {
      const da = a.date ? new Date(a.date) : new Date(0);
      const db = b.date ? new Date(b.date) : new Date(0);
      return db - da;
    });
    // Deduplicate: use a conservative signature to avoid showing the same record twice
    const seen = new Set();
    const allTx = [];
    for (const t of merged) {
      const sig = `${t.type}|${t.customer_id || ''}|${t.id}|${t.amount}|${t.date || ''}`;
      if (seen.has(sig)) continue;
      seen.add(sig);
      allTx.push(t);
    }

    res.json({ status: 'ok', account: account ? { account_id: account.account_id, balance: account.balance } : null, transactions: allTx });
  } catch (e) {
    console.error('/account/transactions error:', e.message);
    res.status(500).json({ error: 'server-error', detail: e.message });
  }
});

// Optional: expose raw deposits for debugging / detailed views. Safe if table missing.
app.get('/deposits', async (req, res) => {
  const customer_id = req.query.customer_id;
  if (!customer_id) return res.status(400).json({ error: 'missing-customer-id' });
  try {
    // Try multiple patterns to read deposits and normalize a created_at field
    let rawRows = null;
    try {
      const [rows] = await pool.query('SELECT deposit_id, customer_id, amount, deposit_type, created_at FROM Deposits WHERE customer_id = ? ORDER BY created_at DESC LIMIT 500', [customer_id]);
      rawRows = rows;
    } catch (firstErr) {
      try {
        const [rows] = await pool.query('SELECT deposit_id, customer_id, amount, deposit_type, start_date FROM Deposits WHERE customer_id = ? ORDER BY start_date DESC LIMIT 500', [customer_id]);
        rawRows = rows.map(r => ({ ...r, created_at: r.start_date }));
      } catch (secondErr) {
        try {
          const [rows] = await pool.query('SELECT deposit_id, customer_id, amount, deposit_type FROM Deposits WHERE customer_id = ? LIMIT 500', [customer_id]);
          rawRows = rows.map(r => ({ ...r, created_at: null }));
        } catch (thirdErr) {
          rawRows = [];
        }
      }
    }

    const mapped = Array.isArray(rawRows) ? rawRows.map(r => ({ deposit_id: r.deposit_id, customer_id: r.customer_id, amount: r.amount, deposit_type: r.deposit_type, // ensure there's always a timestamp so frontend shows a date
      created_at: r.created_at || r.start_date || new Date().toISOString() })) : [];
    res.json({ status: 'ok', deposits: mapped });
  } catch (e) {
    // Table might not exist or schema differs; return empty list rather than erroring the frontend.
    console.warn('/deposits read failed:', e.message);
    res.json({ status: 'ok', deposits: [] });
  }
});

// Admin: get merged transactions across all customers (deposits, withdrawals, transfers, approved requests)
app.get('/transactions/all', async (req, res) => {
  const { customer_id } = req.query;
  try {
    // Gather deposits (try created_at, then start_date, else no timestamp). Apply optional customer_id filter.
    let rawRows = null;
    try {
      if (customer_id) {
        const [rows] = await pool.query('SELECT deposit_id, customer_id, amount, deposit_type, created_at FROM Deposits WHERE customer_id = ? ORDER BY created_at DESC LIMIT 1000', [customer_id]);
        rawRows = rows;
      } else {
        const [rows] = await pool.query('SELECT deposit_id, customer_id, amount, deposit_type, created_at FROM Deposits ORDER BY created_at DESC LIMIT 1000');
        rawRows = rows;
      }
    } catch (firstErr) {
      try {
        if (customer_id) {
          const [rows] = await pool.query('SELECT deposit_id, customer_id, amount, deposit_type, start_date FROM Deposits WHERE customer_id = ? ORDER BY start_date DESC LIMIT 1000', [customer_id]);
          rawRows = rows.map(r => ({ ...r, created_at: r.start_date }));
        } else {
          const [rows] = await pool.query('SELECT deposit_id, customer_id, amount, deposit_type, start_date FROM Deposits ORDER BY start_date DESC LIMIT 1000');
          rawRows = rows.map(r => ({ ...r, created_at: r.start_date }));
        }
      } catch (secondErr) {
        if (customer_id) {
          const [rows] = await pool.query('SELECT deposit_id, customer_id, amount, deposit_type FROM Deposits WHERE customer_id = ? LIMIT 1000', [customer_id]);
          rawRows = rows.map(r => ({ ...r, created_at: null }));
        } else {
          const [rows] = await pool.query('SELECT deposit_id, customer_id, amount, deposit_type FROM Deposits LIMIT 1000');
          rawRows = rows.map(r => ({ ...r, created_at: null }));
        }
      }
    }

    const depositRows = Array.isArray(rawRows) ? rawRows.map(r => {
      const dtype = (r.deposit_type || '').toLowerCase();
      const ttype = (dtype === 'transfer-in' || dtype === 'transfer-out') ? dtype : (Number(r.amount) >= 0 ? 'deposit' : 'withdraw');
      return {
        id: r.deposit_id,
        customer_id: r.customer_id,
        type: ttype,
        amount: Number(r.amount),
        date: r.created_at || r.start_date || null,
        source: dtype === 'atm' ? 'atm' : (dtype || 'deposit')
      };
    }) : [];

    // Gather approved transaction requests across all customers (with optional filter)
    let txReqRows = [];
    try {
      if (customer_id) {
        const [t] = await pool.query("SELECT request_id, customer_id, tx_type, amount, approved_date, request_date FROM TransactionRequests WHERE status = 'approved' AND customer_id = ? ORDER BY approved_date DESC LIMIT 1000", [customer_id]);
        txReqRows = t.map(r => ({ id: r.request_id, customer_id: r.customer_id, type: r.tx_type, amount: Number(r.amount), date: r.approved_date || r.request_date || null, source: 'request' }));
      } else {
        const [t] = await pool.query("SELECT request_id, customer_id, tx_type, amount, approved_date, request_date FROM TransactionRequests WHERE status = 'approved' ORDER BY approved_date DESC LIMIT 1000");
        txReqRows = t.map(r => ({ id: r.request_id, customer_id: r.customer_id, type: r.tx_type, amount: Number(r.amount), date: r.approved_date || r.request_date || null, source: 'request' }));
      }
    } catch (e) {
      txReqRows = [];
    }

    // Merge, sort and deduplicate transactions
    const merged = [...depositRows, ...txReqRows];
    merged.sort((a,b) => {
      const da = a.date ? new Date(a.date) : new Date(0);
      const db = b.date ? new Date(b.date) : new Date(0);
      return db - da;
    });
    const seen = new Set();
    const allTx = [];
    for (const t of merged) {
      const sig = `${t.type}|${t.customer_id || ''}|${t.id}|${t.amount}|${t.date || ''}`;
      if (seen.has(sig)) continue;
      seen.add(sig);
      allTx.push(t);
    }

    res.json({ status: 'ok', transactions: allTx });
  } catch (e) {
    console.error('/transactions/all error:', e.message);
    res.status(500).json({ error: 'server-error', detail: e.message });
  }
});

// -- Customer management endpoints for employees --
// List customers (optionally ?q= search by id or name)
app.get('/customers', async (req, res) => {
  const q = req.query.q || '';
  try {
    if (q) {
      const like = `%${q}%`;
      const [rows] = await pool.query("SELECT customer_id, name, email, phone, address FROM Customers WHERE customer_id LIKE ? OR name LIKE ? LIMIT 200", [like, like]);
      return res.json({ status: 'ok', customers: rows });
    }
    const [rows] = await pool.query('SELECT customer_id, name, email, phone, address FROM Customers LIMIT 500');
    res.json({ status: 'ok', customers: rows });
  } catch (e) {
    console.error('/customers list error:', e.message);
    res.status(500).json({ error: 'server-error', detail: e.message });
  }
});

// Ensure Employees and Branches tables exist (lightweight, non-destructive)
(async function ensureEmployeesAndBranches() {
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS Branches (
        branch_id VARCHAR(50) PRIMARY KEY,
        name VARCHAR(200),
        address TEXT,
        city VARCHAR(100),
        phone VARCHAR(40),
        manager_employee_id VARCHAR(50),
        hours VARCHAR(200)
      ) ENGINE=InnoDB;
    `);
    await pool.query(`
      CREATE TABLE IF NOT EXISTS Employees (
        employee_id VARCHAR(50) PRIMARY KEY,
        name VARCHAR(200),
        role VARCHAR(100),
        email VARCHAR(150),
        phone VARCHAR(40),
        branch_id VARCHAR(50),
        profile_photo VARCHAR(255),
        active TINYINT(1) DEFAULT 1,
        FOREIGN KEY (branch_id) REFERENCES Branches(branch_id)
      ) ENGINE=InnoDB;
    `);
    console.log('Branches and Employees tables checked/created');
  } catch (e) {
    console.warn('Could not ensure Employees/Branches tables:', e.message);
  }
})();

// Determine available columns on Employees table so queries don't select missing fields
let employeeColumns = null;
async function loadEmployeeColumns() {
  try {
    const [cols] = await pool.query(
      `SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'Employees'`,
      [process.env.DB_NAME]
    );
    employeeColumns = new Set(cols.map(c => c.COLUMN_NAME));
    console.log('Detected Employees columns:', Array.from(employeeColumns).join(', '));
  } catch (e) {
    console.warn('Could not read Employees columns:', e.message);
    employeeColumns = null;
  }
}

// Load columns once (and again after ensuring tables)
loadEmployeeColumns().catch(() => {});

// Determine available columns on Branches table and pick a name column if present
let branchColumns = null;
let branchNameCol = null; // e.g. 'name' or 'branch_name' etc.
async function loadBranchColumns() {
  try {
    const [cols] = await pool.query(
      `SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'Branches'`,
      [process.env.DB_NAME]
    );
    branchColumns = new Set(cols.map(c => c.COLUMN_NAME));
    // prefer common name columns
  const preferred = ['name', 'branch_name', 'branch'];
    branchNameCol = preferred.find(c => branchColumns.has(c)) || null;
    console.log('Detected Branches columns:', Array.from(branchColumns).join(', '), ' -> chosen name column:', branchNameCol);
  } catch (e) {
    console.warn('Could not read Branches columns:', e.message);
    branchColumns = null;
    branchNameCol = null;
  }
}

// Load branch columns once
loadBranchColumns().catch(() => {});

// List employees with optional search/filter
app.get('/employees', async (req, res) => {
  const q = req.query.q || '';
  const role = req.query.role || '';
  const branch = req.query.branch || '';
  try {
  const parts = [];
  const vals = [];
  // build select list based on detected columns
    const defaultCols = ['employee_id','name','role','email','branch_id'];
    const optionalCols = ['phone','profile_photo','active'];
    const cols = (employeeColumns ? defaultCols.concat(optionalCols.filter(c => employeeColumns.has(c))) : defaultCols).join(', ');
    // Qualify employee columns to avoid ambiguity when joining Branches
    const qualifiedCols = cols.split(',').map(c => `Employees.${c.trim()}`).join(', ');
  // Join Branches to include branch name directly (use detected branchNameCol if available)
    const branchSelect = branchNameCol ? ('Branches.' + branchNameCol + ' AS branch_name') : 'NULL AS branch_name';
  let sql = `SELECT ${qualifiedCols}, ${branchSelect} FROM Employees LEFT JOIN Branches ON Employees.branch_id = Branches.branch_id`;
    if (q) {
      parts.push('(Employees.employee_id LIKE ? OR Employees.name LIKE ? OR Employees.email LIKE ? OR Employees.phone LIKE ?)');
      const like = `%${q}%`;
      vals.push(like, like, like, like);
    }
    if (role) { parts.push('Employees.role = ?'); vals.push(role); }
    if (branch) { parts.push('Employees.branch_id = ?'); vals.push(branch); }
    if (parts.length) sql += ' WHERE ' + parts.join(' AND ');
    sql += ' LIMIT 100';
  const [rows] = await pool.query(sql, vals);
  res.json({ status: 'ok', employees: rows });
  } catch (e) {
    console.error('/employees list error:', e.message);
    res.status(500).json({ error: 'server-error', detail: e.message });
  }
});

// Debug: employees count and sample rows
app.get('/employees/debug', async (req, res) => {
  try {
    const [[countRow]] = await pool.query('SELECT COUNT(*) AS c FROM Employees');
    const [sample] = await pool.query('SELECT employee_id, name, role, email, branch_id FROM Employees LIMIT 10');
    res.json({ status: 'ok', count: countRow.c || 0, sample });
  } catch (e) {
    console.error('/employees/debug error:', e && e.message);
    res.status(500).json({ error: 'server-error', detail: e && e.message });
  }
});

// Dev helper: seed sample branches and employees when none exist
// Use only on local/dev environments. Call in browser: GET /employees/seed-dev
app.get('/employees/seed-dev', async (req, res) => {
  try {
    const [[countRow]] = await pool.query('SELECT COUNT(*) AS c FROM Employees');
    const count = countRow && countRow.c ? countRow.c : 0;
    if (count > 0) return res.json({ status: 'ok', seeded: false, message: 'employees already exist', count });

    // Insert sample branches (ignore duplicates)
    await pool.query(
      'INSERT IGNORE INTO Branches (branch_id, name, city, phone, address) VALUES ?',
      [[
        ['B001', 'Central Branch', 'Dhaka', '0123456789', 'Central St. 1'],
        ['B002', 'Uttara Branch', 'Dhaka', '0987654321', 'Uttara Ave. 5']
      ]]
    );

    // Insert sample employees
    await pool.query(
      'INSERT IGNORE INTO Employees (employee_id, name, role, email, phone, branch_id, active) VALUES ?',
      [[
        ['E001', 'Rahim Uddin', 'Teller', 'rahim@example.com', '01711111111', 'B001', 1],
        ['E002', 'Karim Ahmed', 'Manager', 'karim@example.com', '01722222222', 'B002', 1]
      ]]
    );

    const [[newCountRow]] = await pool.query('SELECT COUNT(*) AS c FROM Employees');
    res.json({ status: 'ok', seeded: true, before: count, after: newCountRow.c || 0 });
  } catch (e) {
    console.error('/employees/seed-dev error:', e && e.message);
    res.status(500).json({ error: 'server-error', detail: e && e.message });
  }
});

// Dev helper: create accounts and cards for customers that don't have accounts yet
// Use only on local/dev environments. Call: GET /customers/seed-accounts
app.get('/customers/seed-accounts', async (req, res) => {
  if (process.env.NODE_ENV === 'production') return res.status(403).json({ error: 'forbidden' });
  try {
    const [customers] = await pool.query('SELECT customer_id FROM Customers');
    const created = [];
    for (const c of customers) {
      const [aExists] = await pool.query('SELECT account_id FROM Accounts WHERE customer_id = ?', [c.customer_id]);
      if (aExists && aExists.length) continue;
      const conn = await pool.getConnection();
      try {
        await conn.beginTransaction();
        // detect account_number and account_id auto-increment
        let accountNumber = null;
        let accountsHasNumber = false;
        let accountIdAutoIncrement = false;
        try {
          const [acol] = await conn.query("SELECT COLUMN_NAME, EXTRA FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'Accounts' AND (COLUMN_NAME = 'account_number' OR COLUMN_NAME = 'account_id')", [process.env.DB_NAME]);
          if (Array.isArray(acol) && acol.length) {
            for (const r of acol) {
              if (r.COLUMN_NAME === 'account_number') accountsHasNumber = true;
              if (r.COLUMN_NAME === 'account_id' && r.EXTRA && r.EXTRA.toLowerCase().includes('auto_increment')) accountIdAutoIncrement = true;
            }
          }
        } catch (ee) {}
        let accountId = null;
        if (accountsHasNumber) {
          accountNumber = generateAccountNumber();
          if (!accountIdAutoIncrement) {
            const newAcctId = generateInternalAccountId();
            const [accRes] = await conn.query('INSERT INTO Accounts (account_id, customer_id, balance, opened_date, account_number) VALUES (?, ?, ?, NOW(), ?)', [newAcctId, c.customer_id, 0, accountNumber]);
            if (accRes) accountId = newAcctId;
          } else {
            const [accRes] = await conn.query('INSERT INTO Accounts (customer_id, balance, opened_date, account_number) VALUES (?, ?, NOW(), ?)', [c.customer_id, 0, accountNumber]);
            if (accRes && accRes.insertId) accountId = accRes.insertId;
          }
        } else {
          if (!accountIdAutoIncrement) {
            const newAcctId = generateInternalAccountId();
            const [accRes] = await conn.query('INSERT INTO Accounts (account_id, customer_id, balance, opened_date) VALUES (?, ?, ?, NOW())', [newAcctId, c.customer_id, 0]);
            if (accRes) accountId = newAcctId;
          } else {
            const [accRes] = await conn.query('INSERT INTO Accounts (customer_id, balance, opened_date) VALUES (?, ?, NOW())', [c.customer_id, 0]);
            if (accRes && accRes.insertId) accountId = accRes.insertId;
          }
        }
        // cards
        const createdCards = [];
        // detect cards.card_number
        let cardsHasNumber = false;
        try {
          const [cols] = await conn.query("SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'Cards' AND COLUMN_NAME = 'card_number'", [process.env.DB_NAME]);
          if (Array.isArray(cols) && cols.length) cardsHasNumber = true;
        } catch (ee) {}
        if (accountId) {
          for (let i = 0; i < 2; i++) {
            try {
              if (cardsHasNumber) {
                const cardNum = generateCardNumber();
                const [cRes] = await conn.query('INSERT INTO Cards (account_id, card_number) VALUES (?, ?)', [accountId, cardNum]);
                if (cRes && cRes.insertId) createdCards.push({ id: cRes.insertId, number: cardNum });
              } else {
                const [cRes] = await conn.query('INSERT INTO Cards (account_id) VALUES (?)', [accountId]);
                if (cRes && cRes.insertId) createdCards.push({ id: cRes.insertId });
              }
            } catch (e) {
              // ignore per-account
            }
          }
        }
        await conn.commit();
        conn.release();
        created.push({ customer_id: c.customer_id, account_id: accountId, account_number: accountNumber, cards: createdCards });
      } catch (e) {
        try { await conn.rollback(); } catch (er) {}
        conn.release();
      }
    }
    res.json({ status: 'ok', created });
  } catch (e) {
    console.error('/customers/seed-accounts error:', e.message);
    res.status(500).json({ error: 'server-error', detail: e.message });
  }
});

// Employee details
app.get('/employees/:id', async (req, res) => {
  let id = String(req.params.id || '').trim();
  try {
    console.log('/employees/:id lookup for id=', id);
    // Exact match first
    const defaultCols = ['employee_id','name','role','email','branch_id'];
    const optionalCols = ['phone','profile_photo','active'];
    const cols = (employeeColumns ? defaultCols.concat(optionalCols.filter(c => employeeColumns.has(c))) : defaultCols).join(', ');
    const qualifiedCols = cols.split(',').map(c => `Employees.${c.trim()}`).join(', ');
  const branchSelect = branchNameCol ? ('Branches.' + branchNameCol + ' AS branch_name') : 'NULL AS branch_name';
  let [rows] = await pool.query(`SELECT ${qualifiedCols}, ${branchSelect} FROM Employees LEFT JOIN Branches ON Employees.branch_id = Branches.branch_id WHERE Employees.employee_id = ?`, [id]);
    // Fallback: if not found, try LIKE search (helpful if numeric ids stored without leading zeros etc.)
    if (!rows.length) {
      // Cast employee_id to CHAR for numeric columns to allow LIKE
  const [r2] = await pool.query(`SELECT ${qualifiedCols}, ${branchSelect} FROM Employees LEFT JOIN Branches ON Employees.branch_id = Branches.branch_id WHERE CAST(Employees.employee_id AS CHAR) LIKE ? LIMIT 1`, [`%${id}%`]);
  rows = r2;
    }
    console.log('/employees/:id result count=', rows.length);
    if (!rows.length) return res.status(404).json({ error: 'employee-not-found' });
  res.json({ status: 'ok', employee: rows[0] });
  } catch (e) {
    console.error('/employees/:id error:', e.message);
    res.status(500).json({ error: 'server-error', detail: e.message });
  }
});

// List branches with optional search
app.get('/branches', async (req, res) => {
  const q = req.query.q || '';
  try {
    let sql = 'SELECT branch_id, name, address, city, phone, manager_employee_id, hours FROM Branches';
    const vals = [];
    if (q) {
      sql += ' WHERE branch_id LIKE ? OR name LIKE ? OR city LIKE ? LIMIT 200';
      const like = `%${q}%`;
      vals.push(like, like, like);
    } else {
      sql += ' LIMIT 500';
    }
    const [rows] = await pool.query(sql, vals);
    res.json({ status: 'ok', branches: rows });
  } catch (e) {
    console.error('/branches list error:', e.message);
    res.status(500).json({ error: 'server-error', detail: e.message });
  }
});

// Branch details (includes employees for this branch)
app.get('/branches/:id', async (req, res) => {
  const id = req.params.id;
  try {
    const [[branchRows]] = [await pool.query('SELECT branch_id, name, address, city, phone, manager_employee_id, hours FROM Branches WHERE branch_id = ?', [id])];
    const [brows] = await pool.query('SELECT branch_id, name, address, city, phone, manager_employee_id, hours FROM Branches WHERE branch_id = ?', [id]);
    if (!brows.length) return res.status(404).json({ error: 'branch-not-found' });
    const branch = brows[0];
    let employees = [];
    try {
      const [ers] = await pool.query('SELECT employee_id, name, role, email, phone, profile_photo, active FROM Employees WHERE branch_id = ? LIMIT 500', [id]);
      employees = ers;
    } catch (ie) {
      employees = [];
    }
    res.json({ status: 'ok', branch, employees });
  } catch (e) {
    console.error('/branches/:id error:', e.message);
    res.status(500).json({ error: 'server-error', detail: e.message });
  }
});

// Get customer details including accounts and loans
app.get('/customers/:id', async (req, res) => {
  const id = req.params.id;
  try {
    const [[custRows]] = [await pool.query('SELECT * FROM Customers WHERE customer_id = ?', [id])];
    // fallback if query returns as normal array
    let customer = null;
    if (Array.isArray(custRows)) {
      customer = custRows.length ? custRows[0] : null;
    } else {
      customer = custRows || null;
    }
    // safer: run plain query selection
    const [crows] = await pool.query('SELECT * FROM Customers WHERE customer_id = ?', [id]);
  const branchSelect = branchNameCol ? ('Branches.' + branchNameCol + ' AS branch_name') : 'NULL AS branch_name';
    const customerRec = crows[0];

    // accounts (include account_number if present) and attach cards
    let accounts = [];
    try {
      // detect if Accounts.account_number exists
      let accountsHasNumber = false;
      try {
        const [acol] = await pool.query("SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'Accounts' AND COLUMN_NAME = 'account_number'", [process.env.DB_NAME]);
        if (Array.isArray(acol) && acol.length) accountsHasNumber = true;
      } catch (e) {
        // ignore
      }

      if (accountsHasNumber) {
        const [a] = await pool.query('SELECT account_id, balance, opened_date, account_number FROM Accounts WHERE customer_id = ?', [id]);
        accounts = a;
      } else {
        const [a] = await pool.query('SELECT account_id, balance, opened_date FROM Accounts WHERE customer_id = ?', [id]);
        accounts = a;
      }

      // fetch cards for these accounts
      if (accounts && accounts.length) {
        // detect if Cards.card_number exists
        let cardsHasNumber = false;
        try {
          const [cols] = await pool.query("SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'Cards' AND COLUMN_NAME = 'card_number'", [process.env.DB_NAME]);
          if (Array.isArray(cols) && cols.length) cardsHasNumber = true;
        } catch (e) {
          // ignore
        }

        // collect account ids
        const acctIds = accounts.map(ac => ac.account_id);
        if (acctIds.length) {
          let cardsSql;
          if (cardsHasNumber) cardsSql = `SELECT card_id, account_id, card_number FROM Cards WHERE account_id IN (${acctIds.map(() => '?').join(',')})`;
          else cardsSql = `SELECT card_id, account_id FROM Cards WHERE account_id IN (${acctIds.map(() => '?').join(',')})`;
          const [cardsRows] = await pool.query(cardsSql, acctIds);
          // attach cards to accounts
          const byAccount = {};
          for (const c of cardsRows) {
            if (!byAccount[c.account_id]) byAccount[c.account_id] = [];
            byAccount[c.account_id].push(c);
          }
          accounts = accounts.map(ac => ({ ...ac, cards: byAccount[ac.account_id] || [] }));
        } else {
          accounts = accounts.map(ac => ({ ...ac, cards: [] }));
        }
      } else {
        accounts = [];
      }
    } catch (ae) {
      accounts = [];
    }

    // loans
    let loans = [];
    try {
      const [l] = await pool.query('SELECT loan_id, loan_type, amount, status, issue_date FROM Loans WHERE customer_id = ?', [id]);
      loans = l;
    } catch (le) {
      loans = [];
    }

    res.json({ status: 'ok', customer: customerRec, accounts, loans });
  } catch (e) {
    console.error('/customers/:id error:', e.message);
    res.status(500).json({ error: 'server-error', detail: e.message });
  }
});

// Create an account for an existing customer
app.post('/customers/:id/accounts', async (req, res) => {
  const customerId = req.params.id;
  const { balance } = req.body; // optional starting balance
  try {
    // verify customer exists
    const [crows] = await pool.query('SELECT customer_id FROM Customers WHERE customer_id = ?', [customerId]);
    if (!crows || !crows.length) return res.status(404).json({ error: 'customer-not-found' });
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      const startingBalance = (typeof balance !== 'undefined' ? balance : 0);
      let accountId = await deriveAccountIdFromCustomer(conn, customerId);
      const branchIdToUse = await resolveOrCreateBranchId(conn, customerId);
      try {
        await conn.query(
          'INSERT INTO Accounts (account_id, customer_id, account_type, balance, opened_date, branch_id) VALUES (?, ?, ?, ?, CURDATE(), ?)',
          [accountId, customerId, 'savings', startingBalance, branchIdToUse]
        );
      } catch (e1) {
        // If duplicate or format failure, fallback to a simple generated id
        const fallbackId = await generateAccountIdSimple(conn);
        await conn.query(
          'INSERT INTO Accounts (account_id, customer_id, account_type, balance, opened_date, branch_id) VALUES (?, ?, ?, ?, CURDATE(), ?)',
          [fallbackId, customerId, 'savings', startingBalance, branchIdToUse]
        );
        accountId = fallbackId;
      }
      await conn.commit();
      conn.release();
      return res.json({ status: 'ok', account_id: accountId });
    } catch (e) {
      try { await conn.rollback(); } catch (er) {}
      conn.release();
      console.error('/customers/:id/accounts create error:', e.message);
      return res.status(500).json({ error: 'server-error', detail: e.message });
    }
  } catch (e) {
    console.error('/customers/:id/accounts error:', e.message);
    res.status(500).json({ error: 'server-error', detail: e.message });
  }
});

// Update account fields (balance, account_number)
app.put('/accounts/:id', async (req, res) => {
  const accountId = req.params.id;
  const { balance, account_number } = req.body;
  if (balance === undefined && account_number === undefined) return res.status(400).json({ error: 'nothing-to-update' });
  try {
    // check account exists
    const [aRows] = await pool.query('SELECT account_id FROM Accounts WHERE account_id = ?', [accountId]);
    if (!aRows || !aRows.length) return res.status(404).json({ error: 'account-not-found' });
    const parts = [];
    const vals = [];
    if (balance !== undefined) { parts.push('balance = ?'); vals.push(balance); }
    if (account_number !== undefined) { parts.push('account_number = ?'); vals.push(account_number); }
    vals.push(accountId);
    const sql = `UPDATE Accounts SET ${parts.join(', ')} WHERE account_id = ?`;
    await pool.query(sql, vals);
    const [updated] = await pool.query('SELECT account_id, balance, opened_date, account_number FROM Accounts WHERE account_id = ?', [accountId]);
    res.json({ status: 'ok', account: updated[0] });
  } catch (e) {
    console.error('/accounts/:id update error:', e.message);
    res.status(500).json({ error: 'server-error', detail: e.message });
  }
});

// Create new customer
app.post('/customers', async (req, res) => {
  const { customer_id, name, email, phone, address } = req.body;
  if (!customer_id || !name) return res.status(400).json({ error: 'missing-fields' });

  // Always create customer + primary account + two cards atomically
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    // Insert customer
    await conn.query('INSERT INTO Customers (customer_id, name, email, phone, address) VALUES (?,?,?,?,?)', [customer_id, name, email || null, phone || null, address || null]);

    // Create primary account for the customer (balance 0, opened_date CURDATE())
    // Prefer explicit account_id matching pattern 'A-<digit>' to satisfy provided schema.
    let accountId = null;
    let accountNumber = null;
    try {
      // Prefer A-<digitsFromCustomerId> (e.g., C-1005 -> A-1005)
      const newAcctId = await deriveAccountIdFromCustomer(conn, customer_id);
  const branchIdToUse = await resolveOrCreateBranchId(conn, customer_id);
      // Try full insert including optional columns first
      try {
        await conn.query(
          'INSERT INTO Accounts (account_id, customer_id, account_type, balance, opened_date, branch_id) VALUES (?, ?, ?, ?, CURDATE(), ?)',
          [newAcctId, customer_id, 'savings', 0, branchIdToUse]
        );
        accountId = newAcctId;
      } catch (e1) {
        // Fallback: minimal required set
        try {
          await conn.query(
            'INSERT INTO Accounts (account_id, customer_id, balance, opened_date) VALUES (?, ?, ?, CURDATE())',
            [newAcctId, customer_id, 0]
          );
          accountId = newAcctId;
        } catch (e2) {
          // As a last resort, fall back to legacy logic (auto ids / account_number)
          let accountsHasNumber = false;
          try {
            const [acol] = await conn.query("SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'Accounts' AND COLUMN_NAME = 'account_number'", [process.env.DB_NAME]);
            if (Array.isArray(acol) && acol.length) accountsHasNumber = true;
          } catch (_) {}
          if (accountsHasNumber) {
            accountNumber = generateAccountNumber();
            const [accRes] = await conn.query('INSERT INTO Accounts (customer_id, balance, opened_date, account_number) VALUES (?, ?, NOW(), ?)', [customer_id, 0, accountNumber]);
            if (accRes && accRes.insertId) accountId = accRes.insertId;
          } else {
            // This path may fail if account_id is required and not auto-generated
            const [accRes] = await conn.query('INSERT INTO Accounts (customer_id, balance, opened_date) VALUES (?, ?, NOW())', [customer_id, 0]);
            if (accRes && accRes.insertId) accountId = accRes.insertId;
          }
        }
      }
    } catch (accErr) {
      console.warn('Account creation failed:', accErr && accErr.message);
    }

    // Create a single card row linked to the new account
    const createdCards = [];
    if (accountId) {
      try {
        const cid = await pickAvailableCardId(conn, accountId);
        const cardNum = generateCardNumber();
        const cvv = Math.floor(100 + Math.random() * 900);
        // Try to insert with all fields
        await conn.query(
          'INSERT INTO Cards (card_id, account_id, card_type, card_number, expiry_date, cvv) VALUES (?, ?, ?, ?, DATE_ADD(CURDATE(), INTERVAL 3 YEAR), ?)',
          [cid, accountId, 'debit', cardNum, cvv]
        );
        createdCards.push({ id: cid, number: cardNum });
      } catch (eFull) {
        try {
          // Fallback: minimal columns present in schema
          const cid2 = await pickAvailableCardId(conn, accountId);
          await conn.query(
            'INSERT INTO Cards (card_id, account_id) VALUES (?, ?)',
            [cid2, accountId]
          );
          createdCards.push({ id: cid2 });
        } catch (eMin) {
          console.warn('Could not create initial Card row for new customer:', eMin.message);
        }
      }
    }

    await conn.commit();
    conn.release();

  return res.json({ status: 'ok', message: 'customer-created', customer_id, account_id: accountId, account_number: accountNumber, cards: createdCards });
  } catch (e) {
    try { await conn.rollback(); } catch (er) { /* ignore */ }
    conn.release();
    console.error('/customers create error:', e.message);
    res.status(500).json({ error: 'server-error', detail: e.message });
  }
});

// Update existing customer
app.put('/customers/:id', async (req, res) => {
  const id = req.params.id;
  const { name, email, phone, address } = req.body;
  if (!name && !email && !phone && !address) return res.status(400).json({ error: 'nothing-to-update' });
  try {
    const parts = [];
    const vals = [];
    if (name !== undefined) { parts.push('name = ?'); vals.push(name); }
    if (email !== undefined) { parts.push('email = ?'); vals.push(email); }
    if (phone !== undefined) { parts.push('phone = ?'); vals.push(phone); }
    if (address !== undefined) { parts.push('address = ?'); vals.push(address); }
    vals.push(id);
    const sql = `UPDATE Customers SET ${parts.join(', ')} WHERE customer_id = ?`;
    await pool.query(sql, vals);
    res.json({ status: 'ok', message: 'customer-updated' });
  } catch (e) {
    console.error('/customers update error:', e.message);
    res.status(500).json({ error: 'server-error', detail: e.message });
  }
});
// Set card password endpoint
import bcrypt from 'bcryptjs';
app.post('/card/set-password', async (req, res) => {
  const { customer_id, card_id, password } = req.body;
  if (!customer_id || !card_id || !password) return res.status(400).json({ error: 'missing-fields' });
  try {
    // Check card ownership
    const [cardRows] = await pool.query('SELECT Cards.card_id FROM Cards JOIN Accounts ON Cards.account_id = Accounts.account_id WHERE Cards.card_id = ? AND Accounts.customer_id = ?', [card_id, customer_id]);
    if (!cardRows.length) return res.status(400).json({ error: 'invalid-card', message: 'Card does not belong to this customer' });
    const hashed = await bcrypt.hash(password, 10);
    try {
      const [updateRes] = await pool.query('UPDATE Cards SET card_password = ? WHERE card_id = ?', [hashed, card_id]);
      // affectedRows may not be present in mysql2 promise result; check OkPacket
      // If update did not affect rows, still return ok because cardRows check passed earlier
      res.json({ status: 'ok' });
    } catch (uErr) {
      console.error('Failed to update card password:', uErr.message);
      return res.status(500).json({ error: 'update-failed', message: uErr.message });
    }
  } catch (e) {
    console.error('/card/set-password error:', e);
    res.status(500).json({ error: 'server-error', message: e.message });
  }
});

// Card authentication endpoint
app.post('/card/auth', async (req, res) => {
  const { customer_id, card_id, password } = req.body;
  if (!customer_id || !card_id || !password) return res.status(400).json({ error: 'missing-fields' });
  try {
    // Check card ownership and get password
    const [cardRows] = await pool.query('SELECT Cards.card_id, Cards.card_password FROM Cards JOIN Accounts ON Cards.account_id = Accounts.account_id WHERE Cards.card_id = ? AND Accounts.customer_id = ?', [card_id, customer_id]);
    if (!cardRows.length) return res.status(400).json({ error: 'invalid-card', message: 'Card does not belong to this customer' });
    const card = cardRows[0];
    if (!card.card_password) return res.status(400).json({ error: 'no-password', message: 'No password set for this card' });
    const ok = await bcrypt.compare(password, card.card_password);
    if (!ok) return res.status(400).json({ error: 'invalid-password', message: 'Invalid password' });
    res.json({ status: 'ok' });
  } catch (e) {
    res.status(500).json({ error: 'server-error', detail: e.message });
  }
});

// Transfer funds from logged-in customer's primary account to another account_id
app.post('/transfer', async (req, res) => {
  const { from_customer_id, to_account_id, amount } = req.body;
  if (!from_customer_id || !to_account_id || amount === undefined) return res.status(400).json({ error: 'missing-fields' });
  const numAmount = Number(amount);
  if (isNaN(numAmount) || numAmount <= 0) return res.status(400).json({ error: 'invalid-amount' });

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    // get from account
    const [fromRows] = await conn.query('SELECT account_id, balance, customer_id FROM Accounts WHERE customer_id = ? ORDER BY opened_date LIMIT 1 FOR UPDATE', [from_customer_id]);
    if (!fromRows.length) {
      await conn.rollback();
      conn.release();
      return res.status(400).json({ error: 'from-account-not-found' });
    }
    const fromAcc = fromRows[0];

    // get to account
    const [toRows] = await conn.query('SELECT account_id, balance, customer_id FROM Accounts WHERE account_id = ? FOR UPDATE', [to_account_id]);
    if (!toRows.length) {
      await conn.rollback();
      conn.release();
      return res.status(400).json({ error: 'to-account-not-found' });
    }
    const toAcc = toRows[0];

    // prevent transferring to same account
    if (String(fromAcc.account_id) === String(toAcc.account_id)) {
      await conn.rollback();
      conn.release();
      return res.status(400).json({ error: 'cannot-transfer-to-same-account' });
    }

    // check sufficient funds
    if (Number(fromAcc.balance) < numAmount) {
      await conn.rollback();
      conn.release();
      return res.status(400).json({ error: 'insufficient-funds' });
    }

    // perform updates
    await conn.query('UPDATE Accounts SET balance = balance - ? WHERE account_id = ?', [numAmount, fromAcc.account_id]);
    await conn.query('UPDATE Accounts SET balance = balance + ? WHERE account_id = ?', [numAmount, toAcc.account_id]);

    // insert history rows into Deposits table if exists (mark transfer-in/transfer-out)
    // attempt to record a timestamped deposit row; if the Deposits table has a `created_at` column this will set the date/time
    try {
      await conn.query('INSERT INTO Deposits (customer_id, deposit_type, amount, created_at) VALUES (?, ?, ?, NOW())', [fromAcc.customer_id, 'transfer-out', -Math.abs(numAmount)]);
    } catch (e) {
      // fallback: try insert without created_at (older schema)
      try {
        await conn.query('INSERT INTO Deposits (customer_id, deposit_type, amount) VALUES (?, ?, ?)', [fromAcc.customer_id, 'transfer-out', -Math.abs(numAmount)]);
      } catch (e2) {
        console.warn('Could not write transfer-out deposit row (fallback):', e2.message);
      }
    }
    try {
      await conn.query('INSERT INTO Deposits (customer_id, deposit_type, amount, created_at) VALUES (?, ?, ?, NOW())', [toAcc.customer_id, 'transfer-in', numAmount]);
    } catch (e) {
      try {
        await conn.query('INSERT INTO Deposits (customer_id, deposit_type, amount) VALUES (?, ?, ?)', [toAcc.customer_id, 'transfer-in', numAmount]);
      } catch (e2) {
        console.warn('Could not write transfer-in deposit row (fallback):', e2.message);
      }
    }

    await conn.commit();

    // return updated balances
    const [freshFrom] = await pool.query('SELECT account_id, balance FROM Accounts WHERE account_id = ?', [fromAcc.account_id]);
    const [freshTo] = await pool.query('SELECT account_id, balance FROM Accounts WHERE account_id = ?', [toAcc.account_id]);
    conn.release();
    return res.json({ status: 'ok', from: freshFrom[0], to: freshTo[0] });
  } catch (e) {
    await conn.rollback();
    conn.release();
    console.error('/transfer error:', e.message);
    res.status(500).json({ error: 'server-error', detail: e.message });
  }
});

// Corrected app.listen syntax
const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});

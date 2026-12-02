import { categorize, merchantKey } from './categories.js';

export function parseCSV(text) {
  text = String(text).replace(/^\uFEFF/, '');
  const firstLine = text.split(/\r?\n/, 1)[0] || '';
  const delimiter = [',', ';', '\t']
    .map((d) => [d, firstLine.split(d).length])
    .sort((a, b) => b[1] - a[1])[0][0];

  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; } else inQuotes = false;
      } else field += c;
    } else if (c === '"') inQuotes = true;
    else if (c === delimiter) { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field); rows.push(row); row = []; field = '';
    } else field += c;
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  return rows.map((r) => r.map((s) => s.trim())).filter((r) => r.some((c) => c !== ''));
}

const pad = (n) => String(n).padStart(2, '0');

function toISO(y, m, d) {
  if (m < 1 || m > 12 || d < 1 || d > 31 || y < 1990 || y > 2100) return null;
  const date = new Date(y, m - 1, d);
  if (date.getMonth() !== m - 1) return null;
  return `${y}-${pad(m)}-${pad(d)}`;
}

export function parseDate(value) {
  const s = String(value || '').trim();
  if (!s) return null;
  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (m) return toISO(+m[1], +m[2], +m[3]);
  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})\b/);
  if (m) {
    let year = +m[3];
    if (year < 100) year += 2000;
    let month = +m[1];
    let day = +m[2];
    if (month > 12 && day <= 12) [month, day] = [day, month];
    return toISO(year, month, day);
  }
  m = s.match(/^(\d{4})(\d{2})(\d{2})$/);
  if (m) return toISO(+m[1], +m[2], +m[3]);
  if (/[a-z]{3}/i.test(s) && /\d/.test(s)) {
    const t = Date.parse(s);
    if (!Number.isNaN(t)) {
      const d = new Date(t);
      return toISO(d.getFullYear(), d.getMonth() + 1, d.getDate());
    }
  }
  return null;
}

export function parseAmount(value) {
  let t = String(value ?? '').trim();
  if (!t) return null;
  let negative = false;
  if (/^\(.*\)$/.test(t)) { negative = true; t = t.slice(1, -1); }
  if (/\s*cr$/i.test(t)) { negative = !negative; t = t.replace(/\s*cr$/i, ''); }
  t = t.replace(/\s*dr$/i, '').replace(/usd/i, '').replace(/[$€£\s]/g, '');
  // European style "1.234,56" or "12,50": comma is the decimal separator.
  if (/^[-+]?\d{1,3}(\.\d{3})*,\d{1,2}-?$/.test(t) || /^[-+]?\d+,\d{1,2}-?$/.test(t)) {
    t = t.replace(/\./g, '').replace(',', '.');
  }
  t = t.replace(/,/g, '');
  if (t.startsWith('-')) { negative = !negative; t = t.slice(1); }
  else if (t.startsWith('+')) t = t.slice(1);
  if (t.endsWith('-')) { negative = !negative; t = t.slice(0, -1); }
  if (t.startsWith('$')) t = t.slice(1);
  if (!/^\d*\.?\d+$/.test(t)) return null;
  const v = parseFloat(t);
  return negative ? -v : v;
}

const SYNONYMS = {
  date: ['transaction date', 'trans date', 'trans. date', 'date', 'posted date', 'post date', 'posting date', 'date posted', 'clearing date'],
  merchant: ['merchant', 'merchant name', 'payee', 'description', 'name', 'transaction description', 'details', 'memo', 'narrative'],
  amount: ['amount (usd)', 'amount', 'transaction amount', 'amt', 'value', 'net amount'],
  debit: ['debit', 'debit amount', 'withdrawal', 'withdrawals', 'withdrawal amount', 'money out', 'charges', 'outflow'],
  credit: ['credit', 'credit amount', 'deposit', 'deposits', 'money in', 'inflow'],
  category: ['category', 'merchant category', 'transaction category'],
};

export const FIELDS = [
  { key: 'date', label: 'Date', required: true },
  { key: 'merchant', label: 'Merchant / description', required: true },
  { key: 'amount', label: 'Amount' },
  { key: 'debit', label: 'Money out (debit)' },
  { key: 'credit', label: 'Money in (credit)' },
  { key: 'category', label: "Bank's category (optional)" },
];

const normalizeHeader = (h) => h.toLowerCase().replace(/\s+/g, ' ').trim();

function findHeaderRow(rows) {
  const counts = {};
  rows.slice(0, 40).forEach((r) => { counts[r.length] = (counts[r.length] || 0) + 1; });
  const commonWidth = +Object.entries(counts).sort((a, b) => b[1] - a[1] || b[0] - a[0])[0][0];
  const index = rows.findIndex((r) => r.length === commonWidth);
  return Math.max(0, index);
}

function columnShare(rows, col, test) {
  const sample = rows.slice(0, 30).map((r) => r[col]).filter((v) => v !== undefined && v !== '');
  if (!sample.length) return 0;
  return sample.filter(test).length / sample.length;
}

export function analyzeCSV(allRows) {
  if (!allRows.length) return null;
  const start = findHeaderRow(allRows);
  let header = allRows[start];
  let rows = allRows.slice(start + 1);

  const looksLikeData = header.some((c) => parseDate(c)) && header.some((c) => parseAmount(c) !== null && !parseDate(c));
  if (looksLikeData) {
    rows = allRows.slice(start);
    header = header.map((_, i) => `Column ${i + 1}`);
  }

  const headers = header.map((h, i) => h || `Column ${i + 1}`);
  const normalized = headers.map(normalizeHeader);
  const mapping = { date: -1, merchant: -1, amount: -1, debit: -1, credit: -1, category: -1 };
  const used = new Set();
  const fromHeaders = {};

  for (const field of Object.keys(SYNONYMS)) {
    let found = -1;
    for (const syn of SYNONYMS[field]) {
      found = normalized.findIndex((h, i) => !used.has(i) && h === syn);
      if (found === -1 && syn.length >= 4) found = normalized.findIndex((h, i) => !used.has(i) && h.includes(syn));
      if (found !== -1) break;
    }
    if (found !== -1) { mapping[field] = found; used.add(found); fromHeaders[field] = true; }
  }

  const width = headers.length;
  if (mapping.date === -1) {
    for (let i = 0; i < width; i++) {
      if (!used.has(i) && columnShare(rows, i, (v) => parseDate(v)) > 0.8) { mapping.date = i; used.add(i); break; }
    }
  }
  if (mapping.amount === -1 && mapping.debit === -1 && mapping.credit === -1) {
    for (let i = 0; i < width; i++) {
      if (!used.has(i) && columnShare(rows, i, (v) => parseAmount(v) !== null && /\./.test(v)) > 0.8) {
        mapping.amount = i; used.add(i); break;
      }
    }
  }
  if (mapping.merchant === -1) {
    let best = -1;
    let bestScore = 0;
    for (let i = 0; i < width; i++) {
      if (used.has(i)) continue;
      const vals = rows.slice(0, 30).map((r) => r[i] || '');
      const score = vals.filter((v) => /[a-z]{3}/i.test(v)).length + vals.join('').length / 1000;
      if (score > bestScore) { bestScore = score; best = i; }
    }
    if (best !== -1) { mapping.merchant = best; used.add(best); }
  }

  const confident = Boolean(
    fromHeaders.date && fromHeaders.merchant && (fromHeaders.amount || fromHeaders.debit || fromHeaders.credit),
  );

  let purchasesNegative = false;
  if (mapping.amount !== -1) {
    const values = rows.map((r) => parseAmount(r[mapping.amount])).filter((v) => v !== null && v !== 0);
    purchasesNegative = values.length > 0 && values.filter((v) => v < 0).length / values.length > 0.5;
  }

  return { headers, rows, mapping, confident, purchasesNegative };
}

function rowAmount(row, mapping, purchasesNegative) {
  if (mapping.amount !== -1) {
    const v = parseAmount(row[mapping.amount]);
    if (v === null) return null;
    return purchasesNegative ? -v : v;
  }
  const debit = mapping.debit !== -1 ? parseAmount(row[mapping.debit]) : null;
  const credit = mapping.credit !== -1 ? parseAmount(row[mapping.credit]) : null;
  if (debit) return Math.abs(debit);
  if (credit) return -Math.abs(credit);
  if (debit === 0 || credit === 0) return 0;
  return null;
}

export const fingerprintBase = (date, merchant, amount) =>
  `${date}|${merchantKey(merchant)}|${Math.round(amount * 100)}`;

// Card payments and account transfers aren't spending; counting them would double up.
const TRANSFER_PATTERN = /payment\s*(-\s*)?thank\s*you|autopay|auto\s*pay|internet\s*payment|online\s*payment|mobile\s*payment|credit\s*(card|crd)\s*(payment|epay)|card\s*payment|epay|internet\s*transfer|online\s*transfer|transfer\s+(to|from)|ach\s+deposit|zelle\s+from/i;

export function isTransfer(row, merchant) {
  if (TRANSFER_PATTERN.test(merchant)) return true;
  return row.some((cell) => /^(payment|transfer)$/i.test(cell));
}

export function buildTransactions(analysis, mapping, { purchasesNegative, overrides }) {
  const transactions = [];
  let skipped = 0;
  let transfers = 0;
  const seen = {};
  for (const row of analysis.rows) {
    const date = parseDate(row[mapping.date]);
    const merchant = (row[mapping.merchant] || '').replace(/\s+/g, ' ').trim();
    const amount = rowAmount(row, mapping, purchasesNegative);
    if (!date || !merchant || amount === null || amount === 0) { skipped++; continue; }
    if (isTransfer(row, merchant)) { transfers++; continue; }
    const base = fingerprintBase(date, merchant, amount);
    seen[base] = (seen[base] || 0) + 1;
    const bankCategory = mapping.category !== -1 ? row[mapping.category] : '';
    transactions.push({
      date,
      merchant,
      amount: Math.round(amount * 100) / 100,
      category: categorize(merchant, overrides, bankCategory),
      source: 'csv',
      fp: `${base}#${seen[base]}`,
    });
  }
  return { transactions, skipped, transfers };
}

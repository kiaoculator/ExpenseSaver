import { CATEGORY_NAMES } from './categories.js';

const STORAGE_KEY = 'tally:v1';

export const DEFAULT_BUDGETS = {
  'Food & Drink': 150,
  Groceries: 200,
  Transportation: 80,
  'Rent & Utilities': 950,
  Shopping: 100,
  Entertainment: 60,
  Subscriptions: 40,
  School: 60,
  Health: 40,
  Other: 50,
};

export function emptyState() {
  return {
    version: 1,
    transactions: [],
    budgets: { ...DEFAULT_BUDGETS },
    overrides: {},
    hiddenRecurring: [],
    seeded: false,
  };
}

export function uid() {
  if (globalThis.crypto?.randomUUID) return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function sanitize(raw) {
  const base = emptyState();
  if (!raw || typeof raw !== 'object') return base;
  const transactions = Array.isArray(raw.transactions)
    ? raw.transactions
        .filter((t) => t && /^\d{4}-\d{2}-\d{2}$/.test(t.date) && typeof t.merchant === 'string' && Number.isFinite(+t.amount))
        .map((t) => ({
          id: typeof t.id === 'string' ? t.id : uid(),
          date: t.date,
          merchant: t.merchant.slice(0, 200),
          amount: Math.round(+t.amount * 100) / 100,
          category: CATEGORY_NAMES.includes(t.category) ? t.category : 'Other',
          source: ['csv', 'manual', 'sample'].includes(t.source) ? t.source : 'csv',
          fp: typeof t.fp === 'string' ? t.fp : '',
        }))
    : [];
  const budgets = { ...base.budgets };
  if (raw.budgets && typeof raw.budgets === 'object') {
    for (const name of CATEGORY_NAMES) {
      const v = +raw.budgets[name];
      if (Number.isFinite(v) && v >= 0) budgets[name] = v;
    }
  }
  const overrides = {};
  if (raw.overrides && typeof raw.overrides === 'object') {
    for (const [k, v] of Object.entries(raw.overrides)) if (CATEGORY_NAMES.includes(v)) overrides[k] = v;
  }
  return {
    version: 1,
    transactions,
    budgets,
    overrides,
    hiddenRecurring: Array.isArray(raw.hiddenRecurring) ? raw.hiddenRecurring.filter((k) => typeof k === 'string') : [],
    seeded: Boolean(raw.seeded),
  };
}

export function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? sanitize(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

export function saveState(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function clearStorage() {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* storage unavailable; nothing to clear */
  }
}

export function parseBackup(text) {
  const raw = JSON.parse(text);
  if (!raw || raw.app !== 'tally' || !raw.data) throw new Error('Not a Tally backup');
  return sanitize(raw.data);
}

export function exportJSON(state) {
  return JSON.stringify({ app: 'tally', exportedAt: new Date().toISOString(), data: state }, null, 2);
}

export function exportCSV(transactions) {
  const esc = (v) => {
    const s = String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = ['Date,Merchant,Amount,Category,Source'];
  [...transactions]
    .sort((a, b) => a.date.localeCompare(b.date))
    .forEach((t) => lines.push([t.date, t.merchant, t.amount.toFixed(2), t.category, t.source].map(esc).join(',')));
  return lines.join('\n');
}

import { CATEGORY_NAMES, merchantKey } from './categories.js';

const pad = (n) => String(n).padStart(2, '0');

export const monthOf = (iso) => iso.slice(0, 7);

export function todayISO(d = new Date()) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function shiftMonth(month, delta) {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
}

export function monthLabel(month, options = { month: 'long', year: 'numeric' }) {
  const [y, m] = month.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString('en-US', options);
}

export function daysInMonth(month) {
  const [y, m] = month.split('-').map(Number);
  return new Date(y, m, 0).getDate();
}

const toDate = (iso) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
};

export const daysBetween = (a, b) => Math.round((toDate(b) - toDate(a)) / 86400000);

export function formatDay(iso, withYear = false) {
  return toDate(iso).toLocaleDateString('en-US', withYear ? { month: 'short', day: 'numeric', year: 'numeric' } : { month: 'short', day: 'numeric' });
}

const moneyFmt = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const moneyWholeFmt = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });

export const money = (v) => moneyFmt.format(v);
export const moneyShort = (v) => (Math.abs(v) < 100 && Math.round(v) !== v ? moneyFmt.format(v) : moneyWholeFmt.format(v));

export function spendByCategory(transactions, month, maxDay = 31) {
  const totals = Object.fromEntries(CATEGORY_NAMES.map((c) => [c, 0]));
  for (const t of transactions) {
    if (t.amount <= 0 || monthOf(t.date) !== month || +t.date.slice(8, 10) > maxDay) continue;
    totals[t.category] = (totals[t.category] || 0) + t.amount;
  }
  return totals;
}

export const sumValues = (obj) => Object.values(obj).reduce((a, b) => a + b, 0);

const lower = (category) => category.toLowerCase();

function comparePhrase(current, previous, label) {
  const diff = current - previous;
  if (Math.abs(diff) < 1) return `about the same as ${label}`;
  return `${moneyShort(Math.abs(diff))} ${diff > 0 ? 'more' : 'less'} than ${label}`;
}

/**
 * Returns sentences as arrays of parts; a part is a plain string or { b: string } for emphasis.
 */
export function buildSummary({ transactions, budgets, month, today, recurring }) {
  const isCurrent = monthOf(today) === month;
  const dayCap = isCurrent ? +today.slice(8, 10) : 31;
  const monthName = monthLabel(month, { month: 'long' });
  const prevMonth = shiftMonth(month, -1);
  const current = spendByCategory(transactions, month);
  const previous = spendByCategory(transactions, prevMonth, dayCap);
  const hasPrevious = transactions.some((t) => monthOf(t.date) === prevMonth && t.amount > 0);
  const total = sumValues(current);
  const previousTotal = sumValues(previous);
  const thenLabel = isCurrent ? 'by this point last month' : `in ${monthLabel(prevMonth, { month: 'long' })}`;
  const when = isCurrent ? 'this month' : `in ${monthName}`;
  const sentences = [];

  if (total === 0) {
    sentences.push([
      isCurrent
        ? 'Nothing recorded for this month yet. Upload a statement or add a purchase and your summary will show up here.'
        : `No spending recorded for ${monthName}.`,
    ]);
    return { total, sentences };
  }

  const first = [isCurrent ? 'So far this month you’ve spent ' : `In ${monthName} you spent `, { b: moneyShort(total) }, '.'];
  if (hasPrevious) first.push(` That’s ${comparePhrase(total, previousTotal, thenLabel)}.`);
  sentences.push(first);

  const flexible = Object.entries(current)
    .filter(([c, v]) => c !== 'Rent & Utilities' && v > 0)
    .sort((a, b) => b[1] - a[1]);
  if (flexible.length) {
    const [topCat, topVal] = flexible[0];
    const s = [`You’ve spent `, { b: moneyShort(topVal) }, ` on ${lower(topCat)} ${when}`];
    if (hasPrevious) s.push(`, ${comparePhrase(topVal, previous[topCat], thenLabel)}`);
    s.push('.');
    sentences.push(s);

    if (hasPrevious) {
      const movers = CATEGORY_NAMES.filter((c) => c !== topCat)
        .map((c) => [c, current[c] - previous[c]])
        .filter(([, d]) => Math.abs(d) >= 15)
        .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
      if (movers.length) {
        const [cat, diff] = movers[0];
        sentences.push(
          diff > 0
            ? [`${cat} is up `, { b: moneyShort(diff) }, ` compared with ${thenLabel} — worth a quick look in the list below.`]
            : [`${cat} is down `, { b: moneyShort(-diff) }, ` from ${thenLabel}. Nice.`],
        );
      }
    }
  }

  const totalBudget = sumValues(budgets);
  const over = CATEGORY_NAMES.filter((c) => budgets[c] > 0 && current[c] > budgets[c]);
  if (totalBudget > 0) {
    if (isCurrent) {
      const daysLeft = daysInMonth(month) - dayCap;
      const remaining = totalBudget - total;
      if (remaining > 0 && daysLeft > 0) {
        sentences.push([`You have `, { b: moneyShort(remaining) }, ` left in this month’s budget — about ${moneyShort(remaining / daysLeft)} a day for the next ${daysLeft} days.`]);
      } else if (remaining <= 0) {
        sentences.push(['You’ve gone a little past your overall budget this month. No stress — it’s useful info for setting next month’s numbers.']);
      }
      if (over.length === 1 && remaining > 0) {
        sentences.push([`You’re past your ${lower(over[0])} budget by `, { b: moneyShort(current[over[0]] - budgets[over[0]]) }, '. Other categories still have room to balance it out.']);
      } else if (over.length > 1 && remaining > 0) {
        sentences.push([`${over.length} categories are past budget (${over.map(lower).join(', ')}), but you’re still under overall.`]);
      }
    } else {
      const withBudget = CATEGORY_NAMES.filter((c) => budgets[c] > 0).length;
      sentences.push([`You stayed within budget in `, { b: `${withBudget - over.length} of ${withBudget}` }, ' categories.']);
    }
  }

  if (recurring.length) {
    const perMonth = recurring.reduce((a, r) => a + r.perMonth, 0);
    const subs = recurring.filter((r) => r.category === 'Subscriptions').length;
    sentences.push([
      `Repeating charges add up to about `,
      { b: `${moneyShort(perMonth)}/month` },
      subs ? `, including ${subs} subscription${subs === 1 ? '' : 's'}. They’re listed below so nothing slips by.` : '. They’re listed below so nothing slips by.',
    ]);
  }

  return { total, sentences };
}

const median = (arr) => {
  const s = [...arr].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
};

function addPeriod(iso, frequency) {
  const d = toDate(iso);
  if (frequency === 'weekly') d.setDate(d.getDate() + 7);
  else if (frequency === 'yearly') d.setFullYear(d.getFullYear() + 1);
  else {
    const day = d.getDate();
    d.setDate(1);
    d.setMonth(d.getMonth() + 1);
    d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
  }
  return todayISO(d);
}

const FREQUENCIES = {
  weekly: { median: [6, 8], fit: [5, 9], minCount: 3, perMonth: 52 / 12, period: 7 },
  monthly: { median: [26, 35], fit: [20, 40], minCount: 2, perMonth: 1, period: 30.4 },
  yearly: { median: [350, 380], fit: [330, 400], minCount: 2, perMonth: 1 / 12, period: 365 },
};

export function detectRecurring(transactions, today) {
  const groups = new Map();
  for (const t of transactions) {
    if (t.amount <= 0) continue;
    const key = merchantKey(t.merchant);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(t);
  }

  const found = [];
  for (const [key, list] of groups) {
    if (list.length < 2) continue;
    list.sort((a, b) => a.date.localeCompare(b.date));
    const intervals = list.slice(1).map((t, i) => daysBetween(list[i].date, t.date)).filter((d) => d > 0);
    if (!intervals.length) continue;
    const med = median(intervals);
    const entry = Object.entries(FREQUENCIES).find(([, f]) => med >= f.median[0] && med <= f.median[1] && list.length >= f.minCount);
    if (!entry) continue;
    const [frequency, f] = entry;
    const fit = intervals.filter((d) => d >= f.fit[0] && d <= f.fit[1]).length / intervals.length;
    if (fit < 0.7) continue;
    const amounts = list.map((t) => t.amount);
    if (Math.max(...amounts) / Math.min(...amounts) > 1.35) continue;
    const last = list[list.length - 1];
    if (daysBetween(last.date, today) > f.period * 1.6) continue;
    const previous = list[list.length - 2];
    found.push({
      key,
      merchant: last.merchant,
      category: last.category,
      amount: last.amount,
      previousAmount: previous.amount,
      priceUp: last.amount - previous.amount > 0.009,
      frequency,
      count: list.length,
      lastDate: last.date,
      nextDate: addPeriod(last.date, frequency),
      perMonth: last.amount * f.perMonth,
    });
  }

  return found.sort((a, b) => {
    const subA = a.category === 'Subscriptions' ? 0 : 1;
    const subB = b.category === 'Subscriptions' ? 0 : 1;
    return subA - subB || b.perMonth - a.perMonth;
  });
}

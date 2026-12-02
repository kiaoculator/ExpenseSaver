import { CATEGORIES, CATEGORY_NAMES, categorize, categoryColor, guessCategory, merchantKey } from './categories.js';
import { FIELDS, analyzeCSV, buildTransactions, parseAmount, parseCSV, parseDate } from './csv.js';
import {
  buildSummary, daysInMonth, detectRecurring, formatDay, money, moneyShort, monthLabel, monthOf,
  shiftMonth, spendByCategory, sumValues, todayISO,
} from './insights.js';
import { makeSampleTransactions } from './sample.js';
import { clearStorage, emptyState, exportCSV, exportJSON, loadState, parseBackup, saveState, uid } from './store.js';

const $ = (id) => document.getElementById(id);
const SVG_NS = 'http://www.w3.org/2000/svg';
const PAGE_SIZE = 50;

function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style') Object.assign(el.style, v);
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k in el && typeof v !== 'string') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) {
    if (c === null || c === undefined || c === false) continue;
    el.append(c instanceof Node ? c : String(c));
  }
  return el;
}

function svg(tag, attrs = {}) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  return el;
}

/* ---------- State ---------- */

let state = loadState();
if (!state) {
  state = emptyState();
  state.transactions = makeSampleTransactions();
  state.seeded = true;
  saveState(state);
}

const today = todayISO();
const thisMonth = monthOf(today);

const ui = {
  month: defaultMonth(),
  editingBudgets: false,
  filters: { q: '', category: '', type: '', range: 'month' },
  limit: PAGE_SIZE,
  showHiddenRecurring: false,
};

function defaultMonth() {
  const inThisMonth = state.transactions.filter((t) => monthOf(t.date) === thisMonth).length;
  const prev = shiftMonth(thisMonth, -1);
  const hasPrev = state.transactions.some((t) => monthOf(t.date) === prev);
  if (+today.slice(8, 10) <= 5 && inThisMonth < 5 && hasPrev) return prev;
  if (!inThisMonth && state.transactions.length) {
    return monthOf(state.transactions.reduce((a, t) => (t.date > a ? t.date : a), '0000-00-00'));
  }
  return thisMonth;
}

function save() {
  const ok = saveState(state);
  $('storage-warning').hidden = ok;
}

const hasSample = () => state.transactions.some((t) => t.source === 'sample');

function clearSampleIfPresent() {
  if (!hasSample()) return false;
  state.transactions = state.transactions.filter((t) => t.source !== 'sample');
  state.hiddenRecurring = [];
  return true;
}

function snapshot() {
  return JSON.parse(JSON.stringify(state));
}

function restore(snap, message) {
  state = snap;
  save();
  render();
  if (message) toast(message);
}

/* ---------- Toasts ---------- */

function toast(message, actions = [], timeout = 7000) {
  const region = $('toasts');
  const close = () => el.remove();
  const el = h(
    'div',
    { class: 'toast' },
    h('p', {}, message),
    actions.map((a) => h('button', { type: 'button', onclick: () => { close(); a.onClick(); } }, a.label)),
    h('button', { type: 'button', class: 'toast-close', 'aria-label': 'Dismiss', onclick: close }, '✕'),
  );
  region.append(el);
  while (region.children.length > 3) region.firstElementChild.remove();
  if (timeout) setTimeout(close, timeout);
}

/* ---------- Rendering ---------- */

function earliestMonth() {
  let min = thisMonth;
  for (const t of state.transactions) if (monthOf(t.date) < min) min = monthOf(t.date);
  return min;
}

function render() {
  if (ui.month > thisMonth) ui.month = thisMonth;
  $('month-label').textContent = monthLabel(ui.month);
  $('prev-month').disabled = ui.month <= earliestMonth();
  $('next-month').disabled = ui.month >= thisMonth;
  $('sample-banner').hidden = !hasSample();

  const allRecurring = detectRecurring(state.transactions, today);
  const recurring = allRecurring.filter((r) => !state.hiddenRecurring.includes(r.key));

  renderSummary(recurring);
  renderChart();
  renderBudgets();
  renderTransactions();
  renderRecurring(recurring, allRecurring.length - recurring.length, allRecurring);
}

function renderSummary(recurring) {
  const { sentences } = buildSummary({ transactions: state.transactions, budgets: state.budgets, month: ui.month, today, recurring });
  $('summary-text').replaceChildren(
    ...sentences.map((parts) => h('p', {}, parts.map((p) => (typeof p === 'string' ? p : h('strong', {}, p.b))))),
  );

  const isCurrent = ui.month === thisMonth;
  const spentByCat = spendByCategory(state.transactions, ui.month);
  const spent = sumValues(spentByCat);
  const dayCap = isCurrent ? +today.slice(8, 10) : 31;
  const prevSpent = sumValues(spendByCategory(state.transactions, shiftMonth(ui.month, -1), dayCap));
  const budgetTotal = sumValues(state.budgets);
  const left = budgetTotal - spent;
  const daysElapsed = isCurrent ? dayCap : daysInMonth(ui.month);
  const monthTx = state.transactions.filter((t) => monthOf(t.date) === ui.month && t.amount > 0);
  const biggest = monthTx.reduce((a, t) => (!a || t.amount > a.amount ? t : a), null);

  let change = null;
  if (prevSpent > 0) {
    const pct = Math.round(((spent - prevSpent) / prevSpent) * 100);
    change = h('span', { class: `stat-note ${pct > 0 ? 'up' : 'down'}` }, pct === 0 ? 'Same as last month' : `${pct > 0 ? '▲' : '▼'} ${Math.abs(pct)}% vs. last month`);
  }

  const stat = (label, value, note) => h('div', { class: 'stat' }, h('dt', {}, label), h('dd', {}, value, note));
  $('stats').replaceChildren(
    stat('Spent', moneyShort(spent), change || h('span', { class: 'stat-note' }, `${monthTx.length} purchases`)),
    stat(left >= 0 ? 'Budget left' : 'Over budget', moneyShort(Math.abs(left)), h('span', { class: 'stat-note' }, `of ${moneyShort(budgetTotal)}`)),
    stat('Daily average', moneyShort(daysElapsed ? spent / daysElapsed : 0), h('span', { class: 'stat-note' }, isCurrent ? `over ${daysElapsed} day${daysElapsed === 1 ? '' : 's'}` : 'for the month')),
    stat('Biggest purchase', biggest ? moneyShort(biggest.amount) : '—', h('span', { class: 'stat-note' }, biggest ? biggest.merchant : 'Nothing yet')),
  );
}

function renderChart() {
  const byCat = spendByCategory(state.transactions, ui.month);
  const total = sumValues(byCat);
  const entries = Object.entries(byCat).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  const wrap = $('chart');

  if (!total) {
    wrap.replaceChildren(h('p', { class: 'chart-empty' }, `No spending in ${monthLabel(ui.month, { month: 'long' })} yet.`));
    return;
  }

  const size = 180;
  const r = 70;
  const stroke = 24;
  const C = 2 * Math.PI * r;
  const gap = entries.length > 1 ? 2.5 : 0;
  const chart = svg('svg', { class: 'donut', viewBox: `0 0 ${size} ${size}`, role: 'img', 'aria-label': `Spending by category, ${money(total)} total` });
  chart.append(svg('circle', { cx: 90, cy: 90, r, fill: 'none', stroke: '#eeece5', 'stroke-width': stroke }));
  let offset = 0;
  const active = ui.filters.category;
  for (const [cat, value] of entries) {
    const len = (value / total) * C;
    const seg = svg('circle', {
      class: 'donut-seg', cx: 90, cy: 90, r, fill: 'none', stroke: categoryColor(cat), 'stroke-width': stroke,
      'stroke-dasharray': `${Math.max(len - gap, 0.5)} ${C}`, 'stroke-dashoffset': -offset,
      transform: 'rotate(-90 90 90)', opacity: active && active !== cat ? 0.25 : 1,
    });
    const title = svg('title');
    title.textContent = `${cat}: ${money(value)}`;
    seg.append(title);
    seg.addEventListener('click', () => setCategoryFilter(cat));
    chart.append(seg);
    offset += len;
  }
  const label = svg('text', { x: 90, y: 82, 'text-anchor': 'middle', class: 'donut-center-label' });
  label.textContent = active ? active.toUpperCase() : 'TOTAL SPENT';
  const value = svg('text', { x: 90, y: 106, 'text-anchor': 'middle', class: 'donut-center-value' });
  value.textContent = moneyShort(active ? byCat[active] : total);
  chart.append(label, value);

  const legend = h(
    'ul',
    { class: 'legend' },
    entries.map(([cat, v]) =>
      h('li', {}, h(
        'button',
        { type: 'button', 'aria-pressed': String(active === cat), onclick: () => setCategoryFilter(cat) },
        h('span', { class: 'swatch', style: { background: categoryColor(cat) } }),
        h('span', { class: 'name' }, cat),
        h('span', { class: 'amt' }, moneyShort(v)),
        h('span', { class: 'pct' }, `${Math.round((v / total) * 100)}%`),
      )),
    ),
  );
  wrap.replaceChildren(chart, legend);
}

function setCategoryFilter(cat) {
  ui.filters.category = ui.filters.category === cat ? '' : cat;
  $('tx-category').value = ui.filters.category;
  ui.limit = PAGE_SIZE;
  renderChart();
  renderTransactions();
}

function renderBudgets() {
  const form = $('budget-form');
  const spent = spendByCategory(state.transactions, ui.month);
  const editing = ui.editingBudgets;
  $('edit-budgets').setAttribute('aria-pressed', String(editing));
  $('edit-budgets').textContent = editing ? 'Editing…' : 'Edit budgets';

  const rows = CATEGORY_NAMES.map((cat) => {
    const budget = state.budgets[cat] || 0;
    const value = spent[cat];
    const color = categoryColor(cat);
    const name = h('span', { class: 'budget-name' }, h('span', { class: 'swatch', style: { background: color } }), cat);
    if (editing) {
      return h('div', { class: 'budget-row' }, name, h('label', { class: 'budget-input' },
        h('span', { class: 'sr-only' }, `${cat} budget`), '$',
        h('input', { type: 'number', name: cat, min: '0', step: '1', inputmode: 'numeric', value: String(budget) }),
      ));
    }
    const pct = budget > 0 ? Math.min(100, (value / budget) * 100) : value > 0 ? 100 : 0;
    const over = budget > 0 && value > budget;
    let figs;
    if (!budget) figs = h('span', { class: 'budget-figs' }, h('strong', {}, moneyShort(value)), ' · no budget set');
    else if (over) figs = h('span', { class: 'budget-figs' }, h('strong', {}, moneyShort(value)), ` of ${moneyShort(budget)} · `, h('span', { class: 'over' }, `${moneyShort(value - budget)} over`));
    else figs = h('span', { class: 'budget-figs' }, h('strong', {}, moneyShort(value)), ` of ${moneyShort(budget)}`);
    return h('div', { class: 'budget-row' }, name, figs, h(
      'div',
      { class: `bar${over ? ' is-over' : ''}`, role: 'progressbar', 'aria-label': `${cat} budget used`, 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(Math.round(budget ? (value / budget) * 100 : 0)) },
      h('span', { style: { width: `${pct}%`, background: over ? '#d0773a' : color } }),
    ));
  });

  const totalBudget = sumValues(state.budgets);
  const totalSpent = sumValues(spent);
  const footer = editing
    ? h('div', { class: 'budget-actions' },
        h('button', { type: 'button', class: 'btn btn-secondary btn-small', onclick: () => { ui.editingBudgets = false; renderBudgets(); } }, 'Cancel'),
        h('button', { type: 'submit', class: 'btn btn-primary btn-small' }, 'Save budgets'))
    : h('div', { class: 'budget-total' }, h('span', {}, 'Total'), h('span', {}, h('strong', {}, moneyShort(totalSpent)), ` of ${moneyShort(totalBudget)}`));

  form.replaceChildren(...rows, footer);
  if (editing) form.querySelector('input')?.focus();
}

function filteredTransactions() {
  const { q, category, type, range } = ui.filters;
  const needle = q.trim().toLowerCase();
  return state.transactions
    .filter((t) => (range === 'all' || monthOf(t.date) === ui.month)
      && (!category || t.category === category)
      && (!type || (type === 'spend' ? t.amount > 0 : t.amount < 0))
      && (!needle || t.merchant.toLowerCase().includes(needle) || t.category.toLowerCase().includes(needle)))
    .sort((a, b) => b.date.localeCompare(a.date) || b.amount - a.amount);
}

function categorySelect(tx) {
  const select = h(
    'select',
    { class: 'cat-select', 'aria-label': `Category for ${tx.merchant}`, onchange: (e) => changeCategory(tx.id, e.target.value) },
    CATEGORY_NAMES.map((c) => h('option', { value: c, selected: c === tx.category }, c)),
  );
  select.style.setProperty('--dot', categoryColor(tx.category));
  return select;
}

function renderTransactions() {
  const list = filteredTransactions();
  const shown = list.slice(0, ui.limit);
  const total = list.reduce((a, t) => a + t.amount, 0);
  $('tx-count').textContent = list.length
    ? `${list.length} transaction${list.length === 1 ? '' : 's'} · ${money(total)} net`
    : '';

  $('tx-body').replaceChildren(...shown.map((t) => h(
    'tr',
    {},
    h('td', { class: 'tx-date' }, formatDay(t.date, ui.filters.range === 'all' && monthOf(t.date).slice(0, 4) !== thisMonth.slice(0, 4))),
    h('td', { class: 'tx-merchant' }, t.merchant, t.source === 'manual' ? h('span', { class: 'tag' }, 'added by hand') : t.source === 'sample' ? h('span', { class: 'tag' }, 'sample') : null),
    h('td', { class: 'tx-cat' }, categorySelect(t)),
    h('td', { class: `num tx-amount${t.amount < 0 ? ' refund' : ''}` }, t.amount < 0 ? `+${money(-t.amount)}` : money(t.amount)),
    h('td', { class: 'tx-actions' }, h('button', { type: 'button', class: 'row-delete', 'aria-label': `Delete ${t.merchant} on ${formatDay(t.date)}`, onclick: () => deleteTransaction(t.id) },
      (() => { const s = svg('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' }); s.append(svg('path', { d: 'M6 6l12 12M18 6L6 18' })); return s; })())),
  )));

  const empty = $('tx-empty');
  if (!state.transactions.length) {
    empty.hidden = false;
    empty.replaceChildren(
      'No transactions yet. Drop in a statement CSV or add a purchase by hand. Want to look around first? ',
      h('button', { type: 'button', class: 'btn-link', onclick: loadSample }, 'Load sample data'),
    );
  } else if (!list.length) {
    empty.hidden = false;
    const filtered = ui.filters.q || ui.filters.category || ui.filters.type;
    empty.replaceChildren(
      filtered ? 'Nothing matches those filters. ' : `No transactions in ${monthLabel(ui.month, { month: 'long' })}. `,
      filtered ? h('button', { type: 'button', class: 'btn-link', onclick: resetFilters }, 'Clear filters') : null,
    );
  } else empty.hidden = true;

  const more = $('tx-more');
  more.hidden = list.length <= ui.limit;
  more.textContent = `Show more (${list.length - ui.limit} left)`;
}

function resetFilters() {
  ui.filters = { ...ui.filters, q: '', category: '', type: '' };
  $('tx-search').value = '';
  $('tx-category').value = '';
  $('tx-type').value = '';
  renderChart();
  renderTransactions();
}

function renderRecurring(recurring, hiddenCount, all) {
  const listEl = $('recurring-list');
  const items = ui.showHiddenRecurring ? all : recurring;
  const perMonth = recurring.reduce((a, r) => a + r.perMonth, 0);
  $('recurring-total').textContent = recurring.length ? `~${moneyShort(perMonth)}/mo · ${moneyShort(perMonth * 12)}/yr` : '';

  if (!items.length) {
    listEl.replaceChildren(h('li', { class: 'recurring-empty' }, state.transactions.length
      ? 'No repeating charges spotted yet. They show up after two or more months of history.'
      : 'Add a couple of months of statements and repeating charges will appear here.'));
  } else {
    listEl.replaceChildren(...items.map((r) => {
      const hidden = state.hiddenRecurring.includes(r.key);
      const freq = { weekly: 'Weekly', monthly: 'Monthly', yearly: 'Yearly' }[r.frequency];
      const unit = { weekly: '/wk', monthly: '/mo', yearly: '/yr' }[r.frequency];
      const next = r.nextDate >= today ? `next around ${formatDay(r.nextDate)}` : `last ${formatDay(r.lastDate)}`;
      return h(
        'li',
        { class: 'recurring-item', style: hidden ? { opacity: '0.55' } : {} },
        h('span', { class: 'recurring-icon', 'aria-hidden': 'true', style: { background: categoryColor(r.category) } }, r.merchant.trim().charAt(0).toUpperCase()),
        h('div', { style: { minWidth: '0' } },
          h('p', { class: 'recurring-name', title: r.merchant }, r.merchant),
          h('p', { class: 'recurring-meta' }, `${freq} · ${r.category} · ${next}`)),
        h('p', { class: 'recurring-price' }, `${money(r.amount)}`, h('small', {}, `${unit} · ${moneyShort(r.perMonth * 12)}/yr`)),
        r.priceUp ? h('span', { class: 'recurring-flag' }, `Price went up from ${money(r.previousAmount)}`) : null,
        h('button', { type: 'button', class: 'recurring-hide', onclick: () => toggleHiddenRecurring(r.key) }, hidden ? 'Show in list again' : 'Not a subscription? Hide'),
      );
    }));
  }

  const toggle = $('recurring-hidden-toggle');
  toggle.hidden = hiddenCount === 0;
  toggle.textContent = ui.showHiddenRecurring ? 'Done reviewing hidden' : `Show ${hiddenCount} hidden`;
}

/* ---------- Mutations ---------- */

function changeCategory(id, category) {
  const tx = state.transactions.find((t) => t.id === id);
  if (!tx || tx.category === category) return;
  const before = snapshot();
  const key = merchantKey(tx.merchant);
  state.overrides[key] = category;
  let others = 0;
  for (const t of state.transactions) {
    if (merchantKey(t.merchant) === key && t.category !== category) {
      if (t !== tx) others++;
      t.category = category;
    }
  }
  save();
  render();
  toast(
    `Got it — ${tx.merchant} is now ${category}${others ? `, along with ${others} other charge${others === 1 ? '' : 's'} from there` : ''}. Future ones will be too.`,
    [{ label: 'Undo', onClick: () => restore(before, 'Category change undone.') }],
  );
}

function deleteTransaction(id) {
  const before = snapshot();
  const tx = state.transactions.find((t) => t.id === id);
  state.transactions = state.transactions.filter((t) => t.id !== id);
  save();
  render();
  toast(`Removed ${tx.merchant}.`, [{ label: 'Undo', onClick: () => restore(before) }]);
}

function toggleHiddenRecurring(key) {
  state.hiddenRecurring = state.hiddenRecurring.includes(key)
    ? state.hiddenRecurring.filter((k) => k !== key)
    : [...state.hiddenRecurring, key];
  save();
  render();
}

function loadSample() {
  state.transactions = [...state.transactions.filter((t) => t.source !== 'sample'), ...makeSampleTransactions()];
  save();
  ui.month = defaultMonth();
  render();
  toast('Sample data loaded. Clear it anytime from the banner at the top.');
}

/* ---------- CSV import ---------- */

function importAnalysis(analysis, mapping, purchasesNegative, fileName) {
  const before = snapshot();
  const { transactions, skipped, transfers } = buildTransactions(analysis, mapping, { purchasesNegative, overrides: state.overrides });
  if (!transactions.length) return false;

  const sampleCleared = clearSampleIfPresent();
  const existing = new Set(state.transactions.map((t) => t.fp));
  const fresh = transactions.filter((t) => !existing.has(t.fp)).map((t) => ({ ...t, id: uid() }));
  const dupes = transactions.length - fresh.length;
  state.transactions.push(...fresh);
  save();

  if (fresh.length) {
    const latest = fresh.reduce((a, t) => (t.date > a ? t.date : a), '0000-00-00');
    ui.month = monthOf(latest) > thisMonth ? thisMonth : monthOf(latest);
  }
  ui.limit = PAGE_SIZE;
  render();

  const parts = [];
  parts.push(fresh.length ? `Added ${fresh.length} transaction${fresh.length === 1 ? '' : 's'} from ${fileName}.` : `Everything in ${fileName} was already here.`);
  if (dupes && fresh.length) parts.push(`Skipped ${dupes} already imported.`);
  if (transfers) parts.push(`Left out ${transfers} card payment${transfers === 1 ? '' : 's'}/transfer${transfers === 1 ? '' : 's'}.`);
  if (skipped) parts.push(`${skipped} row${skipped === 1 ? '' : 's'} couldn’t be read.`);
  if (sampleCleared) parts.push('Sample data cleared.');
  toast(parts.join(' '), [
    { label: 'Fix columns', onClick: () => { restore(before); openMapping(analysis, fileName, mapping, purchasesNegative); } },
    { label: 'Undo', onClick: () => restore(before, 'Import undone.') },
  ], 10000);
  return true;
}

async function handleFiles(fileList) {
  for (const file of fileList) {
    if (!/\.csv$/i.test(file.name) && !/csv|comma-separated/.test(file.type)) {
      toast(`${file.name} isn’t a CSV file. Most banks have an “Export” or “Download transactions” option that gives you one.`);
      continue;
    }
    let analysis;
    try {
      analysis = analyzeCSV(parseCSV(await file.text()));
    } catch {
      analysis = null;
    }
    if (!analysis || !analysis.rows.length) {
      toast(`Couldn’t find any transactions in ${file.name}.`);
      continue;
    }
    if (analysis.confident && importAnalysis(analysis, analysis.mapping, analysis.purchasesNegative, file.name)) continue;
    await openMapping(analysis, file.name, analysis.mapping, analysis.purchasesNegative);
  }
}

function openMapping(analysis, fileName, initialMapping, purchasesNegative) {
  return new Promise((resolve) => {
    const dialog = $('mapping-dialog');
    const form = $('mapping-form');
    const fieldsEl = $('mapping-fields');
    const mapping = { ...initialMapping };
    $('mapping-sub').textContent = analysis.confident
      ? `Double-check how ${fileName} is read. Pick the column that holds each piece of information.`
      : `We couldn’t be sure which columns in ${fileName} are which. Match them up below — the preview updates as you go.`;
    form.elements.sign.value = purchasesNegative ? 'negative' : 'positive';
    $('mapping-error').textContent = '';

    const selects = FIELDS.map((f) => {
      const select = h(
        'select',
        { name: `map-${f.key}`, onchange: (e) => { mapping[f.key] = +e.target.value; update(); } },
        h('option', { value: '-1' }, f.required ? 'Choose a column…' : '— Not in this file —'),
        analysis.headers.map((head, i) => h('option', { value: String(i), selected: mapping[f.key] === i }, head)),
      );
      return h('label', { class: 'field-stack' }, h('span', {}, `${f.label}${f.required ? '' : ''}`), select);
    });
    fieldsEl.replaceChildren(...selects);

    const update = () => {
      $('mapping-error').textContent = '';
      form.querySelector('.sign-choice').hidden = mapping.amount === -1;
      const negative = form.elements.sign.value === 'negative';
      const rows = analysis.rows.slice(0, 6);
      const table = $('mapping-preview');
      const cell = (v, ok, cls = '') => h('td', { class: `${cls}${ok ? '' : ' bad'}` }, v);
      table.replaceChildren(
        h('thead', {}, h('tr', {}, h('th', {}, 'Date'), h('th', {}, 'Merchant'), h('th', { class: 'num' }, 'Amount'), h('th', {}, 'Category'))),
        h('tbody', {}, rows.map((row) => {
          const date = mapping.date !== -1 ? parseDate(row[mapping.date]) : null;
          const merchant = mapping.merchant !== -1 ? row[mapping.merchant] : '';
          let amount = null;
          if (mapping.amount !== -1) {
            amount = parseAmount(row[mapping.amount]);
            if (amount !== null && negative) amount = -amount;
          } else {
            const d = mapping.debit !== -1 ? parseAmount(row[mapping.debit]) : null;
            const c = mapping.credit !== -1 ? parseAmount(row[mapping.credit]) : null;
            amount = d ? Math.abs(d) : c ? -Math.abs(c) : null;
          }
          return h('tr', {},
            cell(date ? formatDay(date, true) : '?', Boolean(date)),
            cell(merchant || '?', Boolean(merchant)),
            cell(amount === null ? '?' : amount < 0 ? `+${money(-amount)} in` : money(amount), amount !== null, 'num'),
            h('td', {}, merchant ? categorize(merchant, state.overrides) : '—'));
        })),
      );
    };
    form.elements.sign.forEach((r) => { r.onchange = update; });
    update();

    form.onsubmit = (e) => {
      e.preventDefault();
      if (mapping.date === -1 || mapping.merchant === -1 || (mapping.amount === -1 && mapping.debit === -1 && mapping.credit === -1)) {
        $('mapping-error').textContent = 'Pick a date column, a merchant column, and either an amount column or money-in/money-out columns.';
        return;
      }
      const ok = importAnalysis(analysis, mapping, form.elements.sign.value === 'negative', fileName);
      if (!ok) {
        $('mapping-error').textContent = 'None of the rows could be read with these columns. Check the preview for question marks.';
        return;
      }
      dialog.close();
    };
    $('mapping-cancel').onclick = () => dialog.close();
    dialog.addEventListener('close', () => resolve(), { once: true });
    dialog.showModal();
  });
}

/* ---------- Data export / delete ---------- */

function download(filename, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = h('a', { href: url, download: filename });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/* ---------- Wiring ---------- */

function initControls() {
  const catFilter = $('tx-category');
  catFilter.append(...CATEGORY_NAMES.map((c) => h('option', { value: c }, c)));

  const quickCategory = $('quick-category');
  quickCategory.append(h('option', { value: '' }, 'Auto-detect'), ...CATEGORY_NAMES.map((c) => h('option', { value: c }, c)));

  $('prev-month').addEventListener('click', () => { ui.month = shiftMonth(ui.month, -1); ui.limit = PAGE_SIZE; render(); });
  $('next-month').addEventListener('click', () => { ui.month = shiftMonth(ui.month, 1); ui.limit = PAGE_SIZE; render(); });

  $('clear-sample').addEventListener('click', () => {
    const before = snapshot();
    clearSampleIfPresent();
    save();
    ui.month = defaultMonth();
    resetFilters();
    render();
    toast('Sample data cleared. Your dashboard is ready for your own spending.', [{ label: 'Undo', onClick: () => restore(before) }]);
  });

  $('edit-budgets').addEventListener('click', () => { ui.editingBudgets = !ui.editingBudgets; renderBudgets(); });
  $('budget-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const data = new FormData(e.target);
    for (const cat of CATEGORY_NAMES) {
      const v = parseFloat(data.get(cat));
      state.budgets[cat] = Number.isFinite(v) && v >= 0 ? Math.round(v * 100) / 100 : 0;
    }
    ui.editingBudgets = false;
    save();
    render();
    $('edit-budgets').focus();
    toast('Budgets saved.');
  });

  $('tx-search').addEventListener('input', (e) => { ui.filters.q = e.target.value; ui.limit = PAGE_SIZE; renderTransactions(); });
  catFilter.addEventListener('change', (e) => { ui.filters.category = e.target.value; ui.limit = PAGE_SIZE; renderChart(); renderTransactions(); });
  $('tx-type').addEventListener('change', (e) => { ui.filters.type = e.target.value; ui.limit = PAGE_SIZE; renderTransactions(); });
  $('tx-range').addEventListener('change', (e) => { ui.filters.range = e.target.value; ui.limit = PAGE_SIZE; renderTransactions(); });
  $('tx-more').addEventListener('click', () => { ui.limit += PAGE_SIZE; renderTransactions(); });
  $('recurring-hidden-toggle').addEventListener('click', () => { ui.showHiddenRecurring = !ui.showHiddenRecurring; render(); });

  const quick = $('quick-form');
  quick.elements.date.value = today;
  quick.elements.date.max = today;
  const autoOption = quickCategory.options[0];
  quick.elements.merchant.addEventListener('input', (e) => {
    const name = e.target.value.trim();
    const guess = name ? state.overrides[merchantKey(name)] || guessCategory(name) : null;
    autoOption.textContent = guess ? `Auto-detect (${guess})` : 'Auto-detect';
  });
  quick.addEventListener('submit', (e) => {
    e.preventDefault();
    const f = quick.elements;
    const error = $('quick-error');
    const merchant = f.merchant.value.trim().replace(/\s+/g, ' ');
    const amount = parseFloat(f.amount.value);
    const date = f.date.value;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) { error.textContent = 'Pick a date.'; f.date.focus(); return; }
    if (!merchant) { error.textContent = 'Add where you spent it — even “Cash” works.'; f.merchant.focus(); return; }
    if (!Number.isFinite(amount) || amount <= 0) { error.textContent = 'Enter an amount above $0.'; f.amount.focus(); return; }
    error.textContent = '';

    const before = snapshot();
    const chosen = f.category.value;
    if (chosen) state.overrides[merchantKey(merchant)] = chosen;
    const category = chosen || categorize(merchant, state.overrides);
    const id = uid();
    const sampleCleared = clearSampleIfPresent();
    state.transactions.push({
      id, date, merchant, amount: Math.round(amount * 100 * (f.refund.checked ? -1 : 1)) / 100,
      category, source: 'manual', fp: `manual|${id}`,
    });
    save();
    ui.month = monthOf(date) > thisMonth ? thisMonth : monthOf(date);
    render();
    toast(
      `Added ${money(amount)} at ${merchant} under ${category}.${sampleCleared ? ' Sample data cleared.' : ''}`,
      [{ label: 'Undo', onClick: () => restore(before) }],
    );
    f.merchant.value = '';
    f.amount.value = '';
    f.category.value = '';
    f.refund.checked = false;
    autoOption.textContent = 'Auto-detect';
    f.merchant.focus();
  });

  const input = $('csv-input');
  input.addEventListener('change', async () => { await handleFiles([...input.files]); input.value = ''; });
  const zone = $('dropzone');
  let depth = 0;
  window.addEventListener('dragenter', (e) => { if (e.dataTransfer?.types.includes('Files')) { depth++; zone.classList.add('is-over'); } });
  window.addEventListener('dragleave', () => { depth = Math.max(0, depth - 1); if (!depth) zone.classList.remove('is-over'); });
  window.addEventListener('dragover', (e) => e.preventDefault());
  window.addEventListener('drop', (e) => {
    e.preventDefault();
    depth = 0;
    zone.classList.remove('is-over');
    if (e.dataTransfer?.files.length) handleFiles([...e.dataTransfer.files]);
  });

  $('export-json').addEventListener('click', () => {
    download(`tally-backup-${today}.json`, exportJSON(state), 'application/json');
    toast('Backup downloaded. You can restore it here anytime with “Restore backup”.');
  });
  $('export-csv').addEventListener('click', () => {
    if (!state.transactions.length) { toast('There are no transactions to download yet.'); return; }
    download(`tally-transactions-${today}.csv`, exportCSV(state.transactions), 'text/csv');
  });
  $('import-backup').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      const before = snapshot();
      state = parseBackup(await file.text());
      save();
      ui.month = defaultMonth();
      render();
      toast(`Restored ${state.transactions.length} transactions from your backup.`, [{ label: 'Undo', onClick: () => restore(before) }]);
    } catch {
      toast('That file isn’t a Tally backup. Use a file made with “Export my data”.');
    }
  });

  const confirmDialog = $('confirm-dialog');
  $('delete-all').addEventListener('click', () => confirmDialog.showModal());
  confirmDialog.addEventListener('close', () => {
    if (confirmDialog.returnValue !== 'confirm') return;
    clearStorage();
    state = emptyState();
    state.seeded = true;
    save();
    ui.month = thisMonth;
    ui.editingBudgets = false;
    resetFilters();
    render();
    toast('All your data was deleted from this browser.', [{ label: 'Load sample data', onClick: loadSample }]);
  });
}

initControls();
render();
$('storage-warning').hidden = saveState(state);

// Expose for quick debugging in the console; harmless on a static site.
window.tally = { get state() { return state; }, CATEGORIES };

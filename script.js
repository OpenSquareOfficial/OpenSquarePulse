/* Open Square Pulse
   Sections: 1 Config · 2 Helpers · 3 Money and dates · 4 Store · 5 Calculations
   6 Charts · 7 Shared UI · 8 Forms and dialogs · 9 Import and export
   10 Views · 11 Router and start-up

   Data model: every record has exactly one type.
     sale    = money earned by selling goods or services
     income  = other money received (interest, commission, rent...)
     expense = money spent
   Revenue = sale + income. Total sales = sale only. Each record is counted once.
   Amounts are stored as whole minor units (paisa, cents) to avoid rounding drift. */
(() => {
  'use strict';

  /* ---------- 1. Config ---------- */

  const STORAGE_KEY = 'openSquarePulse.v1';
  const BACKUP_KEY = 'openSquarePulse.unreadable';
  const MAX_AMOUNT = 10000000000;
  const MAX_FILE_BYTES = 5 * 1024 * 1024;
  const MAX_IMPORT_ROWS = 20000;
  const PAGE_SIZE = 25;
  const MIN_DATE = '2000-01-01';

  const TYPES = { sale: 'Sale', income: 'Other income', expense: 'Expense' };
  const CATEGORIES = {
    sale: ['Products', 'Services', 'Online orders', 'Wholesale'],
    income: ['Interest', 'Commission', 'Rent received', 'Other income'],
    expense: ['Inventory', 'Rent', 'Salaries', 'Utilities', 'Marketing', 'Transport', 'Supplies', 'Other expense']
  };
  const CURRENCIES = {
    BDT: { symbol: '৳', name: 'Bangladeshi taka', locale: 'en-IN' },
    INR: { symbol: '₹', name: 'Indian rupee', locale: 'en-IN' },
    PKR: { symbol: 'Rs ', name: 'Pakistani rupee', locale: 'en-IN' },
    USD: { symbol: '$', name: 'US dollar', locale: 'en-US' },
    EUR: { symbol: '€', name: 'Euro', locale: 'en-US' },
    GBP: { symbol: '£', name: 'British pound', locale: 'en-GB' },
    AED: { symbol: 'AED ', name: 'UAE dirham', locale: 'en-US' },
    SAR: { symbol: 'SAR ', name: 'Saudi riyal', locale: 'en-US' }
  };
  const DATE_FORMATS = { 'D MMM YYYY': '24 Dec 2026', 'DD/MM/YYYY': '24/12/2026', 'MM/DD/YYYY': '12/24/2026', 'YYYY-MM-DD': '2026-12-24' };
  const PERIODS = {
    month: 'This month', lastMonth: 'Last month', d30: 'Last 30 days', d90: 'Last 90 days',
    year: 'This year', m12: 'Last 12 months', all: 'All time', custom: 'Custom dates'
  };
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const COLORS = { revenue: '#171717', expense: '#E53935', previous: '#9A9A9A' };
  const ROUTES = [
    { id: 'overview', label: 'Overview', icon: 'M3 3h8v8H3zM13 3h8v5h-8zM13 10h8v11h-8zM3 13h8v8H3z' },
    { id: 'transactions', label: 'Transactions', icon: 'M4 7h15M15 3l4 4-4 4M20 17H5M9 13l-4 4 4 4' },
    { id: 'performance', label: 'Performance', icon: 'M2 13h4l3-8 5 15 3-9 1.5 2H22' },
    { id: 'reports', label: 'Reports', icon: 'M4 3v18h17M8 17v-6M13 17V7M18 17v-9' },
    { id: 'insights', label: 'Insights', icon: 'M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.3 1 2.1h5c0-.8.4-1.6 1-2.1A6 6 0 0 0 12 3z' },
    { id: 'settings', label: 'Settings', icon: 'M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1M15 4v4M9 10v4M17 16v4' }
  ];
  const ICONS = {
    edit: 'M4 20h4L19 9l-4-4L4 16zM14 6l4 4',
    trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
    close: 'M6 6l12 12M18 6L6 18'
  };

  /* ---------- 2. Helpers ---------- */

  const $ = (selector, root = document) => root.querySelector(selector);
  const SVG_NS = 'http://www.w3.org/2000/svg';

  function setProps(node, props) {
    for (const [key, value] of Object.entries(props || {})) {
      if (value === null || value === undefined || value === false) continue;
      if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
      else if (key === 'class') node.setAttribute('class', value);
      else if (key === 'value') node.value = value;
      else if (key === 'checked') node.checked = true;
      else node.setAttribute(key, value === true ? '' : value);
    }
  }

  function append(node, children) {
    for (const child of children.flat(Infinity)) {
      if (child === null || child === undefined || child === false) continue;
      node.append(child instanceof Node ? child : String(child));
    }
    return node;
  }

  // All user text goes through text nodes, never HTML strings.
  function h(tag, props, ...children) {
    const node = document.createElement(tag);
    const { value, ...rest } = props || {};
    setProps(node, rest);
    append(node, children);
    if (value !== undefined) node.value = value; // after children, so <select> keeps it
    return node;
  }

  function s(tag, props, ...children) {
    const node = document.createElementNS(SVG_NS, tag);
    setProps(node, props);
    return append(node, children);
  }

  const icon = path => s('svg', { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.8', 'stroke-linecap': 'square', 'aria-hidden': 'true' }, s('path', { d: path }));
  const button = (label, onclick, cls = '', extra = {}) => h('button', { type: 'button', class: `btn ${cls}`.trim(), onclick, ...extra }, label);
  const linkButton = (label, onclick) => h('button', { type: 'button', class: 'link-btn', onclick }, label);
  const option = (value, label) => h('option', { value }, label);
  const options = map => Object.entries(map).map(([value, label]) => option(value, label));
  const uid = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  const sum = list => list.reduce((total, n) => total + n, 0);
  const plural = (n, word) => `${n.toLocaleString('en-US')} ${word}${n === 1 ? '' : 's'}`;

  function field(label, control, extra) {
    const id = control.id || (control.id = `f-${uid()}`);
    return h('div', { class: 'field' }, h('label', { for: id }, label), control, extra);
  }

  /* ---------- 3. Money and dates ---------- */

  const currency = () => CURRENCIES[state.settings.currency];

  function money(minor) {
    const { symbol, locale } = currency();
    const whole = minor % 100 === 0;
    const text = new Intl.NumberFormat(locale, { minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: 2 }).format(Math.abs(minor) / 100);
    return `${minor < 0 ? '−' : ''}${symbol}${text}`;
  }

  // Short axis labels. Taka and rupee readers think in lakh and crore.
  function compact(minor) {
    const n = Math.abs(minor) / 100;
    const units = currency().locale === 'en-IN'
      ? [[1e7, 'Cr'], [1e5, 'L'], [1e3, 'K']]
      : [[1e9, 'B'], [1e6, 'M'], [1e3, 'K']];
    const unit = units.find(([size]) => n >= size);
    const text = unit ? `${+(n / unit[0]).toFixed(1)}${unit[1]}` : `${+n.toFixed(n < 10 ? 2 : 0)}`;
    return `${minor < 0 ? '−' : ''}${text}`;
  }

  const toLatinDigits = text => text.replace(/[০-৯]/g, d => '০১২৩৪৫৬৭৮৯'.indexOf(d));

  // Returns minor units, or null when the text is not a valid positive amount.
  function parseAmount(input) {
    let text = toLatinDigits(String(input ?? '')).replace(/\s/g, '');
    if (text.includes(',') && !/^\d{1,3}(,\d{2,3})*,\d{3}(\.\d{0,2})?$/.test(text)) return null;
    text = text.replace(/,/g, '');
    if (!/^(\d+(\.\d{0,2})?|\.\d{1,2})$/.test(text)) return null;
    const value = Number(text);
    if (!(value > 0) || value > MAX_AMOUNT) return null;
    return Math.round(value * 100);
  }

  const pad = n => String(n).padStart(2, '0');
  const isoFromUTC = d => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
  const toUTC = iso => { const [y, m, d] = iso.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)); };
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const isDate = text => typeof text === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(text) && isoFromUTC(toUTC(text)) === text;
  const addDays = (iso, n) => { const d = toUTC(iso); d.setUTCDate(d.getUTCDate() + n); return isoFromUTC(d); };
  const daysBetween = (a, b) => Math.round((toUTC(b) - toUTC(a)) / 86400000);
  const monthStart = iso => `${iso.slice(0, 7)}-01`;
  const monthEnd = iso => { const d = toUTC(iso); return isoFromUTC(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0))); };

  function addMonths(iso, n) {
    const d = toUTC(iso);
    const first = isoFromUTC(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, 1)));
    const day = Math.min(d.getUTCDate(), Number(monthEnd(first).slice(8)));
    return `${first.slice(0, 8)}${pad(day)}`;
  }

  function formatDate(iso, format = state.settings.dateFormat) {
    const [y, m, d] = iso.split('-');
    if (format === 'DD/MM/YYYY') return `${d}/${m}/${y}`;
    if (format === 'MM/DD/YYYY') return `${m}/${d}/${y}`;
    if (format === 'YYYY-MM-DD') return iso;
    return `${Number(d)} ${MONTHS[m - 1]} ${y}`;
  }

  const rangeText = r => r.from === r.to ? formatDate(r.from) : `${formatDate(r.from)} to ${formatDate(r.to)}`;

  /* ---------- 4. Store ---------- */

  const defaultSettings = () => ({ businessName: '', currency: 'BDT', dateFormat: 'D MMM YYYY' });
  const state = { settings: defaultSettings(), records: [], problem: null };

  // One validator for the form, CSV import and saved data.
  function validateRecord(raw, { allowFuture = false } = {}) {
    const errors = {};
    const type = String(raw.type ?? '').trim();
    const date = String(raw.date ?? '').trim();
    const description = String(raw.description ?? '').trim();
    const category = String(raw.category ?? '').trim();
    const notes = String(raw.notes ?? '').trim();
    const amount = Number.isInteger(raw.minor)
      ? (raw.minor > 0 && raw.minor <= MAX_AMOUNT * 100 ? raw.minor : null)
      : parseAmount(raw.amount);

    if (!Object.hasOwn(TYPES, type)) errors.type = 'Type must be sale, income or expense.';
    if (amount === null) errors.amount = 'Enter an amount above 0 with up to 2 decimal places.';
    if (!isDate(date)) errors.date = 'Enter a valid date.';
    else if (date < MIN_DATE) errors.date = 'Date must be in 2000 or later.';
    else if (!allowFuture && date > today()) errors.date = 'Date cannot be in the future.';
    if (!description) errors.description = 'Add a short description.';
    else if (description.length > 120) errors.description = 'Keep the description under 120 characters.';
    if (!category) errors.category = 'Choose or name a category.';
    else if (category.length > 40) errors.category = 'Keep the category under 40 characters.';
    if (notes.length > 500) errors.notes = 'Keep notes under 500 characters.';

    return { errors, ok: Object.keys(errors).length === 0, value: { type, date, description, category, notes, amount } };
  }

  function cleanSettings(raw) {
    const out = defaultSettings();
    if (typeof raw?.businessName === 'string') out.businessName = raw.businessName.trim().slice(0, 60);
    if (Object.hasOwn(CURRENCIES, raw?.currency)) out.currency = raw.currency;
    if (Object.hasOwn(DATE_FORMATS, raw?.dateFormat)) out.dateFormat = raw.dateFormat;
    return out;
  }

  function reviveRecords(list) {
    const records = [];
    const seen = new Set();
    let rejected = 0;
    for (const raw of list) {
      const check = validateRecord({ ...raw, minor: raw?.amount }, { allowFuture: true });
      if (!check.ok || !Number.isInteger(raw.amount)) { rejected += 1; continue; }
      let id = typeof raw.id === 'string' && raw.id ? raw.id : uid();
      if (seen.has(id)) id = uid();
      seen.add(id);
      records.push({ ...check.value, id, demo: raw.demo === true, createdAt: Number(raw.createdAt) || 0 });
    }
    return { records, rejected };
  }

  function load() {
    state.problem = null;
    let text = null;
    try {
      text = localStorage.getItem(STORAGE_KEY);
    } catch {
      state.problem = { message: 'This browser is blocking storage, so records will be lost when you close the page.' };
      return;
    }
    if (!text) { state.records = []; state.settings = defaultSettings(); return; }
    try {
      const data = JSON.parse(text);
      if (!Array.isArray(data.records)) throw new Error('bad shape');
      const { records, rejected } = reviveRecords(data.records);
      state.records = records;
      state.settings = cleanSettings(data.settings);
      if (rejected) keepUnreadable(text, `${plural(rejected, 'saved record')} could not be read and was left out.`);
    } catch {
      state.records = [];
      state.settings = defaultSettings();
      keepUnreadable(text, 'Your saved data could not be read.');
    }
  }

  function keepUnreadable(text, message) {
    try { localStorage.setItem(BACKUP_KEY, text); } catch { /* storage full: the download below still works */ }
    state.problem = { message: `${message} A copy of the original is available to download.`, raw: text };
  }

  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ settings: state.settings, records: state.records }));
      return true;
    } catch {
      state.problem = { message: 'Your last change could not be saved because browser storage is full or blocked. Export a backup now.' };
      return false;
    }
  }

  // Save, redraw and report the result.
  function commit(message) {
    const saved = save();
    render();
    toast(saved ? message : 'Not saved to this browser. See the warning at the top.');
  }

  const demoCount = () => state.records.filter(r => r.demo).length;

  function buildDemoRecords() {
    let seed = 7;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const pick = list => list[Math.floor(random() * list.length)];
    const end = today();
    const records = [];
    const add = (type, date, category, description, amount) => {
      if (date > end || date < MIN_DATE) return;
      records.push({ id: `demo-${records.length}`, type, date, category, description, amount: Math.round(amount / 10) * 1000, notes: '', demo: true, createdAt: records.length });
    };
    for (let back = 13; back >= 0; back -= 1) {
      const start = monthStart(addMonths(end, -back));
      const growth = 1 + (13 - back) * 0.025;
      const day = n => addDays(start, n - 1);
      for (let d = 1; d <= 28; d += 2 + Math.floor(random() * 2)) {
        const [category, description] = pick([['Products', 'Shop counter sales'], ['Products', 'Bulk product order'], ['Online orders', 'Online order batch'], ['Services', 'Installation service']]);
        add('sale', day(d), category, description, (7000 + random() * 12000) * growth);
      }
      add('expense', day(1), 'Rent', 'Shop rent', 18000);
      add('expense', day(3), 'Salaries', 'Staff salaries', 32000);
      add('expense', day(6), 'Inventory', 'Stock purchase', (22000 + random() * 12000) * growth);
      add('expense', day(17), 'Inventory', 'Restock order', (10000 + random() * 8000) * growth);
      add('expense', day(10), 'Utilities', 'Electricity and internet', 5500 + random() * 2500);
      add('expense', day(12), 'Marketing', 'Social media ads', 4000 + random() * 6000);
      add('expense', day(21), 'Transport', 'Delivery costs', 2500 + random() * 3500);
      if (back % 3 === 0) add('income', day(20), 'Commission', 'Referral commission', 3000 + random() * 4000);
    }
    return records;
  }

  function loadDemo() {
    if (state.records.length) return;
    state.records = buildDemoRecords();
    commit('Demo data loaded');
  }

  function removeDemo() {
    state.records = state.records.filter(r => !r.demo);
    commit('Demo data removed');
  }

  function confirmRemoveDemo() {
    confirmDialog({
      title: 'Remove demo data?',
      message: `This deletes the ${plural(demoCount(), 'demo record')}, including any you edited. Your own records stay.`,
      action: 'Remove demo data', onConfirm: removeDemo
    });
  }

  /* ---------- 5. Calculations (pure) ---------- */

  const inRange = (records, r) => records.filter(x => x.date >= r.from && x.date <= r.to);

  function summarize(records) {
    const totals = { sale: 0, income: 0, expense: 0 };
    let salesCount = 0;
    for (const r of records) {
      totals[r.type] += r.amount;
      if (r.type === 'sale') salesCount += 1;
    }
    const revenue = totals.sale + totals.income;
    const profit = revenue - totals.expense;
    return {
      revenue, expenses: totals.expense, profit, sales: totals.sale, salesCount,
      otherIncome: totals.income, count: records.length,
      avgSale: salesCount ? Math.round(totals.sale / salesCount) : null,
      margin: revenue ? (profit / revenue) * 100 : null
    };
  }

  function byCategory(records, types) {
    const map = new Map();
    for (const r of records) {
      if (!types.includes(r.type)) continue;
      const entry = map.get(r.category) || { name: r.category, total: 0, count: 0 };
      entry.total += r.amount;
      entry.count += 1;
      map.set(r.category, entry);
    }
    const list = [...map.values()].sort((a, b) => b.total - a.total);
    const total = sum(list.map(c => c.total));
    return list.map(c => ({ ...c, share: (c.total / total) * 100 }));
  }

  function currentRange() {
    const now = today();
    const { key, from, to } = ui.period;
    if (key === 'lastMonth') { const start = addMonths(monthStart(now), -1); return { from: start, to: monthEnd(start) }; }
    if (key === 'd30') return { from: addDays(now, -29), to: now };
    if (key === 'd90') return { from: addDays(now, -89), to: now };
    if (key === 'year') return { from: `${now.slice(0, 4)}-01-01`, to: now };
    if (key === 'm12') return { from: addMonths(monthStart(now), -11), to: now };
    if (key === 'all') return { from: state.records.reduce((min, r) => (r.date < min ? r.date : min), now), to: now };
    if (key === 'custom') return { from, to };
    return { from: monthStart(now), to: now };
  }

  // Shift a range by whole months; a range ending at a month end stays at a month end.
  function shiftMonths(range, n) {
    const from = addMonths(range.from, n);
    const to = range.to === monthEnd(range.to) ? monthEnd(addMonths(range.to, n)) : addMonths(range.to, n);
    return { from, to };
  }

  function previousRange(range) {
    const { key } = ui.period;
    if (key === 'all') return null;
    if (key === 'month' || key === 'lastMonth') return shiftMonths(range, -1);
    if (key === 'year' || key === 'm12') return shiftMonths(range, -12);
    const to = addDays(range.from, -1);
    return { from: addDays(to, -daysBetween(range.from, range.to)), to };
  }

  const autoGrain = r => {
    const days = daysBetween(r.from, r.to) + 1;
    return days <= 14 ? 'day' : days <= 120 ? 'week' : days <= 1500 ? 'month' : 'year';
  };

  // Split a range into time buckets, each with its own totals.
  function buckets(records, range, grain) {
    const list = [];
    let from = range.from;
    while (from <= range.to && list.length < 800) {
      let next;
      if (grain === 'day') next = addDays(from, 1);
      else if (grain === 'week') next = addDays(from, 7);
      else if (grain === 'month') next = addMonths(monthStart(from), 1);
      else next = `${Number(from.slice(0, 4)) + 1}-01-01`;
      const end = addDays(next, -1) > range.to ? range.to : addDays(next, -1);
      const [y, m, d] = from.split('-');
      const short = grain === 'month' ? `${MONTHS[m - 1]} ${y.slice(2)}` : grain === 'year' ? y : `${Number(d)} ${MONTHS[m - 1]}`;
      const long = grain === 'day' ? formatDate(from) : grain === 'week' ? rangeText({ from, to: end }) : grain === 'month' ? `${MONTHS[m - 1]} ${y}` : y;
      list.push({ from, to: end, short, long, rows: [] });
      from = next;
    }
    for (const r of inRange(records, range)) {
      let low = 0;
      let high = list.length - 1;
      while (low < high) {
        const mid = (low + high + 1) >> 1;
        if (list[mid].from <= r.date) low = mid; else high = mid - 1;
      }
      list[low]?.rows.push(r);
    }
    return list.map(b => ({ ...b, ...summarize(b.rows) }));
  }

  function change(current, previous) {
    if (current === null || previous === null || previous === 0) return null;
    return ((current - previous) / Math.abs(previous)) * 100;
  }

  const percent = n => `${n <= -0.05 ? '−' : ''}${Math.abs(n) >= 1000 ? Math.round(Math.abs(n)).toLocaleString('en-US') : +Math.abs(n).toFixed(1)}%`;

  /* ---------- 6. Charts (SVG, no library) ---------- */

  let observers = [];

  // Redraw whenever the container width changes.
  function responsive(node, draw) {
    let last = 0;
    const observer = new ResizeObserver(([entry]) => {
      const width = Math.floor(entry.contentRect.width);
      if (width > 0 && width !== last) { last = width; node.replaceChildren(...draw(width)); }
    });
    observer.observe(node);
    observers.push(observer);
    return node;
  }

  function niceScale(min, max) {
    if (min === 0 && max === 0) max = 10000;
    const raw = (max - min) / 4;
    const power = 10 ** Math.floor(Math.log10(raw));
    const step = [1, 2, 2.5, 5, 10].find(m => m * power >= raw) * power;
    const low = Math.floor(min / step) * step;
    const high = Math.ceil(max / step) * step;
    const ticks = [];
    for (let v = low; v <= high + step / 2; v += step) ticks.push(Math.round(v));
    return { low, high, ticks };
  }

  const swatch = series => h('i', { class: `swatch ${series.dashed ? 'dashed' : series.kind === 'line' ? 'line' : ''}`, style: series.dashed ? null : `background:${series.color}` });
  const legend = series => h('div', { class: 'legend' }, series.map(x => h('span', null, swatch(x), x.name)));

  // series: { name, values[], color, kind: 'bar' | 'line', dashed, negativeColor }
  function chart({ labels, titles, series, label, height = 250, format = money }) {
    const host = h('div', { class: 'chart' });
    return responsive(host, width => {
      const pad = { top: 10, right: 6, bottom: 26, left: 46 };
      const w = width - pad.left - pad.right;
      const hgt = height - pad.top - pad.bottom;
      const values = series.flatMap(x => x.values.filter(v => v !== null));
      const { low, high, ticks } = niceScale(Math.min(0, ...values), Math.max(0, ...values));
      const y = v => pad.top + hgt - ((v - low) / (high - low)) * hgt;
      const slot = w / labels.length;
      const x = i => pad.left + slot * (i + 0.5);

      const svg = s('svg', { viewBox: `0 0 ${width} ${height}`, height, role: 'img', 'aria-label': `${label}. Use the left and right arrow keys to read values.`, tabindex: '0' });
      for (const tick of ticks) {
        svg.append(s('line', { class: tick === 0 ? 'zero' : 'gridline', x1: pad.left, x2: width - pad.right, y1: y(tick), y2: y(tick) }));
        svg.append(s('text', { x: pad.left - 8, y: y(tick) + 4, 'text-anchor': 'end' }, compact(tick)));
      }
      const every = Math.ceil(labels.length / Math.max(1, Math.floor(w / 58)));
      labels.forEach((text, i) => {
        if (i % every === 0) svg.append(s('text', { x: x(i), y: height - 6, 'text-anchor': 'middle' }, text));
      });
      const cursor = s('rect', { class: 'cursor', y: pad.top, width: slot, height: hgt, x: -9999 });
      svg.append(cursor);

      const bars = series.filter(z => z.kind === 'bar');
      const barWidth = Math.max(1, Math.min(22, (slot * 0.72) / (bars.length || 1) - 2));
      bars.forEach((set, n) => {
        set.values.forEach((v, i) => {
          if (!v) return;
          const left = x(i) - (bars.length * (barWidth + 2)) / 2 + n * (barWidth + 2) + 1;
          const size = Math.max(1, Math.abs(y(v) - y(0)));
          svg.append(s('rect', { x: left, y: v > 0 ? y(0) - size : y(0), width: barWidth, height: size, fill: v < 0 && set.negativeColor ? set.negativeColor : set.color }));
        });
      });

      for (const set of series.filter(z => z.kind === 'line')) {
        const points = set.values.map((v, i) => (v === null ? null : [x(i), y(v)])).filter(Boolean);
        if (!points.length) continue;
        svg.append(s('polyline', { points: points.map(p => p.join(',')).join(' '), fill: 'none', stroke: set.color, 'stroke-width': 2, 'stroke-dasharray': set.dashed ? '5 4' : null, 'stroke-linejoin': 'round' }));
        if (points.length <= 31) points.forEach(([px, py]) => svg.append(s('circle', { cx: px, cy: py, r: points.length === 1 ? 4 : 2.5, fill: set.color })));
      }

      const tip = h('div', { class: 'tooltip', hidden: true });
      let active = -1;
      const show = i => {
        active = i;
        cursor.setAttribute('x', pad.left + slot * i);
        tip.replaceChildren(h('strong', null, titles?.[i] ?? labels[i]), ...series.map(set =>
          h('div', null, h('span', { class: 'key' }, swatch(set), set.name), h('span', null, set.values[i] === null ? 'No data' : format(set.values[i])))));
        tip.hidden = false;
        const half = tip.offsetWidth;
        const left = x(i) + 12 + half > width ? x(i) - half - 12 : x(i) + 12;
        tip.style.left = `${Math.max(0, left)}px`;
      };
      const hide = () => { tip.hidden = true; cursor.setAttribute('x', -9999); };
      const at = event => {
        const rect = svg.getBoundingClientRect();
        const i = Math.floor(((event.clientX - rect.left) * (width / rect.width) - pad.left) / slot);
        if (i >= 0 && i < labels.length) show(i); else hide();
      };
      svg.addEventListener('pointermove', at);
      svg.addEventListener('pointerdown', at);
      svg.addEventListener('pointerleave', event => { if (event.pointerType === 'mouse') hide(); });
      svg.addEventListener('blur', hide);
      svg.addEventListener('keydown', event => {
        const move = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
        if (move) { event.preventDefault(); show(Math.min(labels.length - 1, Math.max(0, active + move))); }
        if (event.key === 'Escape') hide();
      });
      return [svg, tip];
    });
  }

  function pulseLine(values) {
    const width = 300;
    const height = 34;
    const max = Math.max(0, ...values);
    const min = Math.min(0, ...values);
    const span = max - min || 1;
    const y = v => 3 + ((max - v) / span) * (height - 6);
    const points = (values.length > 1 ? values : [0, values[0] || 0])
      .map((v, i, list) => `${(i / (list.length - 1)) * width},${y(v)}`).join(' ');
    return s('svg', { class: 'pulse-line', viewBox: `0 0 ${width} ${height}`, preserveAspectRatio: 'none', role: 'img', 'aria-label': 'Net profit across the selected period' },
      s('line', { x1: 0, x2: width, y1: y(0), y2: y(0) }), s('polyline', { points }));
  }

  function rankedBars(items, red) {
    if (!items.length) return miniEmpty('Nothing recorded', 'There are no records of this kind in the selected period.');
    const top = items[0].total;
    return h('ul', { class: 'bars' }, items.map(item => h('li', null,
      h('div', { class: 'bar-top' }, h('span', null, item.name), h('span', null, `${money(item.total)}  (${percent(item.share)})`)),
      h('div', { class: 'bar-track' }, h('div', { class: `bar-fill${red ? ' red' : ''}`, style: `width:${(item.total / top) * 100}%` })))));
  }

  /* ---------- 7. Shared UI ---------- */

  const ui = {
    period: { key: 'month', from: monthStart(today()), to: today() },
    compare: 'previous', compareFrom: addMonths(monthStart(today()), -1), compareTo: addDays(monthStart(today()), -1),
    grain: 'auto', metric: 'revenue', report: 'revenue',
    filters: { query: '', type: '', category: '', from: '', to: '' },
    sort: { key: 'date', dir: -1 }, page: 1, showFilters: false
  };

  function toast(message) {
    const node = h('div', { class: 'toast' }, message);
    $('#toasts').append(node);
    while ($('#toasts').children.length > 3) $('#toasts').firstChild.remove();
    setTimeout(() => node.remove(), 3500);
  }

  function pageHead(title, subtitle, ...actions) {
    return h('div', { class: 'page-head' },
      h('div', null, h('h1', null, title), h('p', null, subtitle)),
      h('div', { class: 'head-actions' }, actions));
  }

  const addButton = () => button('Add record', () => openRecordForm(), 'btn-primary', { 'data-add': true });

  function periodPicker() {
    const select = h('select', { id: 'period', value: ui.period.key, onchange: event => {
      const key = event.target.value;
      if (key === 'custom') { const r = currentRange(); ui.period = { key, from: r.from, to: r.to }; }
      else ui.period.key = key;
      render('period');
    } }, options(PERIODS));
    const controls = [field('Period', select)];
    if (ui.period.key === 'custom') {
      for (const [edge, label] of [['from', 'From'], ['to', 'To']]) {
        controls.push(field(label, h('input', { type: 'date', id: `period-${edge}`, value: ui.period[edge], min: MIN_DATE, max: today(), onchange: event => {
          const value = event.target.value;
          if (!isDate(value) || value < MIN_DATE) return;
          ui.period[edge] = value;
          if (ui.period.from > ui.period.to) ui.period[edge === 'from' ? 'to' : 'from'] = value;
          render(`period-${edge}`);
        } })));
      }
    }
    return controls;
  }

  function segmented(label, map, value, onpick) {
    return h('div', { class: 'segmented', role: 'group', 'aria-label': label }, Object.entries(map).map(([key, text]) =>
      h('button', { type: 'button', id: `seg-${label.replace(/\W/g, '')}-${key}`, 'aria-pressed': String(key === value), onclick: event => onpick(key, event.target.id) }, text)));
  }

  function panel(title, sub, body, aside) {
    return h('section', { class: 'panel' },
      h('div', { class: 'panel-head' }, h('div', null, h('h2', null, title), sub && h('p', { class: 'panel-sub' }, sub)), aside),
      body);
  }

  const facts = rows => h('dl', { class: 'facts' }, rows.map(([term, value]) => h('div', null, h('dt', null, term), h('dd', null, value))));
  const miniEmpty = (title, text) => h('div', { class: 'empty' }, h('h2', null, title), h('p', null, text));

  function emptyState(title, text, ...actions) {
    return h('div', { class: 'empty' }, h('h2', null, title), h('p', null, text), h('div', { class: 'head-actions' }, actions));
  }

  const firstRunState = () => emptyState('Add your first record',
    'Pulse builds every figure and chart from what you record. You can also explore with demo data and remove it later.',
    addButton(), button('Load demo data', loadDemo, 'btn-quiet'));

  const emptyPeriodState = () => emptyState('No records in this period',
    `Nothing is dated ${rangeText(currentRange())}. Choose another period or add a record.`,
    addButton(), button('Show all time', () => { ui.period.key = 'all'; render(); }, 'btn-quiet'));

  // Change indicator. `inverse` marks measures where a rise is bad (expenses).
  function delta(current, previous, hasPrevious, inverse = false, suffix = 'vs previous period') {
    if (!hasPrevious) return h('p', { class: 'delta' }, ui.period.key === 'all' ? 'All records' : 'No records in previous period');
    const pct = change(current, previous);
    if (pct === null) return h('p', { class: 'delta' }, previous === 0 && current ? `Previous period had none` : 'No comparison available');
    if (Math.abs(pct) < 0.05) return h('p', { class: 'delta' }, `No change ${suffix}`);
    const good = (pct > 0) !== inverse;
    return h('p', { class: `delta ${good ? 'good' : 'bad'}` },
      h('b', null, `${pct > 0 ? '▲' : '▼'} ${percent(Math.abs(pct))}`), ` ${suffix}`,
      h('span', { class: 'sr-only' }, good ? ', an improvement' : ', a decline'));
  }

  function periodData() {
    const range = currentRange();
    const prevRange = previousRange(range);
    const rows = inRange(state.records, range);
    const prevRows = prevRange ? inRange(state.records, prevRange) : [];
    return { range, prevRange, rows, prevRows, now: summarize(rows), before: summarize(prevRows), hasPrevious: prevRows.length > 0 };
  }

  function typeTag(record) {
    return [h('span', { class: `tag tag-${record.type}` }, TYPES[record.type]), record.demo && h('span', { class: 'tag tag-demo' }, 'Demo')];
  }

  const signed = record => (record.type === 'expense' ? `−${money(record.amount)}` : `+${money(record.amount)}`);

  /* ---------- 8. Forms and dialogs ---------- */

  const modal = $('#modal');

  function openModal(title, ...body) {
    modal.replaceChildren(
      h('div', { class: 'modal-head' }, h('h2', { id: 'modal-title' }, title),
        h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Close', onclick: closeModal }, icon(ICONS.close))),
      h('div', { class: 'modal-body' }, body));
    if (!modal.open) modal.showModal();
  }

  function closeModal() { if (modal.open) modal.close(); }

  function confirmDialog({ title, message, action, onConfirm, cancel = 'Cancel', extra }) {
    openModal(title, h('p', null, message),
      h('div', { class: 'modal-foot' }, extra, button(cancel, closeModal, 'btn-quiet'),
        button(action, () => { closeModal(); onConfirm(); }, 'btn-primary', { 'data-confirm': true })));
  }

  function openRecordForm(record) {
    const draft = { type: record?.type || 'sale' };
    const form = h('form', { novalidate: true, class: 'modal-body', style: 'padding:0' });
    const amount = h('input', { id: 'r-amount', name: 'amount', inputmode: 'decimal', autocomplete: 'off', value: record ? String(record.amount / 100) : '', placeholder: '0.00' });
    const date = h('input', { id: 'r-date', name: 'date', type: 'date', min: MIN_DATE, max: today(), value: record?.date || today() });
    const description = h('input', { id: 'r-description', name: 'description', maxlength: 120, value: record?.description || '', placeholder: 'What was this for?' });
    const category = h('select', { id: 'r-category', name: 'category' });
    const newCategory = h('input', { id: 'r-new-category', maxlength: 40, placeholder: 'Category name', 'aria-label': 'New category name', hidden: true });
    const notes = h('textarea', { id: 'r-notes', name: 'notes', rows: 2, maxlength: 500 }, record?.notes || '');
    const NEW = '__new__';

    const fillCategories = selected => {
      const used = state.records.filter(r => r.type === draft.type).map(r => r.category);
      const names = [...new Set([...CATEGORIES[draft.type], ...used])];
      category.replaceChildren(...names.map(n => option(n, n)), option(NEW, 'New category…'));
      category.value = names.includes(selected) ? selected : names[0];
      newCategory.hidden = true;
    };
    category.addEventListener('change', () => {
      newCategory.hidden = category.value !== NEW;
      if (!newCategory.hidden) newCategory.focus();
    });

    const typeChoice = h('div', { class: 'segmented type-choice', role: 'group', 'aria-label': 'Record type' });
    const fillTypes = () => typeChoice.replaceChildren(...Object.entries(TYPES).map(([key, label]) =>
      h('button', { type: 'button', 'data-type': key, 'aria-pressed': String(key === draft.type), onclick: () => { draft.type = key; fillTypes(); fillCategories(); } }, label)));
    fillTypes();
    fillCategories(record?.category);

    const controls = { amount, date, description, category, notes };
    const slots = {};
    const wrap = (key, label, control, extra) => {
      slots[key] = h('p', { class: 'error', id: `err-${key}`, hidden: true });
      control.setAttribute('aria-describedby', `err-${key}`);
      return field(label, control, [extra, slots[key]]);
    };

    append(form, [
      h('div', { class: 'field' }, h('span', { class: 'label' }, 'Type'), typeChoice,
        h('p', { class: 'hint' }, 'Use Sale for goods or services you sold, Other income for everything else you received.')),
      h('div', { class: 'form-row' }, wrap('amount', `Amount (${currency().symbol.trim()})`, amount), wrap('date', 'Date', date)),
      wrap('description', 'Description', description),
      wrap('category', 'Category', category, newCategory),
      wrap('notes', 'Notes (optional)', notes),
      h('div', { class: 'modal-foot' }, button('Cancel', closeModal, 'btn-quiet'),
        h('button', { type: 'submit', class: 'btn btn-primary' }, record ? 'Save changes' : 'Add record'))
    ]);

    form.addEventListener('submit', event => {
      event.preventDefault();
      const check = validateRecord({
        type: draft.type, amount: amount.value, date: date.value, description: description.value,
        category: category.value === NEW ? newCategory.value : category.value, notes: notes.value
      });
      for (const [key, control] of Object.entries(controls)) {
        const message = check.errors[key];
        slots[key].textContent = message || '';
        slots[key].hidden = !message;
        control.setAttribute('aria-invalid', String(Boolean(message)));
      }
      if (!check.ok) {
        const first = Object.keys(controls).find(key => check.errors[key]);
        (first === 'category' && !newCategory.hidden ? newCategory : controls[first])?.focus();
        return;
      }
      closeModal();
      if (record) {
        Object.assign(state.records.find(r => r.id === record.id) || {}, check.value);
        commit('Changes saved');
        return;
      }
      const firstReal = !state.records.some(r => !r.demo);
      state.records.push({ ...check.value, id: uid(), demo: false, createdAt: Date.now() });
      commit(`${TYPES[check.value.type]} of ${money(check.value.amount)} added`);
      if (firstReal && demoCount()) {
        confirmDialog({
          title: 'Remove demo data?',
          message: 'You added your first real record. Remove the demo data so your totals show only your own business.',
          action: 'Remove demo data', cancel: 'Keep for now', onConfirm: removeDemo
        });
      }
    });

    openModal(record ? 'Edit record' : 'Add record', form);
    amount.focus();
  }

  function deleteRecord(record) {
    confirmDialog({
      title: 'Delete this record?',
      message: `"${record.description}" (${signed(record)}, ${formatDate(record.date)}) will be permanently removed.`,
      action: 'Delete record',
      onConfirm: () => { state.records = state.records.filter(r => r.id !== record.id); commit('Record deleted'); }
    });
  }

  /* ---------- 9. Import and export ---------- */

  const CSV_HEAD = ['date', 'type', 'category', 'description', 'amount', 'notes', 'demo'];

  function download(name, text, mime) {
    const url = URL.createObjectURL(new Blob([text], { type: mime }));
    const link = h('a', { href: url, download: name });
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  // Quote every cell, and stop spreadsheets from running text as a formula.
  function csvCell(value) {
    let text = String(value);
    if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
    return `"${text.replace(/"/g, '""')}"`;
  }

  function exportCSV(records, name = 'pulse-records') {
    if (!records.length) { toast('There are no records to export'); return; }
    const rows = [...records].sort((a, b) => a.date.localeCompare(b.date)).map(r =>
      [r.date, r.type, r.category, r.description, (r.amount / 100).toFixed(2), r.notes, r.demo ? 'yes' : 'no'].map(csvCell).join(','));
    download(`${name}-${today()}.csv`, `\uFEFF${CSV_HEAD.join(',')}\r\n${rows.join('\r\n')}\r\n`, 'text/csv;charset=utf-8');
    toast(`${plural(records.length, 'record')} exported`);
  }

  function exportBackup() {
    download(`pulse-backup-${today()}.json`, JSON.stringify({ app: 'open-square-pulse', version: 1, settings: state.settings, records: state.records }, null, 2), 'application/json');
    toast('Backup downloaded');
  }

  function parseCSV(text) {
    const rows = [];
    let row = [];
    let cell = '';
    let quoted = false;
    for (let i = 0; i < text.length; i += 1) {
      const c = text[i];
      if (quoted) {
        if (c === '"' && text[i + 1] === '"') { cell += '"'; i += 1; }
        else if (c === '"') quoted = false;
        else cell += c;
      } else if (c === '"' && cell === '') quoted = true;
      else if (c === ',') { row.push(cell); cell = ''; }
      else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
      else if (c !== '\r') cell += c;
    }
    if (quoted) throw new Error('A quoted value is never closed. Check the file for a stray " character.');
    if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
    return rows;
  }

  // Accept ISO dates, plus slash dates that spreadsheets often write back.
  function normalizeDate(text) {
    const match = /^(\d{1,2})[/](\d{1,2})[/](\d{4})$/.exec(text.trim());
    if (!match) return text.trim();
    const [, a, b, year] = match;
    const [month, day] = state.settings.dateFormat === 'MM/DD/YYYY' ? [a, b] : [b, a];
    return `${year}-${pad(month)}-${pad(day)}`;
  }

  function readCSV(text) {
    const rows = parseCSV(text.replace(/^\uFEFF/, ''));
    if (!rows.length) throw new Error('The file is empty.');
    const head = rows[0].map(c => c.trim().toLowerCase());
    const missing = ['date', 'type', 'category', 'description', 'amount'].filter(c => !head.includes(c));
    if (missing.length) throw new Error(`Missing column: ${missing.join(', ')}. The first line must name the columns.`);
    if (rows.length - 1 > MAX_IMPORT_ROWS) throw new Error(`Import up to ${MAX_IMPORT_ROWS.toLocaleString('en-US')} rows at a time.`);
    const valid = [];
    const errors = [];
    rows.slice(1).forEach((cells, index) => {
      if (cells.every(c => !c.trim())) return;
      const raw = Object.fromEntries(head.map((name, i) => [name, (cells[i] ?? '').replace(/^'(?=[=+\-@\t\r])/, '')]));
      raw.type = raw.type.trim().toLowerCase().replace(/^other income$/, 'income');
      raw.date = normalizeDate(raw.date);
      const check = validateRecord(raw);
      if (check.ok) valid.push({ ...check.value, id: uid(), demo: raw.demo?.trim().toLowerCase() === 'yes', createdAt: Date.now() + index });
      else errors.push(`Line ${index + 2}: ${Object.values(check.errors).join(' ')}`);
    });
    return { valid, errors, settings: null };
  }

  function readBackup(text) {
    let data;
    try { data = JSON.parse(text); } catch { throw new Error('This is not a readable JSON file.'); }
    if (data?.app !== 'open-square-pulse' || !Array.isArray(data.records)) throw new Error('This is not a Pulse backup file.');
    const { records, rejected } = reviveRecords(data.records);
    return { valid: records, errors: rejected ? [`${plural(rejected, 'record')} failed validation and will be skipped.`] : [], settings: cleanSettings(data.settings) };
  }

  async function importFile(input, status) {
    const file = input.files[0];
    if (!file) return;
    input.value = '';
    status.textContent = 'Reading file…';
    try {
      if (file.size > MAX_FILE_BYTES) throw new Error('The file is larger than 5 MB.');
      const isJSON = /\.json$/i.test(file.name);
      if (!isJSON && !/\.csv$/i.test(file.name)) throw new Error('Choose a .csv or .json file.');
      const text = await file.text();
      reviewImport(file.name, isJSON ? readBackup(text) : readCSV(text));
      status.textContent = '';
    } catch (error) {
      status.textContent = `Import failed. ${error.message}`;
    }
  }

  const fingerprint = r => [r.date, r.type, r.amount, r.category, r.description].join('|');

  function reviewImport(name, { valid, errors, settings }) {
    const existing = new Set(state.records.map(fingerprint));
    const matches = valid.filter(r => existing.has(fingerprint(r))).length;
    const skip = h('input', { type: 'checkbox', id: 'skip-matches', checked: true });
    const apply = replace => {
      let incoming = valid;
      if (!replace && skip.checked) incoming = valid.filter(r => !existing.has(fingerprint(r)));
      if (replace) {
        state.records = incoming;
        if (settings) state.settings = settings;
      } else {
        const ids = new Set(state.records.map(r => r.id));
        state.records = state.records.concat(incoming.map(r => (ids.has(r.id) ? { ...r, id: uid() } : r)));
      }
      closeModal();
      commit(`${plural(incoming.length, 'record')} imported`);
    };
    openModal('Review import',
      h('p', null, `${name}: ${plural(valid.length, 'valid record')}, ${plural(errors.length, 'problem')}.`),
      errors.length > 0 && h('ul', { class: 'error-list' }, errors.slice(0, 50).map(e => h('li', null, e)), errors.length > 50 && h('li', null, `…and ${errors.length - 50} more`)),
      matches > 0 && h('label', { class: 'check' }, skip, `Skip ${plural(matches, 'record')} that match existing ones`),
      valid.length
        ? h('p', { class: 'hint' }, 'Add keeps your current records. Replace deletes them and keeps only the file.')
        : h('p', null, 'Nothing can be imported. Fix the problems above and try again.'),
      h('div', { class: 'modal-foot' },
        button('Cancel', closeModal, 'btn-quiet'),
        valid.length > 0 && state.records.length > 0 && button('Replace all', () => confirmDialog({
          title: 'Replace all records?',
          message: `Your ${plural(state.records.length, 'current record')} will be deleted and replaced by ${plural(valid.length, 'record')} from the file.`,
          action: 'Replace all', onConfirm: () => apply(true)
        })),
        valid.length > 0 && button('Add records', () => apply(false), 'btn-primary', { 'data-import': true })));
  }

  function resetData() {
    confirmDialog({
      title: 'Reset all data?',
      message: `This permanently deletes ${plural(state.records.length, 'record')} and your settings from this browser. Download a backup first if you may need them.`,
      action: 'Delete everything',
      extra: button('Download backup', exportBackup, 'btn-quiet'),
      onConfirm: () => {
        state.records = [];
        state.settings = defaultSettings();
        state.problem = null;
        try { localStorage.removeItem(BACKUP_KEY); } catch { /* storage blocked */ }
        ui.period.key = 'month';
        clearFilters();
        commit('All data deleted');
      }
    });
  }

  /* ---------- Installing the app ---------- */

  let installPrompt = null; // set when the browser says Pulse can be installed
  let justInstalled = false;

  const isInstalled = () => justInstalled || window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const isApple = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

  async function installApp() {
    if (!installPrompt) return;
    const prompt = installPrompt;
    installPrompt = null; // a browser prompt can be used only once
    updateInstall();
    try {
      await prompt.prompt();
    } catch {
      toast('Could not open the install window. Use your browser menu instead.');
    }
  }

  function installHelp() {
    if (isInstalled()) return 'Pulse is installed. Open it from your home screen or app list.';
    if (location.protocol === 'file:') return 'Installing works once Pulse is published on an https address, such as GitHub Pages.';
    if (installPrompt) return 'Add Pulse to your home screen or desktop. It opens in its own window and works offline.';
    if (isApple()) return 'In Safari, tap Share, then Add to Home Screen. The installed app may keep separate data, so download a backup first and import it there.';
    return 'Open your browser menu and choose Install app or Add to Home screen. If neither is listed, try Chrome or Edge, or check whether Pulse is already installed.';
  }

  function installContent() {
    return [h('div', null, h('h3', null, isInstalled() ? 'Installed' : 'Install app'), h('p', null, installHelp())),
      installPrompt && !isInstalled() ? button('Install app', installApp, 'btn-primary', { id: 'install-now' }) : false].filter(Boolean);
  }

  // Updates the buttons without redrawing the page, so half-filled forms are kept.
  function updateInstall() {
    document.querySelectorAll('[data-install]').forEach(b => { b.hidden = !installPrompt || isInstalled(); });
    $('#install-row')?.replaceChildren(...installContent());
  }

  function setupInstall() {
    const topButton = $('[data-install-icon]');
    topButton.append(icon('M12 4v11M7 11l5 5 5-5M5 20h14'));
    document.querySelectorAll('[data-install]').forEach(b => b.addEventListener('click', installApp));
    window.addEventListener('beforeinstallprompt', event => {
      event.preventDefault();
      installPrompt = event;
      updateInstall();
    });
    window.addEventListener('appinstalled', () => {
      installPrompt = null;
      justInstalled = true;
      updateInstall();
      toast('Pulse installed');
    });
    if ('serviceWorker' in navigator && location.protocol !== 'file:') {
      navigator.serviceWorker.register('sw.js').catch(() => { /* the app still works online */ });
    }
  }

  /* ---------- 10. Views ---------- */

  function overviewView() {
    const head = pageHead('Overview', state.settings.businessName || 'How your business is doing', periodPicker(), addButton());
    if (!state.records.length) return [head, firstRunState()];
    const data = periodData();
    if (!data.rows.length) return [head, emptyPeriodState()];
    const { range, rows, now, before, hasPrevious } = data;
    const series = buckets(state.records, range, autoGrain(range));
    const top = byCategory(rows, ['expense'])[0];
    const best = series.filter(b => b.count).sort((a, b) => b.profit - a.profit)[0];

    const term = (title, value, note, cls = '') => h('div', { class: `term ${cls}`.trim(), 'data-kpi': title },
      h('h2', null, title), h('p', { class: 'figure' }, value), note);
    const operator = (sign, cls = '') => h('div', { class: `operator ${cls}`.trim(), 'aria-hidden': 'true' }, sign);
    const ledger = h('div', { class: 'ledger' },
      term('Total revenue', money(now.revenue), delta(now.revenue, before.revenue, hasPrevious)),
      operator('−'),
      term('Total expenses', money(now.expenses), delta(now.expenses, before.expenses, hasPrevious, true)),
      operator('=', 'equals'),
      h('div', { class: 'term term-result', 'data-kpi': 'Net profit' },
        h('h2', null, now.profit < 0 ? 'Net profit (loss)' : 'Net profit'),
        h('p', { class: 'figure' }, money(now.profit)),
        delta(now.profit, before.profit, hasPrevious),
        pulseLine(buckets(state.records, range, daysBetween(range.from, range.to) < 92 ? 'day' : autoGrain(range)).map(b => b.profit))));

    const stat = (title, value, note) => h('div', { class: 'stat', 'data-kpi': title }, h('h2', null, title), h('p', { class: 'value' }, value), note);
    const stats = h('div', { class: 'stat-row' },
      stat('Total sales', money(now.sales), delta(now.sales, before.sales, hasPrevious)),
      stat('Transactions', now.count.toLocaleString('en-US'), delta(now.count, before.count, hasPrevious)),
      stat('Average transaction value', now.avgSale === null ? '—' : money(now.avgSale),
        now.avgSale === null ? h('p', { class: 'delta' }, 'No sales in this period') : h('p', { class: 'delta' }, `Across ${plural(now.salesCount, 'sale')}`)));

    const cashSeries = [
      { name: 'Revenue', kind: 'bar', color: COLORS.revenue, values: series.map(b => b.revenue) },
      { name: 'Expenses', kind: 'bar', color: COLORS.expense, values: series.map(b => b.expenses) }
    ];
    const recent = [...state.records].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt).slice(0, 6);
    const axis = { labels: series.map(b => b.short), titles: series.map(b => b.long) };

    return [head, ledger, stats,
      h('div', { class: 'grid grid-2-1' },
        panel('Revenue and expenses', rangeText(range), chart({ ...axis, series: cashSeries, label: 'Revenue and expenses over time' }), legend(cashSeries)),
        panel('Performance summary', null, facts([
          ['Profit margin', now.margin === null ? 'No revenue' : percent(now.margin)],
          ['Other income', money(now.otherIncome)],
          ['Largest expense', top ? `${top.name}, ${percent(top.share)}` : 'None recorded'],
          [`Best ${autoGrain(range)}`, best ? `${autoGrain(range) === 'week' ? `From ${best.short}` : best.long}: ${money(best.profit)}` : 'None'],
          ['Previous period', hasPrevious ? `${money(Math.abs(before.profit))} ${before.profit < 0 ? 'loss' : 'profit'}` : 'No records']
        ]), h('a', { class: 'link-btn', href: '#insights' }, 'See insights'))),
      h('div', { class: 'grid grid-1-1' },
        panel('Profit trend', 'Red bars show a loss', chart({ ...axis, label: 'Net profit over time', series: [{ name: 'Net profit', kind: 'bar', color: COLORS.revenue, negativeColor: COLORS.expense, values: series.map(b => b.profit) }] })),
        panel('Recent transactions', 'Latest across all dates', h('ul', { class: 'recent' }, recent.map(r => h('li', null,
          h('div', { class: 'desc' }, h('strong', null, r.description), h('small', null, `${formatDate(r.date)}, ${r.category}${r.demo ? ', demo' : ''}`)),
          h('span', { class: `amount${r.type === 'expense' ? ' neg' : ''}` }, signed(r))))), h('a', { class: 'link-btn', href: '#transactions' }, 'View all')))
    ];
  }

  function clearFilters() {
    ui.filters = { query: '', type: '', category: '', from: '', to: '' };
    ui.page = 1;
  }

  function filteredRecords() {
    const { query, type, category, from, to } = ui.filters;
    const needle = query.trim().toLowerCase();
    const { key, dir } = ui.sort;
    return state.records.filter(r =>
      (!type || r.type === type) && (!category || r.category === category) &&
      (!from || r.date >= from) && (!to || r.date <= to) &&
      (!needle || `${r.description} ${r.category} ${r.notes} ${TYPES[r.type]} ${r.amount / 100}`.toLowerCase().includes(needle))
    ).sort((a, b) => {
      const order = key === 'amount' ? a.amount - b.amount : String(a[key]).localeCompare(String(b[key]));
      return order * dir || b.date.localeCompare(a.date) || b.createdAt - a.createdAt;
    });
  }

  const rowActions = r => h('div', { class: 'row-actions' },
    h('button', { type: 'button', class: 'icon-btn', 'aria-label': `Edit ${r.description}`, 'data-edit': r.id, onclick: () => openRecordForm(r) }, icon(ICONS.edit)),
    h('button', { type: 'button', class: 'icon-btn danger', 'aria-label': `Delete ${r.description}`, 'data-delete': r.id, onclick: () => deleteRecord(r) }, icon(ICONS.trash)));

  function transactionResults(container) {
    const list = filteredRecords();
    const pages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
    ui.page = Math.min(ui.page, pages);
    const shown = list.slice((ui.page - 1) * PAGE_SIZE, ui.page * PAGE_SIZE);
    const totals = summarize(list);
    const redraw = () => transactionResults(container);

    if (!list.length) {
      container.replaceChildren(emptyState('No matching records', 'Try a different search or remove some filters.',
        button('Clear filters', () => { clearFilters(); render(); }, 'btn-quiet')));
      return;
    }

    const header = (key, label, cls) => h('th', { class: cls, scope: 'col', 'aria-sort': ui.sort.key === key ? (ui.sort.dir > 0 ? 'ascending' : 'descending') : null },
      h('button', { type: 'button', class: 'sort-btn', 'data-sort': key, onclick: () => {
        ui.sort = { key, dir: ui.sort.key === key ? -ui.sort.dir : (key === 'date' || key === 'amount' ? -1 : 1) };
        redraw();
        $(`[data-sort="${key}"]`, container)?.focus();
      } }, `${label}${ui.sort.key === key ? (ui.sort.dir > 0 ? ' ↑' : ' ↓') : ''}`));

    const table = h('div', { class: 'panel table-desktop scroll-x' }, h('table', null,
      h('thead', null, h('tr', null, header('date', 'Date'), header('description', 'Description'), header('category', 'Category'), header('type', 'Type'), header('amount', 'Amount', 'right'),
        h('th', null, h('span', { class: 'sr-only' }, 'Actions')))),
      h('tbody', null, shown.map(r => h('tr', null,
        h('td', { style: 'white-space:nowrap' }, formatDate(r.date)),
        h('td', { class: 'desc' }, h('strong', null, r.description), r.notes && h('small', null, r.notes)),
        h('td', null, r.category),
        h('td', null, typeTag(r)),
        h('td', { class: `right amount${r.type === 'expense' ? ' neg' : ''}` }, signed(r)),
        h('td', null, rowActions(r)))))));

    const cards = h('ul', { class: 'cards' }, shown.map(r => h('li', null,
      h('div', { class: 'card-top' },
        h('div', { class: 'desc' }, h('strong', null, r.description), r.notes && h('small', null, r.notes)),
        h('span', { class: `amount${r.type === 'expense' ? ' neg' : ''}` }, signed(r))),
      h('div', { class: 'card-bottom' },
        h('div', null, typeTag(r), h('p', null, `${formatDate(r.date)}, ${r.category}`)),
        rowActions(r)))));

    const go = step => { ui.page += step; redraw(); $('#view').focus(); window.scrollTo(0, 0); };

    container.replaceChildren(
      h('div', { class: 'result-bar' },
        h('p', { 'data-results': true }, `${plural(list.length, 'record')}. Revenue ${money(totals.revenue)}, expenses ${money(totals.expenses)}, net ${money(totals.profit)}.`),
        linkButton('Export these as CSV', () => exportCSV(list))),
      table, cards,
      pages > 1 ? h('div', { class: 'pager' },
        button('Previous', () => go(-1), 'btn-quiet btn-sm', { disabled: ui.page === 1 }),
        h('span', null, `Page ${ui.page} of ${pages}`),
        button('Next', () => go(1), 'btn-quiet btn-sm', { disabled: ui.page === pages })) : '');
  }

  function transactionsView() {
    const head = pageHead('Transactions', 'Every sale, income and expense you have recorded', addButton());
    if (!state.records.length) return [head, firstRunState()];
    const results = h('div');
    const f = ui.filters;
    const categories = [...new Set(state.records.map(r => r.category))].sort((a, b) => a.localeCompare(b));
    if (f.category && !categories.includes(f.category)) f.category = '';
    const update = key => event => { f[key] = event.target.value; ui.page = 1; transactionResults(results); };

    const sortSelect = h('select', { value: `${ui.sort.key}:${ui.sort.dir}`, onchange: event => {
      const [key, dir] = event.target.value.split(':');
      ui.sort = { key, dir: Number(dir) };
      transactionResults(results);
    } }, options({ 'date:-1': 'Newest first', 'date:1': 'Oldest first', 'amount:-1': 'Largest amount', 'amount:1': 'Smallest amount', 'description:1': 'Description A to Z', 'category:1': 'Category A to Z', 'type:1': 'Type' }));

    const filters = h('div', { class: `filters${ui.showFilters ? ' open' : ''}`, id: 'filters' },
      h('div', { class: 'field search' }, h('label', { for: 'search' }, 'Search'),
        h('input', { id: 'search', type: 'search', placeholder: 'Description, category, notes or amount', value: f.query, oninput: update('query') })),
      field('Type', h('select', { id: 'filter-type', value: f.type, onchange: update('type') }, option('', 'All types'), options(TYPES))),
      field('Category', h('select', { id: 'filter-category', value: f.category, onchange: update('category') }, option('', 'All categories'), categories.map(c => option(c, c)))),
      field('From', h('input', { id: 'filter-from', type: 'date', value: f.from, onchange: update('from') })),
      field('To', h('input', { id: 'filter-to', type: 'date', value: f.to, onchange: update('to') })),
      h('div', { class: 'field mobile-sort' }, h('label', { for: 'sort' }, 'Sort'), Object.assign(sortSelect, { id: 'sort' })));

    const clear = linkButton('Clear filters', () => { clearFilters(); render(); });
    transactionResults(results);
    const toggle = button(ui.showFilters ? 'Hide filters' : 'Filter and sort', () => {
      ui.showFilters = !ui.showFilters;
      render('filter-toggle');
    }, 'btn-quiet filter-toggle', { id: 'filter-toggle', 'aria-expanded': String(ui.showFilters), 'aria-controls': 'filters' });
    return [head, filters, h('div', { class: 'filter-actions' }, toggle, clear), results];
  }

  const METRICS = { revenue: 'Revenue', expenses: 'Expenses', profit: 'Net profit' };

  function comparisonRange(range) {
    if (ui.compare === 'custom') return { from: ui.compareFrom, to: ui.compareTo };
    if (ui.compare === 'year') return shiftMonths(range, -12);
    return previousRange(range);
  }

  function changeCell(current, previous, inverse) {
    const pct = change(current, previous);
    if (pct === null) return h('td', { class: 'right muted' }, '—');
    if (Math.abs(pct) < 0.05) return h('td', { class: 'right' }, 'No change');
    const good = (pct > 0) !== inverse;
    return h('td', { class: `right${good ? '' : ' neg'}` }, `${pct > 0 ? '▲' : '▼'} ${percent(Math.abs(pct))} ${good ? 'better' : 'worse'}`);
  }

  function performanceView() {
    const compare = h('select', { id: 'compare', value: ui.compare, onchange: event => { ui.compare = event.target.value; render('compare'); } },
      options({ previous: 'Previous period', year: 'Same dates last year', custom: 'Custom dates' }));
    const dates = ui.compare !== 'custom' ? [] : [['compareFrom', 'Compare from'], ['compareTo', 'Compare to']].map(([key, label]) =>
      field(label, h('input', { type: 'date', id: key, value: ui[key], min: MIN_DATE, max: today(), onchange: event => {
        if (!isDate(event.target.value) || event.target.value < MIN_DATE) return;
        ui[key] = event.target.value;
        if (ui.compareFrom > ui.compareTo) ui[key === 'compareFrom' ? 'compareTo' : 'compareFrom'] = ui[key];
        render(key);
      } })));
    const head = pageHead('Performance', 'Track change over time and compare periods', periodPicker(), field('Compare with', compare), dates);
    if (!state.records.length) return [head, firstRunState()];

    const range = currentRange();
    const other = comparisonRange(range);
    const rows = inRange(state.records, range);
    const otherRows = other ? inRange(state.records, other) : [];
    if (!rows.length && !otherRows.length) return [head, emptyPeriodState()];

    const now = summarize(rows);
    const then = summarize(otherRows);
    const comparable = otherRows.length > 0 && rows.length > 0;
    const grain = ui.grain === 'auto' ? autoGrain(range) : ui.grain;
    const current = buckets(state.records, range, grain);
    const past = comparable ? buckets(state.records, other, grain) : [];
    const length = Math.max(current.length, past.length);
    const at = (list, i, key) => (list[i] ? list[i][key] : null);
    const indexes = [...Array(length).keys()];
    const series = [{ name: 'Selected period', kind: 'line', color: ui.metric === 'expenses' ? COLORS.expense : COLORS.revenue, values: indexes.map(i => at(current, i, ui.metric)) }];
    if (comparable) series.push({ name: 'Comparison', kind: 'line', dashed: true, color: COLORS.previous, values: indexes.map(i => at(past, i, ui.metric)) });

    const rowsSpec = [['Revenue', 'revenue'], ['Expenses', 'expenses', true], ['Net profit', 'profit'], ['Total sales', 'sales'], ['Sales count', 'salesCount', false, true], ['Average transaction value', 'avgSale']];
    const show = (value, isCount) => (value === null ? '—' : isCount ? value.toLocaleString('en-US') : money(value));

    let improved = 0;
    let declined = 0;
    if (comparable) {
      for (const [key, inverse] of [['revenue', false], ['expenses', true], ['profit', false], ['sales', false]]) {
        const pct = change(now[key], then[key]);
        if (pct === null || Math.abs(pct) < 0.05) continue;
        if ((pct > 0) !== inverse) improved += 1; else declined += 1;
      }
    }
    const summary = !comparable
      ? 'There are not enough records in both periods to compare them yet.'
      : `Of revenue, expenses, profit and sales, ${improved} improved and ${declined} declined.`;

    const table = h('div', { class: 'scroll-x' }, h('table', { class: 'compare-table' },
      h('thead', null, h('tr', null, h('th', { scope: 'col' }, 'Measure'), h('th', { class: 'right', scope: 'col' }, 'Selected'), h('th', { class: 'right', scope: 'col' }, 'Comparison'), h('th', { class: 'right', scope: 'col' }, 'Change'))),
      h('tbody', null, rowsSpec.map(([label, key, inverse = false, isCount = false]) => h('tr', { 'data-measure': key },
        h('th', { scope: 'row' }, label),
        h('td', { class: 'right' }, show(now[key], isCount)),
        h('td', { class: 'right muted' }, otherRows.length ? show(then[key], isCount) : '—'),
        comparable ? changeCell(now[key], then[key], inverse) : h('td', { class: 'right muted' }, '—'))))));

    const months = buckets(state.records, { from: monthStart(addMonths(range.to, -11)), to: monthEnd(range.to) > today() ? today() : monthEnd(range.to) }, 'month');
    const firstUsed = months.findIndex(m => m.count);
    const usedMonths = firstUsed < 0 ? [] : months.slice(firstUsed);
    const monthly = usedMonths.length ? h('div', { class: 'scroll-x' }, h('table', { class: 'compare-table' },
      h('thead', null, h('tr', null, ['Month', 'Revenue', 'Expenses', 'Net profit', 'Profit change'].map((t, i) => h('th', { class: i ? 'right' : null, scope: 'col' }, t)))),
      h('tbody', null, usedMonths.map((m, i) => ({ m, prior: usedMonths[i - 1] })).reverse().map(({ m, prior }) => h('tr', null,
        h('th', { scope: 'row' }, m.long),
        h('td', { class: 'right' }, money(m.revenue)),
        h('td', { class: 'right' }, money(m.expenses)),
        h('td', { class: `right${m.profit < 0 ? ' neg' : ''}` }, money(m.profit)),
        m.to < monthEnd(m.from) ? h('td', { class: 'right muted' }, 'In progress') : changeCell(m.count ? m.profit : null, prior?.count ? prior.profit : null, false))))))
      : miniEmpty('No monthly history', 'Nothing is recorded in the 12 months up to the end of this period.');

    const controls = h('div', { class: 'head-actions' },
      segmented('Measure', METRICS, ui.metric, (key, id) => { ui.metric = key; render(id); }),
      segmented('Group by', { auto: 'Auto', day: 'Day', week: 'Week', month: 'Month' }, ui.grain, (key, id) => { ui.grain = key; render(id); }));
    const versus = comparable ? ` compared with ${rangeText(other)}` : '';

    return [head, h('div', { class: 'stack' },
      panel(`${METRICS[ui.metric]} over time`, `${rangeText(range)}${versus}`, [
        legend(series),
        chart({ labels: current.length >= past.length ? current.map(b => b.short) : indexes.map(i => current[i]?.short ?? `+${i + 1}`),
          titles: indexes.map(i => [current[i]?.long, past[i] && `vs ${past[i].long}`].filter(Boolean).join(' ')),
          series, label: `${METRICS[ui.metric]} over time`, height: 280 })
      ], controls),
      panel('Period comparison', summary, table),
      panel('Month by month', 'Up to 12 months ending with the selected period. The current month gets no verdict until it ends.', monthly))];
  }

  const REPORTS = { revenue: 'Revenue', expenses: 'Expenses', profit: 'Profit', sales: 'Sales', categories: 'Categories' };

  function dataTable(headers, rows) {
    return h('details', { class: 'data-table-wrap' }, h('summary', null, 'View as a table'),
      h('div', { class: 'scroll-x' }, h('table', { class: 'compare-table' },
        h('thead', null, h('tr', null, headers.map((t, i) => h('th', { class: i ? 'right' : null, scope: 'col' }, t)))),
        h('tbody', null, rows.map(row => h('tr', null, row.map((cell, i) => h(i ? 'td' : 'th', i ? { class: 'right' } : { scope: 'row' }, cell))))))));
  }

  const categoryTable = list => dataTable(['Category', 'Records', 'Amount', 'Share'], list.map(c => [c.name, c.count, money(c.total), percent(c.share)]));

  function reportBody(rows, range) {
    const now = summarize(rows);
    const series = buckets(state.records, range, autoGrain(range));
    const axis = { labels: series.map(b => b.short), titles: series.map(b => b.long), height: 280 };
    const sub = rangeText(range);
    const summary = list => h('section', { class: 'panel' }, facts(list));
    const overTime = (title, set, tableHead, tableRow) => panel(title, sub, [
      set.length > 1 && legend(set),
      chart({ ...axis, series: set, label: title }),
      dataTable(['Period', ...tableHead], series.map(b => [b.long, ...tableRow(b)]))
    ]);

    if (ui.report === 'revenue') {
      return [
        summary([['Total revenue', money(now.revenue)], ['From sales', money(now.sales)], ['Other income', money(now.otherIncome)]]),
        overTime('Revenue trend', [{ name: 'Revenue', kind: 'line', color: COLORS.revenue, values: series.map(b => b.revenue) }], ['Revenue'], b => [money(b.revenue)])
      ];
    }
    if (ui.report === 'expenses') {
      const list = byCategory(rows, ['expense']);
      return [
        summary([['Total expenses', money(now.expenses)], ['Largest category', list[0] ? list[0].name : 'None'], ['Categories used', list.length]]),
        h('div', { class: 'grid grid-1-1' },
          panel('Expense breakdown', sub, [rankedBars(list, true), list.length > 0 && categoryTable(list)]),
          overTime('Expenses over time', [{ name: 'Expenses', kind: 'bar', color: COLORS.expense, values: series.map(b => b.expenses) }], ['Expenses'], b => [money(b.expenses)]))
      ];
    }
    if (ui.report === 'profit') {
      let running = 0;
      const cumulative = series.map(b => (running += b.profit));
      return [
        summary([['Net profit', money(now.profit)], ['Profit margin', now.margin === null ? 'No revenue' : percent(now.margin)], ['Periods with a loss', series.filter(b => b.profit < 0).length]]),
        overTime('Profit analysis', [
          { name: 'Net profit', kind: 'bar', color: COLORS.revenue, negativeColor: COLORS.expense, values: series.map(b => b.profit) },
          { name: 'Running total', kind: 'line', color: COLORS.previous, values: cumulative }
        ], ['Revenue', 'Expenses', 'Net profit'], b => [money(b.revenue), money(b.expenses), money(b.profit)])
      ];
    }
    if (ui.report === 'sales') {
      if (!now.salesCount) return [miniEmpty('No sales in this period', 'Add a record with the type Sale to see sales performance.')];
      const list = byCategory(rows, ['sale']);
      return [
        summary([['Total sales', money(now.sales)], ['Sales transactions', now.salesCount], ['Average transaction value', money(now.avgSale)]]),
        h('div', { class: 'grid grid-1-1' },
          overTime('Sales performance', [{ name: 'Sales', kind: 'bar', color: COLORS.revenue, values: series.map(b => b.sales) }], ['Sales count', 'Sales'], b => [b.salesCount, money(b.sales)]),
          panel('Sales by category', sub, [rankedBars(list), categoryTable(list)]))
      ];
    }
    const income = byCategory(rows, ['sale', 'income']);
    const expense = byCategory(rows, ['expense']);
    return [h('div', { class: 'grid grid-1-1' },
      panel('Where revenue comes from', sub, [rankedBars(income), income.length > 0 && categoryTable(income)]),
      panel('Where money goes', sub, [rankedBars(expense, true), expense.length > 0 && categoryTable(expense)]))];
  }

  function printReport() {
    const closed = [...document.querySelectorAll('#view details:not([open])')];
    closed.forEach(d => { d.open = true; });
    window.print();
    closed.forEach(d => { d.open = false; });
  }

  function reportsView() {
    const head = pageHead('Reports', `${state.settings.businessName ? `${state.settings.businessName}. ` : ''}${rangeText(currentRange())}`,
      periodPicker(), state.records.length > 0 && button('Print report', printReport, 'btn-quiet'));
    if (!state.records.length) return [head, firstRunState()];
    const range = currentRange();
    const rows = inRange(state.records, range);
    const tabs = h('div', { class: 'tabs', role: 'tablist', 'aria-label': 'Report' }, Object.entries(REPORTS).map(([key, label]) =>
      h('button', { type: 'button', role: 'tab', id: `tab-${key}`, 'aria-selected': String(key === ui.report), onclick: () => { ui.report = key; render(`tab-${key}`); } }, label)));
    return [head, tabs, rows.length ? h('div', { class: 'stack', role: 'tabpanel', 'aria-labelledby': `tab-${ui.report}` }, reportBody(rows, range)) : emptyPeriodState()];
  }

  // Rule-based observations. Every statement quotes the figures it came from.
  function buildInsights({ range, prevRange, rows, prevRows, now, before }) {
    const found = [];
    const skipped = [];
    const note = (tone, title, detail) => found.push({ tone, title, detail });
    const skip = (title, reason) => skipped.push({ title, reason });
    const comparable = prevRows.length > 0;
    const fromTo = (a, b) => `${money(a)} now, ${money(b)} before.`;

    if (now.profit < 0) note('warn', 'Expenses are higher than revenue', `You made a loss of ${money(-now.profit)}: revenue ${money(now.revenue)}, expenses ${money(now.expenses)}.`);
    else if (now.revenue > 0) note('up', `You kept ${percent(now.margin)} of revenue as profit`, `${money(now.profit)} profit from ${money(now.revenue)} revenue.`);

    if (comparable) {
      for (const [key, label, rise, fall] of [
        ['revenue', 'Revenue', 'up', 'warn'],
        ['expenses', 'Expenses', 'warn', 'up'],
        ['profit', 'Profit', 'up', 'warn']
      ]) {
        const pct = change(now[key], before[key]);
        if (pct === null) { skip(`${label} change`, `The previous period's ${label.toLowerCase()} was zero, so a percentage would be meaningless.`); continue; }
        if (Math.abs(pct) < 5) note('flat', `${label} held steady`, `Changed by less than 5%. ${fromTo(now[key], before[key])}`);
        else {
          const verb = pct > 0 ? (key === 'profit' ? 'improved' : 'increased') : (key === 'profit' ? 'declined' : 'decreased');
          note(pct > 0 ? rise : fall, `${label} ${verb} by ${percent(Math.abs(pct))}`, fromTo(now[key], before[key]));
        }
      }
      const revenueChange = change(now.revenue, before.revenue);
      const expenseChange = change(now.expenses, before.expenses);
      if (revenueChange !== null && expenseChange !== null && expenseChange > 0 && expenseChange - revenueChange >= 10) {
        note('warn', 'Expenses are growing faster than revenue', `Expenses changed by ${percent(expenseChange)} and revenue by ${percent(revenueChange)}.`);
      }
      const earlier = new Map(byCategory(prevRows, ['expense']).map(c => [c.name, c.total]));
      const risen = byCategory(rows, ['expense']).map(c => ({ ...c, diff: c.total - (earlier.get(c.name) || 0) })).sort((a, b) => b.diff - a.diff)[0];
      if (risen && risen.diff > 0 && risen.diff >= now.expenses * 0.05) {
        note('warn', `${risen.name} spending rose the most`, `Up by ${money(risen.diff)} compared with the previous period.`);
      }
      if (now.salesCount >= 3 && before.salesCount >= 3) {
        const pct = change(now.avgSale, before.avgSale);
        if (Math.abs(pct) >= 5) note(pct > 0 ? 'up' : 'warn', `Average sale value ${pct > 0 ? 'rose' : 'fell'} by ${percent(Math.abs(pct))}`, fromTo(now.avgSale, before.avgSale));
        else note('flat', 'Average sale value held steady', fromTo(now.avgSale, before.avgSale));
      } else skip('Average sale value', 'Needs at least 3 sales in both periods.');
    } else {
      skip('Changes over time', prevRange
        ? `There are no records from ${rangeText(prevRange)} to compare with.`
        : 'All time has no earlier period. Choose a shorter period to compare.');
    }

    const expenseRows = rows.filter(r => r.type === 'expense');
    const expenses = byCategory(rows, ['expense']);
    if (expenseRows.length < 3) skip('Expense concentration', 'Needs at least 3 expense records in this period.');
    else if (expenses.length === 1) note('flat', `All expenses are in ${expenses[0].name}`, `${money(expenses[0].total)} across ${plural(expenses[0].count, 'record')}. Using more categories shows where money goes.`);
    else if (expenses[0].share >= 35) note('warn', `${expenses[0].name} is a large share of expenses`, `${percent(expenses[0].share)} of expenses: ${money(expenses[0].total)} of ${money(now.expenses)}.`);
    else note('flat', 'No single expense category dominates', `The largest, ${expenses[0].name}, is ${percent(expenses[0].share)} of expenses.`);

    const sales = byCategory(rows, ['sale']);
    if (now.salesCount < 3) skip('Top sales category', 'Needs at least 3 sales in this period.');
    else if (sales.length > 1) note('flat', `${sales[0].name} leads your sales`, `${percent(sales[0].share)} of sales: ${money(sales[0].total)}.`);

    const earliest = state.records.reduce((min, r) => (r.date < min ? r.date : min), range.to);
    const partial = comparable && daysBetween(prevRange.from, earliest) > 7;
    return { found, skipped, partial, earliest };
  }

  function insightsView() {
    const head = pageHead('Insights', 'Plain observations calculated from your records, using fixed rules', periodPicker());
    if (!state.records.length) return [head, firstRunState()];
    const data = periodData();
    if (!data.rows.length) return [head, emptyPeriodState()];
    const { found, skipped, partial, earliest } = buildInsights(data);
    const order = { warn: 0, up: 1, flat: 2 };
    found.sort((a, b) => order[a.tone] - order[b.tone]);
    const sub = data.prevRange && data.hasPrevious ? `${rangeText(data.range)} compared with ${rangeText(data.prevRange)}` : rangeText(data.range);

    return [head,
      data.rows.some(r => r.demo) && h('div', { class: 'notice' }, h('p', null, 'These observations include demo data and do not describe a real business.')),
      partial && h('div', { class: 'notice' }, h('p', null, `Your records start on ${formatDate(earliest)}, so the previous period is only partly covered. Read comparisons with care.`)),
      h('div', { class: 'grid grid-2-1' },
        panel('What the records show', sub, found.length
          ? h('ul', { class: 'insights' }, found.map(i => h('li', { class: i.tone }, h('div', null, h('h3', null, i.title), h('p', null, i.detail)))))
          : miniEmpty('Not enough data yet', 'Add a few more sales and expenses to get observations.')),
        panel('Not enough data for', null, skipped.length
          ? h('ul', { class: 'skipped' }, skipped.map(x => h('li', null, h('strong', null, x.title), x.reason)))
          : h('p', { class: 'panel-sub' }, 'Every check had enough data to run.')))];
  }

  function settingsView() {
    const { settings } = state;
    const name = h('input', { id: 's-name', maxlength: 60, value: settings.businessName, placeholder: 'For example, Rahman Traders' });
    const cur = h('select', { id: 's-currency', value: settings.currency }, Object.entries(CURRENCIES).map(([code, c]) => option(code, `${code} (${c.symbol.trim()}) ${c.name}`)));
    const format = h('select', { id: 's-date', value: settings.dateFormat }, options(DATE_FORMATS));
    const form = h('form', { class: 'settings-form', onsubmit: event => {
      event.preventDefault();
      state.settings = cleanSettings({ businessName: name.value, currency: cur.value, dateFormat: format.value });
      commit('Settings saved');
    } },
      field('Business name', name),
      field('Currency', cur, h('p', { class: 'hint' }, 'Changes the symbol only. Amounts are not converted.')),
      field('Date format', format, h('p', { class: 'hint' }, 'Date pickers follow your device language.')),
      h('div', null, h('button', { type: 'submit', class: 'btn btn-primary' }, 'Save settings')));

    const status = h('p', { class: 'error', role: 'alert' });
    const file = h('input', { type: 'file', id: 'import-file', accept: '.csv,.json', 'aria-label': 'Choose a CSV or JSON file to import', onchange: event => importFile(event.target, status) });
    const row = (title, text, control) => h('div', null, h('div', null, h('h3', null, title), h('p', null, text)), control);
    const demo = demoCount();

    const data = h('div', { class: 'action-list' },
      row('Export records', 'A CSV file that opens in Excel or Google Sheets.', button('Export CSV', () => exportCSV(state.records), 'btn-quiet')),
      row('Back up everything', 'Records and settings in one JSON file, for restoring later or moving to another device.', button('Download backup', exportBackup, 'btn-quiet')),
      h('div', null,
        h('div', null, h('h3', null, 'Import'), h('p', null, 'A Pulse backup (.json), or a .csv with the columns date, type, category, description, amount, notes. Type is sale, income or expense. Dates as YYYY-MM-DD.'),
          h('p', null, linkButton('Download a CSV template', () => download('pulse-template.csv', `${CSV_HEAD.slice(0, 6).join(',')}\r\n${today()},sale,Products,Example sale,1500.00,\r\n`, 'text/csv')))),
        h('div', null, file, status)),
      row('Demo data', demo ? `${plural(demo, 'demo record')} loaded. Removing them leaves your own records.` : 'Sample records for a made-up shop. Available only when you have no records.',
        demo ? button('Remove demo data', confirmRemoveDemo, 'btn-quiet') : button('Load demo data', loadDemo, 'btn-quiet', { disabled: state.records.length > 0 })),
      row('Reset application', 'Delete every record and setting from this browser.', button('Reset data', resetData, 'btn-primary')));

    const rules = h('div', { class: 'prose' }, h('ul', null,
      h('li', null, 'Each record is one of Sale, Other income or Expense, and is counted once.'),
      h('li', null, 'Total revenue is sales plus other income. Total sales counts Sale records only.'),
      h('li', null, 'Net profit is revenue minus expenses. Profit margin is net profit divided by revenue.'),
      h('li', null, 'Average transaction value is total sales divided by the number of sales.'),
      h('li', null, 'Month and year to date are compared with the same dates one month or one year earlier.')),
      h('p', null, 'Records are kept in this browser\'s local storage. This is not cloud storage or a secure account: anyone using this browser can see them, and clearing site data deletes them. Download a backup regularly.'));

    return [pageHead('Settings', 'Your business preferences and data'), h('div', { class: 'stack' },
      panel('Business', null, form), panel('App', null, h('div', { class: 'action-list' }, h('div', { id: 'install-row' }, installContent()))), panel('Data', `${plural(state.records.length, 'record')} stored`, data), panel('How Pulse calculates', null, rules))];
  }

  /* ---------- 11. Router and start-up ---------- */

  const VIEWS = { overview: overviewView, transactions: transactionsView, performance: performanceView, reports: reportsView, insights: insightsView, settings: settingsView };
  const route = () => { const id = location.hash.slice(1); return Object.hasOwn(VIEWS, id) ? id : 'overview'; };

  function renderNotices() {
    const notices = [];
    if (state.problem) {
      notices.push(h('div', { class: 'notice', role: 'alert' }, h('p', null, state.problem.message),
        state.problem.raw && button('Download copy', () => download('pulse-unreadable-data.txt', state.problem.raw, 'text/plain'), 'btn-quiet btn-sm')));
    }
    const demo = demoCount();
    if (demo) {
      const real = state.records.length - demo;
      notices.push(h('div', { class: 'notice' },
        h('p', null, real ? `Totals currently mix ${plural(demo, 'demo record')} with ${plural(real, 'record')} of yours.` : 'You are viewing demo data for a made-up shop, not real business records.'),
        button('Remove demo data', confirmRemoveDemo, 'btn-quiet btn-sm')));
    }
    $('#notices').replaceChildren(...notices);
  }

  // focusId restores keyboard focus after a control redraws the page.
  function render(focusId) {
    const id = route();
    observers.forEach(o => o.disconnect());
    observers = [];
    renderNotices();
    $('#view').replaceChildren(...VIEWS[id]().filter(Boolean));
    document.querySelectorAll('[data-route]').forEach(a => {
      if (a.dataset.route === id) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    document.querySelectorAll('[data-business]').forEach(n => { n.textContent = state.settings.businessName || (n.closest('.topbar') ? 'by Open Square' : ''); });
    document.title = `${ROUTES.find(r => r.id === id).label} · Open Square Pulse`;
    if (typeof focusId === 'string') document.getElementById(focusId)?.focus();
  }

  function start() {
    const navLink = r => h('a', { href: `#${r.id}`, 'data-route': r.id }, icon(r.icon), h('span', null, r.label));
    $('.side-nav').append(...ROUTES.map(navLink));
    $('.bottom-nav').append(...ROUTES.filter(r => r.id !== 'settings').map(navLink));
    const gear = $('[data-settings-link]');
    gear.dataset.route = 'settings';
    gear.append(icon(ROUTES.find(r => r.id === 'settings').icon));
    $('.topbar [data-action="add"]').addEventListener('click', () => openRecordForm());
    $('.skip-link').addEventListener('click', event => { event.preventDefault(); $('#view').focus(); });
    modal.addEventListener('click', event => { if (event.target === modal) closeModal(); });
    window.addEventListener('hashchange', () => { closeModal(); render(); window.scrollTo(0, 0); });
    window.addEventListener('storage', event => {
      if (event.key === STORAGE_KEY || event.key === null) { load(); closeModal(); render(); }
    });
    setupInstall();
    load();
    render();
  }

  start();
})();

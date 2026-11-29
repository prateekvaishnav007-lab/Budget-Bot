{
const B = window.BudgetBrain, CATS = B.CATS, KEY = 'budget-bot-v1';
const COLORS = {Food:'#ff9f43',Transport:'#48dbfb',Shopping:'#ff6b9d',Fun:'#a29bfe',School:'#1dd1a1',Subscriptions:'#ff6b6b',Gifts:'#54a0ff',Other:'#a4b0be',Income:'#2ee59d'};
const ICONS = {Food:'🍔',Transport:'🚗',Shopping:'🛍️',Fun:'🎮',School:'📚',Subscriptions:'📺',Gifts:'🎁',Other:'📦',Income:'💵'};
const $ = s => document.querySelector(s);
const esc = v => String(v).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let CUR = '$';
const money = n => (n < 0 ? '-' : '') + CUR + Math.abs(n).toLocaleString('en-US', {minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2});
const pad = n => String(n).padStart(2, '0');
const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const todayS = () => ymd(new Date());
const bub = c => `<div class="bub" style="background:${COLORS[c] || '#888'}22">${ICONS[c] || '•'}</div>`;
const monthName = m => { const [y, mo] = m.split('-'); return new Date(+y, +mo - 1, 1).toLocaleString('en-US', {month: 'short', year: 'numeric'}); };
const shiftMonth = (m, n) => { const [y, mo] = m.split('-').map(Number); const d = new Date(y, mo - 1 + n, 1); return ymd(d).slice(0, 7); };
const daysIn = m => { const [y, mo] = m.split('-').map(Number); return new Date(y, mo, 0).getDate(); };

let catsAll = false;
let state, chat, tab = 'home', view = todayS().slice(0, 7), filter = 'all', addType = 'out', addCat = 'Food', openTx = null;

function load() {
  try { const v = JSON.parse(localStorage.getItem(KEY) || 'null'); if (v && Array.isArray(v.txns)) { chat = Array.isArray(v.chat) ? v.chat : []; delete v.chat; state = {...B.fresh(), ...v}; return; } } catch (e) {}
  state = B.fresh(); chat = [];
}
function save() { try { localStorage.setItem(KEY, JSON.stringify({...state, chat: chat.slice(-300)})); } catch (e) {} }
const listeners = [];
function commit() { state.updatedAt = Date.now(); save(); listeners.forEach(f => { try { f(); } catch (e) {} }); }
let toastTimer;
function toast(msg, canUndo) {
  $('#toastMsg').textContent = msg; $('#toastUndo').hidden = !canUndo; $('#toast').hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { $('#toast').hidden = true; }, canUndo ? 5000 : 3500);
  try { navigator.vibrate && navigator.vibrate(12); } catch (e) {}
}
function undo() {
  if (!state.prev) return;
  const o = JSON.parse(state.prev);
  Object.assign(state, {txns: o.txns, budgets: o.budgets, goals: o.goals || state.goals, recurring: o.recurring || state.recurring, settings: o.settings || state.settings, prev: null});
  $('#toast').hidden = true; refresh(true); toast('Undone ✓', false);
}
function snapshot() { state.prev = JSON.stringify({txns: state.txns, budgets: state.budgets, goals: state.goals || [], recurring: state.recurring || [], settings: state.settings || {}}); }

/* ---------- HOME ---------- */
function countUp(el, to) {
  const from = el._v == null ? 0 : el._v; el._v = to;
  if (from === to || matchMedia('(prefers-reduced-motion: reduce)').matches) { el.textContent = money(to); return; }
  const t0 = performance.now(), dur = 700; cancelAnimationFrame(el._raf);
  const step = now => { const k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 3); el.textContent = money(Math.round(from + (to - from) * e)); if (k < 1) el._raf = requestAnimationFrame(step); };
  el._raf = requestAnimationFrame(step);
}
function confetti() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const cols = ['#ffe600', '#2ee59d', '#ff6b9d', '#48dbfb', '#a29bfe', '#ff9f43'];
  for (let i = 0; i < 36; i++) { const c = document.createElement('i'); c.className = 'confetti'; const a = Math.random() * Math.PI * 2, d = 120 + Math.random() * 160;
    c.style.cssText = `background:${cols[i % cols.length]};--x:${Math.cos(a) * d}px;--y:${Math.sin(a) * d + 120}px;--r:${Math.random() * 720 - 360}deg;animation-delay:${Math.random() * .1}s`;
    document.body.appendChild(c); setTimeout(() => c.remove(), 1400); }
}
function animateScreen(id) { const el = document.getElementById(id); if (!el) return; el.classList.remove('anim'); void el.offsetWidth; el.classList.add('anim'); clearTimeout(el._at); el._at = setTimeout(() => el.classList.remove('anim'), 1300); }
function renderHome() {
  const s = B.monthStats(state, view), cur = view === todayS().slice(0, 7);
  // ring: colored arcs per category share of budget
  const R = 64, C = 2 * Math.PI * R, total = Math.max(s.budget, s.out) || 1;
  let off = 0, arcs = '';
  for (const c of CATS) { const v = s.by[c] || 0; if (!v) continue; const len = v / total * C; arcs += `<circle cx="80" cy="80" r="${R}" fill="none" stroke="${COLORS[c]}" stroke-width="16" stroke-dasharray="${Math.max(0, len - 2)} ${C}" stroke-dashoffset="${-off}" stroke-linecap="butt"/>`; off += len; }
  $('#ring').innerHTML = `<circle cx="80" cy="80" r="${R}" fill="none" stroke="#2a2a36" stroke-width="16"/>` + arcs;
  countUp($('#leftAmt'), Math.round(s.left));
  $('#leftAmt').className = s.left < 0 ? 'neg' : '';
  $('#leftOf').textContent = (s.left < 0 ? 'over budget' : 'left to spend');
  $('#sInc').textContent = money(s.inc); $('#sOut').textContent = money(s.out);
  const ss = B.safeStats(state, cur ? todayS() : view + '-' + pad(daysIn(view)));
  $('#sSafe').textContent = money(Math.round(ss.safe));
  $('#sSafe').className = ss.safe >= 0 ? 'pos' : 'neg';
  $('#sSafeNote').textContent = ss.upTotal ? `after ${money(Math.round(ss.upTotal))} of bills` : 'nothing else due';

  // insights (swipeable)
  const tip = insightsFor(s, cur)[0];
  $('#insights').innerHTML = tip ? `<div class="ins ${tip.k || ''}"><div class="ico">${tip.ico}</div><p>${esc(tip.text)}</p></div>` : '';

  // categories
  $('#catTotal').textContent = money(s.out) + ' spent';
  let order = CATS.slice().sort((a, b) => (s.by[b] || 0) - (s.by[a] || 0));
  const used = order.filter(c => s.by[c]);
  if (!catsAll) order = (used.length ? used : order).slice(0, 4);
  $('#catMore').textContent = catsAll ? 'Show less' : 'Show all';
  $('#catMore').hidden = !catsAll && order.length >= CATS.length;
  $('#cats').innerHTML = order.map(c => {
    const sp = s.by[c] || 0, b = s.bud[c] || 0, pct = b ? Math.min(100, sp / b * 100) : (sp ? 100 : 0), ov = sp > b;
    return `<div class="cat">${bub(c)}<div><div class="name">${c}<small class="${ov ? 'neg' : ''}">${ov ? money(Math.round((sp - b) * 100) / 100) + ' over budget' : money(Math.round(Math.max(0, b - sp) * 100) / 100) + ' left of ' + money(b)}</small></div><div class="bar"><i style="width:${pct}%;background:${ov ? 'var(--red)' : COLORS[c]}"></i></div></div><div class="amt">${money(sp)}</div></div>`;
  }).join('');

  // last 14 days (ending today, or month end for past months)
  const end = cur ? todayS() : view + '-' + pad(dim);
  const ds = []; for (let i = 13; i >= 0; i--) { const d = new Date(end + 'T12:00'); d.setDate(d.getDate() - i); ds.push(ymd(d)); }
  const vals = ds.map(d => state.txns.filter(x => x.t === 'out' && x.d === d).reduce((a, x) => a + x.a, 0));
  const max = Math.max(...vals, 1), avg = vals.reduce((a, b) => a + b, 0) / 14;
  $('#dayAvg').textContent = 'avg ' + money(Math.round(avg)) + '/day';
  $('#days').innerHTML = (avg ? `<div class="avg" style="bottom:${22 + (avg / max) * 90}px"><span>avg</span></div>` : '') + ds.map((d, i) => {
    const dt = new Date(d + 'T12:00');
    return `<div class="d" title="${esc(d)}: ${money(vals[i])}"><div class="col${d === todayS() ? ' today' : ''}" style="height:${Math.max(2, vals[i] / max * 90)}px"></div><div class="lab">${i % 2 === 1 || i === 13 ? 'SMTWTFS'[dt.getDay()] : ''}</div></div>`;
  }).join('');

  // goals
  $('#goals').innerHTML = goalsHTML(true);

  // upcoming bills (next 30 days)
  const t0 = todayS(), t30 = (() => { const d = new Date(); d.setDate(d.getDate() + 30); return ymd(d); })();
  const up = B.upcoming(state, t0, t30);
  const billOut = up.filter(u => u.r.t === 'out').reduce((n, u) => n + u.r.a, 0);
  $('#billsTotal').textContent = up.length ? money(Math.round(billOut * 100) / 100) + ' next 30 days' : '';
  $('#bills').innerHTML = up.length ? up.slice(0, 3).map(u => {
    const dd = new Date(u.d + 'T12:00'), days = Math.round((dd - new Date(t0 + 'T12:00')) / 864e5);
    return `<div class="bill"><div class="cal"><small>${dd.toLocaleDateString('en-US', {month: 'short'})}</small><b>${dd.getDate()}</b></div>${bub(u.r.c)}<div><div class="t1" style="font-weight:600">${esc(u.r.n)}</div><div class="t2">${days === 0 ? 'Due today' : days === 1 ? 'Due tomorrow' : 'Due in ' + days + ' days'}</div></div><div class="amt ${u.r.t === 'in' ? 'pos' : ''}" style="font-weight:700">${u.r.t === 'in' ? '+' : '−'}${money(u.r.a)}</div></div>`;
  }).join('') : '<div class="empty" style="padding:12px">No bills yet. Add one (like Spotify) in the Plan tab.</div>';

  // recent
  const rec = state.txns.slice().sort((a, b) => (b.d + b.id).localeCompare(a.d + a.id)).slice(0, 4);
  $('#recent').innerHTML = rec.length ? rec.slice(0, 3).map(txRow).join('') : '<div class="empty">No transactions yet.</div>';
}

function spentBetween(from, to) { return state.txns.reduce((n, x) => n + (x.t === 'out' && x.d >= from && x.d <= to ? x.a : 0), 0); }
function noSpendStreak() {
  let n = 0; const d = new Date(); if (spentBetween(todayS(), todayS()) > 0) return 0;
  for (let i = 0; i < 365; i++) { const k = ymd(d); if (spentBetween(k, k) > 0) break; n++; d.setDate(d.getDate() - 1); }
  return n;
}
function insightsFor(s, cur) {
  const out = [], day = cur ? new Date().getDate() : daysIn(view), dim = daysIn(view);
  if (!state.txns.length) return [{ico: '👋', text: 'Tap + to add something you bought, or type in Chat like "spent $12 on lunch".'}];
  const over = CATS.filter(c => (s.by[c] || 0) > s.bud[c]);
  if (over.length) { const worst = over.slice().sort((a, b) => ((s.by[b] || 0) - s.bud[b]) - ((s.by[a] || 0) - s.bud[a]))[0]; out.push({k: 'warn', ico: '⚠️', text: (over.length > 2 ? `${over.length} categories are over budget.` : `${over.join(' and ')} ${over.length > 1 ? 'are' : 'is'} over budget.`) + ` Biggest: ${worst}, ${money(Math.round(s.by[worst] - s.bud[worst]))} over.`}); }
  if (cur) {
    const ss = B.safeStats(state, todayS()), perDay = Math.max(0, Math.floor(ss.safe / (dim - day + 1))), proj = s.out / day * dim;
    if (s.out > 0 && proj > s.budget) out.push({k: 'warn', ico: '📈', text: `At this pace you'll spend about ${money(Math.round(proj))} this month, ${money(Math.round(proj - s.budget))} over budget. Try to keep it to ${money(perDay)}/day.`});
    else out.push({k: 'good', ico: '✅', text: `You're on track. You can spend about ${money(perDay)} a day for the rest of the month.`});
    const lm = shiftMonth(view, -1), lastSame = spentBetween(lm + '-01', lm + '-' + pad(Math.min(day, daysIn(lm)))), now = s.out;
    if (lastSame > 0 && now > 0) { const pct = Math.round((now - lastSame) / lastSame * 100); if (Math.abs(pct) >= 5) out.push(pct < 0 ? {k: 'good', ico: '👏', text: `You've spent ${-pct}% less than this time last month (${money(Math.round(now))} vs ${money(Math.round(lastSame))}).`} : {k: 'warn', ico: '🔺', text: `You've spent ${pct}% more than this time last month (${money(Math.round(now))} vs ${money(Math.round(lastSame))}).`}); }
    const streak = noSpendStreak(); if (streak >= 1) out.push({k: 'good', ico: '🔥', text: `${streak} no-spend day${streak > 1 ? 's' : ''} in a row. Keep the streak going!`});
    const soon = B.upcoming(state, todayS(), (() => { const d = new Date(); d.setDate(d.getDate() + 7); return ymd(d); })()).filter(u => u.r.t === 'out');
    if (soon.length) { const u = soon[0], dd = Math.round((new Date(u.d + 'T12:00') - new Date(todayS() + 'T12:00')) / 864e5); out.push({ico: '📅', text: `${u.r.n} (${money(u.r.a)}) is due ${dd === 0 ? 'today' : dd === 1 ? 'tomorrow' : 'in ' + dd + ' days'}` + (soon.length > 1 ? `, plus ${soon.length - 1} more bill${soon.length > 2 ? 's' : ''} this week.` : '.')}); }
  } else out.push({ico: '📅', text: `In ${monthName(view)} you spent ${money(Math.round(s.out))} and earned ${money(Math.round(s.inc))}.`});
  const g = (state.goals || []).filter(x => x.saved < x.target).sort((a, b) => b.saved / b.target - a.saved / a.target)[0];
  if (g && g.saved > 0) out.push({ico: g.emoji || '🎯', text: `You're ${Math.round(g.saved / g.target * 100)}% of the way to ${g.name}. ${money(Math.round((g.target - g.saved) * 100) / 100)} to go!`});
  const top = Object.entries(s.by).sort((a, b) => b[1] - a[1])[0];
  if (top && s.out > 0) out.push({ico: ICONS[top[0]], text: `${top[0]} is where you spent the most this month: ${money(Math.round(top[1]))} (${Math.round(top[1] / s.out * 100)}% of what you spent).`});
  return out.slice(0, 5);
}

/* ---------- CALENDAR + REPORTS ---------- */
let actView = 'list', selDay = null;
function renderCalendar() {
  const [y, m] = view.split('-').map(Number), first = new Date(y, m - 1, 1).getDay(), dim = daysIn(view), t = todayS();
  const vals = []; for (let d = 1; d <= dim; d++) { const k = view + '-' + pad(d); vals.push(spentBetween(k, k)); }
  const max = Math.max(...vals, 1); let cells = '';
  for (let i = 0; i < first; i++) cells += '<div class="cday empty"></div>';
  let noSpend = 0;
  vals.forEach((v, i) => {
    const k = view + '-' + pad(i + 1), fut = k > t, op = v ? 0.12 + 0.88 * (v / max) : 0;
    if (!v && !fut) noSpend++;
    cells += `<button class="cday${k === t ? ' today' : ''}${k === selDay ? ' sel' : ''}${fut ? ' future' : ''}${op > .55 ? ' hot' : ''}" data-day="${k}" aria-label="${k}: ${money(v)}"><div class="heat" style="opacity:${op.toFixed(2)}"></div><b>${i + 1}</b><small>${v ? CUR + Math.round(v) : ''}</small></button>`;
  });
  $('#calGrid').innerHTML = cells;
  $('#noSpend').textContent = `${noSpend} no-spend day${noSpend === 1 ? '' : 's'}`;
  const d = selDay && selDay.slice(0, 7) === view ? selDay : null;
  if (!d) { $('#calDay').innerHTML = '<p class="note" style="text-align:center">Tap a day to see what you spent.</p>'; return; }
  const rows = state.txns.filter(x => x.d === d).sort((a, b) => b.id.localeCompare(a.id));
  $('#calDay').innerHTML = `<div class="day-h"><span>${new Date(d + 'T12:00').toLocaleDateString('en-US', {weekday: 'long', month: 'short', day: 'numeric'})}</span><span>${spentBetween(d, d) ? '−' + money(spentBetween(d, d)) : ''}</span></div>` + (rows.length ? `<div class="card" style="padding:4px 16px">${rows.map(txRow).join('')}</div>` : '<p class="note" style="text-align:center">No spending this day. 🎉</p>');
}
function renderReports() {
  const s = B.monthStats(state, view), lm = shiftMonth(view, -1), ls = B.monthStats(state, lm), cur = view === todayS().slice(0, 7);
  const dim = daysIn(view), days = cur ? new Date().getDate() : dim;
  const outs = state.txns.filter(x => x.t === 'out' && x.d.slice(0, 7) === view);
  const big = outs.slice().sort((a, b) => b.a - a.a)[0];
  let nos = 0; for (let d = 1; d <= days; d++) { const k = view + '-' + pad(d); if (!spentBetween(k, k)) nos++; }
  const rate = s.inc > 0 ? Math.round((s.inc - s.out) / s.inc * 100) : null;
  $('#repTiles').innerHTML = [
    ['Spent per day', money(Math.round(s.out / days * 100) / 100), 'on average'],
    ['Biggest purchase', big ? money(big.a) : '—', big ? big.n || big.c : 'nothing yet'],
    ['Days with no spending', String(nos), `out of ${days}`],
    ['Money you kept', rate === null ? '—' : money(Math.round(s.inc - s.out)), rate === null ? 'no money in yet' : `${rate}% of money in`],
  ].map(([l, v, sub]) => `<div class="tile"><span>${l}</span><b class="${l === 'Money you kept' && rate !== null ? (rate >= 0 ? 'pos' : 'neg') : ''}">${esc(v)}</b><small>${esc(sub)}</small></div>`).join('');
  // 6 months
  const ms = []; for (let i = 5; i >= 0; i--) ms.push(shiftMonth(view, -i));
  const data = ms.map(m => B.monthStats(state, m)), mx = Math.max(1, ...data.map(d => Math.max(d.inc, d.out)));
  $('#mBars').innerHTML = ms.map((m, i) => `<div class="mcol${m === view ? ' cur' : ''}" title="${monthName(m)}: in ${money(data[i].inc)}, out ${money(data[i].out)}"><div class="mpair"><i style="height:${data[i].inc / mx * 100}%;background:var(--green)"></i><i style="height:${data[i].out / mx * 100}%;background:#ff6b9d"></i></div><span>${new Date(m + '-15T12:00').toLocaleDateString('en-US', {month: 'short'})}</span></div>`).join('');
  // month over month
  const rows = CATS.map(c => [c, s.by[c] || 0, ls.by[c] || 0]).filter(r => r[1] || r[2]).sort((a, b) => b[1] - a[1]);
  const total = ['Total', s.out, ls.out];
  const chg = (a, b) => { if (!b) return a ? '<span class="chg up">new</span>' : '<span class="chg same">—</span>'; const p = Math.round((a - b) / b * 100); return `<span class="chg ${p > 2 ? 'up' : p < -2 ? 'down' : 'same'}">${p > 0 ? '▲' : p < 0 ? '▼' : ''} ${Math.abs(p)}%</span>`; };
  $('#mom').innerHTML = rows.length ? [...rows, total].map(([c, a, b]) => `<div class="mom">${c === 'Total' ? '<div class="bub" style="background:#ffffff10">Σ</div>' : bub(c)}<div><div style="font-weight:600">${c}</div><div class="note" style="margin:0;font-size:12px">${monthName(lm).split(' ')[0]}: ${money(Math.round(b))}</div></div><b style="white-space:nowrap">${money(Math.round(a))}</b>${chg(a, b)}</div>`).join('') : '<div class="empty">No spending to compare yet.</div>';
  // top places
  const by = {}; outs.forEach(x => { const k = (x.n || x.c).trim(); by[k] = by[k] || {n: k, c: x.c, a: 0, k: 0}; by[k].a += x.a; by[k].k++; });
  const top = Object.values(by).sort((a, b) => b.a - a.a).slice(0, 5);
  $('#topPlaces').innerHTML = top.length ? top.map((p, i) => `<div class="place"><span class="rank">${i + 1}</span><div><div style="font-weight:600">${esc(p.n)}</div><div class="bar" style="margin-top:5px"><i style="width:${p.a / top[0].a * 100}%;background:${COLORS[p.c]}"></i></div></div><div style="text-align:right"><b>${money(Math.round(p.a * 100) / 100)}</b><div class="note" style="margin:0;font-size:12px">${p.k} time${p.k > 1 ? 's' : ''}</div></div></div>`).join('') : '<div class="empty">Nothing spent this month yet.</div>';
}
function showAct(v) {
  actView = v;
  document.querySelectorAll('#actSeg button').forEach(b => b.classList.toggle('on', b.dataset.v === v));
  $('#listView').hidden = v !== 'list'; $('#calView').hidden = v !== 'cal'; $('#repView').hidden = v !== 'rep';
  if (v === 'cal') renderCalendar(); if (v === 'rep') renderReports();
}

function goalsHTML(withPlus) {
  const gs = state.goals || [];
  if (!gs.length) return '<div class="empty" style="padding:14px">Saving up for something? Tap <b>+ New</b> to add it.</div>';
  return gs.map(g => {
    const p = Math.min(100, g.saved / g.target * 100), done = g.saved >= g.target;
    return `<div class="goal"><button class="gem" data-goal="${esc(g.id)}" data-mode="edit" aria-label="Edit ${esc(g.name)}" style="border:0">${esc(g.emoji || '🎯')}</button><button data-goal="${esc(g.id)}" data-mode="money" style="background:none;border:0;padding:0;text-align:left;color:inherit"><div class="gt">${esc(g.name)}<small>${money(g.saved)} / ${money(g.target)}</small></div><div class="goalbar"><i style="width:${p}%"></i></div><div class="note" style="margin-top:5px;font-size:12px">${done ? '🎉 Goal reached!' : money(Math.round((g.target - g.saved) * 100) / 100) + ' to go'}</div></button>${withPlus ? `<button class="plus" data-goal="${esc(g.id)}" data-mode="money" aria-label="Add money to ${esc(g.name)}">+</button>` : `<button class="x" data-goal="${esc(g.id)}" data-mode="edit" aria-label="Edit ${esc(g.name)}">✎</button>`}</div>`;
  }).join('');
}

function txRow(x) {
  const dt = new Date(x.d + 'T12:00').toLocaleDateString('en-US', {month: 'short', day: 'numeric'});
  return `<button class="tx" data-tx="${esc(x.id)}">${bub(x.c)}<div><div class="t1">${esc(x.n || x.c)}</div><div class="t2">${esc(x.c)} · ${dt}${x.rec ? '<span class="recbadge">🔁</span>' : ''}</div></div><div class="a ${x.t === 'in' ? 'pos' : ''}">${x.t === 'in' ? '+' : '−'}${money(x.a)}</div></button>`;
}

/* ---------- ACTIVITY ---------- */
function renderActivity() {
  const q = $('#search').value.trim().toLowerCase();
  const hasCat = new Set(state.txns.filter(x => x.d.slice(0, 7) === view).map(x => x.c));
  $('#filters').innerHTML = ['all', 'out', 'in', ...CATS.filter(c => hasCat.has(c) || c === filter)].map(f => `<button class="pill${f === filter ? ' on' : ''}" data-f="${f}">${f === 'all' ? 'All' : f === 'out' ? 'Money out' : f === 'in' ? 'Money in' : ICONS[f] + ' ' + f}</button>`).join('');
  let rows = state.txns.filter(x => x.d.slice(0, 7) === view);
  if (filter === 'in' || filter === 'out') rows = rows.filter(x => x.t === filter); else if (filter !== 'all') rows = rows.filter(x => x.c === filter);
  if (q) rows = rows.filter(x => (x.n + ' ' + x.c + ' ' + x.a).toLowerCase().includes(q));
  rows.sort((a, b) => (b.d + b.id).localeCompare(a.d + a.id));
  $('#aInc').textContent = money(rows.filter(x => x.t === 'in').reduce((a, x) => a + x.a, 0));
  $('#aOut').textContent = money(rows.filter(x => x.t === 'out').reduce((a, x) => a + x.a, 0));
  if (!rows.length) { $('#txList').innerHTML = '<div class="empty">Nothing here for ' + esc(monthName(view)) + '.</div>'; return; }
  const groups = {}; rows.forEach(x => (groups[x.d] = groups[x.d] || []).push(x));
  $('#txList').innerHTML = Object.keys(groups).map(d => {
    const label = d === todayS() ? 'Today' : new Date(d + 'T12:00').toLocaleDateString('en-US', {weekday: 'long', month: 'short', day: 'numeric'});
    const net = groups[d].reduce((a, x) => a + (x.t === 'in' ? x.a : -x.a), 0);
    return `<div class="day-h"><span>${label}</span><span>${net >= 0 ? '+' : '−'}${money(Math.abs(net))}</span></div><div class="card" style="padding:4px 16px;margin-bottom:6px">${groups[d].map(txRow).join('')}</div>`;
  }).join('');
}

/* ---------- CHAT ---------- */
function stamp(ts) { const d = new Date(ts); const t = d.toLocaleTimeString([], {hour: 'numeric', minute: '2-digit'}); return d.toDateString() === new Date().toDateString() ? 'Today ' + t : d.toLocaleDateString([], {weekday: 'short', month: 'short', day: 'numeric'}) + ' ' + t; }
function bubble(m, prevTs) {
  const f = document.createDocumentFragment();
  if (!prevTs || m.ts - prevTs > 1800000) { const t = document.createElement('div'); t.className = 'time'; t.textContent = stamp(m.ts); f.appendChild(t); }
  const b = document.createElement('div'); b.className = 'b ' + m.from; b.textContent = m.text; f.appendChild(b); return f;
}
function renderChat() { const el = $('#msgs'); el.textContent = ''; chat.forEach((m, i) => el.appendChild(bubble(m, i ? chat[i - 1].ts : 0))); scrollChat(); }
const scrollChat = () => requestAnimationFrame(() => { const c = $('#msgs'); c.scrollTop = c.scrollHeight; });
function addMsg(from, text) { const m = {from, text, ts: Date.now()}; const p = chat.length ? chat[chat.length - 1].ts : 0; chat.push(m); $('#msgs').appendChild(bubble(m, p)); scrollChat(); }
function sendChat(text) {
  text = text.trim(); if (!text) return;
  addMsg('me', text);
  B.setCurrency(CUR);
  const r = B.respond(text, state);
  const typing = document.createElement('div'); typing.className = 'b bot typing'; typing.innerHTML = '<i></i><i></i><i></i>'; $('#msgs').appendChild(typing); scrollChat();
  setTimeout(() => { typing.remove(); addMsg('bot', r.reply); if (r.changed) refresh(true); else commit(); if (r.action === 'estimate') setTimeout(openEstimator, 700); }, 650);
}

/* ---------- PLAN ---------- */
function renderRecurring() {
  const rs = state.recurring || [];
  const total = rs.filter(r => r.t === 'out').reduce((n, r) => n + B.perMonth(r), 0);
  $('#recTotal').textContent = rs.length ? '≈ ' + money(Math.round(total * 100) / 100) + ' a month' : '';
  $('#recList').innerHTML = rs.length ? rs.slice().sort((x, y) => x.next.localeCompare(y.next)).map(r => `<div class="rec">${bub(r.c)}<div><div style="font-weight:600">${esc(r.n)}</div><div class="t2">${B.FREQ_LABEL[r.freq].replace('every', 'Every')} · next on ${B.shortDate(r.next, todayS())}</div></div><div style="font-weight:700" class="${r.t === 'in' ? 'pos' : ''}">${r.t === 'in' ? '+' : '−'}${money(r.a)}</div><button class="x" data-unrec="${esc(r.id)}" aria-label="Stop ${esc(r.n)}">✕</button></div>`).join('') : '<p class="note" style="margin:0 0 4px">No bills yet.</p>';
}
function renderPlan() {
  renderRecurring();
  const s = B.monthStats(state, todayS().slice(0, 7));
  $('#budTotal').textContent = 'Total ' + money(s.budget);
  if (!document.activeElement || !document.activeElement.closest('#budRows')) {
    $('#budRows').innerHTML = CATS.map(c => { const sp = s.by[c] || 0, base = state.budgets[c] || 0, b = s.bud[c] || 0, roll = Math.round((b - base) * 100) / 100; return `<div class="brow">${bub(c)}<div><div style="font-weight:600">${c}${roll > 0 ? `<span class="roll">+${money(roll)} kept from last month</span>` : ''}</div><div class="bar"><i style="width:${b ? Math.min(100, sp / b * 100) : 0}%;background:${sp > b ? 'var(--red)' : COLORS[c]}"></i></div><div style="font-size:12px;color:var(--mute);margin-top:3px">Spent ${money(sp)} so far</div></div><input type="number" inputmode="decimal" min="0" data-b="${c}" value="${base}" aria-label="${c} monthly budget"></div>`; }).join('');
  }
  $('#planGoals').innerHTML = goalsHTML(false);
  $('#goalsTotal').textContent = (state.goals || []).length ? money(B.saved(state)) + ' saved' : '';
}

/* ---------- SETTINGS ---------- */
function applyPrefs() {
  const st = state.settings || {};
  CUR = st.currency || '$'; B.setCurrency(CUR);
  document.querySelectorAll('.cur').forEach(e => { e.textContent = CUR; });
  document.body.classList.toggle('privacy', !!st.privacy);
  $('#privSw').checked = !!st.privacy; $('#rollSw').checked = !!st.rollover; $('#curSel').value = CUR;
  $('#eye').setAttribute('aria-label', st.privacy ? 'Show amounts' : 'Hide amounts');
}
function setPref(k, v) { state.settings = {...(state.settings || {}), [k]: v}; refresh(true); }
$('#gear').addEventListener('click', () => go(tab === 'settings' ? 'home' : 'settings'));
$('#eye').addEventListener('click', () => { setPref('privacy', !(state.settings || {}).privacy); toast((state.settings.privacy ? 'Amounts hidden' : 'Amounts visible'), false); });
$('#privSw').addEventListener('change', e => setPref('privacy', e.target.checked));
$('#curSel').addEventListener('change', e => setPref('currency', e.target.value));
$('#csvBtn').addEventListener('click', () => {
  const q = v => '"' + String(v).replace(/"/g, '""') + '"';
  const rows = [['Date', 'Type', 'Amount', 'Category', 'Note', 'Recurring']].concat(state.txns.slice().sort((x, y) => x.d.localeCompare(y.d)).map(x => [x.d, x.t === 'in' ? 'Income' : 'Expense', x.a.toFixed(2), x.c, x.n || '', x.rec ? 'yes' : '']));
  const blob = new Blob([rows.map(r => r.map(q).join(',')).join('\n')], {type: 'text/csv'});
  const el = document.createElement('a'); el.href = URL.createObjectURL(blob); el.download = 'budget-' + todayS() + '.csv';
  document.body.appendChild(el); el.click(); el.remove(); setTimeout(() => URL.revokeObjectURL(el.href), 3000);
  toast('Spreadsheet downloaded. Open it in Google Sheets or Excel.', false);
});

/* ---------- ONBOARDING ---------- */
const SPLIT = {Food: .25, Transport: .10, Shopping: .15, Fun: .12, School: .05, Subscriptions: .05, Gifts: .05, Other: .03};
let obStep = 1;
function obShow(n) { obStep = n; document.querySelectorAll('.obstep').forEach(e => { e.hidden = +e.dataset.step !== n; }); document.querySelectorAll('.dots i').forEach((d, i) => d.classList.toggle('on', i === (n === 9 ? 0 : n - 1))); }
function obTotals() {
  const inc = +$('#obIncome').value || 0; let sp = 0;
  document.querySelectorAll('#obBudgets input').forEach(i => { sp += +i.value || 0; });
  $('#obSpend').textContent = money(Math.round(sp)); $('#obSave').textContent = money(Math.max(0, Math.round(inc - sp)));
  $('#obSave').className = inc - sp >= 0 ? 'pos' : 'neg';
}
function avgIncome() {
  const cur = todayS().slice(0, 7), vals = [];
  for (let i = 1; i <= 3; i++) { const m = shiftMonth(cur, -i), v = B.monthStats(state, m).inc; if (v > 0) vals.push(v); }
  return vals.length ? Math.round(vals.reduce((x, y) => x + y, 0) / vals.length) : 0;
}
function startOnboarding() {
  const avg = avgIncome();
  $('#obAvg').hidden = !avg; $('#obAvg').textContent = avg ? `Based on what you've logged, you usually get about ${money(avg)} a month. We filled that in for you.` : '';
  ['#esAllow', '#esHours', '#esRate', '#esSide'].forEach(id => { $(id).value = ''; }); estimate();
  $('#obIncome').value = avg || ''; $('#obGoal').value = ''; $('#obTarget').value = ''; obShow(1); $('#onboard').showModal(); setTimeout(() => $('#obIncome').focus(), 100); }
$('#obNext1').addEventListener('click', () => {
  const inc = parseFloat(String($('#obIncome').value).replace(/[^0-9.]/g, ''));
  if (!(inc > 0)) { $('#obIncome').focus(); return; }
  $('#obBudgets').innerHTML = CATS.map(c => `<label>${ICONS[c]}<span>${c === 'Subscriptions' ? 'Subs' : c}</span><input type="number" inputmode="decimal" min="0" data-ob="${c}" value="${Math.max(0, Math.round(inc * SPLIT[c]))}" aria-label="${c} budget"></label>`).join('');
  $('#obSplit').textContent = `You get ${money(inc)} a month. This plan spends ${money(Math.round(inc * .8))} and saves ${money(Math.round(inc * .2))}. Change any number you want.`;
  obTotals(); obShow(2);
});
$('#obBudgets').addEventListener('input', obTotals);
function estimate() {
  const v = id => Math.max(0, parseFloat($(id).value) || 0);
  const monthly = Math.round(v('#esAllow') * 52 / 12 + v('#esHours') * v('#esRate') * 52 / 12 + v('#esSide'));
  $('#esTotal').textContent = money(monthly); return monthly;
}
['#esAllow', '#esHours', '#esRate', '#esSide'].forEach(id => $(id).addEventListener('input', estimate));
$('#obUnsure').addEventListener('click', () => { obShow(9); setTimeout(() => $('#esAllow').focus(), 80); });
$('#esBack').addEventListener('click', () => obShow(1));
function openEstimator() { startOnboarding(); obShow(9); setTimeout(() => $('#esAllow').focus(), 120); }
$('#planUnsure').addEventListener('click', openEstimator);
$('#esUse').addEventListener('click', () => { const m = estimate(); if (!(m > 0)) { $('#esAllow').focus(); return; } $('#obIncome').value = m; $('#obNext1').click(); });
$('#esStarter').addEventListener('click', () => { $('#obIncome').value = 200; $('#obNext1').click(); $('#obSplit').textContent = `Here's a starter budget for about ${money(200)} a month. Log what you get for a few weeks, then tap ⚙ → Run setup again and we'll use your real number.`; });
$('#obNext2').addEventListener('click', () => obShow(3));
function finishOnboarding(skip) {
  snapshot();
  if (!skip) {
    document.querySelectorAll('#obBudgets input').forEach(i => { state.budgets[i.dataset.ob] = Math.max(0, Math.round((+i.value || 0) * 100) / 100); });
    const gn = $('#obGoal').value.trim(), gt = +$('#obTarget').value;
    if (gn && gt > 0 && !(state.goals || []).some(g => g.name.toLowerCase() === gn.toLowerCase())) B.addGoal(state, gn, gt);
  }
  state.settings = {...(state.settings || {}), onboarded: true};
  $('#onboard').close(); refresh(true);
  if (!skip) toast("You're all set! Tap + to log your first expense.", false);
}
$('#obForm').addEventListener('submit', e => { e.preventDefault(); finishOnboarding(false); });
$('#obSkip').addEventListener('click', () => finishOnboarding(true));
$('#onboard').addEventListener('cancel', e => { e.preventDefault(); });
$('#rerunSetup').addEventListener('click', startOnboarding);
$('#obHave').hidden = !window.FIREBASE_CONFIG;
$('#obHave').addEventListener('click', () => { state.settings = {...(state.settings || {}), onboarded: true}; save(); $('#onboard').close(); go('settings'); setTimeout(() => $('#lEmail') && $('#lEmail').focus(), 150); });

/* ---------- shell ---------- */
const TITLES = {home: 'Home', activity: 'Activity', chat: 'Budget Bot', plan: 'Plan', settings: 'Settings'};
function go(t) {
  tab = t;
  document.querySelectorAll('.screen').forEach(s => s.classList.toggle('on', s.id === t + 'Screen'));
  animateScreen(t + 'Screen');
  document.querySelectorAll('nav [data-tab]').forEach(b => b.classList.toggle('on', b.dataset.tab === t));
  $('#title').textContent = TITLES[t];
  $('#monthBox').style.display = t === 'home' || t === 'activity' ? '' : 'none';
  $('#gear').classList.toggle('on', t === 'settings');
  if (t === 'chat') scrollChat();
  window.scrollTo(0, 0);
}
function refresh(changed) {
  const months = [...new Set([todayS().slice(0, 7), ...state.txns.map(x => x.d.slice(0, 7))])];
  $('#mLabel').textContent = monthName(view);
  $('#nextM').disabled = view >= todayS().slice(0, 7);
  $('#nextM').style.opacity = $('#nextM').disabled ? .3 : 1;
  const h = new Date().getHours();
  $('#hello').textContent = (h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening');
  applyPrefs();
  renderHome(); renderActivity(); renderPlan();
  if (actView === 'cal') renderCalendar(); if (actView === 'rep') renderReports();
  if (changed) commit();
}

// nav + links
document.querySelectorAll('nav [data-tab]').forEach(b => b.addEventListener('click', () => go(b.dataset.tab)));
document.addEventListener('click', e => { const l = e.target.closest('[data-go]'); if (l) go(l.dataset.go); });
$('#prevM').addEventListener('click', () => { view = shiftMonth(view, -1); refresh(false); });
$('#nextM').addEventListener('click', () => { if (view < todayS().slice(0, 7)) { view = shiftMonth(view, 1); refresh(false); } });
$('#search').addEventListener('input', renderActivity);
$('#catMore').addEventListener('click', () => { catsAll = !catsAll; renderHome(); });
$('#actSeg').addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (b) showAct(b.dataset.v); });
$('#calGrid').addEventListener('click', e => { const b = e.target.closest('[data-day]'); if (b) { selDay = b.dataset.day; renderCalendar(); } });
$('#filters').addEventListener('click', e => { const p = e.target.closest('[data-f]'); if (p) { filter = p.dataset.f; renderActivity(); } });

// transaction detail
document.addEventListener('click', e => {
  const r = e.target.closest('[data-tx]'); if (!r) return;
  const x = state.txns.find(t => t.id === r.dataset.tx); if (!x) return; openTx = x.id;
  $('#txDetail').innerHTML = `${bub(x.c)}<b class="${x.t === 'in' ? 'pos' : ''}">${x.t === 'in' ? '+' : '−'}${money(x.a)}</b><p style="color:var(--ink);font-weight:600">${esc(x.n || x.c)}</p><p>${esc(x.c)} · ${new Date(x.d + 'T12:00').toLocaleDateString('en-US', {weekday: 'long', month: 'long', day: 'numeric'})}</p>`;
  $('#txSheet').showModal();
});
$('#txClose').addEventListener('click', () => $('#txSheet').close());
$('#txDelete').addEventListener('click', () => { const x = state.txns.find(t => t.id === openTx); snapshot(); state.txns = state.txns.filter(t => t.id !== openTx); $('#txSheet').close(); refresh(true); if (x) toast(`Deleted ${x.n || x.c} (${money(x.a)})`, true); });
$('#txEdit').addEventListener('click', () => { const x = state.txns.find(t => t.id === openTx); $('#txSheet').close(); if (x) openAdd('', x); });
$('#toastUndo').addEventListener('click', undo);

// add sheet
function renderCatGrid() {
  const list = addType === 'in' ? ['Income'] : CATS;
  if (addType === 'in') addCat = 'Income'; else if (!CATS.includes(addCat)) addCat = 'Food';
  $('#catGrid').innerHTML = list.map(c => `<button type="button" data-c="${c}" class="${c === addCat ? 'on' : ''}"><span>${ICONS[c]}</span>${c === 'Subscriptions' ? 'Subs' : c}</button>`).join('');
}
let editId = null;
function renderQuick() {
  const seen = new Set(), items = [];
  for (const x of state.txns.slice().sort((a, b) => (b.d + b.id).localeCompare(a.d + a.id))) {
    if (x.t !== addType) continue; const k = (x.n || '') + '|' + x.c + '|' + x.a; if (seen.has(k)) continue; seen.add(k); items.push(x); if (items.length >= 8) break;
  }
  $('#quick').innerHTML = editId ? '' : items.map((x, i) => `<button type="button" data-q="${i}">${ICONS[x.c] || ''} ${esc(x.n || x.c)} ${money(x.a)}</button>`).join('');
  $('#quick').onclick = e => { const b = e.target.closest('[data-q]'); if (!b) return; const x = items[+b.dataset.q]; $('#aAmt').value = x.a; $('#aNote').value = x.n || ''; addCat = x.c; renderCatGrid(); };
}
function setType(t) { addType = t; document.querySelectorAll('#typeSeg button').forEach(x => x.classList.toggle('on', x.dataset.type === t)); }
function openAdd(repeat, tx) {
  editId = tx ? tx.id : null;
  if (tx) { setType(tx.t); addCat = tx.c; } else if (!repeat) { setType('out'); if (!CATS.includes(addCat)) addCat = 'Food'; }
  $('#aAmt').value = tx ? tx.a : ''; $('#aNote').value = tx ? tx.n || '' : ''; $('#aDate').value = tx ? tx.d : todayS(); $('#aRepeat').value = repeat || '';
  $('.repeat').hidden = !!tx; $('#addSave').textContent = tx ? 'Save changes' : 'Save';
  renderCatGrid(); renderQuick(); $('#addSheet').showModal(); setTimeout(() => $('#aAmt').focus(), 80); }
$('#fab').addEventListener('click', () => openAdd(''));
$('#recAdd').addEventListener('click', () => { addType = 'out'; addCat = 'Subscriptions'; document.querySelectorAll('#typeSeg button').forEach(x => x.classList.toggle('on', x.dataset.type === 'out')); openAdd('monthly'); });
$('#recList').addEventListener('click', e => { const b = e.target.closest('[data-unrec]'); if (!b) return; const r = state.recurring.find(x => x.id === b.dataset.unrec); snapshot(); state.recurring = state.recurring.filter(x => x.id !== b.dataset.unrec); refresh(true); if (r) toast(`Stopped ${r.n}`, true); });
$('#typeSeg').addEventListener('click', e => { const b = e.target.closest('[data-type]'); if (!b) return; setType(b.dataset.type); renderCatGrid(); renderQuick(); });
$('#catGrid').addEventListener('click', e => { const b = e.target.closest('[data-c]'); if (!b) return; addCat = b.dataset.c; renderCatGrid(); });
$('#addCancel').addEventListener('click', () => $('#addSheet').close());
$('#addForm').addEventListener('submit', e => {
  e.preventDefault();
  const a = Math.round(parseFloat(String($('#aAmt').value).replace(/[^0-9.]/g, '')) * 100) / 100;
  if (!(a > 0)) { $('#aAmt').focus(); return; }
  snapshot();
  const d = $('#aDate').value || todayS();
  const cat = addType === 'in' ? 'Income' : addCat, note = $('#aNote').value.trim().slice(0, 40), rep = $('#aRepeat').value;
  let msg;
  if (editId) { const x = state.txns.find(t => t.id === editId); const was = x && x.c; if (x) Object.assign(x, {d, t: addType, a, c: cat, n: note}); msg = 'Saved changes'; if (x && addType === 'out' && note && was !== cat) { B.learn(state, note, cat); msg += `\nSaved: "${note}" will be filed under ${cat} from now on.`; } }
  else if (rep) { B.addRecurring(state, {n: note || cat, a, t: addType, c: cat, freq: rep, start: d}); B.processRecurring(state); msg = `🔁 ${note || cat} added ${B.FREQ_LABEL[rep]}`; }
  else { if (addType === 'out' && note) B.learn(state, note, cat); state.txns.push({id: Math.random().toString(36).slice(2, 10), d, t: addType, a, c: cat, n: note}); msg = `${addType === 'in' ? 'Added +' : 'Added −'}${money(a)} ${note || cat}`; }
  view = d.slice(0, 7); $('#addSheet').close(); refresh(true);
  if (addType === 'out' && d.slice(0, 7) === todayS().slice(0, 7)) { const al = B.budgetAlerts(B.monthStats(state, view), [cat]); if (al.length) msg += '\n' + al[0]; }
  toast(msg, true);
});
document.querySelectorAll('dialog').forEach(d => d.addEventListener('click', e => { if (e.target === d) d.close(); }));

// chat
const CHIPS = ['Help', 'Summary', 'Can I buy…', 'My bills', 'My goals', 'Undo'];
$('#chips').innerHTML = CHIPS.map(c => `<button class="pill" type="button">${c}</button>`).join('');
$('#chips').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (/buy…/.test(b.textContent)) { $('#msg').value = 'Can I buy '; $('#msg').focus(); } else sendChat(b.textContent.replace(/^My /, '').toLowerCase()); });
$('#compose').addEventListener('submit', e => { e.preventDefault(); const t = $('#msg').value; $('#msg').value = ''; grow(); sendChat(t); });
$('#msg').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); $('#compose').requestSubmit(); } });
const grow = () => { const t = $('#msg'); t.style.height = 'auto'; t.style.height = Math.min(t.scrollHeight, 120) + 'px'; };
$('#msg').addEventListener('input', grow);

// plan
$('#rollSw').addEventListener('change', e => { snapshot(); state.settings = {...(state.settings || {}), rollover: e.target.checked, rolloverSince: e.target.checked ? (state.settings && state.settings.rolloverSince) || todayS().slice(0, 7) : (state.settings || {}).rolloverSince}; refresh(true); toast(e.target.checked ? 'Rollover on: unused budget will carry into next month' : 'Rollover off', true); });
$('#budRows').addEventListener('change', e => { const i = e.target.closest('[data-b]'); if (!i) return; snapshot(); state.budgets[i.dataset.b] = Math.max(0, Math.round((+i.value || 0) * 100) / 100); refresh(true); });
// goals sheet
const EMOJIS = ['🎯', '💻', '📱', '🎮', '🚗', '✈️', '🎓', '🚲', '👟', '🎟️', '🎁', '🛟', '📷', '🏠', '🎸', '⚽'];
let goalId = null, goalEmo = '🎯';
function openGoal(id, mode) {
  const g = (state.goals || []).find(x => x.id === id);
  goalId = g ? g.id : null; goalEmo = g ? (g.emoji || '🎯') : '🎯';
  $('#gsTitle').textContent = g ? g.name : 'New goal';
  $('#gsSub').textContent = g ? `${money(g.saved)} of ${money(g.target)} saved` : 'What are you saving for?';
  $('#gsEmoji').textContent = goalEmo;
  $('#gsMoney').hidden = !g || mode === 'edit'; $('#gsEdit').hidden = !!g && mode !== 'edit'; $('#gsDelete').hidden = !g;
  $('#gsAmt').value = ''; $('#gsName').value = g ? g.name : ''; $('#gsTarget').value = g ? g.target : ''; $('#gsSaved').value = g ? g.saved : '';
  renderEmojis();
  $('#goalSheet').showModal();
  setTimeout(() => (g && mode !== 'edit' ? $('#gsAmt') : $('#gsName')).focus(), 80);
}
function renderEmojis() { $('#gsEmojis').innerHTML = EMOJIS.map(e => `<button type="button" data-e="${e}" class="${e === goalEmo ? 'on' : ''}">${e}</button>`).join(''); $('#gsEmoji').textContent = goalEmo; }
$('#gsEmojis').addEventListener('click', e => { const b = e.target.closest('[data-e]'); if (b) { goalEmo = b.dataset.e; renderEmojis(); } });
$('#gsName').addEventListener('input', () => { if (!goalId && goalEmo === '🎯') { const e = B.goalEmoji($('#gsName').value); if (e !== '🎯') { goalEmo = e; renderEmojis(); } } });
document.addEventListener('click', e => { const b = e.target.closest('[data-goal]'); if (b) openGoal(b.dataset.goal, b.dataset.mode); });
$('#goalNew').addEventListener('click', () => openGoal(null, 'edit'));
$('#goalNew2').addEventListener('click', () => openGoal(null, 'edit'));
$('#gsEditBtn').addEventListener('click', () => openGoal(goalId, 'edit'));
$('#gsClose').addEventListener('click', () => $('#goalSheet').close());
function moveMoney(sign) {
  const g = state.goals.find(x => x.id === goalId); const v = Math.round(parseFloat(String($('#gsAmt').value).replace(/[^0-9.]/g, '')) * 100) / 100;
  if (!g || !(v > 0)) { $('#gsAmt').focus(); return; }
  snapshot(); g.saved = Math.max(0, Math.round((g.saved + sign * v) * 100) / 100);
  const was = g.saved - sign * v; $('#goalSheet').close(); refresh(true);
  if (sign > 0 && g.saved >= g.target && was < g.target) confetti();
  toast(`${g.emoji || '🎯'} ${sign > 0 ? 'Added' : 'Took out'} ${money(v)} ${sign > 0 ? 'to' : 'from'} ${g.name}` + (g.saved >= g.target && sign > 0 ? ' — goal reached! 🎉' : ''), true);
}
$('#gsAdd').addEventListener('click', () => moveMoney(1));
$('#gsTake').addEventListener('click', () => moveMoney(-1));
$('#goalForm').addEventListener('submit', e => {
  e.preventDefault();
  const name = $('#gsName').value.trim().slice(0, 30), target = Math.round(+$('#gsTarget').value * 100) / 100, sv = Math.max(0, Math.round((+$('#gsSaved').value || 0) * 100) / 100);
  if (!name) { $('#gsName').focus(); return; } if (!(target > 0)) { $('#gsTarget').focus(); return; }
  snapshot();
  const g = state.goals.find(x => x.id === goalId);
  if (g) Object.assign(g, {name, target, saved: sv, emoji: goalEmo});
  else { const n = B.addGoal(state, name, target, goalEmo); n.saved = sv; }
  $('#goalSheet').close(); refresh(true);
});
let gdArmed = false;
$('#gsDelete').addEventListener('click', e => {
  if (!gdArmed) { gdArmed = true; e.target.textContent = 'Tap again to delete'; setTimeout(() => { gdArmed = false; e.target.textContent = 'Delete goal'; }, 3000); return; }
  gdArmed = false; e.target.textContent = 'Delete goal'; snapshot(); state.goals = state.goals.filter(x => x.id !== goalId); $('#goalSheet').close(); refresh(true);
});
$('#exportBtn').addEventListener('click', () => {
  const blob = new Blob([JSON.stringify({...state, chat}, null, 2)], {type: 'application/json'});
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'budget-backup-' + todayS() + '.json';
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 3000);
});
$('#importFile').addEventListener('change', async e => {
  const f = e.target.files[0]; if (!f) return;
  try { const v = JSON.parse(await f.text()); if (!v || !Array.isArray(v.txns)) throw 0; chat = Array.isArray(v.chat) ? v.chat : []; delete v.chat; state = B.ensure({...B.fresh(), ...v}); renderChat(); refresh(true); alertBot(`Backup restored: ${state.txns.length} entries.`); }
  catch (err) { alertBot("That file didn't look like a Budget Bot backup."); }
  e.target.value = '';
});
function alertBot(t) { addMsg('bot', t); commit(); go('chat'); }
$('#clearChat').addEventListener('click', () => { chat = []; renderChat(); alertBot('Chat cleared. Your money data is still here.'); });
let armed = false;
$('#resetAll').addEventListener('click', e => {
  if (!armed) { armed = true; e.target.textContent = 'Tap again to erase everything'; setTimeout(() => { armed = false; e.target.textContent = 'Erase everything'; }, 4000); return; }
  armed = false; e.target.textContent = 'Erase everything'; state = B.fresh(); chat = []; view = todayS().slice(0, 7); renderChat(); refresh(true); alertBot('Everything erased. Start fresh — tap + or text me.');
});

// start
load();
if (!chat.length) chat.push({from: 'bot', ts: Date.now(), text: "Hello, I'm your budget assistant.\nTell me what you spend or earn, for example:\n• spent $12 on lunch\n• got paid $90\nYou can also ask:\n• can I buy $60 shoes?\nTap Help for the full list."});
B.ensure(state);
const autoPost = () => { const p = B.processRecurring(state); if (p.length) refresh(true); };
renderChat(); refresh(false); save(); go('home'); autoPost();
if (!(state.settings || {}).onboarded) { if (state.txns.length) { state.settings = {...(state.settings || {}), onboarded: true}; save(); } else startOnboarding(); }
document.addEventListener('visibilitychange', () => { if (!document.hidden) autoPost(); });

// hooks for cloud sync (sync.js)
window.BudgetApp = {
  getData: () => ({txns: state.txns, budgets: state.budgets, goals: state.goals || [], recurring: state.recurring || [], settings: state.settings || {}, learned: state.learned || {}, chat: chat.slice(-100), updatedAt: state.updatedAt || 0}),
  setData: d => {
    if (!d || !Array.isArray(d.txns)) return;
    state = {...B.fresh(), txns: d.txns, budgets: {...B.fresh().budgets, ...(d.budgets || {})}, goals: d.goals, goal: d.goal, recurring: Array.isArray(d.recurring) ? d.recurring : [], settings: d.settings || {}, learned: d.learned || {}, prev: null, updatedAt: d.updatedAt || Date.now()};
    B.ensure(state);
    if (Array.isArray(d.chat) && d.chat.length) chat = d.chat;
    save(); renderChat(); refresh(false);
  },
  wipeLocal: () => { state = B.fresh(); state.updatedAt = 0; chat = []; save(); renderChat(); refresh(false); },
  onChange: f => listeners.push(f),
};
window.dispatchEvent(new Event('budgetapp-ready'));
if ('serviceWorker' in navigator) window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
// pick the remembered category while typing a name
$('#aNote').addEventListener('input', () => { if (editId || addType !== 'out') return; const c = B.learnedCat(state, $('#aNote').value); if (c && c !== addCat) { addCat = c; renderCatGrid(); } });
}

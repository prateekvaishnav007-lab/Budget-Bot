// Budget Bot brain — understands your messages and does the math. No internet or AI needed.
(function (root) {
  const CATS = ['Food', 'Transport', 'Shopping', 'Fun', 'School', 'Subscriptions', 'Gifts', 'Other'];
  const DEFAULT_BUDGETS = { Food: 120, Transport: 40, Shopping: 60, Fun: 50, School: 30, Subscriptions: 15, Gifts: 25, Other: 20 };
  const KEYWORDS = {
    Food: /lunch|dinner|breakfast|food|snack|chips|candy|gum|soda|coffee|boba|tea\b|pizza|grocer|restaurant|burger|taco|starbucks|chipotle|mcdonald|chick|sushi|ramen|donut|ice cream|drink|meal|eat/i,
    Subscriptions: /spotify|netflix|subscription|icloud|youtube|hulu|disney|prime|apple music|xbox game pass|chatgpt|claude/i,
    Transport: /\bgas\b|uber|lyft|bus|train|parking|fare|car wash|clipper|bart|toll/i,
    School: /book|school|notebook|calculator|supplies|\bsat\b|exam|\bap\b|pens?\b|pencil|binder|tutor fee|class fee/i,
    Fun: /movie|game|concert|steam|bowling|arcade|ticket|robux|v-?bucks|skin|fun|party/i,
    Gifts: /gift|birthday|present|donat|flowers?|bouquet|card for|valentine/i,
    Shopping: /clothes|shoes|shirt|amazon|hoodie|jeans|target|mall|sneakers|jacket|makeup|phone case|headphones|airpods/i,
  };
  const INCOME = /\b(earned|earn|got paid|get paid|paid me|income|allowance|salary|paycheck|tips?|made|received|got \$|got \d|got (?:some )?money|from (?:mom|dad|grandma|grandpa|my (?:mom|dad|parents|grandma|grandpa|aunt|uncle)|work|my job)|gift|babysitting|tutoring|sold|refund|birthday money|cashback)\b/i;
  const EXPENSE = /\b(spent|spend|bought|buy|paid for|paid|cost|purchased|ordered)\b/i;
  const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

  // ---------- dates ----------
  const pad = n => String(n).padStart(2, '0');
  const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const today = now => ymd(now || new Date());
  const addDays = (s, n) => { const d = new Date(s + 'T12:00'); d.setDate(d.getDate() + n); return ymd(d); };
  const monthOf = s => s.slice(0, 7);
  const prevMonth = m => { const d = new Date(m + '-15T12:00'); d.setMonth(d.getMonth() - 1); return ymd(d).slice(0, 7); };

  function dateFrom(text, t) {
    const l = text.toLowerCase();
    if (/\byesterday\b/.test(l)) return addDays(t, -1);
    if (/\btoday\b/.test(l)) return t;
    const wd = l.match(/\b(?:last |on )?(sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/);
    if (wd) {
      const target = WEEKDAYS.indexOf(wd[1]);
      const cur = new Date(t + 'T12:00').getDay();
      let back = (cur - target + 7) % 7;
      if (back === 0) back = 7;
      return addDays(t, -back);
    }
    const md = l.match(/\b(?:on )?(\d{1,2})\/(\d{1,2})\b/);
    if (md) {
      const y = Number(t.slice(0, 4));
      const m = Number(md[1]), d = Number(md[2]);
      if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
        let s = y + '-' + pad(m) + '-' + pad(d);
        if (s > t) s = (y - 1) + '-' + pad(m) + '-' + pad(d);
        return s;
      }
    }
    return t;
  }

  function periodFrom(l, t) {
    if (/\btoday\b/.test(l)) return { from: t, to: t, label: 'today' };
    if (/\byesterday\b/.test(l)) { const y = addDays(t, -1); return { from: y, to: y, label: 'yesterday' }; }
    if (/\blast week\b/.test(l)) {
      const dow = new Date(t + 'T12:00').getDay();
      const start = addDays(t, -dow - 7);
      return { from: start, to: addDays(start, 6), label: 'last week' };
    }
    if (/\b(this week|week)\b/.test(l)) {
      const dow = new Date(t + 'T12:00').getDay();
      return { from: addDays(t, -dow), to: t, label: 'this week' };
    }
    if (/\blast month\b/.test(l)) {
      const m = prevMonth(monthOf(t));
      return { from: m + '-01', to: m + '-31', label: 'last month' };
    }
    if (/\b(all time|ever|total ever|overall)\b/.test(l)) return { from: '0000-00-00', to: '9999-12-31', label: 'all time' };
    return { from: monthOf(t) + '-01', to: monthOf(t) + '-31', label: 'this month' };
  }

  // ---------- helpers ----------
  const round = n => Math.round(n * 100) / 100;
  let CUR = '$';
  const setCurrency = c => { CUR = c || '$'; };
  const money = n => (n < 0 ? '-' : '') + CUR + Math.abs(n).toFixed(2).replace(/\.00$/, '').replace(/\B(?=(\d{3})+(?!\d))/g, ',').replace(/(\.\d*),/g, '$1');
  const newId = () => Math.random().toString(36).slice(2, 10);
  const learnKey = n => String(n || '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
  function learnedCat(state, text) {
    const L = state && state.learned; if (!L) return null;
    const k = learnKey(text); if (L[k]) return L[k];
    let best = null; for (const w in L) if (w.length >= 3 && new RegExp('\\b' + w.replace(/ /g, '\\s+') + '\\b').test(k) && (!best || w.length > best.length)) best = w;
    return best ? L[best] : null;
  }
  function learn(state, note, cat) {
    const k = learnKey(note); if (!k || k.length < 2 || !CATS.includes(cat)) return;
    state.learned = state.learned || {}; state.learned[k] = cat;
    const keys = Object.keys(state.learned); if (keys.length > 300) delete state.learned[keys[0]];
  }
  const guessCat = (s, state) => { const l = learnedCat(state, s); if (l) return l; let c0 = 'Other'; for (const c in KEYWORDS) if (KEYWORDS[c].test(s)) { c0 = c; break; } if ((c0 === 'Other' || c0 === 'Shopping') && /\b(for|to) (my )?(mom|mum|mother|dad|father|parents?|sister|brother|friend|bestie|girlfriend|boyfriend|gf|bf|grandma|grandpa|aunt|uncle|cousin|teacher)\b|\bmy (mom|mum|dad|sister|brother|friend|girlfriend|boyfriend|grandma|grandpa)\b/i.test(s)) c0 = 'Gifts'; return c0; };
  function catNamed(l) {
    for (const c of CATS) if (new RegExp('\\b' + c.toLowerCase().replace(/s$/, '') + 's?\\b').test(l)) return c;
    if (/\b(gas|uber|travel|transportation)\b/.test(l)) return 'Transport';
    if (/\b(clothes|clothing)\b/.test(l)) return 'Shopping';
    if (/\b(subs?|subscriptions?)\b/.test(l)) return 'Subscriptions';
    if (/\b(eating out|restaurants?|snacks?)\b/.test(l)) return 'Food';
    return null;
  }
  const NUM = '(\\d{1,3}(?:,\\d{3})+(?:\\.\\d{1,2})?|\\d+(?:\\.\\d{1,2})?)';
  const amountIn = s => { const m = s.match(new RegExp('[$€£₹¥]\\s?' + NUM + '|' + NUM + '\\s?(?:dollars?|dollas?|bucks|usd)|\\b' + NUM + '\\b', 'i')); return m ? { raw: m[0], value: Number((m[1] || m[2] || m[3]).replace(/,/g, '')) } : null; };

  function fresh() {
    return { txns: [], budgets: { ...DEFAULT_BUDGETS }, goals: [], recurring: [], prev: null };
  }
  function snapshot(state) { state.prev = JSON.stringify({ txns: state.txns, budgets: state.budgets, goals: state.goals || [], recurring: state.recurring || [], settings: state.settings || {} }); }
  // Bring older saved data up to date (single goal -> list of goals, etc.)
  function ensure(state) {
    if (!Array.isArray(state.txns)) state.txns = [];
    if (!Array.isArray(state.recurring)) state.recurring = [];
    if (!state.budgets) state.budgets = { ...DEFAULT_BUDGETS };
    if (!state.settings || typeof state.settings !== 'object') state.settings = {};
    if (!Array.isArray(state.goals)) state.goals = [];
    if (!state.goals.length && state.goal && state.goal.target) {
      {
        const net = state.txns.reduce((n, x) => n + (x.t === 'in' ? x.a : -x.a), 0);
        state.goals.push({ id: 'g1', name: state.goal.name || 'Savings goal', target: Number(state.goal.target) || 500, saved: round(Math.max(0, (state.goal.start || 0) + net)), emoji: goalEmoji(state.goal.name || '') });
      }
    }
    delete state.goal;
    return state;
  }

  function sumRange(state, from, to, cat) {
    let inc = 0, out = 0;
    for (const x of state.txns) {
      if (x.d < from || x.d > to) continue;
      if (x.t === 'in') inc += x.a;
      else if (!cat || x.c === cat) out += x.a;
    }
    return { inc: round(inc), out: round(out) };
  }
  // Category budgets for a month. With rollover on, unused money from earlier months carries forward (YNAB-style).
  function effBudgets(state, m) {
    const base = {}; for (const c of CATS) base[c] = Number(state.budgets[c]) || 0;
    if (!(state.settings && state.settings.rollover)) return base;
    const since = state.settings.rolloverSince || m;
    let cur = since < m ? since : m;
    const carry = {}; for (const c of CATS) carry[c] = 0;
    let guard = 0;
    while (cur < m && guard++ < 24) {
      const spent = {};
      for (const x of state.txns) if (x.t === 'out' && monthOf(x.d) === cur) spent[x.c] = (spent[x.c] || 0) + x.a;
      for (const c of CATS) carry[c] = Math.max(0, carry[c] + base[c] - (spent[c] || 0));
      cur = nextMonth(cur);
    }
    const out = {}; for (const c of CATS) out[c] = round(base[c] + carry[c]);
    return out;
  }
  const nextMonth = m => { const d = new Date(m + '-15T12:00'); d.setMonth(d.getMonth() + 1); return ymd(d).slice(0, 7); };
  function monthStats(state, m) {
    const by = {}; let inc = 0, out = 0;
    for (const x of state.txns) {
      if (monthOf(x.d) !== m) continue;
      if (x.t === 'in') inc += x.a; else { out += x.a; by[x.c] = (by[x.c] || 0) + x.a; }
    }
    const bud = effBudgets(state, m);
    const budget = round(CATS.reduce((s, c) => s + bud[c], 0));
    return { inc: round(inc), out: round(out), by, bud, budget, left: round(budget - out) };
  }
  const saved = state => round((state.goals || []).reduce((n, g) => n + (Number(g.saved) || 0), 0));
  const GOAL_EMOJI = [[/laptop|computer|pc|mac/, '💻'], [/phone|iphone|pixel/, '📱'], [/car\b/, '🚗'], [/trip|travel|vacation|flight/, '✈️'], [/college|school|tuition/, '🎓'], [/bike/, '🚲'], [/game|console|ps5|xbox|switch/, '🎮'], [/emergency|rainy/, '🛟'], [/concert|ticket/, '🎟️'], [/gift|christmas|birthday/, '🎁'], [/shoe|sneaker|clothes/, '👟'], [/camera/, '📷']];
  const goalEmoji = n => { for (const [re, e] of GOAL_EMOJI) if (re.test(n.toLowerCase())) return e; return '🎯'; };
  function findGoal(state, q) {
    q = (q || '').toLowerCase().replace(/\b(my|the|goal|fund|savings?)\b/g, ' ').replace(/\s+/g, ' ').trim();
    const gs = state.goals || [];
    if (!q) return null;
    return gs.find(g => g.name.toLowerCase() === q) || gs.find(g => g.name.toLowerCase().includes(q) || q.includes(g.name.toLowerCase())) || null;
  }
  function addGoal(state, name, target, emoji) {
    const g = { id: newId(), name: name.charAt(0).toUpperCase() + name.slice(1), target: round(target), saved: 0, emoji: emoji || goalEmoji(name) };
    state.goals.push(g); return g;
  }
  // Safe to spend = money left in your budget minus bills still due this month.
  function safeStats(state, t) {
    const m = monthOf(t), s = monthStats(state, m);
    const up = upcoming(state, addDays(t, 1), m + '-31').filter(u => u.r.t === 'out');
    const upBy = {}; let upTotal = 0;
    for (const u of up) { upBy[u.r.c] = (upBy[u.r.c] || 0) + u.r.a; upTotal += u.r.a; }
    return { ...s, up, upBy, upTotal: round(upTotal), safe: round(s.left - upTotal) };
  }

  // ---------- recurring bills & subscriptions ----------
  const FREQ_LABEL = { weekly: 'every week', monthly: 'every month', yearly: 'every year' };
  function advance(d, freq, day) {
    const dt = new Date(d + 'T12:00');
    if (freq === 'weekly') { dt.setDate(dt.getDate() + 7); return ymd(dt); }
    const y = dt.getFullYear() + (freq === 'yearly' ? 1 : 0), m = dt.getMonth() + (freq === 'monthly' ? 1 : 0);
    const last = new Date(y, m + 1, 0).getDate();
    return ymd(new Date(y, m, Math.min(day || dt.getDate(), last), 12));
  }
  // Post every recurring item that is due (up to today). Returns the new transactions.
  function processRecurring(state, now) {
    const t = today(now), posted = [];
    if (!Array.isArray(state.recurring)) state.recurring = [];
    const have = new Set(state.txns.map(x => x.id));
    for (const r of state.recurring) {
      let guard = 0;
      while (r.next <= t && guard++ < 120) {
        const id = 'r_' + r.id + '_' + r.next;
        if (!have.has(id)) { const x = { id, d: r.next, t: r.t, a: r.a, c: r.c, n: r.n, rec: r.id }; state.txns.push(x); posted.push(x); have.add(id); }
        r.next = advance(r.next, r.freq, r.day);
      }
    }
    return posted;
  }
  // Upcoming (not yet posted) occurrences between from and to.
  function upcoming(state, from, to) {
    const out = [];
    for (const r of state.recurring || []) {
      let d = r.next, guard = 0;
      while (d <= to && guard++ < 60) { if (d >= from) out.push({ r, d }); d = advance(d, r.freq, r.day); }
    }
    return out.sort((a, b) => a.d.localeCompare(b.d));
  }
  const MON = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  const shortDate = (d, t) => MON[Number(d.slice(5, 7)) - 1] + ' ' + Number(d.slice(8, 10)) + (t && d.slice(0, 4) !== t.slice(0, 4) ? ', ' + d.slice(0, 4) : '');
  const perMonth = r => round(r.freq === 'weekly' ? r.a * 52 / 12 : r.freq === 'yearly' ? r.a / 12 : r.a);
  function addRecurring(state, { n, a, t, c, freq, start }) {
    const r = { id: newId(), n, a: round(a), t, c, freq, next: start, day: Number(start.slice(8, 10)) };
    if (!Array.isArray(state.recurring)) state.recurring = [];
    state.recurring.push(r);
    return r;
  }
  function recurringList(state) {
    const rs = state.recurring || [];
    if (!rs.length) return 'No recurring bills yet. Add one like "spotify $10.99 every month" or "allowance $80 monthly".';
    const bills = rs.filter(r => r.t === 'out'), inc = rs.filter(r => r.t === 'in');
    const total = bills.reduce((s, r) => s + perMonth(r), 0);
    const line = r => `${r.t === 'in' ? '+' : '−'}${money(r.a)} ${r.n} · ${FREQ_LABEL[r.freq]} · next ${shortDate(r.next, today())}`;
    return [`Bills that repeat (${money(round(total))} a month):`, ...bills.map(line), ...(inc.length ? ['Income:', ...inc.map(line)] : []), 'To stop one, text "cancel spotify".'].join('\n');
  }

  // ---------- answers ----------
  const HELP = `Some things you can type:

LOG MONEY
• spent $12 on lunch
• got paid $90

ASK ME
• can I buy $60 shoes?
• how much can I spend today?
• am I on track?
• how much did I spend at Starbucks?
• how can I save money?
• I don't know my income

GOALS AND BILLS
• goal laptop 600 · add $20 to laptop
• spotify $10.99 every month

QUICK MATH
• 20% off $50 · split $60 between 3

You can also ask money questions, like "what is a credit score?" Made a mistake? Type "undo".`

  function summary(state, t) {
    const s = monthStats(state, monthOf(t));
    const over = CATS.filter(c => (s.by[c] || 0) > s.bud[c]);
    return [
      `This month`,
      `Money in: ${money(s.inc)}`,
      `Money out: ${money(s.out)}`,
      s.left >= 0 ? `Left in your budget: ${money(s.left)} of ${money(s.budget)}` : `Over your ${money(s.budget)} budget by ${money(-s.left)}`,
      over.length ? `Over budget: ${over.map(c => `${c} (by ${money(round(s.by[c] - s.bud[c]))})`).join(', ')}` : 'Nothing is over budget',
      ...(safeStats(state, t).upTotal ? [`Free to spend after bills: ${money(safeStats(state, t).safe)}`] : []),
      goalLine(state, t),
    ].filter(Boolean).join('\n');
  }
  function goalLine(state, t) {
    const gs = state.goals || [];
    if (!gs.length) return 'No savings goals yet. Start one like "goal laptop 600".';
    return gs.map(g => `${g.name}: ${money(g.saved)} of ${money(g.target)}` + (g.saved >= g.target ? ' (complete)' : ` (${Math.round(g.saved / g.target * 100)}%)`)).join('\n');
  }
  function list(state, t) {
    const rows = state.txns.filter(x => monthOf(x.d) === monthOf(t)).sort((a, b) => (b.d + b.id).localeCompare(a.d + a.id)).slice(0, 10);
    if (!rows.length) return 'Nothing logged this month yet. Try "spent $12 on lunch".';
    return 'Latest this month:\n' + rows.map(x => `${x.d.slice(5).replace('-', '/')}  ${x.t === 'in' ? '+' : '−'}${money(x.a)}  ${x.n || x.c}`).join('\n');
  }

  const BUY = /\bafford\b|\b(can|could|should|may|shall) i\b[^?.!]{0,30}\b(buy|get|spend|purchase|order|grab|pick up|cop|treat (myself|me)|pay for|go for)\b|\bis it (ok|okay|fine|smart|bad|a good idea) (to|if i)\b[^?.!]{0,20}\b(buy|get|spend)\b|\bi (want|wanna|need|would like|plan|am going|'?m going|'?m gonna|gonna) to (buy|get|purchase|order|cop)\b|\bi (want|wanna|need) (a |an |some |the |new )\b|\b(wanna|gonna|gotta|want to|need to|going to) (buy|get|cop|purchase|order)\b|\bthinking (of|about) (buying|getting)\b|\bworth (it|buying|getting)\b|\bshould i (spend|splurge)\b|\bdo i have enough (money )?(to|for)\b|\bis \$?\d+(?:\.\d+)?(?: dollars?| dollas?| bucks)?(?: for [^?.!]{1,30})? (too much|a lot|ok|okay|worth it|too expensive|reasonable)\b|\b(too much|too expensive|overpriced) for\b[^?.!]*\d/;

  function itemName(l, raw) {
    const name = l.replace(raw || '', ' ')
      .replace(/\b(can|could|should|may|i|afford|buy|buying|get|getting|purchase|order|grab|spend|splurge|want|wanna|need|would|like|plan|to|a|an|the|some|new|for|on|is|it|ok|okay|fine|smart|if|thinking|of|about|worth|me|my|right|now|this|month|week|today|please|that|costs?|dollars?|dollas?|bucks|usd|pair|of|go|going|gonna|just|really|enough|money|have|do|treat|myself|cop|pick|up|her|him|them|mom|mum|mother|dad|father|parents?|sister|brother|friend|bestie|girlfriend|boyfriend|gf|bf|grandma|grandpa|aunt|uncle|cousin|teacher|crush|too|much|lot|bad|good|idea|am|im)\b/g, ' ')
      .replace(/[?$.,!]/g, ' ').replace(/\s+/g, ' ').trim();
    return name ? name.charAt(0).toUpperCase() + name.slice(1) : '';
  }

  function affordCheck(l, state, t) {
    const amt = amountIn(l);
    const item = itemName(l, amt && amt.raw);
    if (!amt || !(amt.value > 0)) return `How much does it cost? Try "can I buy ${item ? item.toLowerCase() : 'shoes'} for $60?"`;
    const price = round(amt.value);
    let cat = catNamed(l) || guessCat(l, state);
    if (cat === 'Other' && !/\bother\b/.test(l)) cat = 'Shopping';
    const s = safeStats(state, t), dl = daysLeftIn(t);
    const catBudget = s.bud[cat] || 0;
    const catLeft = round(catBudget - (s.by[cat] || 0) - (s.upBy[cat] || 0));
    const left = s.safe, afterLeft = round(left - price), overBy = round(price - Math.max(0, catLeft));
    const sv = saved(state), resets = `Your budget resets in ${plural(dl.left, 'day')}.`;
    if (price <= catLeft && afterLeft >= 0)
      return `Yes, you can buy it.\nYou'll have ${money(afterLeft)} left this month (${money(round(catLeft - price))} for ${cat}).`;
    if (price <= left && catLeft > 0 && overBy <= Math.max(20, left * 0.25))
      return `Yes, but it's tight.\nIt puts ${cat} ${money(overBy)} over budget. You'll have ${money(afterLeft)} left overall.`;
    if (price <= left)
      return catLeft <= 0 ? `No, not this month.\nYour ${cat} budget is already used up. ${resets}` : `No, not this month.\nIt's ${money(overBy)} more than your ${cat} budget allows. ${resets}`;
    if (price <= s.budget)
      return `No, not right now.\nYou only have ${money(Math.max(0, left))} left this month. ${resets}`;
    const need = round(price - sv), pace = round(s.inc - s.out), name = (item || 'it').toLowerCase();
    const plan = need <= 0 ? `Your savings (${money(sv)}) could cover it, but it would use most of them.`
      : `Save up for it: ${money(need)} to go` + (pace > 0 ? `, about ${plural(Math.ceil(need / pace), 'month')} at your current pace.` : '.') + (findGoal(state, name) ? '' : `\nStart a goal: "goal ${name} ${price}"`);
    return `No, it costs more than your monthly budget.\n${plan}`;
  }

  function answerQuestion(l, state, t) {
    const s = monthStats(state, monthOf(t));
    if (BUY.test(l)) return affordCheck(l, state, t);
    if (/\bbalance\b|how much (money )?(do i have|have i got)|what do i have\b|how much money i have/.test(l)) {
      const all = (state.txns || []).filter(x => x.d <= t).reduce((a, x) => a + (x.t === 'in' ? x.a : -x.a), 0);
      const net = round(s.inc - s.out);
      return [`Your balance is ${money(round(all))}.`,
        `This month: ${money(s.inc)} in, ${money(s.out)} out. ` + (s.left >= 0 ? `${money(s.left)} left in your budget.` : `${money(-s.left)} over budget.`)].join('\n');
    }
    if (/over ?spend|over budget|too much|where.*(money|spend)/.test(l)) {
      const over = CATS.filter(c => (s.by[c] || 0) > s.bud[c]);
      const top = Object.entries(s.by).sort((a, b) => b[1] - a[1])[0];
      if (over.length) return `You're over in ${over.map(c => `${c} by ${money(round(s.by[c] - s.bud[c]))}`).join(' and ')}.` + (top ? ` Your biggest category is ${top[0]} (${money(top[1])}).` : '');
      return `Nothing is over budget this month.` + (top ? ` Your biggest category is ${top[0]} at ${money(top[1])}.` : '');
    }
    if (/\b(biggest|most|top)\b/.test(l)) {
      const top = Object.entries(s.by).sort((a, b) => b[1] - a[1]).slice(0, 3);
      return top.length ? `Most spending this month: ${top.map(([c, v]) => `${c} ${money(v)}`).join(', ')}.` : 'No spending logged this month yet.';
    }
    if (/\b(left|remaining|budget left)\b/.test(l)) {
      const cat = catNamed(l);
      if (cat) { const lf = round(s.bud[cat] - (s.by[cat] || 0)); return lf >= 0 ? `${cat}: ${money(lf)} left of ${money(s.bud[cat])} this month.` : `${cat}: you're ${money(-lf)} over your ${money(s.bud[cat])} budget this month.`; }
      const ss = safeStats(state, t);
      return (s.left >= 0 ? `You have ${money(s.left)} left to spend this month` : `You're ${money(-s.left)} over budget this month`) + ` (budget ${money(s.budget)}, spent ${money(s.out)}).` + (ss.upTotal ? ` After ${money(ss.upTotal)} of bills due later this month, you have ${money(ss.safe)} free to spend.` : '');
    }
    if (/\b(save|saved|saving|goal)\b/.test(l)) return goalLine(state, t);
    if (/\b(earn|earned|make|made|income|paid)\b/.test(l)) {
      const p = periodFrom(l, t); const r = sumRange(state, p.from, p.to);
      return `You earned ${money(r.inc)} ${p.label}.`;
    }
    if (/\b(spend|spent|cost|pay)\b/.test(l)) {
      const p = periodFrom(l, t); const cat = catNamed(l); const r = sumRange(state, p.from, p.to, cat);
      return `You spent ${money(r.out)}${cat ? ' on ' + cat : ''} ${p.label}.`;
    }
    if (/\b(budget|budgets)\b/.test(l)) {
      return 'Monthly budgets:\n' + CATS.map(c => `${c}: ${money(s.bud[c])}${s.bud[c] !== (state.budgets[c] || 0) ? ' incl. rollover' : ''} (spent ${money(s.by[c] || 0)})`).join('\n');
    }
    return null;
  }

  // ---------- everything else people ask ----------
  const RECIP = /\b(for |to )?(my )?(mom|mum|mother|dad|father|parents?|sister|brother|sis|bro|friend|bestie|girlfriend|boyfriend|gf|bf|grandma|grandpa|aunt|uncle|cousin|teacher|crush)\b/;
  const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  function daysLeftIn(t) { const m = monthOf(t); const dim = new Date(Number(m.slice(0, 4)), Number(m.slice(5, 7)), 0).getDate(); return { dim, left: dim - Number(t.slice(8, 10)) + 1, day: Number(t.slice(8, 10)) }; }
  const CONCEPTS = [
    [/50.?30.?20/, 'The 50/30/20 rule: spend about half your money on things you need, 30% on things you want, and save 20%.'],
    [/emergency fund/, 'An emergency fund is money you save for surprises, like a broken phone. Even $100 is a good start.'],
    [/credit score|fico/, 'A credit score is a number from 300 to 850. It shows banks how well you pay back money you borrow. Paying on time helps it the most.'],
    [/compound interest/, 'Compound interest means you earn interest on your interest too. Example: $100 at 5% a year becomes about $163 after 10 years without adding more.'],
    [/\bapr\b/, 'APR is how much extra you pay each year when you borrow money. Credit cards often charge 20% or more, so pay the full amount every month.'],
    [/high.?yield|savings account/, 'A savings account holds money you don\'t plan to spend soon and pays some interest. High-yield savings accounts, often at online banks, usually pay more than regular ones.'],
    [/credit card/, 'A credit card lets you borrow up to a limit and pay later. Paying the full balance every month avoids interest and builds your credit score.'],
    [/debit card/, 'A debit card spends money straight from your bank account. You can\'t go into debt with it (unless overdraft is on), but it doesn\'t build credit.'],
    [/roth|\bira\b/, 'A Roth IRA is a savings account for when you\'re older. Money you put in can grow, and you don\'t pay tax when you take it out later. You need a job to put money in.'],
    [/index fund|etf|stock|invest/, 'Investing means buying things like small pieces of companies (stocks). They can grow, but they can also go down. Many people start with index funds, which own a little of many companies.'],
    [/inflation/, 'Inflation is prices rising over time, so the same money buys a bit less each year.'],
    [/w-?4|w-?2|tax(es)? (on|from) (my )?(pay|paycheck)|paycheck tax/, 'Some of your paycheck goes to taxes, so you take home less than hours × pay. A W-4 is a form for your boss about taxes. A W-2 shows what you earned in a year.'],
    [/needs? (vs|versus|and|or) wants?/, 'Needs are things you must pay for, like food and transport. Wants are nice-to-haves, like new shoes or games. Covering needs first makes budgeting easier.'],
    [/envelope/, 'Envelope budgeting gives each kind of spending a set amount. When it runs out, you stop spending there. The budgets in this app work the same way.'],
    [/zero.?based/, 'Zero-based budgeting means you give every dollar a job, like spending or saving, until none are left over.'],
    [/net worth/, 'Net worth is what you own minus what you owe.'],
    [/\b(a )?budget\b/, 'A budget is a plan for your money. It says how much you can spend on each thing and how much to save.'],
    [/\b(debt|loan)\b/, 'Debt is money you borrowed and have to pay back, usually with extra (interest).'],
    [/\binterest\b/, 'Interest is extra money. Banks pay it to you when you save, and you pay it when you borrow.'],
  ];
  const JOKES = ['Why did the dollar break up with the budget? It needed more space to spend.', 'My wallet is like an onion. Opening it makes me cry.', 'I told my budget a joke. It didn\'t have room to laugh.'];

  function noteSearch(state, from, to, q) {
    const k = learnKey(q); let sum = 0, n = 0;
    for (const x of state.txns) if (x.t === 'out' && x.d >= from && x.d <= to && learnKey(x.n).includes(k)) { sum += x.a; n++; }
    return { sum: round(sum), n };
  }

  function extra(l, state, t) {
    l = l.replace(/(\d)\s?percent\b/g, '$1%');
    const s = monthStats(state, monthOf(t)), dl = daysLeftIn(t);
    const asks = /\?$/.test(l) || /^(what|whats|what's|how|why|explain|define|tell me|is|are|do|does|should|can|could|when|who|which|where)\b/.test(l);
    if (/^(thanks|thank you|thx|ty|tysm|appreciate it|thank u)\b/.test(l)) return 'You\'re welcome.';
    if (/^(ok|okay|k|kk|cool|nice|great|awesome|got it|sounds good|yes|yeah|yep|no|nope|nah|alright|bet|lol|lmao|haha)$/.test(l)) return 'Okay. Let me know if you need anything else.';
    if (/^(hi|hey|hello|yo|sup|hiya|good (morning|afternoon|evening)|what'?s up|wassup)\b/.test(l) && l.split(' ').length <= 4) return `Hi. You have ${money(Math.max(0, s.left))} left in your budget this month. What can I help with?`;
    if (/who are you|what are you|are you (a )?(bot|ai|real|human|robot)|your name/.test(l)) return 'I\'m Budget Bot. I log your spending, track your budget and goals, and answer money questions. Everything stays on your phone.';
    if (/^how are you|how'?s it going|how r u/.test(l)) return `Doing well. You have ${money(Math.max(0, s.left))} left this month.`;
    if (/joke|make me laugh|something funny/.test(l)) return JOKES[Math.floor(Math.random() * JOKES.length)];
    if (/what('?s| is) (the )?(date|day)|what day is it|today'?s date/.test(l)) return `Today is ${new Date(t + 'T12:00').toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}.`;
    if (/\b(erase|delete|clear|reset|wipe) (all|everything|my data|all my data)\b/.test(l)) return 'To erase everything, open Settings (the gear icon) and tap "Erase everything". Save a backup first in case you want it back.';
    if (/\b(export|backup|back up|download|csv|spreadsheet)\b/.test(l)) return 'Open Settings (the gear icon) to save your info as a spreadsheet or a backup file.';
    if (/\b(log ?in|sign ?in|sync|other phone|new phone)\b/.test(l)) return 'Open Settings (the gear icon) and sign in. Then your info shows up on any phone where you sign in.';
    if (/\b(broke|stressed|worried|anxious|panic|overwhelmed|no money|can'?t afford anything)\b/.test(l)) {
      const top = Object.entries(s.by).sort((a, b) => b[1] - a[1])[0];
      return `Money stress is normal, and tracking it is a good first step. You have ${money(Math.max(0, s.left))} left this month` + (top ? `, and ${top[0]} is your biggest spending area (${money(top[1])}). Cutting back there is the quickest win.` : '.');
    }

    // calculator
    let m = l.match(/(\d+(?:\.\d+)?)\s?% (of|off)(?: of)? \$?(\d+(?:\.\d+)?)/);
    if (m) { const p = Number(m[1]), v = Number(m[3]), part = round(v * p / 100); return m[2] === 'of' ? `${p}% of ${money(v)} is ${money(part)}.` : `${money(v)} with ${p}% off is ${money(round(v - part))}. You save ${money(part)}.`; }
    m = l.match(/\btip (?:on|for) (?:a )?\$?(\d+(?:\.\d+)?)/) || l.match(/(?:what'?s|how much(?: is)?|calculate) (?:the |a )?tip.*?\$?(\d+(?:\.\d+)?)/);
    if (m) { const v = Number(m[1]); return `Tip on ${money(v)}: 15% is ${money(round(v * .15))}, 18% is ${money(round(v * .18))}, 20% is ${money(round(v * .2))}.`; }
    m = l.match(/split \$?(\d+(?:\.\d+)?) (?:between|among|with|by|for|into|in) (\d+)/);
    if (m) { const v = Number(m[1]), n = Number(m[2]); if (n > 0) return `${money(v)} split ${n} ways is ${money(round(v / n))} each.`; }
    m = l.match(/\$?(\d+(?:\.\d+)?) (?:with|plus|after|incl\.?|including) tax/);
    if (m) { const v = Number(m[1]); return `With about 9% sales tax, ${money(v)} comes to about ${money(round(v * 1.09))}. Rates vary by city.`; }
    m = l.match(/hours?.*?\$?(\d+(?:\.\d+)?)\b.*?\bat \$?(\d+(?:\.\d+)?)\s?(?:\/|an |a |per )?\s?(?:hr|hour)/);
    if (m) { const v = Number(m[1]), r = Number(m[2]); if (r > 0) return `At ${money(r)}/hour, ${money(v)} takes about ${Math.ceil(v / r * 10) / 10} hours of work (before taxes).`; }
    if (/how many hours/.test(l)) return 'Tell me the price and your pay, like "how many hours for $200 at $16/hr".';
    const expr = l.replace(/^(what'?s|what is|calc(ulate)?|solve|=)\s*/, '').replace(/[?=]/g, '').replace(/\bx\b|×/g, '*').replace(/÷/g, '/').replace(/\bplus\b/g, '+').replace(/\bminus\b/g, '-').replace(/\btimes\b/g, '*').replace(/\bdivided by\b/g, '/').replace(/\$/g, '').trim();
    if (/^[\d\s.+\-*/()]+$/.test(expr) && /\d\s*[+\-*/]\s*[\d(]/.test(expr) && expr.length < 60) {
      try { const v = Function('"use strict";return (' + expr + ')')(); if (isFinite(v)) return `${expr.replace(/\*/g, '×')} = ${round(v)}`; } catch (e) {}
    }

    // spending at a store / on an item: "how much did i spend at starbucks"
    m = l.match(/spen[dt](?: in total| total)? (?:at|on|for) ([a-z0-9' ]+?)(?: (?:this|last) (?:week|month)| today| yesterday| ever| all time)?\??$/);
    if (m && !catNamed(m[1]) && !/^(me|it|that|this|stuff|things)$/.test(m[1].trim())) {
      const p = periodFrom(l, t), r = noteSearch(state, p.from, p.to, m[1]);
      return r.n ? `You spent ${money(r.sum)} on ${m[1].trim()} ${p.label} (${plural(r.n, 'time')}).` : `I don't see anything for "${m[1].trim()}" ${p.label}.`;
    }

    // what did I buy
    if (/what did i (buy|get|spend (money )?on)|what have i (bought|spent)|show (me )?(my )?(purchases|spending|transactions)|list (my )?(purchases|spending)/.test(l)) {
      const p = periodFrom(l, t); const xs = state.txns.filter(x => x.t === 'out' && x.d >= p.from && x.d <= p.to).sort((a, b) => b.d.localeCompare(a.d));
      if (!xs.length) return `No purchases ${p.label}.`;
      return `${p.label.charAt(0).toUpperCase() + p.label.slice(1)}:\n` + xs.slice(0, 8).map(x => `${x.n || x.c} ${money(x.a)}`).join('\n') + (xs.length > 8 ? `\n...and ${xs.length - 8} more` : '') + `\nTotal: ${money(round(xs.reduce((a, x) => a + x.a, 0)))}`;
    }
    // averages per week / month
    if (/spend/.test(l) && /\b(a|per|each|every) (week|day)\b|\bweekly\b/.test(l) && /how much/.test(l)) {
      const cat = catNamed(l); const r = sumRange(state, monthOf(t) + '-01', t, cat).out; const wk = /week/.test(l);
      const v = round(r / dl.day * (wk ? 7 : 1));
      return `You spend about ${money(v)} a ${wk ? 'week' : 'day'}${cat ? ' on ' + cat : ''}, based on this month.`;
    }
    // per day / this week
    if (/how much (can|should|could) i spend (today|per day|a day|each day|daily)|daily (budget|limit)|per day/.test(l)) {
      const ss = safeStats(state, t); const per = Math.max(0, Math.floor(ss.safe / dl.left));
      return ss.safe > 0 ? `About ${money(per)} a day for the next ${plural(dl.left, 'day')}.` : `Nothing left to spend this month. Your budget resets in ${plural(dl.left, 'day')}.`;
    }
    if (/how much (can|should|could) i spend this week/.test(l)) {
      const ss = safeStats(state, t); const per = Math.max(0, ss.safe / dl.left);
      return `About ${money(Math.floor(per * Math.min(7, dl.left)))} this week.`;
    }
    if (/how much (can|should|could) i (still )?spend\b/.test(l) && !amountIn(l)) {
      const ss = safeStats(state, t); return ss.safe > 0 ? `You can spend ${money(ss.safe)} more this month.` : `You're out of budget for this month. It resets in ${plural(dl.left, 'day')}.`;
    }

    // on track / pace
    if (/on track|am i (doing )?(ok|okay|good|well|bad|fine|alright)|how('?m| am) i doing|overspending\?|spending too (much|fast)/.test(l)) {
      if (!s.budget) return 'Set your budgets first in the Plan tab.';
      const used = Math.round(s.out / s.budget * 100), time = Math.round((dl.day) / dl.dim * 100);
      if (s.out > s.budget) return `You're over budget by ${money(round(s.out - s.budget))}. Try to hold off on extras until the month resets in ${plural(dl.left, 'day')}.`;
      return used <= time + 5 ? `Yes, you're on track. You've used ${used}% of your budget and ${time}% of the month has passed.` : `You're spending a bit fast. You've used ${used}% of your budget, but only ${time}% of the month has passed.`;
    }

    // compare with last month
    if (/compare|vs\.? last|versus last|(more|less) than last|than last month|last month vs/.test(l)) {
      const pm = prevMonth(monthOf(t)); const cat = catNamed(l);
      const cur = sumRange(state, monthOf(t) + '-01', t, cat).out;
      const prevSame = sumRange(state, pm + '-01', pm + '-' + String(Math.min(dl.day, 28)).padStart(2, '0'), cat).out;
      const diff = round(cur - prevSame);
      if (!sumRange(state, pm + '-01', pm + '-31').out) return `No spending logged last month, so there's nothing to compare yet. This month so far: ${money(cur)}.`;
      return `${cat ? cat + ' spending' : 'Spending'} so far: ${money(cur)} this month vs ${money(prevSame)} by this point last month. ` + (diff === 0 ? 'About the same.' : diff > 0 ? `That's ${money(diff)} more.` : `That's ${money(-diff)} less.`);
    }

    // biggest purchase / average / count
    if (/biggest (purchase|expense|buy|thing|spend)|most expensive|largest (purchase|expense)/.test(l)) {
      const p = periodFrom(l, t); const x = state.txns.filter(x => x.t === 'out' && x.d >= p.from && x.d <= p.to).sort((a, b) => b.a - a.a)[0];
      return x ? `The most you spent on one thing ${p.label}: ${x.n || x.c}, ${money(x.a)} on ${shortDate(x.d, t)}.` : `No purchases ${p.label} yet.`;
    }
    if (/\b(average|avg)\b/.test(l)) {
      const avg = round(s.out / dl.day); return `You've averaged ${money(avg)} a day this month (${money(s.out)} over ${plural(dl.day, 'day')}).`;
    }
    if (/how many (purchases|transactions|times)/.test(l)) {
      const p = periodFrom(l, t); const n = state.txns.filter(x => x.t === 'out' && x.d >= p.from && x.d <= p.to).length; return `You bought ${plural(n, 'thing')} ${p.label}.`;
    }

    // bills & subscriptions
    if (/next bill|what'?s due|due (soon|next)|upcoming (bills?|payments?)|when.*(bill|subscription).*(due|charge)/.test(l)) {
      const u = upcoming(state, t, addDays(t, 45)).filter(x => x.r.t === 'out');
      return u.length ? `Next up: ${u.slice(0, 3).map(x => `${x.r.n} ${money(x.r.a)} on ${shortDate(x.d, t)}`).join(', ')}.` : 'No bills coming up. Add one like "spotify $10.99 every month".';
    }
    if (/how much.*(subscriptions?|bills|recurring)|(subscriptions?|bills) (cost|total)/.test(l)) {
      const bills = (state.recurring || []).filter(r => r.t === 'out'); const tot = round(bills.reduce((a, r) => a + perMonth(r), 0));
      return bills.length ? `Your bills that repeat cost about ${money(tot)} a month (${plural(bills.length, 'bill')}).` : 'You have no recurring bills set up.';
    }

    // goal timing
    if (/when (will|can|could|do|would) i (reach|hit|get|finish|afford|have enough|be able)|how long (until|till|til|to|before|will it take)/.test(l)) {
      const named = (state.goals || []).find(g => l.includes(g.name.toLowerCase())); const g = named || (!amountIn(l) && (state.goals || []).length === 1 ? state.goals[0] : null);
      const pace = round(s.inc - s.out);
      const amt = amountIn(l); const target = g ? g.target - g.saved : amt ? amt.value - saved(state) : null;
      if (target == null) return (state.goals || []).length ? `Which goal? You have: ${state.goals.map(x => x.name).join(', ')}.` : 'Tell me the price, like "how long to save $300?"';
      if (target <= 0) return g ? `You've already reached your ${g.name} goal.` : 'Your savings already cover it.';
      if (pace <= 0) return `You need ${money(round(target))} more. This month you've spent as much as you've earned, so try setting aside a fixed amount each week.`;
      return `You need ${money(round(target))} more. At about ${money(pace)} a month, that's roughly ${plural(Math.ceil(target / pace), 'month')}.`;
    }

    // saving advice
    if (/(how|where) (can|do|should|could) i (save|cut|spend less)|cut back|save (more|money)|spend less|tips?\b|advice|help me (save|budget)|how much should i save|what should i do with (my )?money|how (do|can) i budget/.test(l)) {
      const top = Object.entries(s.by).sort((a, b) => b[1] - a[1])[0];
      const small = state.txns.filter(x => x.t === 'out' && monthOf(x.d) === monthOf(t) && x.a < 10);
      const subs = round((state.recurring || []).filter(r => r.t === 'out').reduce((a, r) => a + perMonth(r), 0));
      const tips = [];
      if (top) tips.push(`Your biggest area is ${top[0]} (${money(top[1])}). Cutting it by 20% saves about ${money(round(top[1] * .2))} a month.`);
      if (small.length >= 3) tips.push(`${plural(small.length, 'small buy')} under $10 added up to ${money(round(small.reduce((a, x) => a + x.a, 0)))}.`);
      if (subs) tips.push(`Your monthly bills (like Spotify) cost ${money(subs)}. Stop any you don't use.`);
      tips.push(s.inc > 0 ? `A common goal is saving 20% of what you earn. For you that's about ${money(round(s.inc * .2))} this month.` : 'A common goal is saving 20% of what you earn.');
      return tips.slice(0, 3).join('\n');
    }

    // a category or "how's my food budget"
    const cat = catNamed(l);
    if (cat && (l.split(' ').length <= 3 || /budget|doing|status|left|how'?s|how is/.test(l)) && !/^(what|explain|define)\b/.test(l) && !amountIn(l)) {
      const lf = round(s.bud[cat] - (s.by[cat] || 0));
      return lf >= 0 ? `${cat}: ${money(s.by[cat] || 0)} spent, ${money(lf)} left of ${money(s.bud[cat])}.` : `${cat}: ${money(s.by[cat] || 0)} spent, ${money(-lf)} over your ${money(s.bud[cat])} budget.`;
    }
    // money concepts
    if (asks || /^(what|explain|define)/.test(l)) for (const [re, a] of CONCEPTS) if (re.test(l) && !(re.source.includes('budget') && /my budget|budget left/.test(l))) return a;

    return null;
  }
  const FALLBACK = 'Please keep it about your money. I can help with your spending, budget, goals and money questions. For example:\n• spent $12 on lunch\n• can I buy $40 shoes?\n• how much is left?';

  // ---------- main ----------
  function respond(text, state, now) {
    const t = today(now);
    ensure(state);
    const l = text.trim().toLowerCase().replace(/[.!]+$/, '');
    if (!l) return { reply: 'Say something like "spent $12 on lunch".', changed: false };

    if (/\b(don'?t|do not|dont|not sure|no idea|idk)\b.*\b(salary|income|pay|paycheck|how much (money )?i (get|make|earn))\b|\b(figure out|calculate|estimate|find out)\b.*\b(salary|income|how much (money )?i (get|make|earn))\b/.test(l))
      return { reply: "No problem. I'll ask a few quick questions (allowance, job and side money) and add it up for you.", changed: false, action: 'estimate' };
    if (/^(help|start|\?|commands|what can you do|what do you do|how does this work|how do i use (this|you))\b/.test(l)) return { reply: HELP, changed: false };
    if (/^(summary|total|totals|status|overview|how am i doing)\??$/.test(l)) return { reply: summary(state, t), changed: false };
    if (/^(list|history|recent|show (me )?(my )?(spending|transactions))$/.test(l)) return { reply: list(state, t), changed: false };
    if (l === 'undo') {
      if (!state.prev) return { reply: 'Nothing to undo.', changed: false };
      const old = JSON.parse(state.prev);
      state.txns = old.txns; state.budgets = old.budgets; if (old.goals) state.goals = old.goals; if (old.recurring) state.recurring = old.recurring; if (old.settings) state.settings = old.settings; state.prev = null;
      return { reply: 'Last change undone.', changed: true };
    }
    if (/^(delete|remove|undo) (the )?last( one| entry| thing)?$/.test(l)) {
      if (!state.txns.length) return { reply: 'There is nothing to delete.', changed: false };
      snapshot(state);
      const x = state.txns.pop();
      return { reply: `Deleted ${x.t === 'in' ? '+' : '−'}${money(x.a)} ${x.n || x.c}.`, changed: true };
    }

    // goals: list / delete / add money / take money
    if (/^(goals|my goals|savings|my savings|savings goals)\??$/.test(l)) return { reply: goalLine(state, t) + (state.goals.length ? `\nTotal saved: ${money(saved(state))}. Add money like "add $20 to ${state.goals[0].name.toLowerCase()}".` : ''), changed: false };
    let gm = l.match(/^(?:delete|remove|cancel) (?:the |my )?(?:goal|savings goal) (?:for )?(.+)$/) || l.match(/^(?:delete|remove) (?:the |my )?(.+?) goal$/);
    if (gm) {
      const g = findGoal(state, gm[1]);
      if (!g) return { reply: `I couldn't find a goal called "${gm[1]}". Text "goals" to see them.`, changed: false };
      snapshot(state); state.goals = state.goals.filter(x => x !== g);
      return { reply: `Deleted the ${g.name} goal.`, changed: true };
    }
    gm = l.match(/^(?:add|put|move|deposit|transfer|stash|save) \$?(\d+(?:\.\d{1,2})?)(?: dollars| bucks)? (?:to|in|into|toward|towards|on)(?: my| the)? (.+?)(?: goal| fund)?$/);
    if (gm) {
      const g = findGoal(state, gm[2]) || (state.goals.length === 1 && /^(savings?|goal)$/.test(gm[2].trim()) ? state.goals[0] : null);
      if (!g) return { reply: state.goals.length ? `Which goal? You have: ${state.goals.map(x => x.name).join(', ')}.` : `You don't have a goal yet. Start one like "goal ${gm[2]} 300".`, changed: false };
      snapshot(state); g.saved = round(g.saved + Number(gm[1]));
      const left = round(g.target - g.saved);
      return { reply: `Added ${money(Number(gm[1]))} to ${g.name}.\n${money(g.saved)} of ${money(g.target)} (${Math.min(100, Math.round(g.saved / g.target * 100))}%)` + (left <= 0 ? ' Goal reached.' : ` · ${money(left)} to go.`), changed: true };
    }
    gm = l.match(/^(?:take|withdraw|remove|use|pull) \$?(\d+(?:\.\d{1,2})?)(?: dollars| bucks)? (?:out )?(?:from|of|out of)(?: my| the)? (.+?)(?: goal| fund)?$/);
    if (gm) {
      const g = findGoal(state, gm[2]);
      if (!g) return { reply: `Which goal? You have: ${state.goals.map(x => x.name).join(', ') || 'none yet'}.`, changed: false };
      snapshot(state); g.saved = round(Math.max(0, g.saved - Number(gm[1])));
      return { reply: `Removed ${money(Number(gm[1]))} from ${g.name}. Now ${money(g.saved)} of ${money(g.target)}.`, changed: true };
    }

    // recurring: list / cancel / add
    if (/^(subscriptions|subs|bills|recurring|my bills|my subscriptions|upcoming bills|upcoming)\??$/.test(l)) return { reply: recurringList(state), changed: false };
    let mm = l.match(/^(?:cancel|stop|remove|delete|end) (?:my |the )?(?:recurring |subscription (?:to |for )?)?(.+?)(?: subscription| bill| recurring)?$/);
    if (mm && !/^(the )?last/.test(mm[1])) {
      const q = mm[1].trim();
      const r = (state.recurring || []).find(x => x.n.toLowerCase().includes(q) || q.includes(x.n.toLowerCase()));
      if (r) { snapshot(state); state.recurring = state.recurring.filter(x => x !== r); return { reply: `Stopped ${r.n} (${money(r.a)} ${FREQ_LABEL[r.freq]}). Past payments stay in your history.`, changed: true }; }
      if (/^(cancel|stop|end)/.test(l)) return { reply: `I couldn't find a recurring bill called "${q}". Text "bills" to see them.`, changed: false };
    }
    const fm = l.match(/\b(every|each|per|a|\/)\s*(week|month|year)\b|\b(weekly|monthly|yearly|annually)\b/);
    if (fm && amountIn(l) && !/\?$/.test(l) && !/^(can|could|should|how|what)\b/.test(l)) {
      const freq = (fm[2] || fm[3]).replace(/^(annually|year)$/, 'yearly').replace(/^week$/, 'weekly').replace(/^month$/, 'monthly');
      const amt = amountIn(l);
      const isIn = INCOME.test(l) && !/\b(spent|bought|paid for|cost)\b/.test(l);
      let start = t;
      const dm = l.match(/\bon the (\d{1,2})(?:st|nd|rd|th)?\b/);
      if (dm && freq === 'monthly') {
        const want = Math.min(28, Math.max(1, Number(dm[1])));
        const d = new Date(t + 'T12:00'); if (d.getDate() > want) d.setMonth(d.getMonth() + 1); d.setDate(want); start = ymd(d);
      } else if (/yesterday|sunday|monday|tuesday|wednesday|thursday|friday|saturday|\d{1,2}\/\d{1,2}/.test(l)) start = dateFrom(l, t);
      const named = catNamed(l);
      let c = isIn ? 'Income' : (named || guessCat(l));
      if (!isIn && c === 'Other' && /subscription|membership|plan\b/.test(l)) c = 'Subscriptions';
      let n = l.replace(amt.raw, ' ').replace(fm[0], ' ')
        .replace(/\b(on the \d{1,2}(st|nd|rd|th)?|i|pay|paid|spend|spent|for|on|my|a|an|the|get|got|earn|earned|make|made|subscription|starting|from|is|it|costs?|dollars?|bucks|yesterday|today)\b/g, ' ')
        .replace(/[$]/g, '').replace(/\s+/g, ' ').trim().slice(0, 30);
      n = n ? n.charAt(0).toUpperCase() + n.slice(1) : (isIn ? 'Income' : c);
      snapshot(state);
      const r = addRecurring(state, { n, a: amt.value, t: isIn ? 'in' : 'out', c, freq, start });
      const posted = processRecurring(state, now);
      return { reply: [`Added recurring: ${n} ${isIn ? '+' : '−'}${money(r.a)} ${FREQ_LABEL[freq]} (${c}).`,
        posted.length ? `Logged today's payment. Next one: ${shortDate(r.next, t)}.` : `First one: ${shortDate(r.next, t)}. I'll log it automatically.`,
        'Text "bills" to see all, or "cancel ' + n.toLowerCase() + '" to stop it.'].join('\n'), changed: true };
    }

    // teach a category: "put starbucks in fun", "starbucks goes in food"
    { const tm = l.match(/^(?:put|move|file) (.+?) (?:in|into|under|as) ([a-z]+)$/) || l.match(/^(.+?) (?:goes|go|belongs) (?:in|into|under) ([a-z]+)$/);
      const tc = tm && catNamed(tm[2]);
      if (tm && tc && !/\d/.test(tm[1])) {
        snapshot(state); learn(state, tm[1], tc);
        const k = learnKey(tm[1]); let moved = 0;
        for (const x of state.txns) if (x.t === 'out' && monthOf(x.d) === monthOf(t) && learnKey(x.n).includes(k) && x.c !== tc) { x.c = tc; moved++; }
        return { reply: `Saved. "${tm[1]}" will be filed under ${tc} from now on.` + (moved ? ` I also moved ${moved} thing${moved > 1 ? 's' : ''} you bought this month.` : ''), changed: true };
      } }

    // budget changes
    let m = l.match(/(?:set |change |make )?(?:my |the )?([a-z ]+?) budget (?:to |=|is |at )?\$?(\d+(?:\.\d{1,2})?)/) ||
            l.match(/set (?:my |the )?([a-z ]+?) (?:budget )?to \$?(\d+(?:\.\d{1,2})?)/);
    if (!m) { const r = l.match(/^(?:set |change )?budget (?:for )?([a-z ]+?) (?:to |=|is |at )?\$?(\d+(?:\.\d{1,2})?)$/); if (r && catNamed(r[1])) m = r; }
    if (m && !/goal/.test(l)) {
      const cat = catNamed(m[1]);
      if (cat) {
        snapshot(state);
        state.budgets[cat] = round(Number(m[2]));
        return { reply: `${cat} budget set to ${money(state.budgets[cat])}/month. Total monthly budget: ${money(monthStats(state, monthOf(t)).budget)}.`, changed: true };
      }
      if (/^(total|overall|monthly|whole)$/.test(m[1].trim())) return { reply: `Your total is the sum of the categories. Set them one at a time, like "food budget 150".`, changed: false };
    }

    // goals
    m = l.match(/(?:already )?(?:have|had|saved) \$?(\d+(?:\.\d{1,2})?) (?:already )?saved(?: (?:for|toward|towards|in) (.+))?|already (?:have|saved) \$?(\d+(?:\.\d{1,2})?)(?: (?:for|toward|towards|in) (.+))?/);
    if (m && !/\?$/.test(l)) {
      const base = Number(m[1] || m[3]), which = m[2] || m[4];
      const g = (which && findGoal(state, which)) || state.goals[0];
      if (!g) return { reply: `Nice! Make a goal first so I can track it, like "goal laptop 600", then tell me again.`, changed: false };
      snapshot(state); g.saved = round(base);
      return { reply: `Updated: ${g.name} now has ${money(base)} saved.\n${goalLine(state, t)}`, changed: true };
    }
    m = l.match(/^(?:set |new |my )?(?:savings )?goal(?: is|:)?(?: to)?(?: save)?(?: for)? (.*?)(?: for| of| =)? \$?(\d+(?:\.\d{1,2})?)$/) ||
        l.match(/^(?:i want to |i'm |im )?sav(?:e|ing) (?:up )?\$?(\d+(?:\.\d{1,2})?) for (.+)$/);
    if (m) {
      const isSave = /^(?:i want to |i'm |im )?sav/.test(l);
      const name = (isSave ? m[2] : m[1]).replace(/^(a|an|the|my) /, '').trim() || 'Savings goal';
      const target = Number(isSave ? m[1] : m[2]);
      if (target > 0) {
        snapshot(state);
        const ex = findGoal(state, name);
        if (ex) { ex.target = round(target); return { reply: `Updated ${ex.name}: target is now ${money(target)} (${money(ex.saved)} saved).`, changed: true }; }
        const g = addGoal(state, name, target);
        return { reply: `New goal: ${g.name}, ${money(target)}.\nAdd money anytime: "add $20 to ${g.name.toLowerCase()}".`, changed: true };
      }
    }

    // can I buy / afford?
    if (BUY.test(l) && !/how much (can|should|could) i (still )?spend|how long|when (will|can)/.test(l)) return { reply: affordCheck(l, state, t), changed: false };
    if (/\?$/.test(l) || /^(what|whats|what's|how|why|explain|define|tell me|is|are|do|does|should|can|could|when|who|which|where|calc|calculate|split|tip)\b/.test(l) || !amountIn(l) || /\d\s?%|\btax\b|[\d)]\s*[+*/x×÷-]\s*[\d(]/.test(l)) { const x = extra(l, state, t); if (x) return { reply: x, changed: false }; }

    // questions
    const isQuestion = /\?$/.test(l) || /^(my )?balance$/.test(l) || /^(can|could|should|how|what|where|am i|do i|did i|is|when|which|whats|what's|tell me)\b/.test(l);
    if (isQuestion) {
      const a = answerQuestion(l, state, t);
      return { reply: a || FALLBACK, changed: false };
    }

    // transactions
    if (/(^|\s)-\s?\$?\d/.test(text) && !/\d\s?-\s?\d/.test(text)) return { reply: `Amounts can't be negative. Enter the number only, like "spent $5 on food". For money back, try "got $5 refund".`, changed: false };
    const parts = text.split(/,(?!\d{3}\b)|[;\n]|\band\b|\+/i).map(s => s.trim()).filter(Boolean);
    const added = [];
    let lastType = null, lastDate = null;
    for (const part of parts) {
      const amt = amountIn(part);
      if (!amt || !(amt.value > 0) || amt.value >= 1e6) continue;
      const isIn = INCOME.test(part) && !/\b(spent|bought|paid for|cost)\b/i.test(part);
      const isOut = EXPENSE.test(part) && !isIn;
      const type = isIn ? 'in' : isOut ? 'out' : (lastType || 'out');
      const hasDate = /yesterday|today|sunday|monday|tuesday|wednesday|thursday|friday|saturday|\d{1,2}\/\d{1,2}/i.test(part);
      const d = hasDate ? dateFrom(part, t) : (lastDate || dateFrom(part, t));
      const named = catNamed(part.toLowerCase());
      const note = part.replace(amt.raw, ' ')
        .replace(/\b(i|i've|ive|just|spent|spend|on|for|bought|buy|got paid|got|paid|earned|from|made|some|a|an|the|my|yesterday|today|last|this|dollars|bucks|cost|costs|purchased|ordered|at|in|was|is|were)\b/gi, ' ')
        .replace(/\b(sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/gi, ' ')
        .replace(/\d{1,2}\/\d{1,2}/g, ' ').replace(/[$\-]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 40);
      const c = type === 'in' ? 'Income' : (named && new RegExp('\\b(on|for) ' + named.toLowerCase(), 'i').test(part) ? named : (learnedCat(state, note) || guessCat(part, state)));
      const entry = { id: newId(), d, t: type, a: round(amt.value), c, n: note ? note.charAt(0).toUpperCase() + note.slice(1) : (type === 'in' ? 'Income' : c) };
      added.push(entry);
      lastType = type; lastDate = d;
    }
    if (!added.length) return { reply: FALLBACK, changed: false };

    snapshot(state);
    state.txns.push(...added);
    const s = monthStats(state, monthOf(t));
    const lines = added.map(x => `${x.t === 'in' ? '+' : '−'}${money(x.a)} ${x.n}${x.t === 'out' ? ' · ' + x.c : ''}${x.d !== t ? ' (' + x.d.slice(5).replace('-', '/') + ')' : ''}`);
    const warn = budgetAlerts(s, added.filter(x => x.t === 'out' && monthOf(x.d) === monthOf(t)).map(x => x.c));
    return { reply: ['Saved.', ...lines, ...warn, (s.left >= 0 ? `${money(s.left)} left in your budget this month.` : `You're ${money(-s.left)} over your total budget this month.`)].join('\n'), changed: true };
  }

  // Heads-up messages for categories that just got close to (80%+) or over their budget.
  function budgetAlerts(s, cats) {
    return [...new Set(cats)].map(c => {
      const sp = s.by[c] || 0, b = s.bud[c] || 0;
      if (b <= 0) return sp > 0 ? `Note: ${c} has no budget set.` : null;
      if (sp > b) return `Over budget: you're ${money(round(sp - b))} over your ${c} budget.`;
      if (sp >= b * 0.8) return `Heads up: only ${money(round(b - sp))} left for ${c} this month.`;
      return null;
    }).filter(Boolean);
  }

  const api = { learn, learnedCat, setCurrency, budgetAlerts, effBudgets, respond, fresh, ensure, safeStats, addGoal, goalEmoji, monthStats, saved, CATS, money, today, processRecurring, upcoming, perMonth, addRecurring, advance, FREQ_LABEL, shortDate };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.BudgetBrain = api;
})(typeof window !== 'undefined' ? window : globalThis);

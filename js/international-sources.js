/* International: the newer inputs.
   1. "Weekly Sales Review | Iraq & London" deck (Week N vs Week M, KPI tiles + weekday charts + store table + takeaways + Google reviews)
   2. the two raw workbooks (London "Revenue by day / Itemwise / Category / Revenue per hour", Iraq "Daily Sales Report / Item wise sales")
   3. "HM Weekly Event Report" PDF in the Sales Overview / Sales Mix / Events & Operations layout
   Every reader produces the same data shape as the older readers, so the International tab shows it the same way. No DOM. */
(function (root) {
  const LM = (root.LM = root.LM || {});
  const { norm } = LM; const X = LM.international;
  const I = (level, msg, fix) => ({ level, msg, fix });
  const MON = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  const MONN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const monNo = (s) => MON.indexOf(String(s).slice(0, 3).toLowerCase()) + 1;
  const pad = (n) => String(n).padStart(2, '0');
  const iso = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;
  const addDays = (d, n) => new Date(Date.parse(d) + n * 86400000).toISOString().slice(0, 10);
  const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
  const dowOf = (d) => new Date(d + 'T00:00:00Z').getUTCDay();
  const dmon = (d) => `${+d.slice(8, 10)} ${MONN[+d.slice(5, 7) - 1]}`;
  const sum = (a, f) => a.reduce((s, x) => s + (f ? f(x) : x || 0), 0);
  const items = (s, k) => s.items.filter((i) => i.kind === k);
  const fmtN = (n, d) => Number(n).toLocaleString('en-US', { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 });
  const r2 = (n) => Math.round(n * 100) / 100;
  const val = (v) => X.val(v);
  const fmtN2 = (n) => Number(n).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  const sgn = (p) => `${p < 0 ? '-' : '+'}${Math.abs(p).toFixed(1)}%`;
  const pctOf = (c, p) => (p ? Number((((c - p) / p) * 100).toFixed(1)) : null);
  const word = (p) => (p < 0 ? 'down' : 'up');
  const kfmt = (n, d) => (n >= 1000 ? (n / 1000).toFixed(d == null ? 1 : d) + 'K' : String(Math.round(n)));
  const CH = (title, type, dir, cats, series) => ({ kind: 'chart', type, dir, grouping: type === 'line' ? 'standard' : 'clustered', title, cats, series });

  /* =====================================================================================
     1. the "Weekly Sales Review | Iraq & London" deck
     ===================================================================================== */
  function weeklyInfo(slides, yearHint) {
    const s0 = slides && slides[0]; if (!s0) return null;
    const txt = [s0.title, ...items(s0, 'text').map((t) => t.text)].join(' ');
    const monthly = /sales\s+review/i.test(txt) ? /(\d{1,2})\s*[–—-]\s*(\d{1,2})\s+([A-Za-z]{3,9})\s+vs\.?\s+(\d{1,2})\s*[–—-]\s*(\d{1,2})\s+([A-Za-z]{3,9})\s*(20\d\d)?/i.exec(txt) : null;
    if (!/weekly\s+sales\s+review/i.test(txt) && !monthly) return null;
    const yr = (/(20\d\d)/.exec(txt) || [])[1] || yearHint; const ws = []; const re = /Week\s*(\d+)\s*\(([^)]*)\)/gi; let m;
    while ((m = re.exec(txt))) {
      const r = /(\d{1,2})\s*([A-Za-z]{3})?[A-Za-z]*\s*[–—-]\s*(\d{1,2})\s*([A-Za-z]{3})[A-Za-z]*\s*(20\d\d)?/.exec(m[2]); if (!r) continue;
      const m2 = monNo(r[4]), m1 = r[2] ? monNo(r[2]) : m2; const y = +(r[5] || yr || 0); if (!m2 || !m1 || !y) continue;
      ws.push({ no: +m[1], start: iso(m1 > m2 ? y - 1 : y, m1, +r[1]), end: iso(y, m2, +r[3]) });
    }
    const has = (re2) => slides.some((s) => re2.test(s.title || '') && (items(s, 'chart').length || items(s, 'table').length));
    const markets = { london: has(/^london\b/i), iraq: has(/^iraq\b/i) };
    if (ws.length < 2 && monthly) { const y = +(monthly[7] || yr || 0); const mc = monNo(monthly[3]), mp = monNo(monthly[6]); if (!y || !mc || !mp) return null; if (!markets.london && !markets.iraq) return null;
      const FULLM = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'], SH = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      const mk = (yy, m, a, b) => ({ no: null, start: iso(yy, m, +a), end: iso(yy, m, +b), name: FULLM[m - 1], short: SH[m - 1], label: `${+a}–${+b} ${SH[m - 1]}` });
      return { mode: 'month', cur: mk(y, mc, monthly[1], monthly[2]), prev: mk(mp > mc ? y - 1 : y, mp, monthly[4], monthly[5]), markets }; }
    if (ws.length < 2) return null; ws.sort((a, b) => (a.end < b.end ? -1 : 1));
    if (!markets.london && !markets.iraq) return null;
    return { cur: ws[ws.length - 1], prev: ws[ws.length - 2], markets };
  }
  const hasTable = (s, re) => items(s, 'table').some((t) => re.test(t.rows[0].map(norm).join('|')));
  /** the slides of the deck, split into the sections the International tab keeps: London, Iraq, Saudi NSO, expansion */
  function weeklySections(slides) {
    const wi = weeklyInfo(slides); if (!wi) return null;
    const isNso = (s) => hasTable(s, /readiness/) || /^nso\b/i.test(s.title || '');
    const isExp = (s) => /gcc expansion/i.test(s.title || '') || /iraq operation\s*(&|and)\s*expansion/i.test(s.title || '');
    const f = slides.findIndex((s, i) => i > 0 && (isNso(s) || isExp(s))); const review = f < 0 ? slides : slides.slice(0, f); const rest = f < 0 ? [] : slides.slice(f);
    const secs = []; if (wi.markets.london) secs.push(['london', review]); if (wi.markets.iraq) secs.push(['iraq', review]);
    const nsoS = rest.filter((s) => hasTable(s, /readiness/)), expS = rest.filter((s) => items(s, 'table').length && !hasTable(s, /readiness/) && hasTable(s, /status/));
    if (nsoS.length) secs.push(['nso', nsoS]); if (expS.length) secs.push(['expansion', expS]); secs.dup = 0; return secs;
  }
  /** "SAR 530.2K" / "£31.5K" / "15,445" / "5.85" -> number (K/M expanded) */
  const kNum = (t) => { const m = /([\d,]+(?:\.\d+)?)\s*([KkMm]?)\b/.exec(String(t).replace(/[−–—]/g, '-')); if (!m) return null; const n = Number(m[1].replace(/,/g, '')); return Number.isFinite(n) ? n * ({ k: 1e3, m: 1e6 }[m[2].toLowerCase()] || 1) : null; };
  const BIG = /^(?:SAR|IQD|GBP|USD)?\s*[£$]?\s*[\d,]+(?:\.\d+)?\s*[KkMm]?$/;
  /** the big-number blocks of a market slide: label above, value, "▲ +7.4%" beside it, "Week 1: …" below */
  const PREVLAB = /^(week\s*\d+|jan\w*|feb\w*|mar\w*|apr\w*|may|jun\w*|jul\w*|aug\w*|sep\w*|oct\w*|nov\w*|dec\w*)\s*:\s*/i;
  function kpiBlocks(sl) {
    const out = [];
    sl.forEach((s) => { const T = items(s, 'text'); T.filter((t) => (t.fs || 0) >= 20 && BIG.test(t.text.trim())).forEach((b) => {
      const label = T.filter((u) => u !== b && u.y < b.y && b.y - u.y < 0.1 && Math.abs(u.x - b.x) < 0.04).sort((p, q) => q.y - p.y)[0];
      const pc = T.find((u) => /^[▲▼]/.test(u.text.trim()) && Math.abs(u.y - b.y) < 0.03 && u.x > b.x);
      const pv = T.filter((u) => u.y > b.y && u.y - b.y < 0.2 && Math.abs(u.x - b.x) < 0.04 && PREVLAB.test(u.text.trim())).sort((p, q) => p.y - q.y)[0];
      if (!label) return; const pm = pc ? /([▲▼])\s*([+\-–−]?)\s*([\d.]+)\s*%/.exec(pc.text) : null;
      out.push({ label: label.text.replace(/\s+/g, ' ').trim(), value: b.text.trim(), n: kNum(b.text), pct: pm ? (pm[1] === '▼' || /[-–−]/.test(pm[2]) ? -1 : 1) * Number(pm[3]) : null, prevText: pv ? pv.text.replace(PREVLAB, '').trim() : null, prevN: pv ? kNum(pv.text.replace(PREVLAB, '')) : null, slide: s.n });
    }); });
    return out;
  }
  const seriesPair = (c, wi) => {
    if (!c || !c.series || c.series.length < 2) return null; const num = (s) => { const m = /(?:week|wk)\s*(\d+)/i.exec(s.name || ''); return m ? +m[1] : null; };
    let p = c.series.find((s) => num(s) === wi.prev.no), q = c.series.find((s) => num(s) === wi.cur.no); if (!p || !q || p === q) { p = c.series[0]; q = c.series[1]; }
    return { prev: p.values.map((v) => v || 0), cur: q.values.map((v) => v || 0), cats: c.cats };
  };
  const marketOfSlide = (s) => {
    const t = s.title || ''; if (/^london\b/i.test(t)) return 'London'; if (/^iraq\b/i.test(t) && (items(s, 'chart').length || items(s, 'table').length)) return 'Iraq';
    if (/google|reviews/i.test(t)) { const all = t + ' ' + items(s, 'text').map((x) => x.text).join(' '); return /iraq|baghdad|erbil/i.test(all) ? 'Iraq' : 'London'; } return null;
  };
  function reviewInfo(s) {
    const T = items(s, 'text').filter((t) => t.text !== s.title); const g = (re) => T.find((t) => re.test(t.text.trim()));
    const rating = g(/^\d\.\d$/); const cnt = T.find((t) => /^[\d,]{2,}\s*\n?\s*google reviews/i.test(t.text.trim())); const sub = T.filter((t) => t.y < 0.25 && t.y > 0.1 && (t.fs || 0) >= 12).sort((a, b) => a.y - b.y)[0];
    const lines = (t) => (t ? t.text.split('\n').map((x) => x.trim()).filter(Boolean) : []);
    const l1 = g(/^what guests love/i), l2 = g(/^what could improve/i);
    const under = (lab, nextLab) => (lab ? T.filter((t) => t !== lab && t !== nextLab && t.text.length > 3 && t.y > lab.y && t.y - lab.y < 0.3 && Math.abs(t.x - lab.x) < 0.1 && (!nextLab || t.y < nextLab.y)).sort((a, b) => a.y - b.y)[0] : null);
    const loves = under(l1, l2), flags = under(l2, null);
    const staff = T.filter((t) => (t.fs || 0) >= 20 && t.y > 0.22 && t.y < 0.45 && t.x > 0.3 && !BIG.test(t.text.trim()) && !/^\d\.\d$/.test(t.text.trim())).sort((a, b) => a.x - b.x).map((n) => {
      const men = T.filter((u) => u !== n && /mention/i.test(u.text) && Math.abs(u.x - n.x) < 0.04 && u.y > n.y && u.y - n.y < 0.12).sort((a, b) => a.y - b.y)[0];
      const note = men ? T.filter((u) => u !== men && u !== n && !/mention|what the reviewer/i.test(u.text) && u.y > men.y && u.y - men.y < 0.15 && Math.abs(u.x - n.x) < 0.12).sort((a, b) => Math.abs(a.x - n.x) - Math.abs(b.x - n.x))[0] : null;
      return { name: n.text.replace(/\s+/g, ' ').trim(), mentions: men && men.text, note: note && note.text }; });
    const said = g(/^what the reviewer said/i);
    const out = []; if (rating) out.push(`Google rating ${rating.text.trim()}${cnt ? ` from ${/^([\d,]+)/.exec(cnt.text.trim())[1]} reviews` : ''}.`);
    if (sub) out.push(sub.text.replace(/\s+/g, ' ').trim().replace(/\.?$/, '.'));
    staff.forEach((x) => out.push(`${x.name}${x.mentions ? ': ' + x.mentions.replace(/\s+/g, ' ') : ''}${x.note ? ' — ' + x.note.replace(/\s+/g, ' ') : ''}`));
    if (loves) out.push('Guests love: ' + lines(loves).join('; ')); if (flags) out.push('Guests flag: ' + lines(flags).join('; '));
    if (said) out.push(lines(said).join(': ').replace(/\s+/g, ' '));
    return out;
  }
  /** build one market's dataset (same shape as the older London / Iraq reviews) from the combined deck */
  function parseWeekly(slides, market, wi, issues, fileName) {
    const iraq = /iraq/i.test(market); const sym = iraq ? '' : '£'; const cur = wi.cur, prev = wi.prev;
    const mine = slides.filter((s) => marketOfSlide(s) === market); const detail = mine.filter((s) => items(s, 'chart').length || items(s, 'table').length || /google|reviews/i.test(s.title || ''));
    const charts = detail.flatMap((s) => items(s, 'chart').map((c) => ({ s, c }))); const pick = (re) => (charts.find((o) => re.test(o.c.title || '')) || {}).c;
    const cNet = pick(/net sales/i), cTr = pick(/transactions|bills/i), cApc = pick(/average per cheque|apc|average cheque/i);
    const sNet = seriesPair(cNet, wi), sTr = seriesPair(cTr, wi), sApc = seriesPair(cApc, wi);
    const kp = kpiBlocks(detail.filter((s) => items(s, 'chart').length)); const kfind = (re) => kp.find((k) => re.test(k.label));
    const kNet = kfind(/net sales/i), kTr = kfind(/transactions|bills/i), kApc = kfind(/average|apc/i);
    // store table (Iraq): the exact weekly totals
    let st = null; detail.forEach((s) => items(s, 'table').forEach((t) => { if (!st && /^store/i.test(String(t.rows[0][0]).trim())) st = t; }));
    const colOf = (re1, no) => st.rows[0].findIndex((h) => re1.test(String(h)) && new RegExp('w(?:eek)?\\s*' + no + '\\b', 'i').test(String(h)));
    let net, tr, apc, how = '';
    const totRow = st ? st.rows.slice(1).find((r) => /total/i.test(String(r[0]))) : null;
    if (st && totRow) {
      const g = (re1, no) => { const c = colOf(re1, no); return c >= 0 ? val(totRow[c]) : null; };
      net = { p: g(/^sales|^net/i, prev.no), c: g(/^sales|^net/i, cur.no) }; tr = { p: g(/^trans/i, prev.no), c: g(/^trans/i, cur.no) }; apc = { p: g(/^apc/i, prev.no), c: g(/^apc/i, cur.no) }; how = 'store table';
      if ([net.p, net.c, tr.p, tr.c, apc.p, apc.c].some((v) => v == null)) { st = null; how = ''; }
    }
    const M = wi.mode === 'month'; let wtab = null, wtot = null;
    if (!how && M) { const pa = prev.short.toLowerCase(), ca = cur.short.toLowerCase(); detail.forEach((s) => items(s, 'table').forEach((t) => { if (wtab || !/^week/i.test(String(t.rows[0][0]).trim())) return; const tr2 = t.rows.slice(1).find((r) => /total/i.test(String(r[0]))); if (tr2) { wtab = t; wtot = tr2; } }));
      if (wtab) { const H2 = wtab.rows[0].map((x) => String(x).toLowerCase()); const ci = (re1, ab) => H2.findIndex((x) => re1.test(x) && new RegExp('\\b' + ab + '\\b').test(x)); const g = (re1, ab) => { const c = ci(re1, ab); return c >= 0 ? val(wtot[c]) : null; };
        net = { p: g(/^sales/, pa), c: g(/^sales/, ca) }; tr = { p: g(/^trans/, pa), c: g(/^trans/, ca) }; apc = { p: g(/^apc/, pa), c: g(/^apc/, ca) }; how = 'weekly table'; if ([net.p, net.c, tr.p, tr.c, apc.p, apc.c].some((v) => v == null)) { how = ''; wtab = null; } } }
    if (!how && sNet && sTr) {
      const dp = iraq ? 0 : 2; net = { p: +sum(sNet.prev).toFixed(dp), c: +sum(sNet.cur).toFixed(dp) }; tr = { p: sum(sTr.prev), c: sum(sTr.cur) };
      apc = { p: kApc && kApc.prevN != null ? kApc.prevN : r2(net.p / tr.p), c: kApc && kApc.n != null ? kApc.n : r2(net.c / tr.c) }; how = 'charts';
    }
    if (!how && kNet && kTr && kApc) { net = { p: kNet.prevN, c: kNet.n }; tr = { p: kTr.prevN, c: kTr.n }; apc = { p: kApc.prevN, c: kApc.n }; how = 'tiles'; issues.push(I('warn', `${market}: no weekday charts or store table were found, so the figures come from the rounded headline tiles.`)); }
    const D = { market, title: M ? `${market} — ${cur.name} Sales Review (vs ${prev.name})` : `${market} — Weekly Sales Review`, period: { start: cur.start, end: cur.end, no: cur.no, label: cur.label }, prevPeriod: { start: prev.start, end: prev.end, no: prev.no, label: prev.label }, weekNo: cur.no, metrics: [], blocks: [], callouts: [], focus: [], info: [], tiles: [], slides: [], source: 'deck', sources: [{ kind: 'deck', file: fileName || '' }] }; if (M) D.mode = 'month';
    const nd1 = M ? Math.round((Date.parse(prev.end) - Date.parse(prev.start)) / 864e5) + 1 : 7, nd2 = M ? Math.round((Date.parse(cur.end) - Date.parse(cur.start)) / 864e5) + 1 : 7;
    if (!how || [net, tr, apc].some((o) => !o || o.p == null || o.c == null)) { issues.push(I('error', `${market}: the weekly figures (net sales, transactions, average per cheque) could not be read from the deck.`)); return D; }
    const mk = (name, p, c, dec, ex, plain) => { const sy = plain ? '' : sym; const ch = +(c - p).toFixed(dec); return { name, prev: p, curr: c, change: ch, pct: pctOf(ex ? ex.c : c, ex ? ex.p : p), raw: [sy + fmtN(p, dec), sy + fmtN(c, dec), `${ch < 0 ? '–' : '+'}${sy}${fmtN(Math.abs(ch), dec)}`] }; };
    if (iraq) { D.metrics = [mk('Net sales (SAR)', net.p, net.c, 0), mk('Transactions', tr.p, tr.c, 0), mk('APC (SAR)', apc.p, apc.c, 2, { p: net.p / tr.p, c: net.c / tr.c })]; }
    else { const dp = 0; D.metrics = [mk('Net sales (excl. VAT)', Math.round(net.p), Math.round(net.c), dp, { p: net.p, c: net.c }), mk('Bills', tr.p, tr.c, 0, null, true), mk('APC (excl. VAT)', apc.p, apc.c, 2, { p: net.p / tr.p, c: net.c / tr.c }), mk('Net sales per day (excl. VAT)', Math.round(net.p / nd1), Math.round(net.c / nd2), dp, { p: net.p / nd1, c: net.c / nd2 })]; }
    // tiles (same four the older reviews showed)
    const arrow = (m) => (m.pct == null ? '' : `${m.pct < 0 ? '▼ –' : '▲ +'}${Math.abs(m.pct).toFixed(1)}% ${M ? 'vs ' + prev.short : 'WoW'}`);
    const TL = iraq ? {} : { 'Net sales (excl. VAT)': 'Net sales (excl. VAT)', Bills: 'Bills (transactions)', 'APC (excl. VAT)': 'APC (excl. VAT)', 'Net sales per day (excl. VAT)': 'Net sales per day' };
    D.tiles = D.metrics.map((m) => ({ label: TL[m.name] || m.name, value: m.raw[1], sub: [`${M ? prev.name : 'Week ' + prev.no}: ${m.raw[0]}`, arrow(m)].filter(Boolean) }));
    if (M && iraq) { let stt = null; detail.forEach((s) => items(s, 'table').forEach((t) => { if (!stt && /^store/i.test(String(t.rows[0][0]).trim())) stt = t; })); if (stt) { const H3 = stt.rows[0].map((x) => String(x)); const cc = H3.findIndex((x) => new RegExp('^' + cur.short + '\\s*\\d+\\s*[–-]\\s*\\d+', 'i').test(x.trim())); const dc2 = H3.findIndex((x, i) => i > cc && /Δ|%/.test(x)); const sr = stt.rows.slice(1).find((r) => r[0] && !/total/i.test(String(r[0]))); const v = sr && cc >= 0 ? val(sr[cc]) : null; if (v != null) D.tiles.push({ label: String(sr[0]).trim(), value: v >= 1e6 ? (v / 1e6).toFixed(2) + 'M' : kfmt(v), sub: [`${cur.label} net sales (SAR)`, dc2 >= 0 && sr[dc2] ? `${/^-/.test(String(sr[dc2]).trim()) ? '▼' : '▲'} ${String(sr[dc2]).replace(/^[+\-–−]\s*/, '')} vs ${prev.short}` : ''].filter(Boolean) }); } }
    if (iraq && st) { const sr = st.rows.slice(1).find((r) => r[0] && !/total/i.test(String(r[0]))); if (sr) { const cc = colOf(/^sales|^net/i, cur.no), dc = st.rows[0].findIndex((h, i) => i > cc && /[Δ%]|vs/i.test(String(h))); const v = val(sr[cc]); if (v != null) D.tiles.splice(3, 1, { label: String(sr[0]).trim(), value: kfmt(v), sub: [`Week ${cur.no} net sales (SAR)`, dc >= 0 && sr[dc] ? `${/^-/.test(String(sr[dc]).trim()) ? '▼' : '▲'} ${String(sr[dc]).replace(/^[+\-–−]\s*/, '')}` : ''].filter(Boolean) }); } }
    // blocks: every table and chart of the market's slides, in deck order
    detail.forEach((s) => { items(s, 'table').forEach((t) => D.blocks.push({ slide: s.n, title: s.title, kind: 'table', rows: t.rows, src: 'deck' })); items(s, 'chart').forEach((c) => D.blocks.push({ slide: s.n, title: s.title, kind: 'chart', chart: c, src: 'deck' })); });
    D.slides = mine.map((s) => ({ n: s.n, title: s.title }));
    // written takeaways: per-store notes on the store slide, the market column of the "Key takeaways" slide
    if (iraq && st) { const sl = detail.find((s) => items(s, 'table').includes(st)); if (sl) items(sl, 'text').filter((t) => t.y > 0.55 && t.text.includes('\n')).sort((a, b) => a.x - b.x).forEach((t) => { const L = t.text.split('\n').map((x) => x.trim()).filter(Boolean); D.callouts.push({ slide: sl.n, kind: 'WHAT HAPPENED', title: L[0], text: L.slice(1).join(' ') }); }); }
    const ks = slides.find((s) => /takeaway|next steps/i.test(s.title || '')); if (ks) {
      const T = items(ks, 'text'); const heads = T.filter((t) => /^(iraq|london)$/i.test(t.text.trim())).sort((a, b) => a.x - b.x); const me = heads.find((h) => h.text.trim().toLowerCase() === market.toLowerCase());
      if (me) { const nx = heads.find((h) => h.x > me.x); const body = T.filter((t) => t.y > me.y && t.text.includes('\n') && t.x >= me.x - 0.05 && (!nx || t.x < nx.x - 0.05)).sort((a, b) => a.y - b.y)[0];
        if (body) { const L = body.text.split('\n').map((x) => x.trim()).filter(Boolean); L.forEach((x, i) => D.callouts.push({ slide: ks.n, kind: i === L.length - 1 && L.length > 1 ? 'AREA TO FOCUS' : 'WHAT HAPPENED', title: x, text: '' })); } else issues.push(I('warn', `${market}: the takeaways could not be read from slide ${ks.n}.`)); }
    }
    // newer deck (1–14 Nov): explanation boxes beside the charts, an “Areas to improve” slide per market, a cross-market “business insights” slide
    const boxes = (sl, filt) => items(sl, 'text').filter((t) => t.text !== sl.title && t.text.includes('\n') && t.y > 0.15 && (!filt || filt(t))).map((t) => { const L = t.text.split('\n').map((x) => x.replace(/\s+/g, ' ').trim()).filter(Boolean); return { t, head: L[0], body: L.slice(1).join(' ') }; });
    const NOTBOX = /^(what guests|what could|week\s*\d+\s*:|net sales|transactions|average per cheque|[\d,.]+\s*$|out of 5)/i; let newer = 0;
    detail.filter((sl) => !/google|reviews/i.test(sl.title || '') && !(iraq && st && items(sl, 'table').includes(st))).forEach((sl) => boxes(sl, (t) => !NOTBOX.test(t.text.trim()) && !/google reviews/i.test(t.text)).sort((a, b) => a.t.y - b.t.y || a.t.x - b.t.x).forEach((b) => { newer++; D.callouts.push({ slide: sl.n, kind: 'WHAT HAPPENED', title: b.head, text: b.body }); }));
    const imp = slides.find((sl) => /areas?\s+to\s+improve/i.test(sl.title || ''));
    if (imp) { const T = items(imp, 'text'); const heads = T.filter((t) => /^(iraq|london)$/i.test(t.text.trim())).sort((a, b) => a.x - b.x); const me = heads.find((h) => h.text.trim().toLowerCase() === market.toLowerCase());
      if (me) { const nx = heads.find((h) => h.x > me.x); boxes(imp, (t) => t.y > me.y && t.x >= me.x - 0.05 && (!nx || t.x < nx.x - 0.05)).sort((a, b) => a.t.y - b.t.y).forEach((b) => { newer++; D.callouts.push({ slide: imp.n, kind: 'AREA TO IMPROVE', title: b.head, text: b.body }); }); } }
    const ins = slides.find((sl) => /insights/i.test(sl.title || '') && !/google/i.test(sl.title || ''));
    if (ins) boxes(ins).sort((a, b) => a.t.y - b.t.y || a.t.x - b.t.x).forEach((b) => { const all = b.head + ' ' + b.body; const isI = /iraq|baghdad|erbil|pop-?up|sar\b/i.test(all), isL = /london|£/i.test(all); if ((iraq && (isI || !isL)) || (!iraq && (isL || !isI))) { newer++; D.callouts.push({ slide: ins.n, kind: 'INSIGHT', title: b.head, text: b.body }); } });
    const sum0 = slides.find((sl, i) => i > 0 && i < 3 && !marketOfSlide(sl) && ((/london|iraq/i.test(sl.title || '') && /[+\-−–]\s*\d/.test(sl.title || '')) || /both markets/i.test(sl.title || ''))); if (sum0) D.callouts.unshift({ slide: sum0.n, kind: 'WHAT HAPPENED', title: sum0.title.replace(/\s+/g, ' ').trim(), text: '' });
    if (!ks && !newer) issues.push(I('info', `${market}: no “Key takeaways” slide was found.`));
    // Google reviews
    mine.filter((s) => /google|reviews/i.test(s.title || '')).forEach((s) => D.info.push(...reviewInfo(s)));
    // ---------- checks ----------
    const ck = (what, a, b, tol) => { if (a != null && b != null && Math.abs(a - b) > tol) issues.push(I('warn', `${market}: ${what} — ${fmtN(a, 2)} vs ${fmtN(b, 2)}.`)); };
    if (how === 'store table') {
      if (sNet) { ck(`daily net sales chart (Week ${prev.no}) adds up to`, sum(sNet.prev), net.p, 12); ck(`daily net sales chart (Week ${cur.no}) adds up to`, sum(sNet.cur), net.c, 12); }
      if (sTr) { ck(`daily transactions chart (Week ${prev.no}) adds up to`, sum(sTr.prev), tr.p, 1); ck(`daily transactions chart (Week ${cur.no}) adds up to`, sum(sTr.cur), tr.c, 1); }
      const body = st.rows.slice(1).filter((r) => r !== totRow && r[0]);
      st.rows[0].forEach((h, c) => { if (c === 0 || /[Δ%]|apc/i.test(String(h))) return; const tv = val(totRow[c]); const vs = body.map((r) => val(r[c])); if (tv == null || vs.some((v) => v == null)) return; if (Math.abs(sum(vs) - tv) > Math.max(3, Math.abs(tv) * 0.0005)) issues.push(I('warn', `${market}: the stores add up to ${fmtN(sum(vs), 0)} in “${h}” but the total row says ${totRow[c]}.`)); });
    } else if (how === 'weekly table') {
      const body = wtab.rows.slice(1).filter((r) => r !== wtot && r[0]); wtab.rows[0].forEach((h, c) => { if (c === 0 || /[Δ%]|apc/i.test(String(h))) return; const tv = val(wtot[c]); const vs = body.map((r) => val(r[c])); if (tv == null || vs.some((v) => v == null)) return; if (Math.abs(sum(vs) - tv) > Math.max(3, Math.abs(tv) * 0.0005)) issues.push(I('warn', `${market}: the weeks add up to ${fmtN(sum(vs))} in “${h}” but the total row says ${fmtN(tv)}.`)); });
      if (sNet) { ck(`the weekly net sales chart (${prev.name}) adds up to`, sum(sNet.prev), net.p, 12); ck(`the weekly net sales chart (${cur.name}) adds up to`, sum(sNet.cur), net.c, 12); }
      [[apc.p, net.p, tr.p, prev.name], [apc.c, net.c, tr.c, cur.name]].forEach(([a, n, t, nm]) => { if (t && Math.abs(n / t - a) > 0.011) issues.push(I('warn', `${market}: average per cheque (${nm}) is ${a} but net sales ÷ transactions = ${(n / t).toFixed(2)}.`)); });
    } else if (how === 'charts') {
      if (kNet) { ck(`net sales: the daily chart (Week ${cur.no}) adds up to`, net.c / 1000, kNet.n / 1000, 0.06); if (kNet.prevN != null) ck(`net sales: the daily chart (Week ${prev.no}) adds up to`, net.p / 1000, kNet.prevN / 1000, 0.06); }
      if (kTr) { ck(`transactions: the daily chart (Week ${cur.no}) adds up to`, tr.c, kTr.n, 1); if (kTr.prevN != null) ck(`transactions: the daily chart (Week ${prev.no}) adds up to`, tr.p, kTr.prevN, 1); }
      if (sApc && sNet && sTr) sApc.cur.forEach((a, i) => { const e = sTr.cur[i] ? sNet.cur[i] / sTr.cur[i] : null; if (e != null && Math.abs(e - a) > 0.02) issues.push(I('warn', `${market}: average per cheque on ${(sApc.cats || [])[i] || 'day ' + (i + 1)} is ${a} but net sales ÷ transactions = ${e.toFixed(2)}.`)); });
    }
    [[kNet, D.metrics[0]], [kTr, D.metrics[1]], [kApc, D.metrics[2]]].forEach(([k, m]) => { if (!k || !m) return; if (k.pct != null && m.pct != null && Math.abs(k.pct - m.pct) > 0.15) issues.push(I('warn', `${market}: the headline says ${m.name} changed ${sgn(k.pct)} but the figures give ${sgn(m.pct)}.`)); if (k.n != null && !/[KkMm]\s*$/.test(k.value) && how !== 'tiles' && Math.abs(k.n - m.curr) > 0.006 + Math.abs(m.curr) * 1e-4) issues.push(I('warn', `${market}: the headline shows ${k.value} for ${m.name} but the figures give ${m.raw[1]}.`)); if (k.n != null && /[KkMm]\s*$/.test(k.value) && Math.abs(k.n - m.curr) > k.n * 0.006) issues.push(I('warn', `${market}: the headline shows ${k.value} for ${m.name} but the figures give ${m.raw[1]}.`)); });
    const nm = D.metrics[0], tm = D.metrics[1], am = D.metrics[2]; ['prev', 'curr'].forEach((k) => { const e = nm[k] / tm[k]; if (Math.abs(e - am[k]) > Math.max(0.02, am[k] * 0.003)) issues.push(I('warn', `${market}: ${k === 'curr' ? 'Current' : 'Previous'} week: APC is ${am[k]} but net sales ÷ transactions = ${e.toFixed(2)}.`)); });
    if (wi.mode !== 'month') if (daysBetween(cur.start, cur.end) !== 6) issues.push(I('warn', `The week is ${daysBetween(cur.start, cur.end) + 1} days (${cur.start} → ${cur.end}).`));
    if (wi.mode !== 'month') if (daysBetween(prev.end, cur.start) !== 1) issues.push(I('warn', `The “previous week” (${prev.start} → ${prev.end}) does not directly precede the current week.`));
    if (wi.mode !== 'month') if (dowOf(cur.start) !== 0) issues.push(I('info', `The week starts on a ${['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][dowOf(cur.start)]}.`));
    if (!sNet) issues.push(I('warn', `${market}: the daily net sales chart was not found.`)); if (!sTr && wi.mode !== 'month') issues.push(I('warn', `${market}: the daily transactions chart was not found.`));
    return D;
  }

  /* =====================================================================================
     2. the two raw workbooks
     ===================================================================================== */
  const toISO = (v) => {
    if (typeof v === 'number' && v > 30000 && v < 80000) return new Date(Date.UTC(1899, 11, 30) + Math.round(v) * 86400000).toISOString().slice(0, 10);
    if (v instanceof Date && !isNaN(v)) return new Date(Date.UTC(v.getFullYear(), v.getMonth(), v.getDate())).toISOString().slice(0, 10);
    if (typeof v === 'string') { let m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(v.trim()); if (m) return iso(+m[3], +m[1], +m[2]); m = /^(\d{4})-(\d\d)-(\d\d)/.exec(v.trim()); if (m) return v.trim().slice(0, 10); }
    return null;
  };
  const rowsOfSheet = (wb, name) => root.XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, raw: true, defval: null, blankrows: true });
  const nrow = (r) => (r || []).map((c) => norm(c == null ? '' : String(c)));
  const findHdr = (rows, test) => { for (let i = 0; i < Math.min(rows.length, 15); i++) { const n = nrow(rows[i]); if (test(n)) return i; } return -1; };
  const colIdx = (n, re) => n.findIndex((x) => re.test(x));
  const num = (v) => (typeof v === 'number' ? v : v == null || v === '' ? null : Number(String(v).replace(/,/g, '')) || (String(v).trim() === '0' ? 0 : null));
  const nameOnly = (s) => String(s || '').replace(/ /g, ' ').replace(/\s*\/?\s*[؀-ۿ].*$/, '').replace(/\s+/g, ' ').trim();

  function detectExcel(wb) {
    const found = [];
    for (const name of wb.SheetNames) { const rows = rowsOfSheet(wb, name);
      let hi = findHdr(rows, (n) => n.some((x) => /^accountingday/.test(x)) && n.some((x) => /^(transactions|bills)$/.test(x)) && n.some((x) => /^netsales/.test(x)) && !n.some((x) => /iqd/.test(x)));
      if (hi >= 0) { found.push({ market: 'London', sheet: name, rows, hi }); continue; }
      hi = findHdr(rows, (n) => /^store/.test(n[0] || '') && n.some((x) => /^accountingday/.test(x)) && n.some((x) => /^netsales.*iqd/.test(x)));
      if (hi >= 0) found.push({ market: 'Iraq', sheet: name, rows, hi }); }
    if (!found.length) return null; const sheets = found.filter((f) => f.market === found[0].market); // a workbook can hold one daily sheet per month (“October”, “November”)
    return { ...sheets[sheets.length - 1], sheets };
  }
  /** “Period: from 11/1/2026 to 11/21/2026” in the first rows of a sheet */
  const sheetPeriod = (rows) => { const t = rows.slice(0, 6).map((r) => (r || []).join(' ')).join(' ').match(/from\s+(\d{1,2}\/\d{1,2}\/\d{4})\s+to\s+(\d{1,2}\/\d{1,2}\/\d{4})/i); return t && toISO(t[1]) && toISO(t[2]) ? { start: toISO(t[1]), end: toISO(t[2]) } : null; };
  const sheetBy = (wb, test) => { for (const name of wb.SheetNames) { const rows = rowsOfSheet(wb, name); const hi = findHdr(rows, test); if (hi >= 0) return { name, rows, hi }; } return null; };
  const wkLab = (a, b) => `${+a.slice(8, 10)}${a.slice(5, 7) === b.slice(5, 7) ? '' : ' ' + MONN[+a.slice(5, 7) - 1]}–${+b.slice(8, 10)} ${MONN[+b.slice(5, 7) - 1]}`;

  /** shared: figures per day -> two weeks -> metrics, tiles, weekday charts, text highlights */
  function buildMarket(market, days, W, extra, issues) {
    const iraq = market === 'Iraq'; const sym = iraq ? '' : '£'; const cur = W.cur, prev = W.prev; const dp = iraq ? 0 : 2;
    const wk = (w) => days.filter((d) => d.date >= w.start && d.date <= w.end).sort((a, b) => (a.date < b.date ? -1 : 1));
    const dc = wk(cur), dpv = wk(prev); const cats = dc.map((d) => DOW[dowOf(d.date)]);
    const tot = (a) => ({ net: sum(a, (d) => d.net), tr: sum(a, (d) => d.tr) });
    const T1 = tot(dpv), T2 = tot(dc);
    const D = { market, title: `${market} — Weekly Sales Review`, period: { start: cur.start, end: cur.end, no: 2 }, prevPeriod: { start: prev.start, end: prev.end, no: 1 }, weekNo: 2, metrics: [], blocks: [], callouts: [], focus: [], info: [], tiles: [], slides: [], source: 'excel', sources: [] };
    const mk = (name, p, c, dec, ex, plain) => { const sy = plain ? '' : sym; const ch = +(c - p).toFixed(dec); return { name, prev: p, curr: c, change: ch, pct: pctOf(ex ? ex.c : c, ex ? ex.p : p), raw: [sy + fmtN(p, dec), sy + fmtN(c, dec), `${ch < 0 ? '–' : '+'}${sy}${fmtN(Math.abs(ch), dec)}`] }; };
    const apc1 = T1.net / T1.tr, apc2 = T2.net / T2.tr;
    if (iraq) D.metrics = [mk('Net sales (SAR)', Math.round(T1.net), Math.round(T2.net), 0), mk('Transactions', T1.tr, T2.tr, 0), mk('APC (SAR)', r2(apc1), r2(apc2), 2, { p: apc1, c: apc2 })];
    else D.metrics = [mk('Net sales (excl. VAT)', Math.round(T1.net), Math.round(T2.net), 0, { p: T1.net, c: T2.net }), mk('Bills', T1.tr, T2.tr, 0, null, true), mk('APC (excl. VAT)', r2(apc1), r2(apc2), 2, { p: apc1, c: apc2 }), mk('Net sales per day (excl. VAT)', Math.round(T1.net / 7), Math.round(T2.net / 7), 0, { p: T1.net, c: T2.net })];
    const arrow = (m) => (m.pct == null ? '' : `${m.pct < 0 ? '▼ –' : '▲ +'}${Math.abs(m.pct).toFixed(1)}% WoW`);
    const TL = { 'Net sales (excl. VAT)': 'Net sales (excl. VAT)', Bills: 'Bills (transactions)', 'APC (excl. VAT)': 'APC (excl. VAT)', 'Net sales per day (excl. VAT)': 'Net sales per day' };
    D.tiles = D.metrics.map((m) => ({ label: TL[m.name] || m.name, value: m.raw[1], sub: [`Week 1: ${m.raw[0]}`, arrow(m)].filter(Boolean) }));
    if (iraq && extra.stores && extra.stores.length) { const s0 = extra.stores[0]; D.tiles.splice(3, 1, { label: s0.store, value: kfmt(s0.net2), sub: ['Week 2 net sales (SAR)', s0.d1 == null ? '' : `${s0.d1 < 0 ? '▼' : '▲'} ${Math.abs(s0.d1).toFixed(1)}%`].filter(Boolean) }); }
    const lbl1 = `Week 1 (${wkLab(prev.start, prev.end)})`, lbl2 = `Week 2 (${wkLab(cur.start, cur.end)})`;
    const cn = iraq ? 'SAR' : 'GBP'; const m0 = D.metrics[0], m1 = D.metrics[1];
    const cNet = CH(`Daily net sales by weekday (${cn})`, 'bar', 'col', cats, [{ name: lbl1, values: dpv.map((d) => (iraq ? Math.round(d.net) : r2(d.net))) }, { name: lbl2, values: dc.map((d) => (iraq ? Math.round(d.net) : r2(d.net))) }]);
    const cTr = CH('Transactions by weekday', 'bar', 'col', cats, [{ name: 'Week 1', values: dpv.map((d) => d.tr) }, { name: 'Week 2', values: dc.map((d) => d.tr) }]);
    const cApc = CH(`Average per cheque by weekday (${cn})`, 'line', '', cats, [{ name: 'Week 1', values: dpv.map((d) => r2(d.net / d.tr)) }, { name: 'Week 2', values: dc.map((d) => r2(d.net / d.tr)) }]);
    const money = (v) => (iraq ? 'SAR ' : '£') + kfmt(v, 1);
    D.blocks.push({ slide: 1, title: `${market}: net sales ${word(m0.pct)} ${Math.abs(m0.pct).toFixed(1)}% to ${money(m0.curr)}`, kind: 'chart', chart: cNet, src: 'excel' });
    const tt = `${market}: transactions ${word(m1.pct)} ${Math.abs(m1.pct).toFixed(1)}% to ${fmtN(m1.curr)}; average per cheque ${word(D.metrics[2].pct)} ${Math.abs(D.metrics[2].pct).toFixed(1)}%`;
    D.blocks.push({ slide: 2, title: tt, kind: 'chart', chart: cTr, src: 'excel' }, { slide: 2, title: tt, kind: 'chart', chart: cApc, src: 'excel' });
    if (iraq && extra.stores) {
      const rows = [['Store', 'Sales W1 (SAR)', 'Sales W2 (SAR)', 'Δ', 'Trans. W1', 'Trans. W2', 'Δ', 'APC W1', 'APC W2', 'Δ']];
      const row = (n, s) => [n, fmtN(s.net1, 0), fmtN(s.net2, 0), sgn(pctOf(s.net2, s.net1) || 0), fmtN(s.tr1, 0), fmtN(s.tr2, 0), sgn(pctOf(s.tr2, s.tr1) || 0), fmtN(s.net1 / s.tr1, 2), fmtN(s.net2 / s.tr2, 2), sgn(pctOf(s.net2 / s.tr2, s.net1 / s.tr1) || 0)];
      extra.stores.forEach((s) => rows.push(row(s.store, s))); rows.push(row('Iraq total', { net1: T1.net, net2: T2.net, tr1: T1.tr, tr2: T2.tr }));
      D.blocks.push({ slide: 3, title: `Iraq by store: Week 2 vs Week 1`, kind: 'table', rows, src: 'excel' });
    } else {
      const rows = [['Day', 'Net W1 (£)', 'Net W2 (£)', 'Δ', 'Trans. W1', 'Trans. W2', 'Δ', 'APC W1', 'APC W2']];
      dc.forEach((d, i) => { const p = dpv[i]; if (!p) return; rows.push([`${DOW[dowOf(d.date)]} ${dmon(d.date)}`, fmtN(p.net, 2), fmtN(d.net, 2), sgn(pctOf(d.net, p.net) || 0), fmtN(p.tr), fmtN(d.tr), sgn(pctOf(d.tr, p.tr) || 0), fmtN(p.net / p.tr, 2), fmtN(d.net / d.tr, 2)]); });
      rows.push(['Week total', fmtN(T1.net, 2), fmtN(T2.net, 2), sgn(m0.pct), fmtN(T1.tr), fmtN(T2.tr), sgn(m1.pct), fmtN(apc1, 2), fmtN(apc2, 2)]);
      D.blocks.push({ slide: 3, title: 'London: Week 2 vs Week 1 by day', kind: 'table', rows, src: 'excel' });
    }
    // facts calculated from the figures (the written takeaways come from the weekly deck)
    const best = dc.slice().sort((a, b) => b.net - a.net)[0], worst = dc.slice().sort((a, b) => a.net - b.net)[0]; const mny = (v) => (iraq ? 'SAR ' : '£') + fmtN(v, 0);
    D.callouts.push({ slide: 1, kind: 'WHAT HAPPENED', title: `Net sales ${word(m0.pct)} ${Math.abs(m0.pct).toFixed(1)}% to ${mny(m0.curr)}; transactions ${word(m1.pct)} ${Math.abs(m1.pct).toFixed(1)}% and average per cheque ${word(D.metrics[2].pct)} ${Math.abs(D.metrics[2].pct).toFixed(1)}%.`, text: '' });
    if (best && worst) D.callouts.push({ slide: 1, kind: 'WHAT HAPPENED', title: `Best day: ${DOW[dowOf(best.date)]} ${dmon(best.date)} (${mny(best.net)}); weakest: ${DOW[dowOf(worst.date)]} ${dmon(worst.date)} (${mny(worst.net)}).`, text: '' });
    D.callouts.push({ slide: 1, kind: 'WHAT HAPPENED', title: 'Day by day vs Week 1 (net sales): ' + dc.map((d, i) => (dpv[i] ? `${DOW[dowOf(d.date)]} ${sgn(pctOf(d.net, dpv[i].net) || 0)}` : null)).filter(Boolean).join(', ') + '.', text: '' });
    if (iraq && extra.stores) D.callouts.push({ slide: 1, kind: 'WHAT HAPPENED', title: 'By store (net sales vs Week 1): ' + extra.stores.map((s) => `${s.store} ${sgn(s.d1 || 0)}`).join(', ') + '.', text: '' });
    return { D, T1, T2, dc, dpv };
  }
  const MONF = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  /** the two periods to compare: the same days of two consecutive months (“1–21 Oct” and “1–21 Nov”) when the workbook has them, otherwise the last two weeks */
  function periodsOf(dates, issues) {
    const u = [...new Set(dates)].sort(); const months = [...new Set(u.map((d) => d.slice(0, 7)))];
    if (months.length === 2) { const [m1, m2] = months; const a = u.filter((d) => d.startsWith(m1)), b = u.filter((d) => d.startsWith(m2)); const consec = new Date(Date.UTC(+m1.slice(0, 4), +m1.slice(5, 7), 1)).toISOString().slice(0, 7) === m2;
      const s1 = +a[0].slice(8), e1 = +a[a.length - 1].slice(8), s2 = +b[0].slice(8), e2 = +b[b.length - 1].slice(8);
      if (consec && s1 === s2 && e1 === e2 && b.length >= 7) {
        const mk = (x, m) => ({ start: x[0], end: x[x.length - 1], no: null, name: MONF[+m.slice(5, 7) - 1], short: MONN[+m.slice(5, 7) - 1], label: `${s1}–${e1} ${MONN[+m.slice(5, 7) - 1]}` });
        const W = { mode: 'month', prev: mk(a, m1), cur: mk(b, m2) }; const want = e1 - s1 + 1;
        [[a, W.prev], [b, W.cur]].forEach(([x, w]) => { if (x.length !== want) { const miss = []; for (let d = s1; d <= e1; d++) { const iso2 = `${w.start.slice(0, 8)}${String(d).padStart(2, '0')}`; if (!x.includes(iso2)) miss.push(iso2); } issues.push(I('warn', `${w.name}: ${miss.length} day(s) have no sales in the workbook (${miss.slice(0, 4).join(', ')}${miss.length > 4 ? '…' : ''}).`)); } });
        issues.push(I('info', `The workbook has the same days of two months (${W.prev.label} and ${W.cur.label}), so ${W.cur.name} is compared with ${W.prev.name} (not week on week).`)); return W; }
    }
    return weeksOf(dates, issues);
  }
  /** November vs October (same days): the same tiles, table, charts and highlights as the weekly view, labelled by month */
  function buildMonth(market, days, W, extra, issues) {
    const iraq = market === 'Iraq'; const sym = iraq ? '' : '£'; const cur = W.cur, prev = W.prev; const P = prev.short, C = cur.short;
    const wk = (w) => days.filter((d) => d.date >= w.start && d.date <= w.end).sort((a, b) => (a.date < b.date ? -1 : 1));
    const dc = wk(cur), dpv = wk(prev); const tot = (a) => ({ net: sum(a, (d) => d.net), tr: sum(a, (d) => d.tr) }); const T1 = tot(dpv), T2 = tot(dc); const n1 = dpv.length || 1, n2 = dc.length || 1;
    const D = { market, mode: 'month', title: `${market} — ${cur.name} Sales Review (vs ${prev.name})`, period: { start: cur.start, end: cur.end, no: null, label: cur.label }, prevPeriod: { start: prev.start, end: prev.end, no: null, label: prev.label }, weekNo: null, metrics: [], blocks: [], callouts: [], focus: [], info: [], tiles: [], slides: [], source: 'excel', sources: [] };
    const mk = (name, p, c, dec, ex, plain) => { const sy = plain ? '' : sym; const ch = +(c - p).toFixed(dec); return { name, prev: p, curr: c, change: ch, pct: pctOf(ex ? ex.c : c, ex ? ex.p : p), raw: [sy + fmtN(p, dec), sy + fmtN(c, dec), `${ch < 0 ? '–' : '+'}${sy}${fmtN(Math.abs(ch), dec)}`] }; };
    const apc1 = T1.net / T1.tr, apc2 = T2.net / T2.tr;
    if (iraq) D.metrics = [mk('Net sales (SAR)', Math.round(T1.net), Math.round(T2.net), 0), mk('Transactions', T1.tr, T2.tr, 0), mk('APC (SAR)', r2(apc1), r2(apc2), 2, { p: apc1, c: apc2 })];
    else D.metrics = [mk('Net sales (excl. VAT)', Math.round(T1.net), Math.round(T2.net), 0, { p: T1.net, c: T2.net }), mk('Bills', T1.tr, T2.tr, 0, null, true), mk('APC (excl. VAT)', r2(apc1), r2(apc2), 2, { p: apc1, c: apc2 }), mk('Net sales per day (excl. VAT)', Math.round(T1.net / n1), Math.round(T2.net / n2), 0, { p: T1.net / n1, c: T2.net / n2 })];
    const arrow = (m) => (m.pct == null ? '' : `${m.pct < 0 ? '▼ –' : '▲ +'}${Math.abs(m.pct).toFixed(1)}% vs ${P}`);
    const TL = { 'Net sales (excl. VAT)': 'Net sales (excl. VAT)', Bills: 'Bills (transactions)', 'APC (excl. VAT)': 'APC (excl. VAT)', 'Net sales per day (excl. VAT)': 'Net sales per day' };
    D.tiles = D.metrics.map((m) => ({ label: TL[m.name] || m.name, value: m.raw[1], sub: [`${prev.name}: ${m.raw[0]}`, arrow(m)].filter(Boolean) }));
    const big = (v) => (v >= 1e6 ? (v / 1e6).toFixed(2) + 'M' : kfmt(v));
    if (iraq && extra.stores && extra.stores.length) { const s0 = extra.stores.slice().sort((a, b) => b.net2 - a.net2)[0]; D.tiles.push({ label: s0.store, value: big(s0.net2), sub: [`${cur.label} net sales (SAR)`, s0.d1 == null ? '' : `${s0.d1 < 0 ? '▼' : '▲'} ${Math.abs(s0.d1).toFixed(1)}% vs ${P}`].filter(Boolean) }); }
    const cn = iraq ? 'SAR' : 'GBP'; const m0 = D.metrics[0], m1 = D.metrics[1], m2 = D.metrics[2]; const fx = (v) => (iraq ? Math.round(v) : r2(v));
    // day of the month, side by side
    const dom = dc.map((d) => String(+d.date.slice(8))); const byDom = (a) => Object.fromEntries(a.map((d) => [String(+d.date.slice(8)), d]));
    const pv = byDom(dpv), cv = byDom(dc); const cats = [...new Set([...Object.keys(pv), ...dom])].sort((a, b) => a - b);
    const money = (v) => (iraq ? 'SAR ' : '£') + big(v);
    D.blocks.push({ slide: 1, title: `${market}: net sales ${word(m0.pct)} ${Math.abs(m0.pct).toFixed(1)}% to ${money(m0.curr)} (${cur.label} vs ${prev.label})`, kind: 'chart', chart: CH(`Daily net sales by day of the month (${cn})`, 'bar', 'col', cats, [{ name: prev.label, values: cats.map((k) => (pv[k] ? fx(pv[k].net) : null)) }, { name: cur.label, values: cats.map((k) => (cv[k] ? fx(cv[k].net) : null)) }]), src: 'excel' });
    const tt = `${market}: transactions ${word(m1.pct)} ${Math.abs(m1.pct).toFixed(1)}% (${cur.label} vs ${prev.label})`, ta = `${market}: average per cheque ${word(m2.pct)} ${Math.abs(m2.pct).toFixed(1)}% (${cur.label} vs ${prev.label})`;
    D.blocks.push({ slide: 2, title: tt, kind: 'chart', chart: CH('Transactions by day of the month', 'bar', 'col', cats, [{ name: prev.label, values: cats.map((k) => (pv[k] ? pv[k].tr : null)) }, { name: cur.label, values: cats.map((k) => (cv[k] ? cv[k].tr : null)) }]), src: 'excel' }, { slide: 2, title: ta, kind: 'chart', chart: CH(`Average per cheque by day of the month (${cn})`, 'line', '', cats, [{ name: prev.label, values: cats.map((k) => (pv[k] && pv[k].tr ? r2(pv[k].net / pv[k].tr) : null)) }, { name: cur.label, values: cats.map((k) => (cv[k] && cv[k].tr ? r2(cv[k].net / cv[k].tr) : null)) }]), src: 'excel' });
    // week by week (days 1–7, 8–14, 15–21, …) — both months
    const wkNo = (d) => Math.floor((+d.date.slice(8) - 1) / 7); const nW = Math.ceil(Math.max(...dc.map((d) => +d.date.slice(8)), 1) / 7); const W1 = [];
    for (let i = 0; i < nW; i++) { const a = tot(dpv.filter((d) => wkNo(d) === i)), b = tot(dc.filter((d) => wkNo(d) === i)); W1.push({ lab: `Week ${i + 1} (${i * 7 + 1}–${Math.min(i * 7 + 7, +cur.end.slice(8))})`, a, b }); }
    const rowW = (lab, a, b) => [lab, fmtN(a.net, iraq ? 0 : 2), fmtN(b.net, iraq ? 0 : 2), sgn(pctOf(b.net, a.net) || 0), fmtN(a.tr), fmtN(b.tr), sgn(pctOf(b.tr, a.tr) || 0), a.tr ? fmtN(a.net / a.tr, 2) : '–', b.tr ? fmtN(b.net / b.tr, 2) : '–', a.tr && b.tr ? sgn(pctOf(b.net / b.tr, a.net / a.tr) || 0) : '–'];
    const wrows = [['Week', `Sales ${P}`, `Sales ${C}`, 'Δ', `Trans. ${P}`, `Trans. ${C}`, 'Δ', `APC ${P}`, `APC ${C}`, 'Δ'], ...W1.map((w) => rowW(w.lab, w.a, w.b)), rowW(`${cur.label.split(' ')[0]} total`, T1, T2)];
    D.blocks.push({ slide: 3, title: `${market}: ${cur.name} vs ${prev.name}, week by week`, kind: 'table', rows: wrows, src: 'excel' });
    if (iraq && extra.stores) {
      const rows = [['Store', `Sales ${P} (SAR)`, `Sales ${C} (SAR)`, 'Δ', `Trans. ${P}`, `Trans. ${C}`, 'Δ', `APC ${P}`, `APC ${C}`, 'Δ']];
      const row = (n, x) => [n, fmtN(x.net1, 0), fmtN(x.net2, 0), sgn(pctOf(x.net2, x.net1) || 0), fmtN(x.tr1, 0), fmtN(x.tr2, 0), sgn(pctOf(x.tr2, x.tr1) || 0), fmtN(x.net1 / x.tr1, 2), fmtN(x.net2 / x.tr2, 2), sgn(pctOf(x.net2 / x.tr2, x.net1 / x.tr1) || 0)];
      extra.stores.forEach((x) => rows.push(row(x.store, x))); rows.push(row('Iraq total', { net1: T1.net, net2: T2.net, tr1: T1.tr, tr2: T2.tr }));
      D.blocks.push({ slide: 3, title: `Iraq by store: ${cur.label} vs ${prev.label}`, kind: 'table', rows, src: 'excel' });
    } else {
      const rows = [['Day', `Net ${P} (£)`, `Net ${C} (£)`, 'Δ', `Trans. ${P}`, `Trans. ${C}`, 'Δ', `APC ${P}`, `APC ${C}`]];
      cats.forEach((k) => { const a = pv[k], b = cv[k]; if (!a || !b) return; rows.push([`${k} ${C} (${DOW[dowOf(b.date)]}) vs ${k} ${P} (${DOW[dowOf(a.date)]})`, fmtN(a.net, 2), fmtN(b.net, 2), sgn(pctOf(b.net, a.net) || 0), fmtN(a.tr), fmtN(b.tr), sgn(pctOf(b.tr, a.tr) || 0), fmtN(a.net / a.tr, 2), fmtN(b.net / b.tr, 2)]); });
      rows.push([`${cur.label.split(' ')[0]} total`, fmtN(T1.net, 2), fmtN(T2.net, 2), sgn(m0.pct), fmtN(T1.tr), fmtN(T2.tr), sgn(m1.pct), fmtN(apc1, 2), fmtN(apc2, 2)]);
      D.blocks.push({ slide: 3, title: `London: ${cur.label} vs ${prev.label} by day`, kind: 'table', rows, src: 'excel' });
    }
    // highlights calculated from the figures (the written points come from the deck)
    const best = dc.slice().sort((a, b) => b.net - a.net)[0], worst = dc.slice().sort((a, b) => a.net - b.net)[0]; const mny = (v) => (iraq ? 'SAR ' : '£') + fmtN(v, 0);
    D.callouts.push({ slide: 1, kind: 'WHAT HAPPENED', title: `${cur.label}: net sales ${word(m0.pct)} ${Math.abs(m0.pct).toFixed(1)}% on ${prev.label} to ${mny(m0.curr)}; transactions ${word(m1.pct)} ${Math.abs(m1.pct).toFixed(1)}% and average per cheque ${word(m2.pct)} ${Math.abs(m2.pct).toFixed(1)}%.`, text: '' });
    if (best && worst) D.callouts.push({ slide: 1, kind: 'WHAT HAPPENED', title: `Best day: ${DOW[dowOf(best.date)]} ${dmon(best.date)} (${mny(best.net)}); weakest: ${DOW[dowOf(worst.date)]} ${dmon(worst.date)} (${mny(worst.net)}).`, text: '' });
    D.callouts.push({ slide: 1, kind: 'WHAT HAPPENED', title: `Week by week vs ${prev.name} (net sales): ` + W1.map((w) => `${w.lab.replace(/ \(.*/, '')} ${sgn(pctOf(w.b.net, w.a.net) || 0)}`).join(', ') + '.', text: '' });
    if (iraq && extra.stores) D.callouts.push({ slide: 1, kind: 'WHAT HAPPENED', title: `By store (net sales vs ${prev.label}): ` + extra.stores.map((x) => `${x.store} ${sgn(x.d1 || 0)}`).join(', ') + '.', text: '' });
    return { D, T1, T2, dc, dpv };
  }
  /** weeks from the dates in the file: the last 14 days = Week 1 and Week 2 */
  function weeksOf(dates, issues) {
    const u = [...new Set(dates)].sort(); if (!u.length) { issues.push(I('error', 'No dated rows were found.')); return null; }
    const end = u[u.length - 1]; const need = []; for (let i = 13; i >= 0; i--) need.push(addDays(end, -i)); const miss = need.filter((d) => !u.includes(d));
    if (u.filter((d) => d >= need[0]).length < 14) { issues.push(I('error', `The workbook needs two full weeks (14 days) so this week can be compared with last week, but it ends ${end} and only ${u.filter((d) => d >= need[0]).length} of the last 14 days are in it${miss.length ? ' (missing ' + miss.slice(0, 4).join(', ') + (miss.length > 4 ? '…' : '') + ')' : ''}.`)); return null; }
    if (u[0] < need[0]) issues.push(I('info', `The workbook starts ${u[0]}; only the last 14 days (${need[0]} → ${end}) are used.`));
    const W = { prev: { start: need[0], end: need[6] }, cur: { start: need[7], end: need[13] } };
    if (dowOf(W.cur.start) !== 0) issues.push(I('info', `The week starts on a ${['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][dowOf(W.cur.start)]}.`)); return W;
  }
  const periodCheck = (rows, W, issues) => { const t = rows.slice(0, 6).map((r) => (r || []).join(' ')).join(' ').match(/from\s+(\d{1,2}\/\d{1,2}\/\d{4})\s+to\s+(\d{1,2}\/\d{1,2}\/\d{4})/i); if (t) { const a = toISO(t[1]), b = toISO(t[2]); if (b && b !== W.cur.end) issues.push(I('warn', `The workbook header says the period ends ${b}, but the last day with sales is ${W.cur.end}.`)); } };

  function parseLondonExcel(wb, det, fileName, issues) {
    const days = []; const per = [];
    (det.sheets || [det]).forEach((sh) => { const H = nrow(sh.rows[sh.hi]); const c = { day: colIdx(H, /^accountingday/), net: colIdx(H, /^netsales/), tr: colIdx(H, /^transactions/) >= 0 ? colIdx(H, /^transactions/) : colIdx(H, /^bills$/), gross: colIdx(H, /grosssalesafterdiscount/), vat: colIdx(H, /^vat.*amount/) >= 0 ? colIdx(H, /^vat.*amount/) : colIdx(H, /^vat$/) };
      const d0 = []; let grand = null;
      sh.rows.slice(sh.hi + 1).forEach((r) => { if (!r) return; if (/grand\s*total/i.test(String(r[0] || ''))) { grand = { net: num(r[c.net]), tr: num(r[c.tr]), gross: c.gross >= 0 ? num(r[c.gross]) : null }; return; } const d = toISO(r[c.day]); if (d && num(r[c.net]) != null) d0.push({ date: d, net: num(r[c.net]), tr: num(r[c.tr]) || 0, gross: c.gross >= 0 ? num(r[c.gross]) || 0 : 0, vat: c.vat >= 0 ? num(r[c.vat]) || 0 : 0 }); });
      days.push(...d0); per.push({ name: sh.sheet, days: d0, grand }); });
    const W = periodsOf(days.map((d) => d.date), issues); if (!W) return null; periodCheck(det.rows, W, issues);
    if (new Set(days.map((d) => d.date)).size !== days.length) issues.push(I('warn', 'Some dates appear more than once in the daily sheet(s).'));
    per.forEach(({ name, days: d0, grand }) => { if (!grand) return; const t = { net: sum(d0, (d) => d.net), tr: sum(d0, (d) => d.tr) }; const w = per.length > 1 ? ` (sheet “${name}”)` : ''; if (grand.net != null && Math.abs(t.net - grand.net) > Math.max(1, grand.net * 0.0005)) issues.push(I('warn', `The days add up to £${fmtN(t.net, 2)} net sales but the Grand Total row says £${fmtN(grand.net, 2)}${w}.`)); if (grand.tr != null && Math.abs(t.tr - grand.tr) > 1) issues.push(I('warn', `The days add up to ${fmtN(t.tr)} transactions but the Grand Total row says ${fmtN(grand.tr)}${w}.`)); });
    days.forEach((d) => { if (d.gross && d.vat && Math.abs(d.gross - d.vat - d.net) > 1.5) issues.push(I('warn', `${d.date}: gross after discount − VAT = ${fmtN(d.gross - d.vat, 2)} but net sales is ${fmtN(d.net, 2)}.`)); });
    const { D, T1, T2 } = W.mode === 'month' ? buildMonth('London', days, W, {}, issues) : buildMarket('London', days, W, {}, issues);
    const wkOf = (d) => (d >= W.cur.start && d <= W.cur.end ? 2 : d >= W.prev.start && d <= W.prev.end ? 1 : 0);
    // hourly
    const hs = sheetBy(wb, (n) => n.some((x) => /^closinghour/.test(x)) && n.some((x) => /^accountingday/.test(x)));
    if (hs) { const HH = nrow(hs.rows[hs.hi]); const ci = { day: colIdx(HH, /^accountingday/), hour: colIdx(HH, /^closinghour/), sales: colIdx(HH, /grosssalesafterdiscount/), bills: colIdx(HH, /^bills/) };
      const agg = { 1: {}, 2: {} }; const dayTot = {}; let dcur = null;
      hs.rows.slice(hs.hi + 1).forEach((r) => { if (!r) return; const d = toISO(r[ci.day]); if (d) dcur = d; if (r[ci.hour] == null || !/^\d{1,2}$/.test(String(r[ci.hour]).trim()) || !dcur) return; const w = wkOf(dcur); if (!w) return; const h = String(r[ci.hour]).trim().padStart(2, '0'); const sv = num(r[ci.sales]) || 0, bv = ci.bills >= 0 ? num(r[ci.bills]) || 0 : 0; const a = (agg[w][h] = agg[w][h] || { s: 0, b: 0 }); a.s += sv; a.b += bv; dayTot[dcur] = (dayTot[dcur] || 0) + sv; });
      const bad = days.filter((d) => wkOf(d.date) && d.gross && dayTot[d.date] != null && Math.abs(dayTot[d.date] - d.gross) > 1.5); if (bad.length) issues.push(I('warn', `Hourly sales do not add up to the daily gross sales on ${bad.slice(0, 3).map((d) => d.date).join(', ')}${bad.length > 3 ? '…' : ''}.`));
      const hrs = [...new Set([...Object.keys(agg[1]), ...Object.keys(agg[2])])].sort();
      if (hrs.length) { D.blocks.push({ slide: 4, title: W.mode === 'month' ? `London: sales by hour, ${!Object.keys(agg[1]).length ? W.cur.label : W.cur.label + ' vs ' + W.prev.label} (gross after discount, incl. VAT)` : 'London: sales by hour, Week 2 vs Week 1 (gross after discount, incl. VAT)', kind: 'chart', chart: CH(W.mode === 'month' ? 'Sales by hour (£, incl. VAT)' : 'Sales by hour, Week 2 vs Week 1 (£, incl. VAT)', 'bar', 'col', hrs.map((h) => h + ':00'), (W.mode === 'month' && !Object.keys(agg[1]).length ? [{ name: W.cur.label, values: hrs.map((h) => r2((agg[2][h] || { s: 0 }).s)) }] : [{ name: W.mode === 'month' ? W.prev.label : 'Week 1', values: hrs.map((h) => r2((agg[1][h] || { s: 0 }).s)) }, { name: W.mode === 'month' ? W.cur.label : 'Week 2', values: hrs.map((h) => r2((agg[2][h] || { s: 0 }).s)) }])), src: 'excel' });
        const t2 = sum(hrs, (h) => (agg[2][h] || { s: 0 }).s); const peak = hrs.slice().sort((a, b) => ((agg[2][b] || { s: 0 }).s) - ((agg[2][a] || { s: 0 }).s))[0]; const lateS = sum(hrs.filter((h) => +h >= 17 && +h < 22), (h) => (agg[2][h] || { s: 0 }).s);
        if (t2 > 0) D.callouts.push({ slide: 4, kind: 'WHAT HAPPENED', title: `Busiest hour in ${W.mode === 'month' ? W.cur.label : 'Week 2'}: ${peak}:00 (£${fmtN((agg[2][peak] || { s: 0 }).s, 0)} gross); 17:00–22:00 brought ${((lateS / t2) * 100).toFixed(0)}% of the ${W.mode === 'month' ? 'period' : 'week'}'s sales.`, text: '' }); }
    } else issues.push(I('info', 'No “Revenue per hour” sheet found: the hourly chart is skipped.'));
    // categories
    const cs = sheetBy(wb, (n) => /^itemcategory/.test(n[0] || '') && n.some((x) => /^numberofguests/.test(x)) && !n.some((x) => /^item$/.test(x)));
    if (cs) { const CC = nrow(cs.rows[cs.hi]); const ci = { cat: 0, g: colIdx(CC, /^numberofguests/), s: colIdx(CC, /grosssalesafterdiscount/), b: colIdx(CC, /^bills/) }; const cats = []; let grandC = null;
      cs.rows.slice(cs.hi + 1).forEach((r) => { if (!r || r[0] == null) return; if (/grand\s*total/i.test(String(r[0]))) { grandC = num(r[ci.s]); return; } if (/total$/i.test(String(r[0]).trim())) return; cats.push({ cat: String(r[0]).trim(), g: num(r[ci.g]) || 0, s: num(r[ci.s]) || 0, b: num(r[ci.b]) || 0 }); });
      const T = sum(cats, (x) => x.s); if (grandC != null && Math.abs(T - grandC) > 1) issues.push(I('warn', `Categories add up to £${fmtN(T, 2)} but the Grand Total row says £${fmtN(grandC, 2)}.`));
      const csp = sheetPeriod(cs.rows) || { start: W.prev.start, end: W.cur.end }; const allS = sum(days.filter((d) => d.date >= csp.start && d.date <= csp.end), (d) => d.gross); if (allS && Math.abs(T - allS) > Math.max(2, allS * 0.001)) issues.push(I('warn', `Category sales (£${fmtN(T, 2)}) differ from the daily gross sales after discount (£${fmtN(allS, 2)}).`));
      cats.sort((a, b) => b.s - a.s); const rows = [['#', 'Category', 'Sales (£)', 'Share', 'Guests', 'Sales / guest']]; cats.forEach((x, i) => rows.push([String(i + 1), x.cat, fmtN(x.s, 0), ((x.s / T) * 100).toFixed(1) + '%', fmtN(x.g), x.g ? fmtN(x.s / x.g, 2) : '–']));
      const lab = `${dmon(csp.start)} – ${dmon(csp.end)}`; const both = csp.start <= W.prev.end && csp.end >= W.cur.start ? (W.mode === 'month' ? '; both months together' : '; both weeks together') : '';
      D.blocks.push({ slide: 5, title: `London: sales by item category, ${lab} (after discount, incl. VAT${both})`, kind: 'table', rows, src: 'excel' }, { slide: 5, title: `London: sales by item category, ${lab} (after discount, incl. VAT${both})`, kind: 'chart', chart: CH('Sales by item category (£, incl. VAT)', 'bar', 'bar', cats.slice(0, 8).map((x) => x.cat), [{ name: 'Sales (£)', values: cats.slice(0, 8).map((x) => r2(x.s)) }]), src: 'excel' });
    } else issues.push(I('info', 'No “Category Wise sales” sheet found: the category table is skipped.'));
    // items
    const is = sheetBy(wb, (n) => /^itemcategory/.test(n[0] || '') && n.some((x) => /^item$/.test(x)) && n.some((x) => /^itemsize$/.test(x))); const isp = is ? sheetPeriod(is.rows) : null;
    if (is) { const II = nrow(is.rows[is.hi]); const ci = { cat: 0, item: colIdx(II, /^item$/), size: colIdx(II, /^itemsize$/), q: colIdx(II, /^numberofguests/), s: colIdx(II, /grosssalesafterdiscount/) }; let cat = ''; let grandI = null;
      const agg = new Map(); let curName = ''; const scale = colIdx(II, /^itemsizesscale|^sizesscale|^itemsizescale/);
      is.rows.slice(is.hi + 1).forEach((r) => { if (!r) return; if (/grand\s*total/i.test(String(r[0] || ''))) { grandI = num(r[ci.s]); return; } if (r[0] != null) { const t = String(r[0]).trim(); if (/total$/i.test(t)) return; cat = t; }
        const it = r[ci.item] == null ? '' : String(r[ci.item]).replace(/\u00a0/g, ' ').trim(); if (it && / total$/i.test(it)) return; if (scale >= 0 && /^\s*total\s*$/i.test(String(r[scale] || ''))) return; if (it) curName = it; if (!curName) return;
        const sv = num(r[ci.s]); if (sv == null) return; const k = cat + '|' + curName; const o = agg.get(k) || { name: curName, cat, q: 0, s: 0 }; o.q += num(r[ci.q]) || 0; o.s += sv; agg.set(k, o); });
      const out = [...agg.values()];
      const T = sum(out, (x) => x.s); if (grandI != null && Math.abs(T - grandI) > Math.max(1, grandI * 0.0005)) issues.push(I('warn', `Items add up to £${fmtN(T, 2)} but the Grand Total row says £${fmtN(grandI, 2)}.`));
      out.sort((a, b) => b.s - a.s); const top = out.slice(0, 10); const rows = [['#', 'Item', 'Units', 'Sales (£)', 'Share']]; top.forEach((x, i) => rows.push([String(i + 1), x.name, fmtN(x.q), fmtN(x.s, 0), ((x.s / T) * 100).toFixed(1) + '%'])); rows.push(['', 'Top 10 total', fmtN(sum(top, (x) => x.q)), fmtN(sum(top, (x) => x.s), 0), ((sum(top, (x) => x.s) / T) * 100).toFixed(1) + '%']);
      D.blocks.push({ slide: 6, title: `London: top 10 items, ${isp ? dmon(isp.start) + ' – ' + dmon(isp.end) : dmon(W.prev.start) + ' – ' + dmon(W.cur.end)} (after discount, incl. VAT${isp && !(isp.start <= W.prev.end && isp.end >= W.cur.start) ? '' : W.mode === 'month' ? '; both months together' : '; both weeks together'})`, kind: 'table', rows, src: 'excel' });
    } else { const fake = wb.SheetNames.find((n) => /item/i.test(n)); issues.push(fake ? I('warn', `The sheet “${fake}” has no item columns (it repeats the daily totals), so London’s top-items table is skipped. Ask for a true item-level export.`) : I('info', 'No “Itemwise sales” sheet found: the top-items table is skipped.')); }
    D.slides = wb.SheetNames.map((n, i) => ({ n: i + 1, title: n })); D.sources = [{ kind: 'excel', file: fileName }];
    issues.push(I('info', `Read from the workbook: ${days.length} days (${W.prev.start} → ${W.cur.end}). ${W.mode === 'month' ? `Compared: ${W.cur.label} (${W.cur.start} → ${W.cur.end}) vs ${W.prev.label} (${W.prev.start} → ${W.prev.end}).` : `Week 1 = ${W.prev.start} → ${W.prev.end}, Week 2 = ${W.cur.start} → ${W.cur.end}.`} The highlights are calculated from the figures; upload the weekly deck to add its written takeaways and Google reviews.`));
    return { D, W };
  }

  function parseIraqExcel(wb, det, fileName, issues) {
    const rowsD = []; const grands = [];
    (det.sheets || [det]).forEach((sh) => { const H = nrow(sh.rows[sh.hi]); const c = { store: 0, day: colIdx(H, /^accountingday/), net: colIdx(H, /^netsales.*iqd/), sar: colIdx(H, /^netsales.*sar$/), bills: colIdx(H, /^bills/) }; let store = null, grand = null; const r0 = [];
      sh.rows.slice(sh.hi + 1).forEach((r) => { if (!r) return; const a = r[0] == null ? '' : String(r[0]).trim(); if (/grand\s*total/i.test(a)) { grand = { iqd: num(r[c.net]), bills: num(r[c.bills]) }; return; } if (a && /total$/i.test(a)) return; if (a) store = a; const d = toISO(r[c.day]); if (d && store && num(r[c.net]) != null) r0.push({ store, date: d, iqd: num(r[c.net]), sar: c.sar >= 0 ? num(r[c.sar]) : null, bills: num(r[c.bills]) || 0 }); });
      rowsD.push(...r0); grands.push({ name: sh.sheet, rows: r0, grand }); });
    // IQD -> SAR: use the SAR column of the item sheet when there is one
    const it = sheetBy(wb, (n) => n.some((x) => /^item$/.test(x)) && n.some((x) => /^accountingday/.test(x)) && n.some((x) => /^netsales.*iqd/.test(x)));
    let rate = 404, rateNote = 'IQD → SAR at 404 (no SAR column was found in the workbook, so the usual rate is used).';
    const daySar = rowsD.filter((r) => r.iqd > 0 && r.sar > 0).map((r) => r.iqd / r.sar); // the daily sheet's own SAR column gives the rate it used
    if (daySar.length) { daySar.sort((x, y) => x - y); rate = +daySar[Math.floor(daySar.length / 2)].toFixed(4); rateNote = `SAR as written in the daily sheet (“Net Sales, SAR”), i.e. IQD → SAR at ${fmtN(rate, 2)}${daySar[daySar.length - 1] - daySar[0] > 0.01 ? ` (between ${fmtN(daySar[0], 2)} and ${fmtN(daySar[daySar.length - 1], 2)})` : ''}.`; }
    else if (it) { const II = nrow(it.rows[it.hi]); const ni = colIdx(II, /^netsales.*iqd/), si = colIdx(II, /^sar$/) >= 0 ? colIdx(II, /^sar$/) : colIdx(II, /sar$/); const rs = []; it.rows.slice(it.hi + 1).forEach((r) => { if (!r) return; const a = num(r[ni]), b = num(r[si]); if (a > 0 && b > 0) rs.push(a / b); }); if (rs.length) { rs.sort((x, y) => x - y); rate = +rs[Math.floor(rs.length / 2)].toFixed(4); const mn = rs[0], mx = rs[rs.length - 1]; rateNote = `IQD → SAR at ${rate} (from the SAR column of the item sheet).`; if ((mx - mn) / mn > 0.005) issues.push(I('warn', `IQD per SAR is not constant in the item sheet (${mn.toFixed(1)} to ${mx.toFixed(1)}).`)); } }
    const W = periodsOf(rowsD.map((d) => d.date), issues); if (!W) return null; periodCheck(det.rows, W, issues);
    const toSar = (r) => (r.sar != null ? r.sar : r.iqd / rate); const byDay = {}; rowsD.forEach((r) => { const d = (byDay[r.date] = byDay[r.date] || { date: r.date, net: 0, tr: 0 }); d.net += toSar(r); d.tr += r.bills; });
    const days = Object.values(byDay);
    grands.forEach(({ name, rows: r0, grand }) => { if (!grand) return; const t = { iqd: sum(r0, (d) => d.iqd), bills: sum(r0, (d) => d.bills) }; const w = grands.length > 1 ? ` (sheet “${name}”)` : ''; if (grand.iqd != null && Math.abs(t.iqd - grand.iqd) > Math.max(1, grand.iqd * 0.0005)) issues.push(I('warn', `The stores add up to IQD ${fmtN(t.iqd)} but the Grand Total row says IQD ${fmtN(grand.iqd)}${w}.`)); if (grand.bills != null && Math.abs(t.bills - grand.bills) > 1) issues.push(I('warn', `The stores add up to ${fmtN(t.bills)} bills but the Grand Total row says ${fmtN(grand.bills)}${w}.`)); });
    const inW = (d, w) => d >= w.start && d <= w.end; const names = [...new Set(rowsD.map((r) => r.store))];
    const stores = names.map((s) => { const a = rowsD.filter((r) => r.store === s); const f = (w, k) => sum(a.filter((r) => inW(r.date, w)), (r) => (k === 'net' ? toSar(r) : r.bills)); const o = { store: s, net1: f(W.prev, 'net'), net2: f(W.cur, 'net'), tr1: f(W.prev, 'tr'), tr2: f(W.cur, 'tr') }; o.d1 = o.net1 ? pctOf(o.net2, o.net1) : null; return o; }).filter((s) => s.net1 || s.net2);
    const { D } = W.mode === 'month' ? buildMonth('Iraq', days, W, { stores }, issues) : buildMarket('Iraq', days, W, { stores }, issues); D.fx = rate;
    // items
    if (it) { const II = nrow(it.rows[it.hi]); const ci = { day: colIdx(II, /^accountingday/), store: colIdx(II, /^store$/), item: colIdx(II, /^item$/), code: colIdx(II, /^itemcode/), q: colIdx(II, /^numberof.*items?$/), iqd: colIdx(II, /^netsales.*iqd/) };
      const agg = {}; let dcur = null, scur = null; let totIqd = 0; let grandI = null; let iMin = null, iMax = null;
      it.rows.slice(it.hi + 1).forEach((r) => { if (!r) return; const a0 = r[0] == null ? '' : String(r[0]).trim(); if (/grand\s*total/i.test(a0)) { grandI = num(r[ci.iqd]); return; } if (a0 && /total$/i.test(a0)) return; const d = toISO(r[ci.day]); if (d) dcur = d; if (r[ci.store] != null && !/total$/i.test(String(r[ci.store]))) scur = String(r[ci.store]).trim(); if (r[ci.item] == null || !dcur) return; if (dcur < W.prev.start || dcur > W.cur.end) return; if (!iMin || dcur < iMin) iMin = dcur; if (!iMax || dcur > iMax) iMax = dcur;
        const nm = nameOnly(r[ci.item]); const key = String(r[ci.code] != null ? r[ci.code] : nm); const o = (agg[key] = agg[key] || { name: nm, q: 0, iqd: 0 }); o.q += num(r[ci.q]) || 0; o.iqd += num(r[ci.iqd]) || 0; totIqd += num(r[ci.iqd]) || 0; });
      const T = sum(days.filter((d) => iMin && d.date >= iMin && d.date <= iMax), (d) => d.net); if (Math.abs(totIqd / rate - T) > Math.max(2, T * 0.0005)) issues.push(I('warn', `Item sales (SAR ${fmtN(totIqd / rate, 0)}) differ from the daily sales of the same dates (SAR ${fmtN(T, 0)}).`));
      if (grandI != null && Math.abs(totIqd - grandI) > Math.max(1, grandI * 0.0005)) issues.push(I('warn', `Items add up to IQD ${fmtN(totIqd)} but the Grand Total row says IQD ${fmtN(grandI)}.`));
      const all = Object.values(agg).sort((a, b) => b.iqd - a.iqd).slice(0, 10); let cum = 0; const rows = [['#', 'Item', 'Sales SAR', 'Qty', 'Contrib.', 'Cum.']];
      all.forEach((x, i) => { const sar = x.iqd / rate; cum += sar; rows.push([String(i + 1), x.name, fmtN(sar, 0), fmtN(x.q), ((sar / T) * 100).toFixed(1) + '%', ((cum / T) * 100).toFixed(1) + '%']); });
      if (iMin) D.blocks.push({ slide: 4, title: `Iraq: top 10 items, ${dmon(iMin)} – ${dmon(iMax)} (all stores${iMin <= W.prev.end && iMax >= W.cur.start ? (W.mode === 'month' ? ', both months together' : ', both weeks together') : ''})`, kind: 'table', rows, src: 'excel' });
    } else issues.push(I('info', 'No “Item wise sales” sheet found: the top-items table is skipped.'));
    D.slides = wb.SheetNames.map((n, i) => ({ n: i + 1, title: n })); D.sources = [{ kind: 'excel', file: fileName }];
    issues.push(I('info', `Read from the workbook: ${rowsD.length} store-days (${W.prev.start} → ${W.cur.end}). ${rateNote} ${W.mode === 'month' ? `Compared: ${W.cur.label} (${W.cur.start} → ${W.cur.end}) vs ${W.prev.label} (${W.prev.start} → ${W.prev.end}).` : `Week 1 = ${W.prev.start} → ${W.prev.end}, Week 2 = ${W.cur.start} → ${W.cur.end}.`} The highlights are calculated from the figures; upload the weekly deck to add its written takeaways and Google reviews.`));
    return { D, W };
  }

  /* =====================================================================================
     3. combining the deck and the workbook of the same week
     ===================================================================================== */
  const kindOf = (d) => (d && d.source === 'excel' ? 'excel' : 'deck');
  const partsOf = (d) => (d.source === 'deck+excel' ? { deck: d.srcDeck || null, excel: d.srcExcel || null } : kindOf(d) === 'excel' ? { deck: null, excel: d } : { deck: d, excel: null });
  const blockKey = (b) => (b.kind === 'chart' ? 'c|' + norm((b.chart && b.chart.title) || b.title) : 't|' + norm((b.rows[0] || []).join('|')));
  function mergeParts(deck, xl, issues, label) {
    const out = { ...deck }; delete out.srcDeck; delete out.srcExcel;
    // the figures: the deck's, unless the workbook disagrees
    let differ = false; (xl.metrics || []).forEach((m) => { const dm = (deck.metrics || []).find((x) => norm(x.name) === norm(m.name)); if (!dm) return; ['prev', 'curr'].forEach((k) => { if (dm[k] != null && m[k] != null && Math.abs(dm[k] - m[k]) > Math.max(1.5, Math.abs(m[k]) * 0.002)) { differ = true; issues.push(I('warn', `${label}: the deck and the workbook disagree on ${m.name} (${k === 'curr' ? 'this' : 'last'} week): deck ${dm.raw[k === 'curr' ? 1 : 0]}, workbook ${m.raw[k === 'curr' ? 1 : 0]}. The workbook figures are used.`)); } }); });
    if (differ) { out.metrics = xl.metrics; out.tiles = xl.tiles; }
    if (deck.period && xl.period && (deck.period.end !== xl.period.end || deck.period.start !== xl.period.start)) issues.push(I('warn', `${label}: the deck covers ${deck.period.start} → ${deck.period.end} but the workbook covers ${xl.period.start} → ${xl.period.end}.`));
    if (!(out.callouts || []).length) out.callouts = xl.callouts || []; if (!(out.focus || []).length) out.focus = xl.focus || []; if (!(out.info || []).length) out.info = xl.info || []; if (!(out.tiles || []).length) out.tiles = xl.tiles || [];
    const keys = new Set((deck.blocks || []).map(blockKey)); out.blocks = [...(deck.blocks || []), ...(xl.blocks || []).filter((b) => !keys.has(blockKey(b)))];
    out.source = 'deck+excel'; out.sources = [...(deck.sources || [{ kind: 'deck', file: '' }]), ...(xl.sources || [])].filter((s, i, a) => a.findIndex((t) => t.kind === s.kind && t.file === s.file) === i); out.srcDeck = deck; out.srcExcel = xl; return out;
  }
  /** called with the freshly read dataset: if the other source for the same market and week is already stored, combine them */
  function reconcile(type, ds, existing, issues) {
    if (!ds || !ds.data || !(type === 'london' || type === 'iraq')) return;
    const e = (existing || []).filter((x) => x.type === type && x.end === ds.end && x.data).sort((a, b) => (a.uploadedAt < b.uploadedAt ? 1 : -1))[0]; const mine = kindOf(ds.data); const p = e ? partsOf(e.data) : { deck: null, excel: null };
    p[mine] = ds.data; if (!(p.deck && p.excel)) return;
    const label = type === 'iraq' ? 'Iraq' : 'London'; const other = mine === 'deck' ? 'workbook' : 'weekly deck';
    ds.data = mergeParts(p.deck, p.excel, issues, label); for (let i = issues.length - 1; i >= 0; i--) if (/already exists\. Approving replaces it/.test(issues[i].msg)) issues.splice(i, 1);
    issues.push(I('info', `${label}: combined with the ${other} already uploaded for this week — the deck's written takeaways and Google reviews are kept, and the tables and charts that only the workbook has are added.`));
  }

  async function analyzeExcel(buf, name, ov, template, existing, hash, others) {
    ov = ov || {}; existing = existing || []; const issues = [];
    let wb; try { wb = root.XLSX.read(buf, { type: 'array', cellDates: false }); } catch (e) { return { type: null, ds: null, issues: [I('error', `“${name}” could not be opened as an Excel file (${e.message}).`)] }; }
    const det = detectExcel(wb);
    if (!det) return { type: null, ds: null, issues: [I('error', `“${name}” was not recognised. Expected the London workbook (sheet “Revenue by day” with Accounting day / Transactions or Bills / Net Sales) or the Iraq workbook (sheet “A-Daily Sales Report” with Store / Accounting day / Net Sales IQD).`)] };
    const r = det.market === 'London' ? parseLondonExcel(wb, det, name, issues) : parseIraqExcel(wb, det, name, issues);
    if (!r) return { type: det.market.toLowerCase(), ds: null, issues };
    const type = det.market.toLowerCase(); const D = r.D; const ds = { type, start: D.period.start, end: D.period.end, data: D };
    if (ov.asOf && ov.asOf.date) { /* the weeks come from the dates in the file; nothing to override */ }
    X.history(type, ds, D, existing, hash, issues);
    reconcile(type, ds, existing, issues);
    return { type, ds, issues };
  }

  /* =====================================================================================
     4. "HM Weekly Event Report" PDF: Sales Overview / Sales Mix & Top Products / Events & Operations
     ===================================================================================== */
  const flat = (pages, i) => (pages && pages[i] ? pages[i].items.map((x) => x.s).join(' ') : '');
  const isOverviewPdf = (pages) => { const t = flat(pages, 0); return /sales overview/i.test(t) && /weekly event report/i.test(t) && /event performance/i.test(t); };
  const rowsOf = (its, tol) => { const rows = []; [...its].sort((a, b) => a.y - b.y || a.x - b.x).forEach((i) => { const r = rows.find((q) => Math.abs(q.y - i.y) <= (tol || 3)); if (r) r.items.push(i); else rows.push({ y: i.y, items: [i] }); }); rows.forEach((r) => r.items.sort((a, b) => a.x - b.x)); return rows; };
  const joinRun = (its) => its.slice().sort((a, b) => a.x - b.x).reduce((t, i, k, a) => t + (k && i.x - (a[k - 1].x + a[k - 1].w) > 1.5 ? ' ' : '') + i.s, '');
  const NUMT = /^\d[\d,]*(\.\d+)?%?$/; const DASH = /^[–—-]$/;
  /** glue "63.75" + "%" into one token */
  const glue = (its) => { const out = []; const ps = its.filter((i) => i.s === '%'); const used = new Set(); its.forEach((t) => { if (t.s === '%') return; const p = ps.find((q) => !used.has(q) && Math.abs(q.y - t.y) <= 3 && Math.abs(q.x - (t.x + t.w)) <= 3 && NUMT.test(t.s)); if (p) { used.add(p); out.push({ ...t, s: t.s + '%', w: t.w + p.w }); } else out.push(t); }); its.forEach((t) => { if (t.s === '%' && !used.has(t)) out.push(t); }); return out; };
  const nearest = (anchors, edge, tol) => { let best = null; Object.entries(anchors).forEach(([k, a]) => { if (a == null) return; const d = Math.abs(a - edge); if (d <= tol && (!best || d < best.d)) best = { k, d }; }); return best ? best.k : null; };
  const cellVal = (s) => (s == null ? null : DASH.test(s) ? null : val(String(s).replace('%', '')));

  function overviewPage1(P, issues) {
    const rows = rowsOf(P.items, 3); const out = { title: joinRun((rows[0] || { items: [] }).items), sub: rows[1] ? joinRun(rows[1].items) : '', kpis: [], events: [], total: null, highlights: '' };
    const vi = rows.findIndex((r, i) => i > 1 && r.items.length >= 4 && r.items.every((x) => NUMT.test(x.s))); const lr = vi >= 0 ? rows[vi + 1] : null;
    if (vi >= 0) { const m = []; rows[vi].items.forEach((t) => { const l = m[m.length - 1]; if (l && t.x - (l.x + l.w) <= 1.5) { l.s += t.s; l.w = t.x + t.w - l.x; } else m.push({ ...t }); }); rows[vi] = { ...rows[vi], items: m }; } // a value printed as separate glyphs (“1” “3”) is one number
    if (vi >= 0 && lr) rows[vi].items.forEach((v, i, a) => { const x0 = v.x - 8, x1 = a[i + 1] ? a[i + 1].x - 8 : 1e9; out.kpis.push({ value: v.s, x: v.x, y: v.y, label: joinRun(lr.items.filter((l) => l.x >= x0 && l.x < x1)), ly: lr.y }); }); else issues.push(I('warn', 'The headline figures were not found on the first page.'));
    const hi = rows.findIndex((r) => r.items.some((x) => /^event$/i.test(x.s)) && r.items.some((x) => /^status$/i.test(x.s))); if (hi < 0) { issues.push(I('error', 'The event table (Event / Status / Sales days / …) was not found on the first page.')); return out; }
    const hy = rows[hi].y; const ht = P.items.filter((i) => Math.abs(i.y - hy) <= 14); const edge = (re) => { const t = ht.find((i) => re.test(i.s)); return t ? t.x + t.w : null; };
    const anchors = { days: edge(/^sales days$/i), trans: edge(/^transactions$/i), net: edge(/^net sales/i), daily: edge(/^avg daily$/i), avg: edge(/^avg sale$/i), cups: edge(/^cups( served)?$/i), drip: edge(/^drip cups$/i), share: edge(/^% of sales$/i) };
    const statusX = (ht.find((i) => /^status$/i.test(i.s)) || { x: 290 }).x - 6; const daysLeft = anchors.days ? anchors.days - 20 : 380;
    Object.entries(anchors).forEach(([k, v]) => { if (v == null) issues.push(I('warn', `The “${k}” column header was not found in the event table.`)); });
    const body = rows.slice(hi + 1); const stop = body.findIndex((r) => /^total$/i.test(joinRun(r.items.filter((x) => x.x < statusX)).trim()));
    (stop >= 0 ? body.slice(0, stop) : body).forEach((r) => {
      const its = glue(r.items); const nameP = its.filter((x) => x.x + x.w <= statusX + 2), statusP = its.filter((x) => x.x >= statusX && x.x + x.w < daysLeft), numP = its.filter((x) => x.x + x.w >= daysLeft);
      if (!nameP.length) return; if (!numP.length && !statusP.length) return; const cells = {};
      numP.forEach((t) => { const k = nearest(anchors, t.x + t.w, 8); if (!k) { issues.push(I('warn', `“${joinRun(nameP)}”: a figure (${t.s}) does not sit under any column.`)); return; } cells[k] = t.s; });
      out.events.push({ name: joinRun(nameP).trim(), status: joinRun(statusP).trim(), cells });
    });
    if (stop >= 0) { const tr = glue(body[stop].items); const cells = {}; tr.filter((x) => x.x + x.w >= daysLeft).forEach((t) => { const k = nearest(anchors, t.x + t.w, 8); if (k) cells[k] = t.s; }); out.total = cells; out.highlights = body.slice(stop + 1).map((r) => joinRun(r.items)).join(' | '); out.footnotes = body.slice(stop + 1).map((r) => joinRun(r.items).trim()).filter((t) => /^\*/.test(t)); }
    return out;
  }
  function overviewPage2(P, issues) {
    const out = { products: [], productTotal: null, cats: [], catTotal: null, drip: [], dripTotal: null };
    const Lx = glue(P.items.filter((i) => i.x < 530)), Rx = glue(P.items.filter((i) => i.x >= 530));
    const hdrL = rowsOf(Lx, 3).find((r) => r.items.some((x) => /^product$/i.test(x.s))); if (hdrL) {
      const e = (re) => { const t = hdrL.items.find((i) => re.test(i.s)); return t ? t.x + t.w : null; }; const A = { sales: e(/^sales/i), qty: e(/^qty$/i), share: e(/^share$/i), price: e(/^avg price/i) };
      rowsOf(Lx.filter((i) => i.y > hdrL.y + 4), 3).forEach((r) => { const idx = r.items.find((x) => /^\d{1,2}$/.test(x.s) && x.x < 70); const cells = {}; const nameT = [];
        r.items.forEach((t) => { if (t === idx) return; const k = nearest(A, t.x + t.w, 8); if (k && (NUMT.test(t.s) || DASH.test(t.s))) cells[k] = t.s; else nameT.push(t); });
        const nm = joinRun(nameT).trim(); if (cells.sales == null) return; if (idx) out.products.push({ no: idx.s, name: nm, cells }); else if (/total/i.test(nm)) out.productTotal = { name: nm, cells }; });
    } else issues.push(I('error', 'The “Top 10 sold products” table was not found on page 2.'));
    const hdrR = rowsOf(Rx, 3).find((r) => r.items.some((x) => /^category$/i.test(x.s))); if (hdrR) {
      const ht = Rx.filter((i) => Math.abs(i.y - hdrR.y) <= 14); const e = (re) => { const t = ht.find((i) => re.test(i.s)); return t ? t.x + t.w : null; }; const A = { sales: e(/^sales/i), qty: e(/^cups$/i) || e(/^qty/i), share: e(/^share$/i), rank: e(/^rank$/i) };
      const dripY = (Rx.find((i) => /^drip coffee mix/i.test(i.s)) || { y: 1e9 }).y;
      rowsOf(Rx.filter((i) => i.y > hdrR.y + 12 && i.y < dripY - 4), 3).forEach((r) => { const cells = {}; const nameT = []; r.items.forEach((t) => { const k = nearest(A, t.x + t.w, 9); if (k && (NUMT.test(t.s) || DASH.test(t.s))) cells[k] = t.s; else nameT.push(t); }); const nm = joinRun(nameT).trim(); if (!nm || cells.sales == null) return; if (/^total$/i.test(nm)) out.catTotal = cells; else out.cats.push({ name: nm, cells }); });
      // drip mix boxes
      const dt = Rx.find((i) => /^drip coffee mix/i.test(i.s)); if (dt) { const rr = rowsOf(Rx.filter((i) => i.y > dt.y + 4), 3); const heads = rr[0] ? rr[0].items.filter((i) => /drip/i.test(i.s)) : [];
        const drows = rr.slice(1); heads.forEach((hd, k) => { const x0 = hd.x - 8, x1 = heads[k + 1] ? heads[k + 1].x - 8 : 1e9; const lines = drows.map((r) => joinRun(r.items.filter((i) => i.x >= x0 && i.x < x1))).filter(Boolean).join(' | '); const a = /SAR\s*([\d,]+(?:\.\d+)?)\s*·\s*([\d,]+)\s*cups/i.exec(lines), b = /([\d.]+)\s*%\s*of sales\s*·\s*([\d.]+)\s*%\s*of cups/i.exec(lines); if (a && b) out.drip.push({ name: hd.s.trim(), sales: a[1], cups: a[2], pSales: b[1], pCups: b[2] }); });
        const tl = rr.map((r) => joinRun(r.items)).find((t) => /total drip/i.test(t)); const m = tl ? /SAR\s*([\d,]+(?:\.\d+)?)\s*·\s*([\d,]+)\s*cups\s*·\s*avg\s*SAR\s*([\d.]+)/i.exec(tl) : null; if (m) out.dripTotal = { sales: m[1], cups: m[2], avg: m[3] }; }
    } else issues.push(I('error', 'The “Sales by category” table was not found on page 2.'));
    return out;
  }
  function overviewPage3(P, issues) {
    const W = P.w; const rowsP = rowsOf(P.items, 3); const sub = rowsP[1] ? joinRun(rowsP[1].items) : ''; const notes = [];
    const left = P.items.filter((i) => i.x < 300 && i.y > 130); const LAB = /^(UPCOMING|COMPLETED|ONGOING|NEW\s*·\s*ACTIVE|ACTIVE|NEW|NEXT(\s*·\s*[\w ]+)?|OPEN\s+[A-Z–-]+|ORDERS?|CLOSED|PAUSED|ON HOLD)$/i; const lines = rowsOf(left, 3).map((r) => ({ y: r.y, t: joinRun(r.items).trim() })); const cards = []; let c = null;
    lines.forEach((l) => { if (LAB.test(l.t)) { c = { label: l.t.toUpperCase(), lines: [] }; cards.push(c); } else if (c) c.lines.push(l.t); });
    cards.forEach((k) => notes.push(`${k.label} · ${k.lines[0] || ''}${k.lines.length > 1 ? ' — ' + k.lines.slice(1).join(' · ') : ''}`));
    // photo captions: a heading with its caption under it
    const right = glue(P.items.filter((i) => i.x >= 300 && i.y > 130)); const rr = rowsOf(right, 3); const keep = [];
    rr.forEach((r, i) => { const nx = rr[i + 1]; if (!nx || nx.y - r.y > 22) return; const heads = r.items.filter((h2) => h2.s.length > 3 && nx.items.some((u) => Math.abs(u.x - h2.x) <= 8)); heads.forEach((h2, k) => { const x1 = heads[k + 1] ? heads[k + 1].x - 8 : 1e9; const cap = joinRun(nx.items.filter((u) => u.x >= h2.x - 8 && u.x < x1)).replace(/\s*·\s*$/, ''); if (cap) keep.push({ x: h2.x, y: h2.y, text: `${h2.s} — ${cap}` }); }); });
    const ph = keep.sort((a, b) => a.y - b.y || a.x - b.x).map((k) => k.text); if (ph.length) notes.push('Photos: ' + ph.join('; '));
    if (!cards.length) issues.push(I('warn', 'No active / upcoming / completed event cards were found on page 3.'));
    return { sub, notes, cards };
  }
  function overviewSlides(pages, issues) {
    const p1 = overviewPage1(pages[0], issues); const P1 = pages[0]; const W = P1.w, Hh = P1.h; const T = (text, x, y, fs) => ({ kind: 'text', text, x: x / W, y: y / Hh, fs });
    const s1 = { n: 1, title: 'Event performance — Sales Overview', items: [] }; if (p1.sub) s1.items.push(T(p1.sub, 43, 101, 10));
    p1.kpis.forEach((k) => { s1.items.push(T(k.value, k.x, k.y, 30)); s1.items.push(T(k.label, k.x, k.ly, 10)); });
    const tbl = [['Event', 'Type', 'Cups', 'Net sales (SAR)', 'Transactions', 'Avg check (SAR)', 'Days', 'Avg daily sales']];
    p1.events.forEach((e) => { const c = e.cells; tbl.push([e.name, e.status || '', c.cups || '–', c.net || '–', c.trans || '–', c.avg || '–', c.days || '–', c.daily || '–']); });
    if (tbl.length < 2) issues.push(I('error', 'The event-by-event table was not found.')); s1.items.push({ kind: 'table', rows: tbl }); const slides = [s1];
    const ev = p1.events.map((e) => ({ name: e.name, cups: cellVal(e.cells.cups) })).filter((e) => e.cups).sort((a, b) => b.cups - a.cups);
    slides.push({ n: 2, title: 'Cups served by event', items: ev.length ? [{ kind: 'chart', type: 'bar', dir: 'bar', grouping: 'clustered', title: 'Cups served by event', cats: ev.map((e) => e.name), series: [{ name: 'Cups served', values: ev.map((e) => e.cups) }] }] : [] });
    let p2 = null, p3 = null; if (pages[1]) p2 = overviewPage2(pages[1], issues); else issues.push(I('warn', 'Page 2 (Sales Mix & Top Products) is missing.')); if (pages[2]) p3 = overviewPage3(pages[2], issues); else issues.push(I('warn', 'Page 3 (Events & Operations) is missing.'));
    if (p2) {
      const prod = p2.products; if (prod.length) {
        const rows = [['#', 'Product', 'Sales (SAR)', 'Qty', 'Share', 'Avg price']]; prod.forEach((p) => rows.push([p.no, p.name, p.cells.sales, p.cells.qty || '–', p.cells.share || '–', p.cells.price || '–'])); if (p2.productTotal) { const c = p2.productTotal.cells; rows.push(['', p2.productTotal.name, c.sales, c.qty || '–', c.share || '–', c.price || '–']); }
        slides.push({ n: 3, title: 'Top 10 sold products', items: [{ kind: 'table', rows, show: true }, { kind: 'chart', type: 'bar', dir: 'bar', grouping: 'clustered', title: 'Top 10 sold products — sales (SAR)', cats: prod.map((p) => p.name), series: [{ name: 'Sales (SAR)', values: prod.map((p) => cellVal(p.cells.sales)) }] }] });
      }
      if (p2.cats.length) { const rows = [['Category', 'Sales (SAR)', 'Qty / cups', 'Share', 'Rank']]; p2.cats.forEach((c) => rows.push([c.name, c.cells.sales, c.cells.qty || '–', c.cells.share || '–', c.cells.rank || '–'])); if (p2.catTotal) rows.push(['Total', p2.catTotal.sales, p2.catTotal.qty || '–', p2.catTotal.share || '–', p2.catTotal.rank || '']);
        slides.push({ n: 4, title: 'Sales by category', items: [{ kind: 'table', rows, show: true }, { kind: 'chart', type: 'doughnut', dir: '', grouping: 'clustered', title: 'Sales by category (SAR)', cats: p2.cats.map((c) => c.name), series: [{ name: 'Sales (SAR)', values: p2.cats.map((c) => cellVal(c.cells.sales)) }] }] }); }
      if (p2.drip.length) { const rows = [['Drip coffee', 'Sales (SAR)', 'Cups', '% of drip sales', '% of drip cups', 'Avg per cup (SAR)']]; p2.drip.forEach((d) => rows.push([d.name, d.sales, d.cups, d.pSales + '%', d.pCups + '%', fmtN(val(d.sales) / val(d.cups), 2)])); if (p2.dripTotal) rows.push(['Total drip', p2.dripTotal.sales, p2.dripTotal.cups, '100%', '100%', p2.dripTotal.avg]); slides.push({ n: 5, title: 'Drip coffee mix — Brazilian & Ethiopian', items: [{ kind: 'table', rows, show: true }] }); }
    }
    return { slides, p1, p2, p3 };
  }
  function overviewExtras(D, parts, pages, issues) {
    const { p1, p2, p3 } = parts; const E = D.events; const fmt = (n, d) => Number(n).toLocaleString('en-US', { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 });
    p1.events.forEach((pe, i) => { const e = E[i]; if (!e) return; e.status = pe.status; e.drip = cellVal(pe.cells.drip); e.share = cellVal(pe.cells.share); e.type = pe.status; });
    D.template = 'sales-overview'; D.title = 'HM Weekly Event Report'; D.subtitle = p1.sub.replace(/\s+/g, ' ');
    // insights: same sentences the earlier event report produced
    const total = sum(E, (e) => e.net); const top = E.slice().sort((a, b) => b.net - a.net)[0]; const free = E.filter((e) => !e.net && e.cups); const freeCups = sum(free, (e) => e.cups); const hiAvg = E.filter((e) => e.avg).sort((a, b) => b.avg - a.avg)[0];
    // the highlight cards printed under the event table (big figure + caption beside it), read as written
    const hl = (() => { const its = (pages[0].items || []).filter((i) => i.s && i.s.trim()); const foot = its.filter((i) => /^\*|^total$/i.test(i.s.trim())).map((i) => i.y); if (!foot.length) return []; const y0 = Math.max(...foot) + 2;
      const low = its.filter((i) => i.y > y0 && !/^\d{1,2}$/.test(i.s.trim())); const vals = low.filter((i) => /^(SAR\s*)?[\d,.]+%?(\s+[a-z]+)?$/i.test(i.s.trim()) && low.some((c) => c !== i && c.x > i.x && c.x - i.x < 200 && Math.abs(c.y - i.y) <= 20 && /[a-z]/i.test(c.s))).sort((a, b) => a.x - b.x);
      return vals.map((v, k) => { const x1 = vals[k + 1] ? vals[k + 1].x : 1e9; const cap = low.filter((c) => c !== v && c.x > v.x && c.x < x1 && Math.abs(c.y - v.y) <= 20).sort((a, b) => a.y - b.y || a.x - b.x).map((c) => c.s.trim()).join(' ').replace(/\s+/g, ' '); return cap ? `${v.s.trim()} ${cap}` : null; }).filter(Boolean); })();
    D.highlights = hl;
    D.insights = [...hl]; const said = (n) => hl.some((t) => t.includes(n)); if (top && total && !said(((top.net / total) * 100).toFixed(2))) D.insights.push(`${((top.net / total) * 100).toFixed(2)}% of net sales came from one event: ${top.name} (SAR ${fmt(top.net, 2)} over ${top.days} days).`);
    if (freeCups && !said(fmt(freeCups))) D.insights.push(`${fmt(freeCups)} cups served at zero-revenue complimentary events (${free.map((e) => e.name).join(', ')}).`);
    if (hiAvg && top && top.avg && !said(hiAvg.avg.toFixed(2))) D.insights.push(`${hiAvg.avg.toFixed(2)} SAR average check at ${hiAvg.name} — the highest of any event, ${Math.round((hiAvg.avg / top.avg - 1) * 100)}% above ${top.name}.`);
    const pg1 = flat(pages, 0); if (top && total && !pg1.includes(((top.net / total) * 100).toFixed(2))) issues.push(I('warn', `Page 1 does not show ${((top.net / total) * 100).toFixed(2)}% of net sales for ${top.name} — the highlight card may disagree with the table.`));
    if (hiAvg && !pg1.includes(hiAvg.avg.toFixed(2))) issues.push(I('warn', `Page 1 does not show the highest average check (${hiAvg.avg.toFixed(2)}, ${hiAvg.name}).`)); if (freeCups && !pg1.includes(fmt(freeCups))) issues.push(I('warn', `Page 1 does not show ${fmt(freeCups)} complimentary cups.`));
    // checks the PDF does not make for itself
    const kd = D.kpis.find((k) => /sales days/i.test(k.label)); const tc = p1.total || {};
    const chk = (tpl, a, b, tol) => { if (a != null && b != null && Math.abs(a - b) > tol) issues.push(I('warn', tpl.replace('{a}', fmtN2(a)).replace('{b}', fmtN2(b)) + '.')); };
    const spanD = D.period ? Math.round((Date.parse(D.period.end) - Date.parse(D.period.start)) / 86400000) + 1 : null; if (cellVal(tc.days) != null && cellVal(tc.days) === spanD && sum(E, (e) => e.days) > spanD) issues.push(I('info', `Sales days: the Total row gives the period’s ${spanD} calendar days; the events together ran ${fmtN2(sum(E, (e) => e.days))} event-days.`)); else chk('Sales days: the events add up to {a} but the Total row says {b}', sum(E, (e) => e.days), cellVal(tc.days), 0.5); chk('Drip cups: the events add up to {a} but the Total row says {b}', sum(E, (e) => e.drip), cellVal(tc.drip), 0.5); chk('% of sales: the events add up to {a} but the Total row says {b}', sum(E, (e) => e.share), cellVal(tc.share), 0.1);
    chk('Avg daily sales: the Total row says {a} but total net sales ÷ total sales days = {b}', cellVal(tc.daily), total && cellVal(tc.days) ? total / cellVal(tc.days) : null, 0.02);
    E.forEach((e) => { if (e.net && e.share != null && total && Math.abs((e.net / total) * 100 - e.share) > 0.02) issues.push(I('warn', `${e.name}: % of sales is ${e.share} but net sales ÷ total = ${((e.net / total) * 100).toFixed(2)}.`)); });
    if (kd && D.period) { const span = Math.round((Date.parse(D.period.end) - Date.parse(D.period.start)) / 86400000) + 1; if (kd.n > span) issues.push(I('info', `“${kd.label}” shows ${kd.value} but the period covers ${span} days.`)); }
    if (p2) {
      chk('Top 10 products: the rows add up to SAR {a} but the total row says {b}', sum(p2.products, (p) => cellVal(p.cells.sales)), p2.productTotal ? cellVal(p2.productTotal.cells.sales) : null, 0.05); chk('Top 10 products: the quantities add up to {a} but the total row says {b}', sum(p2.products, (p) => cellVal(p.cells.qty)), p2.productTotal ? cellVal(p2.productTotal.cells.qty) : null, 0.5);
      chk('Sales by category: the rows add up to SAR {a} but the total row says {b}', sum(p2.cats, (c) => cellVal(c.cells.sales)), p2.catTotal ? cellVal(p2.catTotal.sales) : null, 0.05); chk('Sales by category: the shares add up to {a}% but the total row says {b}%', sum(p2.cats, (c) => cellVal(c.cells.share)), p2.catTotal ? cellVal(p2.catTotal.share) : 100, 0.1);
      if (p2.dripTotal) { chk('Drip mix: Brazilian + Ethiopian sales add up to SAR {a} but the total says {b}', sum(p2.drip, (d) => val(d.sales)), val(p2.dripTotal.sales), 0.05); chk('Drip mix: Brazilian + Ethiopian cups add up to {a} but the total says {b}', sum(p2.drip, (d) => val(d.cups)), val(p2.dripTotal.cups), 0.5); const dc = p2.cats.find((c) => /drip/i.test(c.name)); if (dc) { chk('Drip coffee: the category table says SAR {a} but the drip mix total says {b}', cellVal(dc.cells.sales), val(p2.dripTotal.sales), 0.05); } chk('Drip cups: the event table says {a} but the drip mix says {b}', cellVal(tc.drip), val(p2.dripTotal.cups), 0.5); }
      const cat = p2.catTotal ? cellVal(p2.catTotal.sales) : null; if (cat != null && total && Math.abs(cat - total) > 1) issues.push(I('warn', `The sales-mix tables add up to SAR ${fmt(cat, 2)} but total net sales is SAR ${fmt(total, 2)} (difference ${fmt(total - cat, 2)}).`));
    }
    // page 3 cards against the table
    D.notes = [...((p1 && p1.footnotes) || []).map((t) => 'Note under the event table: ' + t)]; if (p3) { const sub = p3.sub ? p3.sub.replace(/\s+/g, ' ') : ''; if (sub) D.notes.push(sub); p3.notes.forEach((n) => D.notes.push(n)); const m = /(\d[\d\s–-]+\w+\s+20\d\d)\s*[–—-]\s*(\d{1,2}\s+\w+\s+20\d\d)/.exec(sub); void m;
      const pn = p3.cards.find((c) => /^NEW|ACTIVE/.test(c.label) && /pnu/i.test(c.lines[0] || '')); const pe = E.find((e) => /pnu/i.test(e.name)); if (pn && pe) { const t = pn.lines.join(' '); const sar = /SAR\s*([\d,.]+)/.exec(t), cups = /([\d,]+)\s*cups/.exec(t); if (sar && pe.net != null && Math.abs(val(sar[1]) - pe.net) > 0.01) issues.push(I('warn', `Page 3 says SAR ${sar[1]} for ${pe.name} but the table says ${fmt(pe.net, 2)}.`)); if (cups && pe.cups != null && val(cups[1]) !== pe.cups) issues.push(I('warn', `Page 3 says ${cups[1]} cups for ${pe.name} but the table says ${fmt(pe.cups)}.`)); }
    }
    D.reported = D.reported != null ? D.reported : null;
    if (D.period) { const p3p = p3 && p3.sub ? /(\d{1,2})\s+([A-Za-z]{3,9})\s+(20\d\d)\s*[–—-]\s*(\d{1,2})\s+([A-Za-z]{3,9})\s+(20\d\d)/.exec(p3.sub) : null; if (p3p) { const e3 = iso(+p3p[6], monNo(p3p[5]), +p3p[4]); if (e3 !== D.period.end) issues.push(I('warn', `Page 3 covers up to ${e3} but page 1 says ${D.period.end}.`)); } }
  }
  async function analyzeEventOverview(pages, name, ov, template, existing, hash, others) {
    const issues = []; const parts = overviewSlides(pages, issues); const r = await X.analyzeSlides(parts.slides, name, ov, template || {}, existing || [], hash, others, 'events');
    if (r.ds) { overviewExtras(r.ds.data, parts, pages, r.issues); (r.ds.data.blocks || []).forEach((b) => { if (b.kind === 'table' && b.slide >= 3) b.show = true; }); }
    return { ...r, issues: [...issues, ...r.issues, I('info', 'Read from the PDF: the event table, top products, sales by category, drip coffee mix and the events & operations page. The PDF itself is not stored.')] };
  }

  X.weeklyInfo = weeklyInfo; X.weeklySections = weeklySections; X.parseWeekly = parseWeekly; X.analyzeExcel = analyzeExcel; X.reconcile = reconcile; X.mergeParts = mergeParts;
  /* ---------- “Daily New Store Opening Report” (KSA new stores): headline figures, one block per store, sales by category, top 10 products per store ---------- */
  const isNsoDailyPdf = (pages) => /new store opening report/i.test(flat(pages, 0)) && /new store openings/i.test(flat(pages, 0));
  function analyzeNsoDaily(pages, name, ov, template, existing, hash) {
    const issues = []; const P1 = pages[0], P2 = pages[1]; const R1 = rowsOf(P1.items, 3); const txt = (r) => joinRun(r.items).replace(/\s+/g, ' ').trim(); const nv = (x) => { const t = String(x == null ? '' : x).replace(/SAR|,|%|\s/g, ''); return t === '' || isNaN(+t) ? null : +t; };
    const sub = R1[1] ? txt(R1[1]) : ''; const dm = /(\d{1,2})\s+([A-Za-z]+)\s+(20\d\d)/.exec(sub); const date = dm && monNo(dm[2]) ? iso(+dm[3], monNo(dm[2]), +dm[1]) : (ov.asOf && ov.asOf.date) || null;
    if (!date) issues.push({ level: 'error', msg: 'The report date could not be read from the title. Enter the date the report is for.', fix: { type: 'asOf', id: 'date', kind: 'date', label: 'Use this date' } });
    // headline figures: label row, value row, note row (same x)
    const li = R1.findIndex((r) => r.items.some((i) => /^total net sales$/i.test(i.s))); const kpis = [];
    if (li >= 0) R1[li].items.forEach((l, k, a) => { const x0 = l.x - 10, x1 = a[k + 1] ? a[k + 1].x - 10 : 1e9; const pick = (r) => (r ? joinRun(r.items.filter((i) => i.x >= x0 && i.x < x1)).trim() : ''); kpis.push({ label: l.s.trim().charAt(0) + l.s.trim().slice(1).toLowerCase(), value: pick(R1[li + 1]), sub: pick(R1[li + 2]) }); });
    else issues.push(I('warn', 'The headline figures were not found on page 1.'));
    // store blocks: “HM Obhur · Jeddah” … then the rows of each block, by column
    const nameRow = R1.find((r) => r.items.filter((i) => /^·\s*\S/.test(i.s.trim())).length >= 1 && r.items.some((i) => /^HM\b/i.test(i.s.trim())));
    const starts = nameRow ? nameRow.items.filter((i) => /^HM\b/i.test(i.s.trim())).map((i) => i.x).sort((a, b) => a - b) : [];
    const col = (r, k) => r.items.filter((i) => i.x >= starts[k] - 12 && (k + 1 >= starts.length || i.x < starts[k + 1] - 12)).sort((a, b) => a.x - b.x);
    const statusRow = nameRow ? R1.filter((r) => r.y < nameRow.y).reverse().find((r) => r.items.every((i) => /^(open|opening|closed|soft opening|grand opening)$/i.test(i.s.trim()))) : null;
    const stores = starts.map((x, k) => { const o = { name: joinRun(col(nameRow, k)).replace(/\s+/g, ' ').trim(), status: '' };
      if (statusRow) { const st = statusRow.items.find((i) => i.x >= x - 12 && (k + 1 >= starts.length || i.x < starts[k + 1] - 12)); o.status = st ? st.s.trim() : ''; }
      R1.filter((r) => r.y > nameRow.y).forEach((r) => { const its = col(r, k); if (!its.length) return; const lab = its[0].s.trim(), rest = joinRun(its.slice(1)).trim(), all = joinRun(its).trim();
        if (/^opened\s+/i.test(lab)) { const m = /opened\s+(\d{1,2})\s+([A-Za-z]+)\s+(20\d\d)/i.exec(all); o.opened = m && monNo(m[2]) ? iso(+m[3], monNo(m[2]), +m[1]) : null; o.openedText = all; }
        else if (/^transactions$/i.test(lab)) { const m = /([\d,]+)\s*\(([\d.]+)%\)/.exec(rest); o.trans = m ? nv(m[1]) : nv(rest); o.transShare = m ? +m[2] : null; }
        else if (/^avg check$/i.test(lab)) { const m = /SAR\s*([\d.,]+)\s*([▲▼])?\s*([\d.]+)?%?/.exec(rest); o.avg = m ? nv(m[1]) : null; o.avgChange = m && m[2] ? (m[2] === '▼' ? -1 : 1) * +m[3] : null; }
        else if (/^peak hour$/i.test(lab)) o.peak = rest;
        else if (/^drip cups$/i.test(lab)) o.drip = nv(rest);
        else if (/^[\d,]+\.\d\d$/.test(lab) && /share/i.test(rest)) { o.net = nv(lab); o.share = nv((/([\d.]+)%/.exec(rest) || [])[1]); } });
      return o; });
    if (!stores.length) issues.push(I('error', 'No store blocks (“HM … · City”) were found on page 1.'));
    // page 2: sales by category (store rows + total row), takeaways (right column), top 10 products per store
    const R2 = P2 ? rowsOf(P2.items, 3) : []; const tkX = (P2 ? P2.items.find((i) => /^key takeaways$/i.test(i.s.trim())) : null) || { x: 1e9, y: 0 };
    const left = (r) => ({ ...r, items: r.items.filter((i) => i.x < tkX.x - 5) }); const totRow = R2.map(left).find((r) => /^total\b/i.test(txt(r)));
    const catEnd = (R2.find((r) => /^net\s*[−-]\s*categories\s*=/i.test(txt(r))) || R2.find((r) => /top 10 products/i.test(txt(r))) || { y: 1e9 }).y;
    let cat = null; if (totRow) { const vx = totRow.items.filter((i) => /^-?[\d,]+\.\d\d$/.test(i.s.trim())).map((i) => i.x + i.w);
      const hdrIts = P2.items.filter((i) => i.y < totRow.y - 2 && i.y > (R2.find((r) => /sales by category/i.test(txt(r))) || { y: 0 }).y + 2 && i.x < tkX.x - 5 && !/^store$/i.test(i.s.trim()));
      const headers = ['Store', ...vx.map((xe, k) => hdrIts.filter((i) => { const ce = i.x + i.w / 2; const left2 = k ? (vx[k - 1] + xe) / 2 - 30 : 0, right2 = k + 1 < vx.length ? (xe + vx[k + 1]) / 2 - 30 : 1e9; return ce >= left2 && ce < right2; }).sort((a, b) => a.y - b.y).map((i) => i.s.trim()).join(' '))];
      const rowVals = (r) => { const its = r.items.filter((i) => i.x < tkX.x - 5); const nums = its.filter((i) => /^-?[\d,]+\.\d\d%?$|^-?[\d.]+%$/.test(i.s.trim())); return [joinRun(its.filter((i) => !nums.includes(i))).trim(), ...vx.map((xe) => { const t = nums.find((i) => Math.abs(i.x + i.w - xe) < 14); return t ? t.s.trim() : ''; })]; };
      const rows = R2.filter((r) => r.y >= totRow.y && r.y < catEnd && r.items.some((i) => i.x < tkX.x - 5 && /^-?[\d,]+\.\d\d%?$|^-?[\d.]+%$/.test(i.s.trim()))).map(rowVals).filter((r) => r[0]);
      cat = { headers, rows }; }
    else issues.push(I('warn', 'The sales-by-category table was not found on page 2.'));
    const takeaways = []; if (P2) { let cur2 = ''; R2.filter((r) => r.y > tkX.y + 2 && r.y < catEnd).forEach((r) => { const t = joinRun(r.items.filter((i) => i.x >= tkX.x - 5)).trim(); if (!t) return; cur2 = cur2 ? cur2 + ' ' + t : t; if (/[.!]$/.test(t)) { takeaways.push(cur2); cur2 = ''; } }); if (cur2) takeaways.push(cur2); }
    const notes = R2.map((r) => txt(r)).filter((t) => /^net\s*[−-]\s*categories\s*=/i.test(t));
    const hi = R2.findIndex((r) => r.items.filter((i) => i.s.trim() === '#').length >= 2); const top = [];
    if (hi >= 0) { const hs = R2[hi].items.filter((i) => i.s.trim() === '#').map((i) => i.x).sort((a, b) => a - b); const colT = (r, k) => r.items.filter((i) => i.x >= hs[k] - 8 && (k + 1 >= hs.length || i.x < hs[k + 1] - 8)).sort((a, b) => a.x - b.x);
      hs.forEach((x, k) => { const h0 = colT(R2[hi], k); const o = { store: joinRun(h0.slice(1, h0.length - 2)).trim(), rows: [], total: null };
        R2.slice(hi + 1).forEach((r) => { if (o.total) return; const its = colT(r, k); if (!its.length) return; const last2 = its.slice(-2); const qty = nv(last2[1] && last2[1].s), sales = nv(last2[0] && last2[0].s); if (/^top 10 total$/i.test(joinRun(its.slice(0, -2)).trim())) { o.total = { sales, qty }; return; } if (/^\d{1,2}$/.test(its[0].s.trim())) o.rows.push({ n: +its[0].s.trim(), name: joinRun(its.slice(1, -2)).trim(), sales, qty }); });
        top.push(o); }); }
    else issues.push(I('warn', 'The top-10 products tables were not found on page 2.'));
    // ---- checks: the report's own figures must agree ----
    const kv = (re) => { const k = kpis.find((x) => re.test(x.label)); return k ? nv(k.value) : null; }; const chk = (what, a, b, tol) => { if (a != null && b != null && Math.abs(a - b) > tol) issues.push(I('warn', `${what}: ${fmtN(a, 2)} vs ${fmtN(b, 2)}.`)); };
    const tn = sum(stores, (x) => x.net), tt = sum(stores, (x) => x.trans);
    chk('Total net sales: the stores add up to vs the headline', tn, kv(/^total net sales/i), 1); chk('Transactions: the stores add up to vs the headline', tt, kv(/^transactions/i), 0.5); chk('Average check: total net ÷ transactions vs the headline', tt ? tn / tt : null, kv(/^average check/i), 0.011); chk('Drip cups: the stores add up to vs the headline', sum(stores, (x) => x.drip), kv(/^drip cups/i), 0.5);
    stores.forEach((x) => { if (x.net != null && x.trans) chk(`${x.name}: avg check vs net ÷ transactions`, x.avg, r2(x.net / x.trans), 0.011); if (x.share != null && tn) chk(`${x.name}: share of sales vs net ÷ total`, x.share, +((x.net / tn) * 100).toFixed(1), 0.11); if (x.transShare != null && tt) chk(`${x.name}: share of transactions`, x.transShare, +((x.trans / tt) * 100).toFixed(1), 0.11); });
    if (cat) { const H = cat.headers; const idx = (re) => H.findIndex((h) => re.test(h)); const ct = idx(/category total/i), nc = idx(/net\s*[−-]\s*categories/i), parts = H.map((h, i) => i).filter((i) => i > 0 && i !== ct && i !== nc); const tr0 = cat.rows.find((r) => /^total/i.test(r[0])); const srows = cat.rows.filter((r) => /^HM\b/i.test(r[0]));
      if (tr0) H.forEach((h, i) => { if (i === 0) return; const vs = srows.map((r) => nv(r[i])); if (vs.every((v) => v != null)) chk(`Sales by category, “${h}”: the stores add up to vs the total row`, sum(vs, (v) => v), nv(tr0[i]), 0.05); });
      srows.forEach((r) => { if (ct >= 0) chk(`${r[0]}: the four categories add up to vs “Category Total”`, sum(parts, (i) => nv(r[i])), nv(r[ct]), 0.05); const st = stores.find((x) => LM.norm(x.name.replace(/·.*/, '')) === LM.norm(r[0].replace(/[–-].*/, ''))); if (st && nc >= 0 && ct >= 0) chk(`${r[0]}: net sales − category total vs “Net − Categories”`, r2(st.net - nv(r[ct])), nv(r[nc]), 0.05); const tp = top.find((t) => LM.norm(t.store) === LM.norm(r[0])); const t10 = idx(/top 10/i); if (tp && tp.total && t10 >= 0) chk(`${r[0]}: top-10 total vs the “Top 10 Products” column`, tp.total.sales, nv(r[t10]), 0.05); });
      const pst = kv(/^pastries/i); const pi = idx(/pastries/i); if (pst != null && pi >= 0 && tr0) chk('Pastries & sandwiches: the headline vs the category table', pst, Math.round(nv(tr0[pi])), 1); }
    top.forEach((t) => { if (t.total) { chk(`${t.store}: the top 10 add up to vs “Top 10 total” (sales)`, sum(t.rows, (x) => x.sales), t.total.sales, 0.05); chk(`${t.store}: the top 10 add up to vs “Top 10 total” (qty)`, sum(t.rows, (x) => x.qty), t.total.qty, 0.5); } });
    const t1 = takeaways.find((t) => /#1 at all/i.test(t)); if (t1 && top.length) { const firsts = top.map((t) => (t.rows[0] || {}).name); const same = firsts.every((n) => n && n === firsts[0]); const cups = (/([\d,]+)\s*cups/i.exec(t1) || [])[1]; if (!same) issues.push(I('warn', `The takeaway says one product is #1 at all stores, but the #1 products are ${firsts.join(', ')}.`)); else if (cups && nv(cups) !== sum(top, (t) => t.rows[0].qty)) issues.push(I('warn', `The takeaway says ${cups} cups of ${firsts[0]}, but the stores sold ${sum(top, (t) => t.rows[0].qty)}.`)); }
    issues.push(I('info', `This is the daily new-store report for ${date || '?'} (${stores.length} stores). It is saved under Saudi NSO; the stores-to-open list is not part of this file.`));
    (existing || []).filter((e) => e.type === 'nso').forEach((e) => { if (e.hash === hash) issues.push(I('warn', `This exact file was already uploaded (${e.end}).`)); });
    const rows = stores.map((x) => ({ name: x.name, status: x.status || 'Open', comment: x.openedText || '', readiness: 'Opened and Operating', when: x.opened || null, whenKind: 'exact' }));
    const D = { kind: 'daily', title: R1[0] ? txt(R1[0]) : 'Daily New Store Opening Report', subtitle: sub, date, kpis, stores, categories: cat, top, takeaways, notes, rows, slides: pages.map((pg, i) => ({ n: i + 1, title: rowsOf(pg.items, 3)[0] ? txt(rowsOf(pg.items, 3)[0]) : 'Page ' + (i + 1) })) };
    return { type: 'nso', ds: date ? { type: 'nso', start: date, end: date, data: D } : null, issues };
  }
  X.isNsoDailyPdf = isNsoDailyPdf; X.analyzeNsoDaily = analyzeNsoDaily;
  X.isOverviewPdf = isOverviewPdf; X.analyzeEventOverview = analyzeEventOverview;
})(typeof window !== 'undefined' ? window : globalThis);

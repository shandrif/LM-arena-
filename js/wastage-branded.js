/* Wastage tab: the branded "Weekly Wastage Report" workbook (Summary, By Day, By Branch, By Item, By Category, Data, Notes).
   Every sheet is kept as written; the write-off lines of "Data" are kept in a compact form so any branch, item or day can be opened.
   Each summary sheet is checked against the lines it is built from. */
(function () {
  const LM = window.LM; const I = (level, msg, fix) => ({ level, msg, fix });
  const MON = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']; const pad = (n) => String(n).padStart(2, '0');
  const rowsOf = (wb, n) => window.XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: true, defval: null, blankrows: false });
  const has = (v) => v != null && String(v).trim() !== ''; const cl = (v) => String(v == null ? '' : v).replace(/\s+/g, ' ').trim();
  const day = (v) => (typeof v === 'number' ? new Date(Math.round((v - 25569) * 864e5)).toISOString().slice(0, 10) : /^\d{4}-\d\d-\d\d/.test(String(v)) ? String(v).slice(0, 10) : null);
  const sheet = (wb, re) => wb.SheetNames.find((n) => re.test(n.trim()));
  const is = (wb) => !!sheet(wb, /^summary$/i) && !!sheet(wb, /^data$/i) && rowsOf(wb, sheet(wb, /^summary$/i)).slice(0, 3).some((r) => r.some((v) => /weekly wastage report/i.test(String(v || ''))));
  const r2 = (v) => Math.round(v * 100) / 100;

  function period(t) {
    const m = /(\d{1,2})\s+([A-Za-z]{3})[a-z]*\s*[–—-]\s*(\d{1,2})\s+([A-Za-z]{3})[a-z]*\s+(20\d\d)/.exec(t || ''); if (!m) return null; const m1 = MON.indexOf(m[2].toLowerCase()) + 1, m2 = MON.indexOf(m[4].toLowerCase()) + 1; if (!m1 || !m2) return null; const y = +m[5];
    return { start: `${m2 < m1 ? y - 1 : y}-${pad(m1)}-${pad(+m[1])}`, end: `${y}-${pad(m2)}-${pad(+m[3])}` };
  }
  // a table that starts at the row whose first cells match `first`
  function table(R, firstRe) { let off = -1; const hi = R.findIndex((r) => { const k = r.findIndex(has); if (k >= 0 && firstRe.test(cl(r[k]))) { off = k; return true; } return false; }); if (hi < 0) return null; const H = R[hi].slice(off).map(cl); const rows = []; for (let i = hi + 1; i < R.length; i++) { if (!has(R[i][off])) continue; rows.push(R[i].slice(off)); } return { H, rows, col: (re) => H.findIndex((x) => re.test(x)) }; }

  function analyze(buf, name, ov, existing, hash) {
    const issues = []; let wb; try { wb = window.XLSX.read(buf, { type: 'array', cellDates: false }); } catch (e) { return { ds: null, issues: [I('error', `The workbook could not be opened (${e.message}).`)] }; }
    if (!is(wb)) return { ds: null, issues: [I('error', 'This is not the branded Weekly Wastage Report (sheets Summary and Data).')] };
    const S = rowsOf(wb, sheet(wb, /^summary$/i)); const first = (r) => cl((r || []).find(has)); const sub = first(S[1]);
    let per = period(sub) || period(name); if (ov && ov.asOf && ov.asOf.date) per = { start: new Date(Date.parse(ov.asOf.date) - 6 * 864e5).toISOString().slice(0, 10), end: ov.asOf.date };
    if (!per) issues.push(I('error', 'The period could not be read (“22 Nov – 28 Nov 2026”). Enter the last day of the week.', { type: 'asOf', id: 'date', kind: 'date', label: 'Use this date' }));
    // Summary: label row / value row / caption row, twice; then key findings
    const kpis = []; for (let i = 2; i < S.length - 2; i++) { const L = S[i], V = S[i + 1], C = S[i + 2]; if (L.filter(has).length >= 3 && L.filter(has).every((x) => typeof x === 'string' && x === x.toUpperCase()) && V.filter(has).length === L.filter(has).length) { const li = L.map((v, k) => (has(v) ? k : -1)).filter((k) => k >= 0); li.forEach((k) => kpis.push({ label: cl(L[k]), value: V[k], sub: C && has(C[k]) ? cl(C[k]) : '' })); i += 2; } }
    const fi = S.findIndex((r) => /^key findings$/i.test(first(r))); const findings = []; if (fi >= 0) S.slice(fi + 1).forEach((r) => { const v = r.filter(has).map(cl); if (v.length >= 2) findings.push({ topic: v[0], text: v.slice(1).join(' ') }); });
    const notesTop = S.filter((r) => r.filter(has).length === 1 && /^(period|waste value)/i.test(cl(r.find(has)))).map((r) => cl(r.find(has)));
    // Data lines -> compact
    const D = rowsOf(wb, sheet(wb, /^data$/i)); const dt = table(D, /^code$/i); const c = { code: dt.col(/^code$/i), item: dt.col(/^stock list$/i), uom: dt.col(/^u\/?m$/i), qty: dt.col(/^quantity$/i), pr: dt.col(/^unit pr/i), val: dt.col(/^wastage value$/i), date: dt.col(/^document date$/i), st: dt.col(/write-?off storage/i), cat: dt.col(/^category$/i) };
    Object.entries(c).forEach(([k, v]) => { if (v < 0) issues.push(I('error', `Data sheet: column “${k}” not found.`)); });
    const items = [], itemIx = new Map(), stores = [], stIx = new Map(), days = [], dayIx = new Map(); const lines = []; let badVal = 0, badValSum = 0;
    dt.rows.forEach((r) => { const nm = cl(r[c.item]); if (!nm) return; const key = nm + '|' + cl(r[c.code]); if (!itemIx.has(key)) { itemIx.set(key, items.length); items.push({ name: nm, code: cl(r[c.code]), uom: cl(r[c.uom]), cat: cl(r[c.cat]) }); }
      const s = cl(r[c.st]); if (!stIx.has(s)) { stIx.set(s, stores.length); stores.push(s); } const d = day(r[c.date]); if (!dayIx.has(d)) { dayIx.set(d, days.length); days.push(d); }
      const q = +r[c.qty] || 0, p = +r[c.pr] || 0, v = +r[c.val] || 0; if (Math.abs(q * p - v) > 0.011) { badVal++; badValSum += v - q * p; } lines.push([itemIx.get(key), stIx.get(s), q, p, dayIx.get(d), r2(v * 1000) / 1000]); });
    if (badVal) issues.push(I('warn', `Data: ${badVal} line(s) where Wastage Value ≠ Quantity × Unit Pr (difference ${badValSum.toFixed(2)} SAR).`));
    const total = lines.reduce((t, l) => t + l[5], 0);
    const ck = (what, a, b, tol) => { if (a != null && b != null && Math.abs(a - b) > (tol == null ? 0.05 : tol)) issues.push(I('warn', `${what}: ${(+a).toLocaleString('en-US', { maximumFractionDigits: 2 })} vs ${(+b).toLocaleString('en-US', { maximumFractionDigits: 2 })}.`)); };
    const agg = (f) => { const m = new Map(); lines.forEach((l) => { const k = f(l); const o = m.get(k) || { v: 0, n: 0 }; o.v += l[5]; o.n++; m.set(k, o); }); return m; };
    // By Day
    const BD = table(rowsOf(wb, sheet(wb, /^by day$/i) || ''), /^date$/i); const byDay = []; if (BD) { const ag = agg((l) => days[l[4]]); BD.rows.forEach((r) => { if (/^total$/i.test(cl(r[0]))) { ck('By Day: total vs the Data lines', +r[1], total); ck('By Day: lines vs the Data sheet', +r[3], lines.length, 0); return; } const d = day(r[0]); byDay.push({ date: d, value: +r[1], share: +r[2], lines: +r[3] }); const o = ag.get(d) || { v: 0, n: 0 }; ck(`By Day ${d}: waste vs the Data lines`, +r[1], o.v); ck(`By Day ${d}: lines vs the Data sheet`, +r[3], o.n, 0); }); }
    // By Category
    const BC = table(rowsOf(wb, sheet(wb, /^by category$/i) || ''), /^category$/i); const byCat = []; let catTotal = null; if (BC) { const ag = agg((l) => items[l[0]].cat); BC.rows.forEach((r) => { if (/^total$/i.test(cl(r[0]))) { catTotal = { value: +r[1], pct: +r[3] }; return; } byCat.push({ name: cl(r[0]), value: +r[1], share: +r[2], pctSales: +r[3] }); ck(`By Category ${cl(r[0])}: waste vs the Data lines`, +r[1], (ag.get(cl(r[0])) || { v: 0 }).v); }); }
    // By Item
    const BI = table(rowsOf(wb, sheet(wb, /^by item$/i) || ''), /^item$/i); const byItem = []; if (BI) { const ag = new Map(); lines.forEach((l) => { const k = items[l[0]].name; const o = ag.get(k) || { v: 0, n: 0, q: 0 }; o.v += l[5]; o.n++; o.q += l[2]; ag.set(k, o); }); let off = 0;
      BI.rows.forEach((r) => { if (/^grand total$/i.test(cl(r[0]))) { ck('By Item: grand total vs the Data lines', +r[1], total); return; } const o = ag.get(cl(r[0])) || { v: 0, n: 0, q: 0 }; const it = items.find((x) => x.name === cl(r[0])) || {}; byItem.push({ name: cl(r[0]), value: +r[1], share: +r[2], lines: +r[3], qty: o.q, uom: it.uom || '', cat: it.cat || '' }); if (Math.abs(o.v - +r[1]) > 0.05 || o.n !== +r[3]) off++; }); if (off) issues.push(I('warn', `By Item: ${off} item(s) do not match the Data lines.`)); }
    // By Branch (+ the "TOP 10 WASTAGE" list printed beside the first ten rows)
    const BR = rowsOf(wb, sheet(wb, /^by branch$/i) || ''); const bt = table(BR, /^store$/i); const branches = []; const top10 = []; let grand = null;
    if (bt) { const H = bt.H; const k = { store: 0, st: bt.col(/storage/i), net: bt.col(/^net sales$/i), mix: bt.col(/^mix/i), ps: bt.col(/^p&s/i), cal: bt.col(/^calibration/i), ops: bt.col(/^stores operations/i), val: bt.col(/^waste value$/i), pct: H.findIndex((x, i) => /^waste %$/i.test(x) && i > bt.col(/^waste value$/i)), ti: bt.col(/^items$/i) }; const tp = H.findIndex((x, i) => /^waste %$/i.test(x) && i > k.ti);
      const ag = agg((l) => stores[l[1]]);
      bt.rows.forEach((r) => { if (k.ti >= 0 && has(r[k.ti])) top10.push({ name: cl(r[k.ti]), share: +r[tp] });
        const o = { store: cl(r[k.store]), storage: cl(r[k.st]), net: +r[k.net], mix: +r[k.mix], ps: +r[k.ps], cal: +r[k.cal], ops: +r[k.ops], value: +r[k.val], pct: +r[k.pct] };
        if (/^grand total$/i.test(o.store)) { grand = o; return; } branches.push(o); });
      branches.forEach((b) => { ck(`By Branch ${b.store}: waste vs the Data lines of “${b.storage}”`, b.value, (ag.get(b.storage) || { v: 0 }).v); if (b.net) { ck(`By Branch ${b.store}: waste % vs waste ÷ net sales`, b.pct * 100, (b.value / b.net) * 100, 0.01); ck(`By Branch ${b.store}: the four category % add up to vs waste %`, (b.mix + b.ps + b.cal + b.ops) * 100, b.pct * 100, 0.01); } });
      const known = new Set(branches.map((b) => b.storage)); const orphan = stores.filter((s) => !known.has(s)); if (orphan.length) issues.push(I('warn', `${orphan.length} write-off storage(s) in Data have no branch row: ${orphan.slice(0, 6).join(', ')}${orphan.length > 6 ? '…' : ''} (${orphan.reduce((t, s) => t + (ag.get(s) || { v: 0 }).v, 0).toFixed(2)} SAR).`));
      const dup = branches.filter((b, i) => branches.findIndex((x) => x.storage === b.storage) !== i); if (dup.length) issues.push(I('warn', `Storage(s) used by two branch rows: ${dup.map((b) => b.storage).join(', ')}.`));
      if (grand) { ck('By Branch: grand total waste vs the Data lines', grand.value, total); const ns = branches.reduce((t, b) => t + b.net, 0); if (Math.abs(ns - grand.net) > 1) issues.push(I('info', `By Branch: the branches’ net sales add up to ${ns.toLocaleString('en-US', { maximumFractionDigits: 2 })} SAR; the Grand Total row (the OLAP export’s own total) says ${grand.net.toLocaleString('en-US', { maximumFractionDigits: 2 })} SAR.`)); }
      if (top10.length && byItem.length) top10.forEach((t, i) => { const b = byItem[i]; if (!b || b.name !== t.name || Math.abs(b.share - t.share) > 1e-6) issues.push(I('warn', `“Top 10 wastage” #${i + 1} (${t.name}) does not match By Item #${i + 1} (${b ? b.name : '–'}).`)); }); }
    // Summary figures vs the sheets
    const kv = (re) => { const x = kpis.find((y) => re.test(y.label)); return x ? x.value : null; };
    ck('Summary: waste value vs the Data lines', kv(/^waste value/i), total); if (grand) ck('Summary: net sales vs By Branch grand total', kv(/^net sales/i), grand.net, 0.01);
    if (kv(/^net sales/i)) ck('Summary: network waste % vs waste ÷ net sales (rounded to 0.1%)', +kv(/^network waste/i) * 100, (total / +kv(/^net sales/i)) * 100, 0.06);
    ck('Summary: write-off lines vs the Data sheet', kv(/^write-off lines/i), lines.length, 0); ck('Summary: branches above 5% vs By Branch', kv(/^branches above/i), branches.filter((b) => b.pct > 0.05).length, 0);
    const hb = branches.slice().sort((a, b) => b.pct - a.pct)[0]; if (hb) ck('Summary: highest branch % vs By Branch', +kv(/^highest branch/i) * 100, hb.pct * 100, 0.001); if (byItem[0]) ck('Summary: top item vs By Item', kv(/^top item \(sar\)/i), byItem[0].value);
    const N = rowsOf(wb, sheet(wb, /^notes$/i) || ''); const nt = table(N, /^topic$/i); const notes = nt ? nt.rows.map((r) => ({ topic: cl(r[0]), text: cl(r[1]) })) : [];
    const ok = !issues.some((x) => x.level === 'warn'); issues.push(I('info', `Read ${lines.length.toLocaleString('en-US')} write-off lines (${items.length} items, ${stores.length} storages, ${days.length} days), ${branches.length} branches, ${byItem.length} items, ${byCat.length} categories.${ok ? ' Every summary sheet agrees with the write-off lines.' : ''}`));
    (existing || []).forEach((e) => { if (e.hash === hash) issues.push(I('warn', `This exact file was already uploaded on ${String(e.uploadedAt).slice(0, 10)}.`)); });
    return { ds: per ? { start: per.start, end: per.end, data: { kind: 'branded', title: first(S[0]), subtitle: sub, kpis, findings, notesTop, byDay, byCat, catTotal, byItem, branches, grand, top10, notes, items, stores, days, lines, total } } : null, issues };
  }

  /* ---------- screens ---------- */
  function render(ds, sub, U, state) {
    const { h, kpi, card, num } = U; const D = ds.data; const charts = []; const pc = (v, d = 2) => (v == null || !isFinite(v) ? '–' : (v * 100).toFixed(d) + '%'); const sar = (v) => (v == null ? '–' : Math.round(v).toLocaleString('en-US'));
    const COL = ['#7a4a2b', '#2c7a7b', '#c2851f', '#5b6fb5', '#a8456b', '#6b8e3d']; const chart = (ht, cfg) => { const b = h('div', { class: 'chart', style: `height:${ht}px` }); charts.push(() => LM.chart(b, cfg)); return b; };
    const red = (p) => (p > 0.05 ? 'color:var(--bad, #b3261e);font-weight:700' : p > 0.03 ? 'color:var(--warn);font-weight:600' : '');
    const linesOf = (f) => D.lines.filter(f); const itemTable = (L) => { const m = new Map(); L.forEach((l) => { const o = m.get(l[0]) || { v: 0, q: 0, n: 0 }; o.v += l[5]; o.q += l[2]; o.n++; m.set(l[0], o); }); const tot = L.reduce((t, l) => t + l[5], 0);
      return LM.table([{ k: 'name', label: 'Item', l: 1, cls: 'wrap' }, { k: 'cat', label: 'Category', l: 1 }, { k: 'q', label: 'Quantity', fmt: (v, r) => `${(+v).toLocaleString('en-US', { maximumFractionDigits: 2 })} ${r.uom}` }, { k: 'n', label: 'Lines', fmt: num }, { k: 'v', label: 'Waste (SAR)', fmt: (v) => (+v).toLocaleString('en-US', { maximumFractionDigits: 2 }) }, { k: 'sh', label: 'Share', fmt: (v) => pc(v, 1) }], [...m.entries()].map(([i, o]) => ({ name: D.items[i].name, cat: D.items[i].cat, uom: D.items[i].uom, ...o, sh: tot ? o.v / tot : null })).sort((a, b) => b.v - a.v), { sort: null }); };
    /* one branch in detail: its totals, waste by category, by day and every item it wrote off */
    function branchModal(b) {
      const six = D.stores.indexOf(b.storage); const L = linesOf((l) => l[1] === six); const tot = L.reduce((t, l) => t + l[5], 0);
      const rank = D.branches.slice().sort((x, y) => y.pct - x.pct).findIndex((x) => x.storage === b.storage) + 1;
      const cat = new Map(D.byCat.map((c) => [c.name, 0])); const day = new Map(D.days.slice().sort().map((d) => [d, 0]));
      L.forEach((l) => { const c = D.items[l[0]].cat; cat.set(c, (cat.get(c) || 0) + l[5]); const d = D.days[l[4]]; day.set(d, (day.get(d) || 0) + l[5]); });
      const by = (m, k) => [...m.entries()].map(([name, v]) => ({ [k]: name, v, sh: tot ? v / tot : null, ps: b.net ? v / b.net : null }));
      const SD = U.salesDaily ? U.salesDaily() : {}; const bk = LM.sales && LM.sales.branchKey ? LM.sales.branchKey(b.store) : null; const netOf = (d) => (SD[d] && bk && SD[d][bk] != null ? SD[d][bk] : null);
      const dayRows = [...day.entries()].map(([date, v]) => { const n = netOf(date); return { date, v, net: n, ps: n ? v / n : null }; }); const noSales = dayRows.every((r) => r.net == null);
      const v2 = (v) => (+v).toLocaleString('en-US', { maximumFractionDigits: 2 });
      const ov = h('div', { class: 'overlay' }); const close = () => ov.remove(); ov.onclick = (e) => { if (e.target === ov) close(); };
      ov.append(h('div', { class: 'modal', style: 'width:min(1000px,100%)' }, h('div', { class: 'mh' }, h('h3', {}, b.store), h('div', { class: 'sub' }, `${b.storage} · ${ds.start} → ${ds.end}`)),
        h('div', { class: 'mb' },
          h('div', { class: 'grid kpis' }, kpi('Waste', `${sar(b.value)} SAR`, `#${rank} of ${D.branches.length} by waste %`), kpi('Waste % of net sales', h('span', { style: red(b.pct) }, pc(b.pct)), `network ${pc(D.grand ? D.grand.pct : null)}`), kpi('Net sales', `${sar(b.net)} SAR`, ''), kpi('Write-off lines', num(L.length), `${new Set(L.map((l) => l[0])).size} items`)),
          h('div', { class: 'grid half', style: 'margin-bottom:12px' },
            card('By category', LM.table([{ k: 'name', label: 'Category', l: 1 }, { k: 'v', label: 'Waste (SAR)', fmt: v2 }, { k: 'sh', label: 'Share', fmt: (v) => pc(v, 1) }, { k: 'ps', label: '% of net sales', fmt: (v) => pc(v) }], by(cat, 'name'), { sort: null })),
            card('By day', LM.table([{ k: 'date', label: 'Date', l: 1 }, { k: 'v', label: 'Waste (SAR)', fmt: v2 }, { k: 'net', label: 'Net sales (SAR)', fmt: sar }, { k: 'ps', label: 'Waste % of net sales', fmt: (v) => h('span', { style: red(v) }, pc(v)) }], dayRows, { sort: null }), noSales ? h('div', { class: 'sub', style: 'margin-top:6px' }, 'No daily sales for this store in the Sales tab for this week, so the daily % cannot be shown.') : null)),
          card('Items written off', itemTable(L))),
        h('div', { class: 'mf' }, h('div', { class: 'sub' }, Math.abs(tot - b.value) > 1 ? `The write-off lines add up to ${sar(tot)} SAR; By Branch says ${sar(b.value)} SAR.` : ''), h('div', { class: 'spacer' }), h('button', { class: 'btn primary', onclick: close }, 'Close'))));
      document.body.append(ov);
    }
    let el;
    if (sub === 'Overview') {
      const t10 = D.branches.slice().sort((a, b) => b.pct - a.pct).slice(0, 10);
      el = h('div', {}, h('div', { class: 'grid kpis' }, D.kpis.map((k) => kpi(k.label, typeof k.value === 'number' ? (/%|share/i.test(k.label) && !/above|lines|\(sar\)/i.test(k.label) && k.value <= 1 ? pc(k.value, /share/i.test(k.label) ? 1 : 2) : k.value % 1 ? sar(k.value) : num(k.value)) : k.value, k.sub))),
        D.findings.length ? card('Key findings (as written in the report)', h('ul', { class: 'findings' }, D.findings.map((f) => h('li', {}, h('b', {}, f.topic + ': '), f.text)))) : null,
        h('div', { class: 'grid half', style: 'margin-bottom:12px' }, card('Waste by day (SAR)', chart(240, { type: 'bar', data: { labels: D.byDay.map((d) => LM.dayLabel ? LM.dayLabel(d.date) : d.date), datasets: [{ data: D.byDay.map((d) => d.value), backgroundColor: COL[0] }] }, options: { plugins: { legend: { display: false } } } })),
          card('Waste by category', chart(240, { type: 'doughnut', data: { labels: D.byCat.map((c) => `${c.name} · ${sar(c.value)} SAR (${pc(c.share, 0)})`), datasets: [{ data: D.byCat.map((c) => c.value), backgroundColor: COL }] }, options: { plugins: { legend: { position: 'bottom' } } } }))),
        h('div', { class: 'grid half', style: 'margin-bottom:12px' }, card('Top 10 branches by waste % of net sales', chart(300, { type: 'bar', data: { labels: t10.map((b) => b.store), datasets: [{ data: t10.map((b) => +(b.pct * 100).toFixed(2)), backgroundColor: t10.map((b) => (b.pct > 0.05 ? '#b3261e' : b.pct > 0.03 ? '#c98a1b' : COL[1])) }] }, options: { indexAxis: 'y', plugins: { legend: { display: false } }, scales: { x: { ticks: { callback: (v) => v + '%' } } } } })),
          card('Top 10 items (SAR)', chart(300, { type: 'bar', data: { labels: D.byItem.slice(0, 10).map((i) => i.name), datasets: [{ data: D.byItem.slice(0, 10).map((i) => i.value), backgroundColor: COL[0] }] }, options: { indexAxis: 'y', plugins: { legend: { display: false } } } }))));
    } else if (sub === 'Branches') {
      const q = state.q || ''; const rows = D.branches.map((b) => ({ ...b })); const all = rows; // the grand total is the “Network waste %” tile above
      const cols = [{ k: 'store', label: 'Store', l: 1, fmt: (v, r) => h('span', { style: red(r.pct) }, v) }, { k: 'storage', label: 'Write-off storage', l: 1, cls: 'wrap' }, { k: 'net', label: 'Net sales', fmt: sar }, { k: 'mix', label: 'Mix', fmt: (v) => pc(v) }, { k: 'ps', label: 'P&S', fmt: (v) => pc(v) }, { k: 'cal', label: 'Calibration', fmt: (v) => pc(v) }, { k: 'ops', label: 'Stores Ops', fmt: (v) => pc(v) }, { k: 'value', label: 'Waste (SAR)', fmt: (v) => (+v).toLocaleString('en-US', { maximumFractionDigits: 2 }) }, { k: 'pct', label: 'Waste %', fmt: (v) => h('b', { style: red(v) }, pc(v)) }];
      const tbl = LM.table(cols, all, { sort: 'pct', onRow: (r) => branchModal(r), rowTitle: 'Click to see this branch in detail' }); const cnt = h('span', { class: 'sub' }); const f = (t) => { const x = all.filter((r) => !t || (r.store + ' ' + r.storage).toLowerCase().includes(t.toLowerCase())); tbl.redraw(x); cnt.textContent = `${x.length} rows`; };
      const pick = h('select', { class: 'sel', onchange: (e) => { state.branch = e.target.value; U.redraw(); } }, [h('option', { value: '' }, 'Choose a branch…'), ...D.branches.slice().sort((a, b) => (a.store < b.store ? -1 : 1)).map((b) => h('option', { value: b.storage, selected: state.branch === b.storage }, b.store))]);
      const bsel = D.branches.find((b) => b.storage === state.branch); const six = D.stores.indexOf(state.branch);
      el = h('div', {}, h('div', { class: 'grid kpis' }, kpi('Branches', D.branches.length, ''), kpi('Above 5% of sales', D.branches.filter((b) => b.pct > 0.05).length, D.branches.filter((b) => b.pct > 0.05).map((b) => b.store).join(' · ')), kpi('3–5% of sales', D.branches.filter((b) => b.pct > 0.03 && b.pct <= 0.05).length, ''), kpi('Network waste %', pc(D.grand ? D.grand.pct : null), D.grand ? `${sar(D.grand.value)} of ${sar(D.grand.net)} SAR` : '')),
        card('Waste % of net sales by branch, split by category', h('div', { class: 'tools' }, h('input', { type: 'search', class: 'sel', placeholder: 'Search branch or storage…', value: q, oninput: (e) => { state.q = e.target.value; f(state.q); } }), cnt), tbl, h('div', { class: 'sub', style: 'margin-top:6px' }, 'Click a branch to see its breakdown. Red = above 5% of net sales, amber = 3–5%. Mix + P&S + Calibration + Stores Ops = Waste %.')),
        card('What a branch wrote off', h('div', { class: 'tools' }, pick), bsel && six >= 0 ? h('div', {}, h('div', { class: 'grid kpis' }, kpi('Waste', `${sar(bsel.value)} SAR`, `${pc(bsel.pct)} of ${sar(bsel.net)} SAR net sales`), kpi('Lines', num(D.lines.filter((l) => l[1] === six).length), bsel.storage)), itemTable(linesOf((l) => l[1] === six))) : h('div', { class: 'sub' }, 'Pick a branch to see every item it wrote off this week.')));
      setTimeout(() => f(q));
    } else if (sub === 'Items') {
      const tbl = LM.table([{ k: 'name', label: 'Item', l: 1, cls: 'wrap' }, { k: 'cat', label: 'Category', l: 1 }, { k: 'qty', label: 'Quantity', fmt: (v, r) => `${(+v).toLocaleString('en-US', { maximumFractionDigits: 2 })} ${r.uom}` }, { k: 'lines', label: 'Lines', fmt: num }, { k: 'value', label: 'Waste (SAR)', fmt: (v) => (+v).toLocaleString('en-US', { maximumFractionDigits: 2 }) }, { k: 'share', label: 'Share', fmt: (v) => pc(v, 2) }], D.byItem, { sort: 'value' }); const cnt = h('span', { class: 'sub' }, `${D.byItem.length} items`);
      el = h('div', {}, card(`Waste by item (${D.byItem.length})`, h('div', { class: 'tools' }, h('input', { type: 'search', class: 'sel', placeholder: 'Search item…', oninput: (e) => { const t = e.target.value.toLowerCase(); const x = D.byItem.filter((i) => !t || i.name.toLowerCase().includes(t)); tbl.redraw(x); cnt.textContent = `${x.length} items`; } }), cnt), tbl));
    } else if (sub === 'Days') {
      el = h('div', {}, card('Waste by day', chart(260, { type: 'bar', data: { labels: D.byDay.map((d) => d.date), datasets: [{ label: 'Waste (SAR)', data: D.byDay.map((d) => d.value), backgroundColor: COL[0] }] }, options: { plugins: { legend: { display: false } } } }),
        LM.table([{ k: 'date', label: 'Date', l: 1 }, { k: 'value', label: 'Waste (SAR)', fmt: (v) => (+v).toLocaleString('en-US', { maximumFractionDigits: 2 }) }, { k: 'share', label: 'Share', fmt: (v) => pc(v, 1) }, { k: 'lines', label: 'Lines', fmt: num }], [...D.byDay, { date: 'Total', value: D.total, share: 1, lines: D.lines.length }], { sort: null })));
    } else if (sub === 'Categories') {
      const cats = D.byCat.map((c) => c.name); const ci = new Map(cats.map((c, i) => [c, i])); const bd = D.days.map(() => cats.map(() => 0)); D.lines.forEach((l) => { const k = ci.get(D.items[l[0]].cat); if (k != null) bd[l[4]][k] += l[5]; }); const order = D.days.map((d, i) => [d, i]).sort();
      el = h('div', {}, card('Waste by category', LM.table([{ k: 'name', label: 'Category', l: 1 }, { k: 'value', label: 'Waste (SAR)', fmt: (v) => (+v).toLocaleString('en-US', { maximumFractionDigits: 2 }) }, { k: 'share', label: 'Share of waste', fmt: (v) => pc(v, 1) }, { k: 'pctSales', label: '% of net sales', fmt: (v) => pc(v) }], [...D.byCat, ...(D.catTotal ? [{ name: 'Total', value: D.catTotal.value, share: 1, pctSales: D.catTotal.pct }] : [])], { sort: null })),
        card('Category by day (SAR)', chart(280, { type: 'bar', data: { labels: order.map(([d]) => d), datasets: cats.map((c, k) => ({ label: c, data: order.map(([, i]) => Math.round(bd[i][k])), backgroundColor: COL[k % COL.length] })) }, options: { plugins: { legend: { position: 'bottom' } }, scales: { x: { stacked: true }, y: { stacked: true } } } })),
        ...D.byCat.map((c) => card(`${c.name} · top items`, itemTable(linesOf((l) => D.items[l[0]].cat === c.name)))));
    } else if (sub === 'Write-off lines') {
      const t = (state.lq || '').toLowerCase(); const L = D.lines.map((l, i) => ({ i, item: D.items[l[0]].name, code: D.items[l[0]].code, cat: D.items[l[0]].cat, uom: D.items[l[0]].uom, storage: D.stores[l[1]], date: D.days[l[4]], qty: l[2], price: l[3], value: l[5] }));
      const pickF = (x) => x.filter((r) => !t || `${r.item} ${r.code} ${r.storage} ${r.cat} ${r.date}`.toLowerCase().includes(t)).sort((a, b) => b.value - a.value); let shown = pickF(L);
      const tbl = LM.table([{ k: 'date', label: 'Date', l: 1 }, { k: 'storage', label: 'Write-off storage', l: 1, cls: 'wrap' }, { k: 'code', label: 'Code', l: 1 }, { k: 'item', label: 'Item', l: 1, cls: 'wrap' }, { k: 'cat', label: 'Category', l: 1 }, { k: 'qty', label: 'Qty', fmt: (v, r) => `${v} ${r.uom}` }, { k: 'price', label: 'Unit price' }, { k: 'value', label: 'Waste (SAR)', fmt: (v) => (+v).toFixed(2) }], shown.slice(0, 400), { sort: null });
      const cnt = h('span', { class: 'sub' }, `${shown.length.toLocaleString('en-US')} lines${shown.length > 400 ? ' · the 400 largest are shown; search to narrow down' : ''}`);
      el = h('div', {}, card(`Write-off lines (${D.lines.length.toLocaleString('en-US')})`, h('div', { class: 'tools' }, h('input', { type: 'search', class: 'sel', placeholder: 'Search item, code, storage, category or date…', value: state.lq || '', oninput: (e) => { state.lq = e.target.value; const tt = state.lq.toLowerCase(); shown = L.filter((r) => !tt || `${r.item} ${r.code} ${r.storage} ${r.cat} ${r.date}`.toLowerCase().includes(tt)).sort((a, b) => b.value - a.value); tbl.redraw(shown.slice(0, 400)); cnt.textContent = `${shown.length.toLocaleString('en-US')} lines${shown.length > 400 ? ' · the 400 largest are shown; search to narrow down' : ''}`; } }), cnt), tbl));
    } else if (sub === 'Notes') {
      el = h('div', {}, card('Notes (as written in the report)', LM.table([{ k: 'topic', label: 'Topic', l: 1 }, { k: 'text', label: 'Detail', l: 1, cls: 'wrap' }], [...D.notes, ...D.notesTop.map((t) => ({ topic: 'Summary', text: t }))], { sort: null })));
    }
    setTimeout(() => charts.forEach((f) => f())); return el;
  }
  LM.wastageBranded = { is, analyze, render, TABS: ['Branches', 'Items', 'Days', 'Categories', 'Write-off lines', 'Notes'] };
})();

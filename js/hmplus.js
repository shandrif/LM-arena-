/* Sales > 1/2M+: the "Sales By Product" export filtered to the Half Million+ subscription items ("1/2M plus …"), by store and day.
   Same layout as the mugs-sold export (read with LM.mugdaily.parse). Record: dept "sales", type "hmplus", one per week.
   Used for the 1/2M+ sub-tab (guests by day, branch and item) and for APC with / without 1/2M+ over the file's days. */
(function () {
  const LM = window.LM; const { h, num, num2 } = LM; const I = (level, msg) => ({ level, msg });
  const sum = (a, f) => a.reduce((t, x) => t + (+f(x) || 0), 0);
  const isHm = (n) => LM.sales.isHmPlus(n);
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']; const dl = (d) => `${+d.slice(8, 10)} ${MON[+d.slice(5, 7) - 1]}`;
  const short = (n) => String(n).replace(/^1\/2\s*M\s*plus\s*/i, '').split('/')[0].trim() || n; // “1/2M plus BR Ice XL/…arabic” → “BR Ice XL”

  /** true when the file is a Sales By Product export whose rows are (mostly) 1/2M plus items */
  function isFile(wb) { if (!LM.mugdaily || !LM.mugdaily.detect(wb)) return false; const r = LM.mugdaily.parse(wb, '', [], ''); const rows = (r.ds && r.ds.rows) || []; return rows.length > 0 && rows.filter((x) => isHm(x.item)).length / rows.length >= 0.8; }

  function analyze(wb, name, existing, hash) {
    const r = LM.mugdaily.parse(wb, name, [], hash); if (!r.ds) return { ds: null, issues: r.issues };
    const issues = r.issues.filter((i) => !/printed mug|repeated|refill/i.test(i.msg)).map((i) => ({ ...i, msg: i.msg.replace(/pieces/g, 'items') }));
    const all = r.ds.rows; const rows = all.filter((x) => isHm(x.item)); const other = all.filter((x) => !isHm(x.item));
    if (!r.ds.hasStores) issues.push(I('error', 'This file has no Store column. Export Sales By Product split by store and day.'));
    if (other.length) issues.push(I('warn', `${other.length} line(s) are not 1/2M plus items and are left out (${[...new Set(other.map((x) => x.item))].slice(0, 4).join('; ')}).`));
    const items = [...new Set(rows.map((x) => x.item))]; const stores = new Set(rows.map((x) => x.store)); const days = [...new Set(rows.map((x) => x.day))].sort();
    issues.push(I('info', `Read ${num(sum(rows, (x) => x.qty))} 1/2M+ items (SAR ${num2(sum(rows, (x) => x.sales))}) in ${stores.size} stores over ${days.length} days, ${items.length} item types. The file’s own store and grand totals were checked.`));
    (existing || []).forEach((e) => { if (e.hash === hash) issues.push(I('warn', `This exact file was already uploaded on ${String(e.uploadedAt).slice(0, 10)}.`)); });
    return { ds: { type: 'hmplus', start: r.ds.start, end: r.ds.end, data: { rows: rows.map(({ store, day, item, sales, qty }) => ({ store, day, item, sales, qty })) } }, issues };
  }

  /** APC with and without 1/2M+ over the days the 1/2M+ file covers, using the sales report's daily net sales and transactions */
  function apc(rec, c) {
    const R = rec.data.rows; const hmDays = new Set(R.map((x) => x.day)); const D = (c.days || []).filter((d) => hmDays.has(d.day));
    if (!D.length) return null; const inD = new Set(D.map((d) => d.day)); const H = R.filter((x) => inD.has(x.day));
    const sales = sum(D, (d) => d.sales), bills = sum(D, (d) => d.bills), hs = sum(H, (x) => x.sales), hq = sum(H, (x) => x.qty);
    const missing = [...hmDays].filter((d) => !inD.has(d)).sort();
    return { from: D[0].day, to: D[D.length - 1].day, n: D.length, sales, bills, hs, hq, with: bills ? sales / bills : null, without: bills - hq > 0 ? (sales - hs) / (bills - hq) : null, share: bills ? hq / bills : null, missing };
  }
  function apcCard(rec, c, kpi) {
    const a = apc(rec, c); if (!a) return h('div', { class: 'banner', style: 'margin-bottom:12px' }, `The 1/2M+ file (${rec.start} → ${rec.end}) has no day in common with this sales report, so APC without 1/2M+ cannot be worked out.`);
    return h('div', { class: 'card', style: 'margin-bottom:12px' }, h('h3', {}, `APC with and without 1/2M+ · ${dl(a.from)} – ${dl(a.to)}`),
      h('div', { class: 'grid kpis' }, kpi('APC with 1/2M+', num2(a.with), `SAR ${num(a.sales)} ÷ ${num(a.bills)} transactions`), kpi('APC without 1/2M+', num2(a.without), `SAR ${num(a.sales - a.hs)} ÷ ${num(a.bills - a.hq)} transactions`), kpi('1/2M+ drinks', num(a.hq), `${a.share == null ? '–' : (a.share * 100).toFixed(1) + '%'} of transactions · SAR ${num2(a.hs)}`)),
      h('div', { class: 'sub', style: 'margin-top:6px' }, `Over the ${a.n} day(s) both files cover. Net sales and transactions come from the sales report’s daily figures; 1/2M+ drinks and their sales from the 1/2M+ Sales By Product file. APC without 1/2M+ = (net sales − 1/2M+ sales) ÷ (transactions − 1/2M+ drinks), each 1/2M+ drink counted as one transaction.${a.missing.length ? ` The sales report has no data for ${a.missing.join(', ')}, so ${a.missing.length > 1 ? 'those days are' : 'that day is'} left out.` : ''}`));
  }

  /** the 1/2M+ sub-tab: guests by day, branch and item */
  function tab(rec, U) {
    const { kpi, card, chartCard } = U; const R = rec.data.rows; const days = [...new Set(R.map((x) => x.day))].sort(); const items = [...new Set(R.map((x) => x.item))];
    const tot = sum(R, (x) => x.qty), sales = sum(R, (x) => x.sales); const byDay = days.map((d) => sum(R.filter((x) => x.day === d), (x) => x.qty));
    const br = {}; R.forEach((x) => { const o = (br[x.store] = br[x.store] || { branch: x.store, guests: 0, sales: 0, days: new Set() }); o.guests += x.qty; o.sales += x.sales; o.days.add(x.day); }); const B = Object.values(br).map((o) => ({ ...o, days: o.days.size, perDay: o.days.size ? o.guests / o.days.size : 0 })).sort((a, b) => b.guests - a.guests);
    const it = items.map((n) => ({ item: n, guests: sum(R.filter((x) => x.item === n), (x) => x.qty), sales: sum(R.filter((x) => x.item === n), (x) => x.sales) })).sort((a, b) => b.guests - a.guests);
    const rows = R.map((x) => ({ date: x.day, item: x.item, branch: x.store, guests: x.qty, sales: x.sales }));
    const cols = [{ k: 'date', label: 'Date', l: 1 }, { k: 'item', label: 'Item', l: 1, cls: 'wrap' }, { k: 'branch', label: 'Branch', l: 1, cls: 'wrap' }, { k: 'guests', label: 'Guest count', fmt: num }, { k: 'sales', label: 'Net sales (SAR)', fmt: num2 }];
    const tbl = LM.table(cols, rows, { sort: null, limit: 400 }); const cnt = h('span', { class: 'sub' }, `${num(rows.length)} rows`); const q = h('input', { type: 'search', placeholder: 'Search branch, item or date…' });
    q.oninput = () => { const t = q.value.toLowerCase(); const f = rows.filter((x) => `${x.branch} ${x.item} ${x.date}`.toLowerCase().includes(t)); tbl.redraw(f); cnt.textContent = `${num(f.length)} rows · ${num(sum(f, (x) => x.guests))} guests`; };
    const el = h('div', {}, h('div', { class: 'grid kpis' }, kpi('1/2M+ guests', num(tot), `${dl(rec.start)} – ${dl(rec.end)} · one guest per drink`), kpi('Per day', num(tot / (days.length || 1)), `${days.length} days`), kpi('Branches', num(B.length), `top: ${B[0] ? B[0].branch : '–'}`), kpi('Net sales (SAR)', num2(sales), 'mostly free subscription drinks')),
      h('div', { class: 'grid half', style: 'margin-bottom:12px' }, chartCard('1/2M+ guests by day', 'hm1', 240), chartCard('1/2M+ guests by item', 'hm2', Math.max(240, it.length * 30 + 60))),
      card(`By branch (${B.length})`, LM.table([{ k: 'branch', label: 'Branch', l: 1, cls: 'wrap' }, { k: 'guests', label: 'Guest count', fmt: num }, { k: 'days', label: 'Days', fmt: num }, { k: 'perDay', label: 'Per day', fmt: (v) => num(v) }, { k: 'sales', label: 'Net sales (SAR)', fmt: num2 }], B, { sort: 'guests' })),
      card('Every line (date, item, branch)', h('div', { class: 'tools' }, q, cnt, h('button', { class: 'btn small', onclick: () => LM.csv(cols, rows, `half-million-plus-${rec.start}_${rec.end}.csv`) }, 'Export CSV')), tbl));
    setTimeout(() => { LM.chart(el.querySelector('#hm1'), { type: 'bar', data: { labels: days.map(dl), datasets: [{ data: byDay, backgroundColor: LM.css('--accent') }] }, options: { plugins: { legend: { display: false } } } }); LM.chart(el.querySelector('#hm2'), { type: 'bar', data: { labels: it.map((x) => short(x.item)), datasets: [{ data: it.map((x) => x.guests), backgroundColor: '#2c7a7b' }] }, options: { indexAxis: 'y', plugins: { legend: { display: false } } } }); });
    return el;
  }
  LM.hmPlus = { isFile, analyze, apc, apcCard, tab };
})();

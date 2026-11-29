/* NEP tab: the "NE Maintenance Report" deck (.pptx). Read slide by slide by what each slide is:
   network expansion & design updates (text), maintenance tasks (table), the location map (stores / technicians / vehicles per region),
   SLA compliance doughnuts and requests vs priority (table + doughnut). Every figure the deck repeats is checked. */
(function () {
  const LM = window.LM; const I = (level, msg) => ({ level, msg });
  const MON = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']; const pad = (n) => String(n).padStart(2, '0');
  const cl = (x) => String(x == null ? '' : x).replace(/\s+/g, ' ').trim();
  const nv = (v) => { const s = String(v == null ? '' : v).replace(/[,%\s+]/g, ''); const n = Number(s); return s !== '' && isFinite(n) ? n : null; };
  const texts = (s) => s.items.filter((i) => i.kind === 'text'); const tables = (s) => s.items.filter((i) => i.kind === 'table');
  const titleOf = (s) => cl(s.title || (texts(s).slice().sort((a, b) => a.y - b.y)[0] || {}).text || '');
  const is = (slides) => slides.some((s) => /maintenance (tasks|location)/i.test(titleOf(s))) || slides.some((s) => /sla compliance/i.test(titleOf(s)));
  const PART = /^([\d.]+)%\s*\(([\d,]+)\),\s*(.+)$/;

  async function analyze(buf, name, ov, existing, hash) {
    const issues = []; let slides; try { slides = await LM.pptx.read(buf); } catch (e) { return { ds: null, issues: [I('error', `“${name}” could not be read as a PowerPoint (.pptx) file (${e.message}).`)] }; }
    if (!is(slides)) return { ds: null, issues: [I('error', 'This PowerPoint is not a maintenance report (no “Maintenance Tasks”, location map or SLA slides).')] };
    const ck = (what, a, b, tol) => { if (a != null && b != null && Math.abs(a - b) > (tol || 0.0001)) issues.push(I('warn', `${what}: ${+(+a).toFixed(2)} vs ${+(+b).toFixed(2)}.`)); };
    const D = { title: titleOf(slides[0]), updates: [], tasks: null, map: null, sla: [], requests: null };
    slides.forEach((s) => { const t = titleOf(s);
      // expansion & design updates: each text box is a list; a line ending in ":" starts a group
      if (/network expansion/i.test(t) && texts(s).length > 1) texts(s).filter((x) => cl(x.text) !== t && !/^network expansion/i.test(cl(x.text))).sort((a, b) => a.x - b.x || a.y - b.y).forEach((x) => { const L = x.text.split('\n').map(cl).filter(Boolean); const box = { heading: L[0].replace(/:$/, ''), groups: [] }; let g = null;
        L.slice(1).forEach((l) => { const kv = /^(.+?):\s*(\d[\d.]*%)$/.exec(l); if (/:$/.test(l) || (!g && !kv && L.length > 2 && /update|bidding|stores under/i.test(l))) { g = { heading: l.replace(/:$/, ''), items: [] }; box.groups.push(g); } else { if (!g) { g = { heading: '', items: [] }; box.groups.push(g); } g.items.push(l.replace(/^\d+-\s*/, '')); } }); D.updates.push(box); });
      // maintenance tasks
      if (/maintenance tasks/i.test(t) && tables(s)[0]) { const R = tables(s)[0].rows; D.tasks = { headers: R[0], rows: R.slice(1).filter((r) => cl(r[0])) };
        const cR = R[0].findIndex((x) => /rollout/i.test(x)), cP = R[0].findIndex((x) => /ready/i.test(x)); if (cR >= 0 && D.tasks.rows.every((r) => /%$/.test(cl(r[cR])))) issues.push(I('info', `Maintenance tasks: the “${R[0][cR]}” column holds percentages (the same as “${R[0][cP]}”), not dates.`)); }
      // location map: three figures under each region label = stores, technicians, vehicles (read from the icons beside them)
      if (/location based map|maintenance map/i.test(t)) { const T = texts(s); const labs = T.filter((x) => /[A-Za-z]{3}/.test(x.text) && cl(x.text) !== t).map((x) => ({ name: cl(x.text).replace(/\b(\w)(\w*)/g, (m, a, b) => a.toUpperCase() + b.toLowerCase()), x: x.x, y: x.y }));
        const nums = T.filter((x) => /^\d+$/.test(cl(x.text))).map((x) => ({ v: +cl(x.text), x: x.x, y: x.y })).sort((a, b) => a.x - b.x || a.y - b.y); const cols = [];
        const xs = []; nums.forEach((n) => { const c = xs.find((k) => Math.abs(k.x - n.x) < 0.025); if (c) c.items.push(n); else xs.push({ x: n.x, items: [n] }); });
        xs.forEach((k) => { k.items.sort((a, b) => a.y - b.y); let run = null; k.items.forEach((n) => { if (run && n.y - run.items[run.items.length - 1].y < 0.12 && run.items.length < 3) run.items.push(n); else { run = { x: n.x, items: [n] }; cols.push(run); } }); });
        const trip = cols.filter((c) => c.items.length === 3).map((c) => { c.items.sort((a, b) => a.y - b.y); return { x: c.x, y: c.items[0].y, v: c.items.map((i) => i.v) }; }); const odd = cols.filter((c) => c.items.length !== 3);
        if (odd.length) issues.push(I('warn', `Location map: ${odd.length} figure group(s) do not have three figures (${odd.map((c) => c.items.map((i) => i.v).join('/')).join(', ')}).`));
        // pair each label with the nearest group of three; the group left over is the total
        const pairs = []; labs.forEach((l) => trip.forEach((tr) => pairs.push({ l, tr, d: Math.hypot(l.x - tr.x, l.y - tr.y) }))); pairs.sort((a, b) => a.d - b.d); const usedL = new Set(), usedT = new Set(); const rows = [];
        pairs.forEach((p) => { if (usedL.has(p.l) || usedT.has(p.tr)) return; usedL.add(p.l); usedT.add(p.tr); rows.push({ region: p.l.name.replace(/\bAlqassim\b/i, 'Al Qassim'), stores: p.tr.v[0], technicians: p.tr.v[1], vehicles: p.tr.v[2] }); });
        const rest = trip.filter((tr) => !usedT.has(tr)); const total = rest.length === 1 ? { stores: rest[0].v[0], technicians: rest[0].v[1], vehicles: rest[0].v[2] } : null; if (rest.length > 1) issues.push(I('warn', `Location map: ${rest.length} groups of figures have no region label.`));
        const fac = rows.filter((r) => /factor/i.test(r.region)), reg = rows.filter((r) => !/factor/i.test(r.region)); D.map = { rows: [...reg.sort((a, b) => b.stores - a.stores), ...fac], total };
        if (total) { const S = (k, a) => a.reduce((x, r) => x + r[k], 0); [['stores', 'Stores'], ['technicians', 'Technicians'], ['vehicles', 'Vehicles']].forEach(([k, lab]) => { const a = S(k, reg), b = S(k, rows); if (total[k] !== a && total[k] !== b) issues.push(I('warn', `Location map, ${lab.toLowerCase()}: the total says ${total[k]} but the regions add up to ${a}${fac.length ? ` (${b} with the factories)` : ''}.`)); else D.map[k + 'Incl'] = total[k] === b && fac.length && b !== a ? 'with factories' : 'regions only'; }); }
        issues.push(I('info', 'Location map: the three figures beside each region are read, from their icons, as stores · technicians · vehicles.')); }
      // SLA doughnuts
      if (/sla compliance/i.test(t)) { const parts = texts(s).map((x) => PART.exec(cl(x.text))).filter(Boolean).map((m) => ({ label: m[3], pct: +m[1], n: nv(m[2]) })); const tot = parts.reduce((a, p) => a + p.n, 0);
        parts.forEach((p) => ck(`${t}: ${p.label} ${p.pct}%`, p.pct, tot ? (p.n / tot) * 100 : null, 0.011)); D.sla.push({ title: t, period: cl(t.replace(/^.*?[–-]\s*/, '')), parts, total: tot }); }
      // requests vs priority
      if (/requests\s*vs\.?\s*priority/i.test(t)) { const tb = tables(s)[0]; const parts = texts(s).map((x) => PART.exec(cl(x.text))).filter(Boolean).map((m) => ({ label: m[3], pct: +m[1], n: nv(m[2]) }));
        let cap = '', R = tb ? tb.rows : []; if (R.length && R[0].filter((x) => cl(x)).length === 1) { cap = cl(R[0][0]); R = R.slice(1); } D.requests = { caption: cap, headers: R[0] || [], rows: R.slice(1), priority: parts };
        const cCur = (R[0] || []).findIndex((x) => /current/i.test(x)), cPrev = (R[0] || []).findIndex((x) => /previous/i.test(x)), cCh = (R[0] || []).findIndex((x) => /^change$/i.test(cl(x))), cPc = (R[0] || []).findIndex((x) => /change\s*%/i.test(x));
        D.requests.rows.forEach((r) => { const a = nv(r[cCur]), b = nv(r[cPrev]); if (a == null || b == null) return; const ch = a - b, pc = b ? (ch / b) * 100 : null; const sCh = nv(r[cCh]), sPc = nv(r[cPc]);
          if (sCh != null && Math.abs(sCh - ch) > 0.5) issues.push(I('warn', `Requests vs priority, ${r[0]}: “Change” says ${cl(r[cCh])} but ${a} − ${b} = ${ch > 0 ? '+' : ''}${ch}.`)); if (sPc != null && pc != null && Math.abs(sPc - pc) > 0.06) issues.push(I('warn', `Requests vs priority, ${r[0]}: “Change %” says ${cl(r[cPc])} but the change is ${pc > 0 ? '+' : ''}${pc.toFixed(2)}%.`)); });
        const tot = parts.reduce((a, p) => a + p.n, 0); parts.forEach((p) => ck(`Requests by priority: ${p.label} ${p.pct}%`, p.pct, tot ? (p.n / tot) * 100 : null, 0.011));
        const row = (re) => D.requests.rows.find((r) => re.test(cl(r[0]))); const tn = row(/total new/i), em = row(/emergency/i), no = row(/^normal/i);
        if (tn) ck('Requests: P1 + P2 + P3 vs “Total New Requests” (current month)', tot, nv(tn[cCur])); if (em) { const p1 = parts.find((p) => /p1|high/i.test(p.label)); if (p1) ck('Requests: P1 – High vs “Emergency New Requests”', p1.n, nv(em[cCur])); }
        if (tn && em && no) ck('Requests: Emergency + Normal vs “Total New Requests” (current month)', nv(em[cCur]) + nv(no[cCur]), nv(tn[cCur])); }
    });
    if (D.sla.length > 1) { const ytd = D.sla.find((x) => /\d{2}\/\d{2}\/\d{4}\s*-/.test(x.title)), mon = D.sla.find((x) => x !== ytd); if (ytd && mon && mon.total > ytd.total) issues.push(I('warn', `SLA: “${mon.title}” counts ${mon.total.toLocaleString('en-US')} requests, more than the year-to-date chart “${ytd.title}” (${ytd.total.toLocaleString('en-US')}). One of the two charts uses a different count.`)); }
    // report date: file name ("26 Nov 2026") or ov
    const m = /(\d{1,2})\s*([A-Za-z]{3})[a-z]*\.?\s*(20\d\d)/.exec(name); let date = ov && ov.asOf && ov.asOf.date ? ov.asOf.date : m && MON.indexOf(m[2].toLowerCase()) >= 0 ? `${m[3]}-${pad(MON.indexOf(m[2].toLowerCase()) + 1)}-${pad(+m[1])}` : null;
    if (!date) issues.push({ level: 'error', msg: 'The report date could not be read from the file name. Enter the date of the report.', fix: { type: 'asOf', id: 'date', kind: 'date', label: 'Use this date' } });
    const found = [D.updates.length && 'expansion & design updates', D.tasks && 'maintenance tasks', D.map && 'location map', D.sla.length && `${D.sla.length} SLA chart(s)`, D.requests && 'requests vs priority'].filter(Boolean);
    issues.push(I('info', `Read: ${found.join(', ')}.`));
    (existing || []).forEach((e) => { if (e.hash === hash) issues.push(I('warn', `This exact file was already uploaded on ${String(e.uploadedAt).slice(0, 10)}.`)); });
    return { ds: date ? { start: date, end: date, data: { kind: 'maintenance', ...D } } : null, issues };
  }

  /* ---------- screen ---------- */
  function render(ds, U) {
    const { h, kpi, card, num } = U; const D = ds.data; const charts = []; const pct = (v) => (v == null ? '–' : v + '%');
    const COL = { breached: '#b3261e', 'on track': '#2c9fb0', 'p1 - high': '#b3261e', 'p2 - mid': '#c98a1b', 'p3 - low': '#2c7a7b' };
    const dough = (parts) => { const host = h('div', { class: 'chart', style: 'height:240px' }); charts.push(() => LM.chart(host, { type: 'doughnut', data: { labels: parts.map((p) => `${p.label} · ${p.n.toLocaleString('en-US')} (${p.pct}%)`), datasets: [{ data: parts.map((p) => p.n), backgroundColor: parts.map((p, i) => COL[p.label.toLowerCase()] || ['#7a4a2b', '#2c7a7b', '#c2851f'][i % 3]) }] }, options: { plugins: { legend: { position: 'bottom' } } } })); return host; };
    const tot = D.map && D.map.total; const sla = D.sla;
    const el = h('div', {}, h('div', { class: 'sub', style: 'margin-bottom:8px' }, `${D.title || 'Maintenance report'} · ${ds.end} · ${ds.fileName}`),
      h('div', { class: 'grid kpis' }, tot ? kpi('Stores covered', num(tot.stores), D.map.storesIncl || '') : null, tot ? kpi('Technicians', num(tot.technicians), D.map.techniciansIncl || '') : null, tot ? kpi('Vehicles', num(tot.vehicles), D.map.vehiclesIncl || '') : null,
        ...sla.map((x) => { const on = x.parts.find((p) => /on track/i.test(p.label)), br = x.parts.find((p) => /breach/i.test(p.label)); return kpi(`SLA on track · ${x.period}`, on ? pct(on.pct) : '–', br ? `${br.n.toLocaleString('en-US')} breached of ${x.total.toLocaleString('en-US')}` : ''); })),
      D.tasks ? card(`Maintenance tasks (${D.tasks.rows.length})`, LM.table(D.tasks.headers.map((hd, k) => ({ k: 'c' + k, label: hd, l: !/%/.test(D.tasks.rows.map((r) => r[k]).join('')) || k === 0, cls: 'wrap', fmt: (v) => (/^\d+%$/.test(cl(v)) ? h('div', { style: 'min-width:90px' }, h('div', {}, cl(v)), h('div', { style: 'height:6px;border-radius:3px;background:var(--line);margin-top:3px' }, h('div', { style: `height:6px;border-radius:3px;width:${nv(v)}%;background:${nv(v) >= 80 ? '#1d7a46' : 'var(--accent)'}` }))) : cl(v)) })), D.tasks.rows.map((r) => Object.fromEntries(r.map((v, k) => ['c' + k, v]))), { sort: null })) : null,
      sla.length || D.requests ? h('div', { class: 'grid', style: 'grid-template-columns:repeat(auto-fit,minmax(min(100%,340px),1fr));gap:12px;margin-bottom:12px' }, ...sla.map((x) => card(x.title, dough(x.parts))), D.requests && D.requests.priority.length ? card(`Requests by priority${D.requests.caption ? ' · ' + (/current month:\s*([^|]+)/i.exec(D.requests.caption) || [, ''])[1].trim() : ''}`, dough(D.requests.priority)) : null) : null,
      D.requests ? card(`Requests vs priority${D.requests.caption ? ' · ' + D.requests.caption : ''}`, LM.table(D.requests.headers.map((hd, k) => ({ k: 'c' + k, label: hd, l: k === 0, fmt: (v) => cl(v) })), D.requests.rows.map((r) => Object.fromEntries(r.map((v, k) => ['c' + k, v]))), { sort: null })) : null,
      D.map ? (() => { const host = h('div', { class: 'chart', style: `height:${D.map.rows.length * 34 + 70}px` }); charts.push(() => LM.chart(host, { type: 'bar', data: { labels: D.map.rows.map((r) => r.region), datasets: [{ label: 'Stores', data: D.map.rows.map((r) => r.stores), backgroundColor: '#7a4a2b' }, { label: 'Technicians', data: D.map.rows.map((r) => r.technicians), backgroundColor: '#2c7a7b' }, { label: 'Vehicles', data: D.map.rows.map((r) => r.vehicles), backgroundColor: '#c2851f' }] }, options: { indexAxis: 'y', plugins: { legend: { position: 'bottom' } }, scales: { x: { ticks: { precision: 0 } } } } }));
        return h('div', { class: 'grid half', style: 'margin-bottom:12px' }, card('Maintenance coverage by region', host), card('Stores, technicians and vehicles by region', LM.table([{ k: 'region', label: 'Region', l: 1 }, { k: 'stores', label: 'Stores', fmt: num }, { k: 'technicians', label: 'Technicians', fmt: num }, { k: 'vehicles', label: 'Vehicles', fmt: num }, { k: 'per', label: 'Stores per technician', fmt: (v) => (v == null ? '–' : v.toFixed(1)) }], [...D.map.rows.map((r) => ({ ...r, per: r.technicians ? r.stores / r.technicians : null })), ...(tot ? [{ region: 'Total (as on the map)', ...tot, per: tot.technicians ? tot.stores / tot.technicians : null }] : [])], { sort: null }), h('div', { class: 'sub', style: 'margin-top:6px' }, 'Read from the map’s icons: shop = stores, technician = technicians, car = vehicles.'))); })() : null,
      D.updates.length ? h('div', { class: 'grid', style: 'grid-template-columns:repeat(auto-fit,minmax(min(100%,340px),1fr));gap:12px' }, D.updates.map((b) => card(b.heading, ...b.groups.map((g) => h('div', { style: 'margin-bottom:8px' }, g.heading ? h('b', {}, g.heading) : null, h('ul', { class: 'findings' }, g.items.map((i) => h('li', {}, i)))))))) : null);
    setTimeout(() => charts.forEach((f) => f())); return el;
  }
  LM.nepMaint = { is, analyze, render };
})();

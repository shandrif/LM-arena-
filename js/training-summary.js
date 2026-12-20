/* Training tab: the "Weekly Summary Report" deck (Training, Verification & LMS). Every slide is kept as it is laid out:
   headline tiles ("21 | Trainees this week | 10 baristas · 11 cashiers"), label/value rows, status rows, bullet lists, tables and charts,
   grouped under the slide's own headings in reading order. Totals and "A of B" percentages are checked. */
(function () {
  const LM = window.LM; const I = (level, msg) => ({ level, msg });
  const MON = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']; const pad = (n) => String(n).padStart(2, '0');
  const cl = (x) => String(x == null ? '' : x).replace(/\s+/g, ' ').trim();
  const nv = (v) => { const s = String(v == null ? '' : v).replace(/[,%\s]/g, ''); const n = Number(s); return s !== '' && isFinite(n) ? n : null; };
  const VAL = /^([\d.,]+\s*%?|\d+\s*\/\s*\d+|\d+\s+of\s+\d+|[\d.]+\s*days?)$/i;
  const STATUS = /^(completed?|ongoing|open|pending|done|planned|upcoming|in progress)$/i;
  const is = (slides) => slides.length >= 3 && slides.slice(0, 2).some((s) => s.items.some((i) => i.kind === 'text' && /weekly summary report/i.test(i.text))) && slides.some((s) => s.items.some((i) => i.kind === 'text' && /week at a glance/i.test(i.text)));

  function period(slides, name) {
    for (const s of slides) for (const t of s.items) { if (t.kind !== 'text') continue; const m = /([A-Za-z]{3,9})\s+(\d{1,2})\s*[–—-]\s*(?:([A-Za-z]{3,9})\s+)?(\d{1,2}),?\s*(20\d\d)/.exec(t.text); if (m && MON.indexOf(m[1].slice(0, 3).toLowerCase()) >= 0) { const m1 = MON.indexOf(m[1].slice(0, 3).toLowerCase()) + 1, m2 = m[3] && MON.indexOf(m[3].slice(0, 3).toLowerCase()) >= 0 ? MON.indexOf(m[3].slice(0, 3).toLowerCase()) + 1 : m1; const y = +m[5]; return { start: `${m2 < m1 ? y - 1 : y}-${pad(m1)}-${pad(+m[2])}`, end: `${y}-${pad(m2)}-${pad(+m[4])}`, label: cl(t.text.split('·').pop()) }; } }
    return null;
  }
  /* one slide -> { title, subtitle, top: [tiles], cards: [{ heading, tag, blocks: [...] }] } */
  function slide(s) {
    const its = s.items.filter((i) => i.kind !== 'pic' && !(i.kind === 'text' && /^\d{1,2}$/.test(i.text.trim()) && i.y > 0.85)).map((i) => ({ ...i, x: i.x || 0, y: i.y || 0 }));
    const T = its.filter((i) => i.kind === 'text').sort((a, b) => a.y - b.y || a.x - b.x); const title = T[0] ? cl(T[0].text) : `Slide ${s.n}`; const sub = T[1] && T[1].y < 0.25 && !/\n/.test(T[1].text) ? cl(T[1].text) : '';
    const used = new Set([T[0], sub ? T[1] : null].filter(Boolean)); const rest = its.filter((i) => !used.has(i));
    const lines = (t) => t.text.split('\n').map(cl).filter(Boolean); const one = (t) => t.kind === 'text' && lines(t).length === 1;
    const tile = (t) => t.kind === 'text' && lines(t).length >= 2 && VAL.test(lines(t)[0]) && !/●/.test(t.text);
    const blocks = []; const taken = new Set();
    // label/value rows and status rows: a one-line text with another one-line text to its right on the same line
    rest.filter(one).forEach((a) => { if (taken.has(a)) return; const st = STATUS.test(lines(a)[0]); const b = rest.filter((x) => x !== a && !taken.has(x) && x.kind === 'text' && (one(x) || (st && !/●/.test(x.text))) && x.x > a.x + 0.05 && Math.abs(x.y - a.y) < 0.02).sort((p, q) => p.x - q.x)[0]; if (!b) return; const at = lines(a)[0], bt = st ? lines(b).join(' · ') : lines(b)[0];
      if (VAL.test(bt) && !VAL.test(at) && at.length <= 48) { blocks.push({ kind: 'pair', x: a.x, y: a.y, label: at, value: bt }); taken.add(a); taken.add(b); }
      else if (STATUS.test(at)) { blocks.push({ kind: 'status', x: a.x, y: a.y, label: at, value: bt }); taken.add(a); taken.add(b); } });
    // headings: short one-line texts; a short text right of a heading on the same line is its tag ("21 trainees", "Action", "5 of 6 done")
    const heads = []; rest.filter((t) => one(t) && !taken.has(t) && lines(t)[0].length <= 60 && !/●/.test(t.text) && !/:\s/.test(lines(t)[0])).sort((a, b) => a.x - b.x).forEach((t) => { const left = (/\d/.test(lines(t)[0]) || /^action$/i.test(lines(t)[0])) ? heads.filter((hh) => Math.abs(hh.y - t.y) < 0.025 && t.x > hh.x && !hh.tag).sort((a, b) => b.x - a.x)[0] : null; if (left) { left.tag = lines(t)[0]; taken.add(t); return; } heads.push({ x: t.x, y: t.y, heading: lines(t)[0], tag: '' }); taken.add(t); });
    rest.forEach((t) => { if (taken.has(t)) return; if (t.kind === 'table') blocks.push({ kind: 'table', x: t.x, y: t.y, rows: t.rows }); else if (t.kind === 'chart') blocks.push({ kind: 'chart', x: t.x, y: t.y, chart: { title: t.title, type: t.type, dir: t.dir, grouping: t.grouping, cats: t.cats, series: t.series } });
      else if (t.kind === 'text') { const L = lines(t); if (tile(t)) blocks.push({ kind: 'tile', x: t.x, y: t.y, value: L[0], label: L[1], sub: L.slice(2).join(' · ') }); else if (/●/.test(t.text)) blocks.push({ kind: 'list', x: t.x, y: t.y, items: t.text.split(/\n|●/).map(cl).filter(Boolean) }); else blocks.push({ kind: 'text', x: t.x, y: t.y, lines: L }); } });
    // each block goes under the nearest heading above it in its own column
    const cards = heads.map((hh) => ({ ...hh, blocks: [] })); const top = [];
    blocks.sort((a, b) => a.y - b.y || a.x - b.x).forEach((b) => { const c = cards.filter((k) => k.x <= b.x + 0.03 && k.y <= b.y + 0.02).sort((p, q) => Math.round(q.x * 20) - Math.round(p.x * 20) || q.y - p.y)[0]; if (c) c.blocks.push(b); else top.push(b); });
    cards.sort((a, b) => Math.round(a.y * 12) - Math.round(b.y * 12) || a.x - b.x);
    return { n: s.n, title, subtitle: sub, top, cards: cards.filter((c) => c.blocks.length || c.tag) };
  }

  function analyze(slides, name, ov, existing, hash) {
    const issues = []; const per = (ov && ov.asOf && ov.asOf.date) ? { start: new Date(Date.parse(ov.asOf.date) - 6 * 864e5).toISOString().slice(0, 10), end: ov.asOf.date } : period(slides, name);
    if (!per) issues.push({ level: 'error', msg: 'The week could not be read from the cover (“November 20 – 26, 2026”). Enter the last day of the week.', fix: { type: 'asOf', id: 'date', kind: 'date', label: 'Use this date' } });
    const P = slides.map(slide).filter((p) => p.top.length || p.cards.some((c) => c.blocks.length) || p.subtitle); const cover = P[0] && P[0].cards.length <= 1 && !P[0].top.some((b) => b.kind !== 'text') ? P.shift() : null;
    // ---- checks ----
    const all = P.flatMap((p) => [...p.top, ...p.cards.flatMap((c) => c.blocks)].map((b) => ({ ...b, slide: p })));
    const ck = (what, a, b, tol) => { if (a != null && b != null && Math.abs(a - b) > (tol || 0.0001)) issues.push(I('warn', `${what}: ${+(+a).toFixed(2)} vs ${+(+b).toFixed(2)}.`)); };
    // "88.7% | Clean As You Go | 94 of 106 stores" and "81.1% · Course completion · 172 of 212"
    all.filter((b) => b.kind === 'tile' && /%$/.test(b.value)).forEach((b) => { const m = /(\d[\d,]*)\s*(?:of|\/)\s*(\d[\d,]*)/.exec(b.sub || ''); if (m && nv(m[2])) ck(`Slide “${b.slide.title}”, ${b.label}: ${b.value} vs ${m[1]} of ${m[2]}`, nv(b.value), (nv(m[1]) / nv(m[2])) * 100, 0.06); });
    // table "Total" rows
    all.filter((b) => b.kind === 'table').forEach((b) => { const H = b.rows[0]; const body = b.rows.slice(1); const tot = body.find((r) => /^total\b/i.test(cl(r[0]))); if (!tot) return; const rows = body.filter((r) => r !== tot);
      H.forEach((hd, k) => { if (k === 0 || /%|avg|score|rate|done %/i.test(hd)) return; const vals = rows.map((r) => r[k]).filter((v) => cl(v) !== '' && cl(v) !== '–'); if (!vals.length || !vals.every((v) => /^[\d,]+$/.test(cl(v))) || !/^[\d,]+$/.test(cl(tot[k]))) return; ck(`Slide “${b.slide.title}”, table total for “${hd}”`, vals.reduce((t, v) => t + nv(v), 0), nv(tot[k])); }); });
    // the headline tiles against the charts / tables of the same subject
    const tileV = (re) => { const t = all.find((b) => b.kind === 'tile' && re.test(b.label)); return t ? nv(t.value) : null; };
    const chartSum = (slideRe, catRe) => { const c = all.find((b) => b.kind === 'chart' && slideRe.test(b.slide.title) && (!catRe || b.chart.cats.some((x) => catRe.test(x)))); return c ? c.chart.series[0].values.reduce((t, v) => t + (+v || 0), 0) : null; };
    ck('Staff evaluations: the headline vs the “Evaluations by position” chart', tileV(/^staff evaluations/i), chartSum(/verification/i, /barista/i));
    ck('New hires: the headline vs the status chart', tileV(/^trainees this week/i), chartSum(/onboarding/i, /deployed|ongoing/i));
    ck('HM Karak: “Trained” vs the trainers chart', tileV(/^trained$/i), chartSum(/onboarding/i, /kaleem|fahad/i));
    const tr = all.find((b) => b.kind === 'table' && /^trainer$/i.test(cl(b.rows[0][0]))); if (tr) { const tot = tr.rows.find((r) => /^total/i.test(cl(r[0]))); if (tot) { ck('Verification visits: the headline vs the trainer table total', tileV(/^verification visits/i), nv(tot[1])); ck('Staff evaluations: the headline vs the trainer table total', tileV(/^staff evaluations/i), nv(tot[2])); ck('Store visit reports: the headline vs the trainer table total', tileV(/^store visit reports/i), nv(tot[4])); } }
    const ext = all.find((b) => b.kind === 'tile' && /^external trainees$/i.test(b.label)); if (ext) { const parts = (ext.sub.match(/(\d+)\s+[A-Za-z]/g) || []).map((x) => parseInt(x, 10)); if (parts.length > 1) ck('External trainees: the headline vs its parts', nv(ext.value), parts.reduce((a, b) => a + b, 0)); }
    const nat = all.find((b) => b.kind === 'chart' && b.chart.cats.some((c) => /iraqi|syrian/i.test(c))); const iq = all.find((b) => b.kind === 'tile' && /iraq/i.test(b.label)); if (nat && iq) ck('Iraq trainees: the tile vs the nationalities chart', nv(iq.value), nat.chart.series[0].values.reduce((t, v) => t + (+v || 0), 0));
    const ok = !issues.some((x) => x.level === 'warn');
    issues.push(I('info', `Read ${P.length} slides${cover ? ' after the cover' : ''}: ${all.filter((b) => b.kind === 'tile').length} headline figures, ${all.filter((b) => b.kind === 'table').length} tables, ${all.filter((b) => b.kind === 'chart').length} charts and ${all.filter((b) => b.kind === 'list').length} bullet lists.${ok ? ' Every total and percentage that could be checked agrees.' : ''}`));
    (existing || []).forEach((e) => { if (e.hash === hash) issues.push(I('warn', `This exact file was already uploaded on ${String(e.uploadedAt).slice(0, 10)}.`)); });
    return { ds: per ? { start: per.start, end: per.end, data: { kind: 'summaryDeck', title: cover ? cover.title : 'Weekly Summary Report', subtitle: cover && cover.cards[0] ? cover.cards[0].heading : per.label || '', pages: P, slides: slides.map((s) => ({ n: s.n, title: s.title, items: s.items })) } } : null, issues };
  }

  /* ---------- screen ---------- */
  function render(ds, P, U) {
    const { h, kpi, card } = U; const charts = [];
    const pill = (t) => h('span', { class: 'pill ' + (/complete|done/i.test(t) ? 'new' : /pending|not started|open/i.test(t) ? 'closed' : ''), style: /ongoing|progress/i.test(t) ? 'background:var(--warn-bg);color:var(--warn)' : '' }, t);
    const cell = (v) => { const t = cl(v); return /^(done|complete|completed|pending|not started|ongoing|no stores)$/i.test(t) ? pill(t) : t || '–'; };
    const block = (b, heading) => {
      if (b.kind === 'table') { const H = b.rows[0]; return LM.table(H.map((hd, k) => ({ k: 'c' + k, label: hd || ' ', l: k === 0 || !b.rows.slice(1).every((r) => /^[\d.,%\s/–·-]*$/.test(cl(r[k]))), cls: 'wrap', fmt: (v) => cell(v) })), b.rows.slice(1).map((r) => Object.fromEntries(r.map((v, k) => ['c' + k, v]))), { sort: null }); }
      if (b.kind === 'chart') { const host = h('div', { class: 'chart', style: `height:${Math.max(200, (b.chart.cats || []).length * 30 + 60)}px` }); const c = { ...b.chart, dir: b.chart.dir || 'bar' }; charts.push(() => LM.deckChart(host, c)); return h('div', {}, b.chart.title && b.chart.title !== '-' && b.chart.title !== heading ? h('div', { class: 'sub' }, b.chart.title) : null, host); }
      if (b.kind === 'list') return h('ul', { class: 'findings' }, b.items.map((t) => { const m = /^([^:]{2,40}):\s*(.+)$/.exec(t); return h('li', {}, m ? [h('b', {}, m[1] + ': '), m[2]] : t); }));
      if (b.kind === 'pair') return h('div', { style: 'display:flex;justify-content:space-between;gap:12px;padding:5px 0;border-bottom:1px solid var(--line)' }, h('span', {}, b.label), h('b', {}, b.value));
      if (b.kind === 'status') return h('div', { style: 'display:flex;gap:10px;align-items:flex-start;padding:5px 0;border-bottom:1px solid var(--line)' }, pill(b.label), h('span', {}, b.value));
      if (b.kind === 'text') return b.lines.length > 1 ? h('ul', { class: 'findings' }, b.lines.map((t) => { const m = /^([^:–]{2,48})(?::|\s–)\s*(.+)$/.exec(t); return h('li', {}, m ? [h('b', {}, m[1] + (t.includes(':') ? ': ' : ' – ')), m[2]] : t); })) : h('div', { class: 'sub', style: 'margin:6px 0' }, b.lines[0]);
      return null; };
    const body = (bl, heading) => { const out = []; let tiles = []; const flush = () => { if (tiles.length) out.push(h('div', { class: 'grid kpis', style: 'margin:6px 0' }, tiles.map((t) => kpi(t.label, t.value, t.sub)))); tiles = []; }; bl.forEach((b) => { if (b.kind === 'tile') tiles.push(b); else { flush(); out.push(block(b, heading)); } }); flush(); return out; };
    const el = h('div', {}, P.subtitle ? h('div', { class: 'sub', style: 'margin-bottom:8px' }, P.subtitle) : null, ...body(P.top),
      h('div', { class: 'grid', style: 'grid-template-columns:repeat(auto-fit,minmax(min(100%,420px),1fr));gap:12px;align-items:start' }, P.cards.map((c) => card(null, h('div', { style: 'display:flex;justify-content:space-between;gap:10px;align-items:baseline' }, h('h3', { style: 'margin:0 0 6px' }, c.heading), c.tag ? h('span', { class: 'sub' }, c.tag) : null), ...body(c.blocks, c.heading)))));
    setTimeout(() => charts.forEach((f) => f())); return el;
  }
  LM.trainingSummary = { is, analyze, render };
})();

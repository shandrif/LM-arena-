/* Training tab: weekly PowerPoint report -> onboarding, upcoming trainees, verification, programmes, Know to Grow, projects. */
(function () {
  const LM = window.LM; const { h, num, dayLabel } = LM; const TR = LM.training; LM.depts = LM.depts || {};
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const dstr = (d) => (d && /^\d{4}-\d\d-\d\d$/.test(d) ? `${+d.slice(8, 10)} ${MON[+d.slice(5, 7) - 1]} ${d.slice(0, 4)}` : d || '');
  const kpi = (l, v, d) => h('div', { class: 'card kpi' }, h('div', { class: 'l' }, l), h('div', { class: 'v' }, v), h('div', { class: 'd' }, d));
  const card = (t, ...k) => h('div', { class: 'card', style: 'margin-bottom:12px' }, t ? h('h3', {}, t) : null, ...k);
  const chartCard = (t, id, ht) => h('div', { class: 'card' }, h('h3', {}, t), h('div', { class: 'chart', id, style: ht ? `height:${ht}px` : '' }));
  const pill = (t, cls, style) => h('span', { class: 'pill ' + (cls || ''), style }, t);
  const PAL = ['#7a4a2b', '#2c7a7b', '#c2851f', '#5b6fb5', '#a8456b', '#6b8e3d', '#8a8a8a'];
  const p1 = (v) => (v == null ? '–' : (+v).toFixed(v % 1 ? 1 : 0) + '%');
  const sum = (a, f) => a.reduce((s, x) => s + (f(x) || 0), 0);
  const statusPill = (s) => (/complete/i.test(s) ? pill(s, 'new') : /tomorrow|today|\d/.test(s) ? pill(s, '', 'background:var(--warn-bg);color:var(--warn)') : s ? pill(s) : null);

  function deckChart(host, c) {
    const horiz = c.dir === 'bar'; const stacked = /stacked/i.test(c.grouping); const pct = /percentStacked/i.test(c.grouping);
    if (/pie|doughnut/.test(c.type)) return LM.chart(host, { type: c.type === 'pie' ? 'pie' : 'doughnut', data: { labels: c.cats, datasets: [{ data: c.series[0].values, backgroundColor: c.cats.map((_, i) => PAL[i % PAL.length]) }] }, options: { plugins: { legend: { position: 'bottom' } } } });
    const type = c.type === 'line' ? 'line' : 'bar';
    return LM.chart(host, { type, data: { labels: c.cats, datasets: c.series.map((s, i) => ({ label: s.name, data: pct ? s.values.map((v) => (v == null ? null : v * 100)) : s.values, backgroundColor: PAL[i % PAL.length], borderColor: PAL[i % PAL.length], tension: 0 })) }, options: { indexAxis: horiz ? 'y' : 'x', plugins: { legend: { display: c.series.length > 1, position: 'bottom' } }, scales: { x: Object.assign({ stacked }, horiz && pct ? { ticks: { callback: (v) => v + '%' } } : {}), y: Object.assign({ stacked }, !horiz && pct ? { ticks: { callback: (v) => v + '%' } } : {}) } } });
  }

  LM.deckChart = deckChart;
  LM.depts.training = {
    id: 'training', label: 'Training',
    async mount(panel) {
      let sets = [], cur = null, sub = null;
      const reload = async () => { sets = (await LM.db.all('datasets')).filter((d) => d.dept === 'training').sort((a, b) => (a.end < b.end ? 1 : -1)); if (!sets.find((s) => s.id === cur)) cur = sets[0] ? sets[0].id : null; draw(); };

      async function upload(file) {
        let rf; try { rf = await LM.readBinary(file); } catch (e) { return LM.say(e.message); }
        if (LM.trainingReport && LM.trainingReport.isXlsx(file.name)) return uploadReport(rf);
        if (!/\.pptx$/i.test(file.name)) return LM.say('Please upload the weekly Training Department Report (.xlsx) or a weekly deck (.pptx). Old .ppt files must be saved as .pptx first.');
        const tpl = { dept: 'training', ...((await LM.db.get('templates', 'training')) || {}) }; const ov = {}; let res = await TR.analyze(rf.buf, rf.name, ov, tpl, sets, rf.hash);
        const info = () => { const d = res.ds && res.ds.data; return {
          title: `Review before processing: ${rf.name}`, issues: res.issues,
          facts: d && d.kind === 'summaryDeck' ? [['Week', `${res.ds.start} → ${res.ds.end}`], ['Slides', d.slides.length], ...d.pages[0].top.concat(d.pages[0].cards.flatMap((c) => c.blocks)).filter((b) => b.kind === 'tile').slice(0, 4).map((b) => [b.label, b.value])] : d && d.glance ? [['Week', res.ds.start ? `${res.ds.start} → ${res.ds.end}` : '–'], ['Slides', d.slides.length], [`Onboarded ${d.glance.weekWord || 'last week'}`, d.glance.rolesTotal == null ? '–' : d.glance.rolesTotal], ['Joining next', d.glance.joining ? sum(d.glance.joining.items, (x) => x.count) : '–'], ['Employees verified', d.glance.verification && d.glance.verification.verified != null ? d.glance.verification.verified : '–']] : d ? [['Week', res.ds.start ? `${res.ds.start} → ${res.ds.end}` : '–'], ['Slides', d.slides.length], ['Trainees onboarded', d.onboarding ? (d.onboarding.total != null ? d.onboarding.total : sum(d.onboarding.rows, (r) => r.count)) : '–'], ['Upcoming trainees', d.upcoming ? (d.upcoming.total != null ? d.upcoming.total : sum(d.upcoming.groups, (g) => g.count)) : '–']] : [['Report', 'Not readable']],
          approveLabel: res.ds && sets.length ? 'Approve & replace existing week' : 'Approve & process',
          onFix: async (fix, val) => { if (fix.type === 'asOf') ov.asOf = { date: val }; res = await TR.analyze(rf.buf, rf.name, ov, tpl, sets, rf.hash); dlg.update(info()); },
          onApprove: async () => { if (!res.ds || res.issues.some((i) => i.level === 'error')) throw new Error('Fix the errors first.'); const d = res.ds; const old = sets.find((s) => s.end === d.end) || sets[0]; // one training report per week: a new upload replaces the one already in this week
            if (old) { await LM.db.put('history', { ...old, id: LM.uid(), replacedAt: new Date().toISOString() }); await LM.db.del('datasets', old.id); }
            const rec = { id: LM.uid(), dept: 'training', type: 'training', start: d.start, end: d.end, fileName: rf.name, hash: rf.hash, uploadedAt: new Date().toISOString(), data: d.data };
            await LM.db.put('datasets', rec); await LM.db.put('templates', { ...tpl, dept: 'training', sections: d.data.glance || !d.data.found ? (tpl.sections || []) : [...new Set([...(tpl.sections || []), ...d.data.found])] }); cur = rec.id; LM.toast(`Training week ${d.start} → ${d.end} processed`); await reload(); } }; };
        const dlg = LM.review(info());
      }

      /* the "Training Department Report" workbook (.xlsx) */
      function uploadReport(rf) {
        const ov = {}; let res = LM.trainingReport.analyze(rf.buf, rf.name, ov, sets, rf.hash);
        const info = () => { const d = res.ds && res.ds.data; const o = d && d.pages[0]; const k = (re) => { const x = o && o.kpis.find((y) => re.test(y.label)); return x ? fmtV(x.label, x.value) : '–'; };
          return { title: `Review before processing: ${rf.name}`, issues: res.issues,
            facts: d ? [['Week', `${res.ds.start} → ${res.ds.end}`], ['Sheets', `${d.pages.length} pages + ${d.data.length} data sheets`], ['Entries', k(/^entries/i)], ['Staff evaluated', k(/^staff evaluated/i)], ['Verification average', k(/^verification average/i)], ['Stores visited', k(/^stores visited/i)]] : [['Report', 'Not recognised']],
            approveLabel: res.ds && sets.length ? 'Approve & replace existing week' : 'Approve & process',
            onFix: async (fix, val) => { if (fix.type === 'asOf') ov.asOf = { date: val }; res = LM.trainingReport.analyze(rf.buf, rf.name, ov, sets, rf.hash); dlg.update(info()); },
            onApprove: async () => { if (!res.ds || res.issues.some((i) => i.level === 'error')) throw new Error('Fix the errors first.'); const d = res.ds; const old = sets.find((x) => x.end === d.end) || sets[0];
              if (old) { await LM.db.put('history', { ...old, id: LM.uid(), replacedAt: new Date().toISOString() }); await LM.db.del('datasets', old.id); }
              const rec = { id: LM.uid(), dept: 'training', type: 'training', start: d.start, end: d.end, fileName: rf.name, hash: rf.hash, uploadedAt: new Date().toISOString(), data: d.data };
              await LM.db.put('datasets', rec); cur = rec.id; sub = null; LM.toast(`Training report ${d.start} → ${d.end} processed`); await reload(); } }; };
        const dlg = LM.review(info());
      }
      const PCT = /average|score|coverage|performed|^avg|readiness|quality|overall|theory|practical|verif|repeat|rate|^training$|share$/i;
      const fmtV = (hd, v) => (typeof v === 'number' && PCT.test(hd) && v <= 1.0001 && v >= 0 ? (v * 100).toFixed(v === 1 || v === 0 ? 0 : 1) + '%' : typeof v === 'number' ? (Number.isInteger(v) ? v.toLocaleString('en-US') : String(+v.toFixed(2))) : v === '' || v == null ? '–' : String(v));
      const bar = (frac, color) => h('div', { style: 'height:8px;border-radius:4px;background:var(--line);min-width:80px' }, h('div', { style: `height:8px;border-radius:4px;width:${Math.max(0, Math.min(1, frac)) * 100}%;background:${color || 'var(--accent)'}` }));
      function secTable(sec) {
        if (!sec.rows.length) return h('div', { class: 'sub' }, sec.empty || 'Nothing in this period.');
        const H = sec.headers; const pc = H.findIndex((hd, k) => k > 0 && PCT.test(hd) && sec.rows.some((r) => typeof r[k] === 'number' && r[k] <= 1.0001)); const nc = H.findIndex((hd, k) => k > 0 && sec.rows.every((r) => r[k] == null || r[k] === '' || typeof r[k] === 'number') && sec.rows.some((r) => typeof r[k] === 'number'));
        const bc = pc >= 0 ? pc : nc; const mx = bc >= 0 ? Math.max(...sec.rows.map((r) => +r[bc] || 0), 1e-9) : 1;
        const cols = H.map((hd, k) => ({ k: 'c' + k, label: hd || ' ', l: k === 0 || sec.rows.every((r) => typeof r[k] !== 'number'), cls: 'wrap', fmt: (v) => fmtV(hd, v) }));
        if (bc >= 0) cols.push({ k: 'bar', label: ' ', l: 1, fmt: (v, r) => bar(pc >= 0 ? +r['c' + bc] || 0 : (+r['c' + bc] || 0) / mx, pc >= 0 && r['c' + bc] < 0.95 ? 'var(--warn)' : null) });
        return LM.table(cols, sec.rows.map((r) => Object.fromEntries(H.map((_, k) => ['c' + k, r[k] == null ? '' : r[k]]))), { sort: null });
      }
      function reportPage(ds, P) {
        const el = h('div', {}, h('div', { class: 'grid kpis' }, P.kpis.map((k) => kpi(k.label, fmtV(k.label, k.value), ''))));
        const sc = (re) => P.sections.find((x) => re.test(x.title)); const charts = [];
        if (/^overview$/i.test(P.sheet)) { const tc = sc(/contributions/i), cv = sc(/store coverage/i);
          if (tc) { const b = h('div', { class: 'chart', style: `height:${Math.max(260, tc.rows.length * 30 + 70)}px` }); el.append(card('Trainers’ contributions', b)); const ks = ['SBS', 'Onb.', 'Coaching', 'Store rep.', 'Other'].map((x) => tc.headers.indexOf(x)).filter((k) => k >= 0); charts.push(() => LM.chart(b, { type: 'bar', data: { labels: tc.rows.map((r) => r[0]), datasets: ks.map((k, i) => ({ label: tc.headers[k], data: tc.rows.map((r) => r[k] || null), backgroundColor: PAL[i % PAL.length] })) }, options: { indexAxis: 'y', plugins: { legend: { position: 'bottom' } }, scales: { x: { stacked: true, ticks: { precision: 0 } }, y: { stacked: true } } } })); }
          if (cv) { const b = h('div', { class: 'chart', style: 'height:240px' }); el.append(card(`Store coverage by region · ${cv.note}`, b)); charts.push(() => LM.chart(b, { type: 'bar', data: { labels: cv.rows.map((r) => r[0]), datasets: [{ label: 'Visited', data: cv.rows.map((r) => r[2]), backgroundColor: PAL[1] }, { label: 'Not visited', data: cv.rows.map((r) => r[3]), backgroundColor: '#c9c3bb' }] }, options: { plugins: { legend: { position: 'bottom' } }, scales: { x: { stacked: true }, y: { stacked: true, ticks: { precision: 0 } } } } })); } }
        P.sections.forEach((x) => el.append(card(`${x.title}${x.note ? ' · ' + x.note : ''}`, secTable(x))));
        const notes = P.notes.filter((t) => !/^(every record|an analytics page)/i.test(t)); if (notes.length) el.append(card('Notes', h('ul', { class: 'findings' }, notes.map((t) => h('li', {}, t)))));
        setTimeout(() => charts.forEach((f) => f())); return el;
      }
      let recSheet = null, recQ = '';
      function reportRecords(ds) {
        const D = ds.data.data; const cur0 = D.find((x) => x.sheet === recSheet) || D.find((x) => x.rows.length) || D[0]; recSheet = cur0.sheet;
        const sel = h('select', { class: 'sel', onchange: (e) => { recSheet = e.target.value; draw(); } }, D.map((x) => h('option', { value: x.sheet, selected: x.sheet === cur0.sheet }, `${x.name} (${x.rows.length})`)));
        const cols = cur0.headers.map((hd, k) => ({ k: 'c' + k, label: hd, l: !cur0.rows.every((r) => typeof r[k] === 'number'), cls: /notes|details|improvement|coaching needed|title/i.test(hd) ? 'wrap' : '', fmt: (v) => fmtV(hd, v) }));
        const all = cur0.rows.map((r) => Object.fromEntries(r.map((v, k) => ['c' + k, v]))); const tbl = LM.table(cols, all, { sort: null }); const cnt = h('span', { class: 'sub' }, `${all.length} rows`);
        const q = h('input', { type: 'search', class: 'sel', placeholder: 'Search…', value: recQ, oninput: (e) => { recQ = e.target.value; const t = recQ.toLowerCase(); const f = all.filter((r) => !t || Object.values(r).join(' ').toLowerCase().includes(t)); tbl.redraw(f); cnt.textContent = `${f.length} of ${all.length} rows`; } });
        if (recQ) setTimeout(() => q.oninput({ target: q }));
        return h('div', {}, card(cur0.title, h('div', { class: 'tools' }, sel, q, cnt), cur0.rows.length ? tbl : h('div', { class: 'sub' }, 'No records in this report.')));
      }

      const body = h('div');
      function draw() {
        LM.killCharts();
        const sel = sets.length > 1 ? h('select', { class: 'sel', onchange: (e) => { cur = e.target.value; draw(); } }, sets.map((s) => h('option', { value: s.id, selected: s.id === cur }, `${s.start} → ${s.end}`))) : null;
        panel.replaceChildren(h('div', { class: 'head' }, h('h2', {}, 'Training'), sel, h('div', { class: 'spacer' }), LM.filePicker(upload, 'Upload training report (.xlsx or .pptx)', false, '.xlsx,.pptx')), body);
        LM.dropZone(panel, upload);
        const ds = sets.find((s) => s.id === cur);
        if (!ds) return body.replaceChildren(h('div', { class: 'empty' }, h('h3', {}, 'No training report uploaded yet'), h('p', { class: 'sub' }, 'Drop the weekly training report (.pptx). Onboarding, upcoming trainees, verification, programmes and Know to Grow are read from its slides and tables.')));
        if (ds.data.kind === 'summaryDeck') { const P = ds.data.pages; const nm = (p) => p.title.replace(/^LMS\s*[–-]\s*/i, 'LMS · ').replace(/^LMS Completion\s*[–-]\s*/i, 'LMS · '); const tabs = [...P.map(nm), 'All slides', 'Uploads']; if (!tabs.includes(sub)) sub = tabs[0];
          return body.replaceChildren(h('div', { class: 'sub', style: 'margin-bottom:8px' }, `${ds.data.title}${ds.data.subtitle ? ' · ' + ds.data.subtitle : ''} · ${dstr(ds.start)} → ${dstr(ds.end)} · ${ds.fileName} · uploaded ${ds.uploadedAt.slice(0, 16).replace('T', ' ')}`), h('div', { class: 'subtabs' }, tabs.map((x) => h('button', { class: x === sub ? 'on' : '', onclick: () => { sub = x; draw(); } }, x))),
            sub === 'All slides' ? allSlides(ds) : sub === 'Uploads' ? uploads(ds) : LM.trainingSummary.render(ds, P[tabs.indexOf(sub)], { h, kpi, card })); }
        if (ds.data.kind === 'deptReport') { const P = ds.data.pages; const tabs = [...P.map((x) => x.sheet), 'Records', 'Uploads']; if (!tabs.includes(sub)) sub = tabs[0];
          return body.replaceChildren(h('div', { class: 'sub', style: 'margin-bottom:8px' }, `${dstr(ds.start)} → ${dstr(ds.end)} · ${ds.data.scope ? ds.data.scope + ' · ' : ''}${ds.fileName}${ds.data.generated ? ' · generated ' + ds.data.generated : ''} · uploaded ${ds.uploadedAt.slice(0, 16).replace('T', ' ')}`), h('div', { class: 'subtabs' }, tabs.map((t) => h('button', { class: t === sub ? 'on' : '', onclick: () => { sub = t; draw(); } }, t))),
            sub === 'Records' ? reportRecords(ds) : sub === 'Uploads' ? uploads(ds) : reportPage(ds, P.find((x) => x.sheet === sub))); }
        const GL = !!ds.data.glance; const K3 = GL && ds.data.glance.hotCookies ? 'Know to Grow, Hot Cookies & activities' : GL && !ds.data.glance.k2g && ds.data.glance.trainers ? 'Store visits & activities' : 'Know to Grow & activities'; const tabs = GL ? ['Onboarding & pipeline', 'Verification & development', K3, 'All slides', 'Uploads'] : ['Onboarding', 'Verification & visits', 'Programs', 'Know to Grow', 'Activities & projects', 'All slides', 'Uploads'];
        if (!tabs.includes(sub)) sub = tabs[0];
        body.replaceChildren(h('div', { class: 'sub', style: 'margin-bottom:8px' }, `Week ${ds.data.weekNo ? 'W' + ds.data.weekNo + ' · ' : ''}${ds.start} → ${ds.end} · ${ds.fileName} · uploaded ${ds.uploadedAt.slice(0, 16).replace('T', ' ')}`), h('div', { class: 'subtabs' }, tabs.map((t) => h('button', { class: t === sub ? 'on' : '', onclick: () => { sub = t; draw(); } }, t))),
          (GL ? { Overview: gOverview, 'Onboarding & pipeline': gOnboarding, 'Verification & development': gVerification, 'Know to Grow & activities': gK2g, 'Know to Grow, Hot Cookies & activities': gK2g, 'Store visits & activities': gVisits, 'All slides': allSlides, Uploads: uploads } : { Overview: overview, Onboarding: onboarding, 'Verification & visits': verification, Programs: programs, 'Know to Grow': know, 'Activities & projects': activities, 'All slides': allSlides, Uploads: uploads })[sub](ds));
      }
      const miss = (w) => h('div', { class: 'banner' }, `${w} is not in this deck.`);
      const onbTotal = (d) => (d.onboarding ? (d.onboarding.total != null ? d.onboarding.total : sum(d.onboarding.rows, (r) => r.count)) : null);
      const upTotal = (d) => (d.upcoming ? (d.upcoming.total != null ? d.upcoming.total : sum(d.upcoming.groups, (g) => g.count)) : null);


      /* ---------- "Weekly Training Updates" template ---------- */
      const MONF = { JAN: 'Jan', FEB: 'Feb', MAR: 'Mar', APR: 'Apr', MAY: 'May', JUN: 'Jun', JUL: 'Jul', AUG: 'Aug', SEP: 'Sep', OCT: 'Oct', NOV: 'Nov', DEC: 'Dec' };
      const gbar = (el, labels, vals, color, horiz) => LM.chart(el, { type: 'bar', data: { labels, datasets: [{ data: vals, backgroundColor: color || LM.css('--accent') }] }, options: { indexAxis: horiz ? 'y' : 'x', plugins: { legend: { display: false } }, scales: { [horiz ? 'x' : 'y']: { ticks: { precision: 0 } } } } });
      const parts = (b) => (b ? b.parts.map((p) => h('div', { class: 'sub' }, h('b', {}, p.value), ' ', p.label)) : []);
      const progCard = (t, b, note) => (b ? h('div', { class: 'card' }, h('h3', {}, t), b.headline === '' && !b.parts.length ? null : h('div', { style: 'display:flex;gap:18px;align-items:flex-end;flex-wrap:wrap' }, h('div', {}, h('div', { class: 'v', style: 'font-size:30px;font-weight:700' }, b.headline || '–'), h('div', { class: 'sub' }, b.headlineLabel)), h('div', { style: 'display:grid;gap:2px' }, ...parts(b))), b.extra && b.extra.length ? (b.headline === '' ? h('ul', { class: 'findings' }, b.extra.map((x) => h('li', {}, x))) : h('div', { class: 'sub', style: 'margin-top:6px' }, b.extra.join(' · '))) : null, b.boxes && b.boxes.length ? h('div', { class: 'grid', style: 'grid-template-columns:repeat(auto-fit,minmax(200px,1fr));margin-top:8px' }, b.boxes.map((L) => h('div', { class: 'issue info', style: 'margin:0;display:block' }, h('b', {}, L[0]), ...L.slice(1).map((x) => h('div', {}, x))))) : null, note ? h('div', { class: 'sub', style: 'margin-top:6px' }, note) : null) : null);
      const progCards = (G) => (G.programs && G.programs.length ? G.programs.map((p) => progCard(p.title, p)) : [progCard('Cashier to Barista', G.cashierToBarista), progCard('Successors program', G.successors), progCard('Area Manager development', G.areaManagers)]); // newer decks name their own programme boxes
      const progLine = (p) => `${p.title}: ${p.headline} ${p.headlineLabel}${p.parts && p.parts.length ? ` (${p.parts.map((x) => `${x.value} ${x.label}`).join(', ')})` : ''}${p.extra && p.extra.length ? ` · ${p.extra.join(' · ')}` : ''}.`;
      function gOverview(ds) {
        const G = ds.data.glance; const el = h('div', {}, h('div', { class: 'grid kpis' }, G.kpis.map((k) => kpi(k.label, k.value, k.sub)), G.k2g && G.k2g.stores != null ? kpi('Know to Grow participation', `${G.k2g.pct}%`, `${G.k2g.stores} of ${G.k2g.total} stores`) : null),
          card('This week in short', h('ul', { class: 'findings' }, [
            G.rolesTotal != null ? `${G.rolesTotal} trainees were onboarded last week${G.joining ? `; ${sum(G.joining.items, (x) => x.count)} more join on ${G.joining.day} ${MONF[G.joining.month] || G.joining.month} (${G.joining.text.replace(/ · /g, ', ')})` : ''}.` : null,
            G.pipeline.length ? `Pipeline: ${G.pipeline.map((p) => `${p.value} ${p.label.toLowerCase()}`).join(', ')}.` : null,
            G.verification && G.verification.verified != null ? `${G.verification.verified} employees verified at ${G.verification.pct}% overall${G.kpis[1] && G.kpis[1].sub ? ` (${G.kpis[1].sub.toLowerCase()})` : ''}.` : null,
            G.kpis[2] ? `${G.kpis[2].value} visits: ${G.kpis[2].sub}.` : null,
            G.cashierToBarista && G.cashierToBarista.parts.length >= 3 ? `Cashier to Barista: ${G.cashierToBarista.parts[1].value} of ${G.cashierToBarista.parts[0].value} certified${G.cashierToBarista.extra[0] ? `, ${G.cashierToBarista.extra[0].toLowerCase()}` : ''}.` : null,
            G.successors && G.successors.parts.length >= 3 ? `Successors program: ${G.successors.parts[1].value} of ${G.successors.parts[0].value} awaiting promotion, ${G.successors.parts[2].value} failed (${G.successors.headline} success).` : null,
            G.areaManagers ? `Area Manager development: ${G.areaManagers.headline} candidates progressing, ${G.areaManagers.parts.slice(1).map((p) => `${p.value} ${p.label}`).join(', ')}.` : null,
            ...(G.programs || []).map(progLine),
            ...(G.notes || []),
            G.k2g && G.k2g.zero != null ? `Know to Grow: ${G.k2g.stores} of ${G.k2g.total} stores participated (${G.k2g.pct}%); ${G.k2g.high} managers at ${G.k2g.highAt}% or more and ${G.k2g.zero} at 0%.` : null,
          ].filter(Boolean).map((t) => h('li', {}, t)))),
          h('div', { class: 'grid half', style: 'margin-bottom:12px' }, chartCard('Trainees onboarded last week, by role', 'c1', 280), chartCard('Where the trainees are now', 'c2', 280)),
          h('div', { class: 'grid', style: 'grid-template-columns:repeat(auto-fit,minmax(260px,1fr))' }, ...progCards(G)));
        setTimeout(() => { gbar(el.querySelector('#c1'), G.roles.map((r) => r.position), G.roles.map((r) => r.count), null, true); gbar(el.querySelector('#c2'), G.pipeline.map((p) => p.label), G.pipeline.map((p) => p.value), '#2c7a7b', true); }); return el;
      }
      /* the deck's own headline lines and next step per area (Executive Summary decks) */
      function weekSummary(G) {
        const heads = (G.notes || []).filter((t) => /^(strong|good|weak|watch|risk)\b/i.test(t)); const ns = G.nextSteps || [];
        if (!heads.length && !ns.length) return null;
        return card('This week in short', heads.length ? h('ul', { class: 'findings' }, heads.map((t) => h('li', {}, t))) : null,
          ns.length ? h('div', { style: 'margin-top:8px' }, h('b', {}, 'Next steps'), LM.table([{ k: 'area', label: 'Area', l: 1 }, { k: 'text', label: 'Next step', l: 1, cls: 'wrap' }], ns, { sort: null })) : null);
      }
      function externalCard(X) {
        const P = X.positions && X.positions.length ? X.positions : [...new Set(X.locations.flatMap((l) => Object.keys(l.positions)))];
        const el = card(`External training · ${X.total}`, h('div', { class: 'grid kpis' }, X.locations.map((l) => kpi(l.name, l.count, l.status))),
          P.length ? h('div', { class: 'chart', style: 'height:240px;margin-bottom:10px' }) : null,
          LM.table([{ k: 'name', label: 'Location', l: 1 }, { k: 'count', label: 'Trainees', fmt: num }, { k: 'status', label: 'Status', l: 1 }, { k: 'pos', label: 'By position', l: 1, cls: 'wrap' }, { k: 'detail', label: 'Detail (as written)', l: 1, cls: 'wrap' }], X.locations.map((l) => ({ ...l, pos: Object.entries(l.positions).map(([k, v]) => `${v} ${k}`).join(' · ') })), { sort: null }));
        if (P.length) setTimeout(() => { const host = el.querySelector('.chart'); if (host) LM.chart(host, { type: 'bar', data: { labels: X.locations.map((l) => `${l.name} (${l.count})`), datasets: P.map((pp, i) => ({ label: pp, data: X.locations.map((l) => l.positions[pp] || null), backgroundColor: PAL[i % PAL.length] })) }, options: { indexAxis: 'y', plugins: { legend: { position: 'bottom' } }, scales: { x: { stacked: true, ticks: { precision: 0 } }, y: { stacked: true } } } }); });
        return el;
      }
      function gOnboarding(ds) {
        const G = ds.data.glance; const tot = G.kpis && G.kpis[0] && /onboard/i.test(G.kpis[0].label) ? G.kpis[0] : null;
        const detail = G.onbDetail && G.onbDetail.length && sum(G.onbDetail, (d) => d.count) === G.rolesTotal;
        const el = h('div', {}, weekSummary(G), h('div', { class: 'grid kpis' }, tot && tot.sub && /external/i.test(tot.sub) ? kpi('Onboarding in total', tot.value, tot.sub) : null, kpi(`Onboarded ${G.weekWord || 'last week'}`, G.rolesTotal, (G.roles.map((r) => `${r.count} ${r.position}`).join(' · ') || `${G.roles.length} roles`) + (G.rolesNote ? ` (${G.rolesNote})` : '')), G.pipeline.map((p) => kpi(p.label, p.value, G.rolesTotal ? `${Math.round((p.value / G.rolesTotal) * 100)}% of onboarded` : '')), G.joining ? kpi('Joining next', `${G.joining.day} ${MONF[G.joining.month] || G.joining.month}`, G.joining.text) : null, G.external ? kpi('External training', G.external.total, G.external.locations.map((l) => `${l.name} ${l.count}`).join(' · ')) : null),
          h('div', { class: 'grid half', style: 'margin-bottom:12px' }, chartCard('Trainees by role', 'c1', 260), chartCard('Where they are now', 'c2', 260)),
          detail ? card(`${G.weekWord === 'this week' ? 'This' : 'Last'} week’s trainees: where they are now`, LM.table([{ k: 'position', label: 'Role', l: 1 }, { k: 'count', label: 'Trainees', fmt: num }, { k: 'where', label: 'Location', l: 1 }, { k: 'status', label: 'Status (as written in the deck)', l: 1, cls: 'wrap' }], G.onbDetail, { sort: null }))
            : card('By role: where they are', LM.table([{ k: 'position', label: 'Role', l: 1 }, { k: 'count', label: 'Trainees', fmt: num }, { k: 'note', label: 'Status', l: 1, cls: 'wrap' }], G.roles, { sort: 'count' })),
          G.upcoming && G.upcoming.total != null ? card(`Upcoming · ${G.upcoming.total}`, G.joining ? h('ul', { class: 'findings' }, G.joining.text.split(' · ').map((t) => h('li', {}, t))) : h('div', { class: 'sub' }, G.upcoming.text)) : null,
          G.external ? externalCard(G.external) : null);
        setTimeout(() => { gbar(el.querySelector('#c1'), G.roles.map((r) => r.position), G.roles.map((r) => r.count), null, true); gbar(el.querySelector('#c2'), G.pipeline.map((p) => p.label), G.pipeline.map((p) => p.value), '#2c7a7b', true); }); return el;
      }
      function numoCard(N) {
        const low = (v) => /%/.test(v) && parseFloat(v) < 95; const cols = [{ k: 'name', label: N.headers[0], l: 1 }, ...N.headers.slice(1).map((hd, i) => ({ k: 's' + i, label: hd, fmt: (v) => (low(v) ? h('span', { style: 'color:var(--warn);font-weight:600' }, v) : v) }))];
        const rows = N.rows.map((r) => ({ name: r.name, ...Object.fromEntries((r.pending ? [r.pending] : [...r.scores, r.overall]).map((v, i) => ['s' + i, v])) }));
        if (N.avg) rows.push({ name: 'Team average', ...Object.fromEntries(N.avg.map((v, i) => ['s' + i, v])) });
        return card('NUMO certification — scores by employee', LM.table(cols, rows, { sort: null }), h('div', { class: 'sub', style: 'margin-top:6px' }, N.note || 'Amber = below 95%. Sorted by overall score; overall = average of the 6 areas.'));
      }
      function gVerification(ds) {
        const G = ds.data.glance; const v = G.verification || {}; const el = h('div', {}, h('div', { class: 'grid kpis' }, G.trained && G.trained.total != null && G.trained.parts && G.trained.parts.length ? kpi('Employees trained', G.trained.total, G.trained.parts.map((x) => `${x.value} ${x.label}`).join(' · ')) : null, kpi('Employees verified', v.verified == null ? '–' : v.verified, v.pct != null ? `${v.pct}% overall` : ''), G.kpis[1] ? kpi('Change', G.kpis[1].sub, '') : null, G.kpis[2] ? kpi('Total visits', G.kpis[2].value, G.kpis[2].sub) : null, G.kpis[3] ? kpi(G.kpis[3].label || 'Training verification', G.kpis[3].value, G.kpis[3].sub) : null, v.share ? kpi(`${v.share.position} share`, `${v.share.pct}%`, `of verified staff · ${v.share.avg}% average`) : null),
          h('div', { class: 'grid half', style: 'margin-bottom:12px' }, chartCard('Average verification by position (%)', 'c1', 260), h('div', { class: 'grid', style: 'grid-template-columns:1fr' }, ...progCards(G), G.equipment ? card('Equipment', h('div', {}, G.equipment)) : null)), G.numo ? numoCard(G.numo) : null,
          G.byPosition && G.byPosition.length ? h('div', { class: 'grid half', style: 'margin-bottom:12px' }, chartCard('Employees trained vs verified, by position', 'c3', 280), card('Trained and verified by position', LM.table([{ k: 'position', label: 'Position', l: 1 }, { k: 'trained', label: 'Trained', fmt: num }, { k: 'verified', label: 'Verified', fmt: num }], [...G.byPosition, { position: 'Total', trained: sum(G.byPosition, (x) => x.trained), verified: sum(G.byPosition, (x) => x.verified) }], { sort: null }))) : null,
          G.verifyTopics && G.verifyTopics.length ? card('Average verification by topic (executive summary)', h('div', { class: 'grid kpis' }, G.verifyTopics.map((t) => kpi(t.topic, t.avg + '%', '')))) : null,
          G.visitsDetail ? card('Visits & activities', h('div', { class: 'grid kpis' }, G.visitsDetail.stores != null ? kpi('Stores visited', G.visitsDetail.stores, '') : null, G.visitsDetail.score != null ? kpi('Average visit score', G.visitsDetail.score + '%', G.visitsDetail.readiness != null ? `readiness ${G.visitsDetail.readiness}%` : '') : null, G.visitsDetail.followUps != null ? kpi('Follow-up visits needed', G.visitsDetail.followUps, '') : null, kpi(G.visitsDetail.stores != null ? 'Visit reports' : 'Total visits', G.visitsDetail.total, G.visitsDetail.change != null ? `${G.visitsDetail.change > 0 ? '+' : G.visitsDetail.change < 0 ? '−' : ''}${Math.abs(G.visitsDetail.change)} vs last week` : ''), G.visitsDetail.store != null ? kpi('Store verification visits', G.visitsDetail.store, G.visitsDetail.storeChange != null ? `${G.visitsDetail.storeChange > 0 ? '+' : G.visitsDetail.storeChange < 0 ? '−' : ''}${Math.abs(G.visitsDetail.storeChange)} vs last week` : '') : null, G.visitsDetail.other != null ? kpi('Other visits', G.visitsDetail.other, G.visitsDetail.otherLabel) : null),
            G.wow && G.wow.rows.length ? LM.table([{ k: 'label', label: `Week on week${G.wow.from ? ` (${G.wow.from} → ${G.wow.to})` : ''}`, l: 1 }, { k: 'prev', label: G.wow.from || 'Before' }, { k: 'curr', label: G.wow.to || 'Now' }, { k: 'change', label: 'Change' }], G.wow.rows, { sort: null }) : null,
            G.visitsDetail.activities.length ? h('div', { class: 'sub', style: 'margin-top:6px' }, 'Activities: ' + G.visitsDetail.activities.join(' · ')) : null, G.visitsDetail.most ? h('div', { class: 'sub', style: 'margin-top:6px' }, 'Most visits: ' + G.visitsDetail.most) : null) : null);
        setTimeout(() => { if (G.byPosition && G.byPosition.length) LM.chart(el.querySelector('#c3'), { type: 'bar', data: { labels: G.byPosition.map((x) => x.position), datasets: [{ label: 'Trained', data: G.byPosition.map((x) => x.trained || null), backgroundColor: PAL[1] }, { label: 'Verified', data: G.byPosition.map((x) => x.verified || null), backgroundColor: PAL[0] }] }, options: { plugins: { legend: { position: 'bottom' } }, scales: { y: { ticks: { precision: 0 } } } } }); if (v.byPosition && v.byPosition.length) LM.chart(el.querySelector('#c1'), { type: 'bar', data: { labels: v.byPosition.map((x) => x.position), datasets: [{ data: v.byPosition.map((x) => x.avg), backgroundColor: LM.css('--accent') }] }, options: { plugins: { legend: { display: false } }, scales: { y: { min: 0, max: 100, ticks: { callback: (x) => x + '%' } } } } }); }); return el;
      }
      function hotCookiesCard(HC) {
        const T = HC.total || {}; const am = HC.groups.find((g) => /manager|rom/i.test(g.group));
        return card(`Hot Cookies · new product LMS course${HC.due ? ` (due ${HC.due})` : ''}`,
          h('div', { class: 'grid kpis' }, kpi('Completed', p1(T.pct), `${T.done} of ${T.enrolled} enrolled`), kpi('Not done yet', T.notDone, HC.groups.map((g) => `${g.notDone} ${g.group.replace(/^(\w)/, (c) => c.toLowerCase())}`).join(' · ')), HC.due ? kpi('Due', HC.due, HC.asOf ? `progress at ${HC.asOf}` : '') : null),
          HC.mismatch && HC.mismatch.length ? h('div', { class: 'banner', style: 'background:var(--warn-bg);color:var(--warn)' }, `The deck gives two sets of Hot Cookies figures: the executive summary says ${HC.mismatch.map((x) => `${x.summary} ${x.what}`).join(', ')}, the Hot Cookies table${HC.asOf ? ` (progress at ${HC.asOf})` : ''} says ${HC.mismatch.map((x) => `${x.table} ${x.what}`).join(', ')}. The figures here are the table’s.`) : null,
          LM.table([{ k: 'group', label: 'Group', l: 1 }, { k: 'enrolled', label: 'Enrolled', fmt: num }, { k: 'done', label: 'Done', fmt: num }, { k: 'notDone', label: 'Not done', fmt: num }, { k: 'pct', label: 'Rate', fmt: (x) => p1(x) }], [...HC.groups, { group: 'Total', ...T }], { sort: null }),
          HC.notDoneNames.length || HC.doneNames.length ? h('div', { class: 'grid half', style: 'margin-top:10px' }, HC.notDoneNames.length ? h('div', {}, h('b', {}, `Area managers / ROMs not done (${HC.notDoneNames.length}${am ? ` of ${am.enrolled}` : ''})`), h('ul', { class: 'findings' }, HC.notDoneNames.map((n) => h('li', {}, n)))) : h('div'), HC.doneNames.length ? h('div', {}, h('b', {}, `Completed (${HC.doneNames.length})`), h('ul', { class: 'findings' }, HC.doneNames.map((n) => h('li', {}, n)))) : h('div')) : null);
      }
      function gVisits(ds) {
        const G = ds.data.glance; const T = G.trainers; const V = G.visitsDetail || {};
        const el = h('div', {}, h('div', { class: 'grid kpis' }, kpi('Visit reports', V.total, V.change != null ? `${V.change > 0 ? '+' : ''}${V.change} vs last week` : ''), V.stores != null ? kpi('Stores covered', V.stores, '') : null, V.score != null ? kpi('Average visit score', V.score + '%', '') : null, V.readiness != null ? kpi('Readiness', V.readiness + '%', '') : null, V.followUps != null ? kpi('Follow-up visits needed', V.followUps, '') : null, T && T.total ? kpi('Trainers reporting findings', (/(\d+\s+of\s+\d+)/.exec(T.total.observation || '') || [, T.total.observation || ''])[1], T.total.label) : null),
          T ? h('div', { class: 'grid half', style: 'margin-bottom:12px' }, h('div', { class: 'card' }, h('h3', {}, 'Visits and verifications by trainer'), h('div', { class: 'chart', id: 'c1', style: `height:${Math.max(240, T.rows.length * 34 + 60)}px` })),
            card('Visits, verifications and key findings by trainer', LM.table([{ k: 'name', label: 'Trainer', l: 1 }, { k: 'visits', label: 'Visits', fmt: num }, { k: 'verified', label: 'Verified', fmt: num }, { k: 'observation', label: 'Major observation', l: 1, cls: 'wrap', fmt: (v) => (/^none reported$/i.test(v) ? h('span', { class: 'sub' }, v) : v) }], [...T.rows, ...(T.total ? [{ name: T.total.label, visits: T.total.visits, verified: T.total.verified, observation: T.total.observation }] : [])], { sort: null }), T.notes.length ? h('div', { class: 'sub', style: 'margin-top:6px' }, T.notes.join(' · ')) : null)) : null,
          T && T.rows.some((r) => r.stores.length) ? card('Stores visited by each trainer', LM.table([{ k: 'name', label: 'Trainer', l: 1 }, { k: 'n', label: 'Stores', fmt: num }, { k: 'list', label: 'Stores visited', l: 1, cls: 'wrap' }], T.rows.filter((r) => r.stores.length).map((r) => ({ name: r.name, n: r.stores.length, list: r.stores.join(' · ') })), { sort: null })) : null,
          G.activities && G.activities.length ? card('Weekly activities', LM.table([{ k: 'n', label: '#' }, { k: 'title', label: 'Activity', l: 1 }, { k: 'desc', label: 'What happened', l: 1, cls: 'wrap' }], G.activities, { sort: 'n', dir: 1 })) : null);
        if (T) setTimeout(() => LM.chart(el.querySelector('#c1'), { type: 'bar', data: { labels: T.rows.map((r) => r.name), datasets: [{ label: 'Visits', data: T.rows.map((r) => r.visits), backgroundColor: PAL[0] }, { label: 'Verified', data: T.rows.map((r) => r.verified), backgroundColor: PAL[1] }] }, options: { indexAxis: 'y', plugins: { legend: { position: 'bottom' } }, scales: { x: { ticks: { precision: 0 } } } } }));
        return el;
      }
      function gK2g(ds) {
        const G = ds.data.glance; const k = G.k2g; if (!k) return G.activities && G.activities.length ? h('div', {}, miss('Know to Grow'), card('Weekly activities', LM.table([{ k: 'n', label: '#' }, { k: 'title', label: 'Activity', l: 1 }, { k: 'desc', label: 'What happened', l: 1, cls: 'wrap' }], G.activities, { sort: 'n', dir: 1 }))) : miss('Know to Grow');
        const M = [...k.managers].sort((a, b) => b.pct - a.pct); const hasPend = M.some((m) => m.pending != null);
        const el = h('div', {}, h('div', { class: 'grid kpis' }, kpi('Stores participated', `${k.stores} of ${k.total}`, `${k.pct}%${k.date ? ' · ' + k.date.month + ' ' + k.date.day : k.period ? ' · ' + k.period : ''}`), k.avgScore != null ? kpi('Average exam score', p1(k.avgScore), 'stores that took part') : null, k.pending != null ? kpi('Stores pending', k.pending, 'to follow up') : null, k.high != null ? kpi(`${hasPend ? 'Areas' : 'Managers'} at ${k.highAt}%${k.highAt < 100 ? '+' : ''}`, k.high, `of ${M.length} ${hasPend ? 'areas' : 'managers'}`) : null, k.zero != null ? kpi('Managers at 0%', k.zero, 'no store participated') : null),
          h('div', { class: 'grid half', style: 'margin-bottom:12px' }, h('div', { class: 'card' }, h('h3', {}, hasPend ? 'Know to Grow: store participation by area manager' : 'Participation by manager'), h('div', { class: 'chart', id: 'c1', style: `height:${Math.max(240, M.length * 26 + 50)}px` })), card(hasPend ? 'Know to Grow by area manager' : 'Manager table', LM.table([{ k: 'name', label: hasPend ? 'Area manager' : 'Manager', l: 1 }, { k: 'total', label: 'Stores', fmt: num }, { k: 'done', label: hasPend ? 'Took part' : 'Stores participated', fmt: num }, ...(hasPend ? [{ k: 'pending', label: 'Pending', fmt: num }] : []), { k: 'pct', label: hasPend ? 'Rate' : 'Participation', fmt: (x) => p1(x) }], hasPend ? [...M, { name: `Total (${k.areas || M.length} areas)`, total: k.total, done: k.stores, pending: k.pending, pct: k.pct }] : M, { sort: hasPend ? null : 'pct' }))),
          G.hotCookies ? hotCookiesCard(G.hotCookies) : null,
          card('Weekly activities', LM.table([{ k: 'n', label: '#' }, { k: 'title', label: 'Activity', l: 1 }, { k: 'desc', label: 'What happened', l: 1, cls: 'wrap' }], G.activities, { sort: 'n', dir: 1 })));
        setTimeout(() => LM.chart(el.querySelector('#c1'), { type: 'bar', data: { labels: M.map((m) => `${m.name} (${m.done}/${m.total})`), datasets: [{ data: M.map((m) => m.pct), backgroundColor: M.map((m) => (m.pct >= 90 ? '#1d7a46' : m.pct === 0 ? '#b3261e' : LM.css('--accent'))) }] }, options: { indexAxis: 'y', plugins: { legend: { display: false } }, scales: { x: { min: 0, max: 100, ticks: { callback: (x) => x + '%' } } } } })); return el;
      }

      /* ---------- Overview ---------- */
      function overview(ds) {
        const d = ds.data; const g = h('div', { class: 'grid kpis' });
        if (d.onboarding) g.append(kpi('Onboarded last week', onbTotal(d), d.onboarding.rows.map((r) => `${r.count} ${r.position}`).join(' · ')));
        if (d.upcoming) { const next = [...d.upcoming.groups].filter((x) => x.date).sort((a, b) => (a.date < b.date ? -1 : 1))[0]; g.append(kpi('Joining soon', upTotal(d), next ? `next: ${next.count} ${next.position}s on ${dstr(next.date)}` : '')); }
        if (d.verification) g.append(kpi('Employees verified', d.verification.total, `${p1(d.verification.pctClaimed)} overall (${p1(d.verification.pctWeighted)} weighted)`));
        if (d.visits) g.append(kpi('Trainer store visits', d.visits.total, d.visits.rows.map((r) => `${r.visits} ${r.type.replace(/ visit$/i, '').toLowerCase()}`).join(' · ')));
        (d.programs || []).forEach((p) => g.append(kpi(p.title.replace(/\s*training summary/i, ''), p.rate != null ? p.rate + '%' : p.achieved, `${p.achieved} of ${p.total} ${p.achievedLabel.toLowerCase()}${p.inProgress ? ` · ${p.inProgress} in progress` : ''}${p.failed ? ` · ${p.failed} failed` : ''}`)));
        if (d.knowToGrow) g.append(kpi('Know to Grow participation', p1(d.knowToGrow.overall.pct), `${d.knowToGrow.overall.stores} of ${d.knowToGrow.overall.totalStores} stores · ${d.knowToGrow.overall.employees} employees`));
        const ahead = []; (d.upcoming ? d.upcoming.groups : []).forEach((x) => ahead.push({ date: x.date, text: `${x.count} ${x.position}${x.count > 1 ? 's' : ''} join onboarding` })); (d.projects || []).forEach((p) => p.steps.forEach((s) => { if (s.date && s.date > ds.end) ahead.push({ date: s.date, text: `${p.title}: ${s.title}${s.desc ? ' – ' + s.desc : ''}` }); })); ahead.sort((a, b) => (a.date < b.date ? -1 : 1));
        const series = sets.slice().reverse(); const trend = series.length > 1;
        const el = h('div', {}, g,
          card('Coming up', ahead.length ? h('ul', { class: 'findings' }, ahead.map((a) => h('li', {}, h('b', {}, dstr(a.date) + ': '), a.text))) : h('span', { class: 'sub' }, 'Nothing dated after this week was found in the deck.')),
          d.takeaways ? card('Key takeaways from the deck', h('ul', { class: 'findings' }, d.takeaways.lines.map((l) => h('li', {}, l)))) : null,
          h('div', { class: 'grid half' }, d.onboarding ? chartCard('Trainees onboarded last week, by position', 'c1') : h('div'), d.upcoming ? chartCard('Upcoming trainees by start date', 'c2') : h('div')),
          trend ? h('div', { class: 'card', style: 'margin-top:12px' }, h('h3', {}, 'Week by week'), h('div', { class: 'chart', id: 'c3' })) : null);
        setTimeout(() => {
          if (d.onboarding) LM.chart(el.querySelector('#c1'), { type: 'bar', data: { labels: d.onboarding.rows.map((r) => r.position), datasets: [{ data: d.onboarding.rows.map((r) => r.count), backgroundColor: LM.css('--accent') }] }, options: { plugins: { legend: { display: false } } } });
          if (d.upcoming) LM.chart(el.querySelector('#c2'), { type: 'bar', data: { labels: d.upcoming.groups.map((x) => `${x.position} · ${x.label}`), datasets: [{ data: d.upcoming.groups.map((x) => x.count), backgroundColor: '#2c7a7b' }] }, options: { plugins: { legend: { display: false } } } });
          if (trend) LM.chart(el.querySelector('#c3'), { type: 'line', data: { labels: series.map((s) => dayLabel(s.end)), datasets: [{ label: 'Onboarded', data: series.map((s) => onbTotal(s.data)), borderColor: PAL[0], tension: 0 }, { label: 'Upcoming', data: series.map((s) => upTotal(s.data)), borderColor: PAL[1], tension: 0 }, { label: 'Store visits', data: series.map((s) => (s.data.visits ? s.data.visits.total : null)), borderColor: PAL[2], tension: 0 }, { label: 'Verified', data: series.map((s) => (s.data.verification ? s.data.verification.total : null)), borderColor: PAL[3], tension: 0 }] }, options: { plugins: { legend: { position: 'bottom' } } } });
        }); return el;
      }

      /* ---------- Onboarding ---------- */
      function onboarding(ds) {
        const d = ds.data; if (!d.onboarding && !d.upcoming) return miss('Onboarding');
        const o = d.onboarding, u = d.upcoming; const el = h('div', {});
        if (o) el.append(h('div', { class: 'grid kpis' }, kpi('Trainees last week', onbTotal(d), `${o.rows.length} positions`), o.rows.map((r) => kpi(r.position, r.count, `${Math.round((r.count / onbTotal(d)) * 100)}% of total`))), card('Where they are now', LM.table([{ k: 'position', label: 'Position', l: 1 }, { k: 'count', label: 'Trainees', fmt: num }, { k: 'note', label: 'Status / next step', l: 1, cls: 'wrap' }], o.rows, { sort: 'count' })));
        if (u) el.append(h('div', { class: 'grid kpis' }, kpi('Upcoming trainees', upTotal(d), 'across all start dates'), u.groups.map((x) => kpi(`${x.count} ${x.position}${x.count > 1 ? 's' : ''}`, dstr(x.date) || x.label, 'start date'))), card('Upcoming onboarding', LM.table([{ k: 'date', label: 'Start date', l: 1, fmt: (v, r) => dstr(v) || r.label }, { k: 'position', label: 'Position', l: 1 }, { k: 'count', label: 'Trainees', fmt: num }], u.groups, { sort: 'date', dir: 1 })));
        return el;
      }

      /* ---------- Verification & visits ---------- */
      function verification(ds) {
        const d = ds.data; if (!d.verification && !d.visits) return miss('Verification and visits'); const v = d.verification, vi = d.visits; const el = h('div', {});
        if (v) el.append(h('div', { class: 'grid kpis' }, kpi('Employees verified', v.total, 'across all positions'), kpi('Verification rate (as shown)', p1(v.pctClaimed), 'simple average of the positions'), kpi('Weighted by employees', p1(v.pctWeighted), 'verified-weighted'), kpi('Largest group', v.rows.slice().sort((a, b) => b.verified - a.verified)[0].position, `${Math.round((v.rows.slice().sort((a, b) => b.verified - a.verified)[0].verified / v.total) * 100)}% of verified staff`)),
          h('div', { class: 'grid half', style: 'margin-bottom:12px' }, chartCard('Employees verified by position', 'c1'), card('Verification by position', LM.table([{ k: 'position', label: 'Position', l: 1 }, { k: 'verified', label: 'Verified', fmt: num }, { k: 'pct', label: 'Verification %', fmt: (x) => x + '%' }], v.rows, { sort: 'verified' }))));
        if (vi) el.append(h('div', { class: 'grid kpis' }, kpi('Trainer store visits', vi.total, 'this week'), vi.rows.map((r) => kpi(r.type, r.visits, `${Math.round((r.visits / vi.total) * 100)}% of visits`))), h('div', { class: 'grid half' }, chartCard('Visits by type', 'c2'), card('Visits', LM.table([{ k: 'type', label: 'Visit type', l: 1 }, { k: 'visits', label: 'Visits', fmt: num }], vi.rows, { sort: 'visits' }))));
        setTimeout(() => { if (v) LM.chart(el.querySelector('#c1'), { type: 'bar', data: { labels: v.rows.map((r) => r.position), datasets: [{ data: v.rows.map((r) => r.verified), backgroundColor: LM.css('--accent') }] }, options: { indexAxis: 'y', plugins: { legend: { display: false } } } }); if (vi) LM.chart(el.querySelector('#c2'), { type: 'doughnut', data: { labels: vi.rows.map((r) => r.type), datasets: [{ data: vi.rows.map((r) => r.visits), backgroundColor: PAL }] }, options: { plugins: { legend: { position: 'bottom' } } } }); }); return el;
      }

      /* ---------- Programs ---------- */
      function programs(ds) {
        const P = ds.data.programs || []; if (!P.length) return miss('Training programmes'); const el = h('div', {});
        P.forEach((p, i) => el.append(card(p.title, p.subtitle ? h('div', { class: 'sub' }, p.subtitle) : null, h('div', { class: 'grid kpis', style: 'margin-top:8px' }, kpi('Total trainees', p.total, ''), kpi(p.achievedLabel || 'Achieved', p.achieved, p.rate != null ? `${p.rate}% rate` : ''), p.inProgress != null ? kpi('Still in progress', p.inProgress, '') : null, p.failed != null ? kpi('Failed', p.failed, '') : null), p.notes.length ? h('div', { class: 'sub' }, p.notes.join(' · ')) : null, p.chart.length ? h('div', { class: 'chart', id: 'c' + i, style: 'height:240px;margin-top:8px' }) : null)));
        setTimeout(() => P.forEach((p, i) => { const c = el.querySelector('#c' + i); if (c) LM.chart(c, { type: p.chart.length <= 2 ? 'doughnut' : 'bar', data: { labels: p.chart.map((x) => x.name), datasets: [{ data: p.chart.map((x) => x.value), backgroundColor: p.chart.map((_, k) => PAL[k % PAL.length]) }] }, options: { plugins: { legend: { display: p.chart.length <= 2, position: 'bottom' } } } }); })); return el;
      }

      /* ---------- Know to Grow ---------- */
      function know(ds) {
        const k = ds.data.knowToGrow; if (!k) return miss('Know to Grow'); const o = k.overall; const rows = k.ams.map((a) => ({ ...a, pctShow: a.pct }));
        const el = h('div', {}, h('div', { class: 'sub', style: 'margin-bottom:8px' }, `Assessment of ${dstr(k.date)}`), h('div', { class: 'grid kpis' }, kpi('Store participation', p1(o.pct), 'overall'), kpi('Stores participated', `${o.stores} / ${o.totalStores}`, `${o.totalStores - o.stores} did not take part`), kpi('Employees who took part', o.employees, `${(o.employees / Math.max(o.stores, 1)).toFixed(1)} per participating store`), kpi('Area Managers at 100%', rows.filter((a) => a.pct >= 99.9).length, `${rows.filter((a) => a.pct < 25).length} below 25%`)),
          h('div', { class: 'card', style: 'margin-bottom:12px' }, h('h3', {}, 'Store participation by Area Manager'), h('div', { class: 'chart', id: 'c1', style: 'height:360px' })),
          card('By Area Manager', LM.table([{ k: 'name', label: 'Area Manager', l: 1 }, { k: 'total', label: 'Stores', fmt: num }, { k: 'participated', label: 'Participated', fmt: num }, { k: 'not', label: 'Did not', fmt: num }, { k: 'pctShow', label: 'Participation', fmt: (v) => h('span', { class: v >= 75 ? 'up' : v < 25 ? 'down' : '' }, p1(Math.round(v))) }, { k: 'participants', label: 'Employees who took part', fmt: num }], rows, { sort: 'pctShow' })));
        setTimeout(() => LM.chart(el.querySelector('#c1'), { type: 'bar', data: { labels: rows.map((a) => a.name), datasets: [{ label: 'Participated', data: rows.map((a) => a.participated), backgroundColor: '#2c7a7b' }, { label: 'Did not participate', data: rows.map((a) => a.not), backgroundColor: LM.css('--ly') }] }, options: { indexAxis: 'y', plugins: { legend: { position: 'bottom' } }, scales: { x: { stacked: true }, y: { stacked: true } } } })); return el;
      }

      /* ---------- Activities & projects ---------- */
      function activities(ds) {
        const d = ds.data; if (!d.activities && !(d.projects || []).length) return miss('Activities and projects'); const el = h('div', {});
        if (d.activities) el.append(card('Weekly activities', h('div', { class: 'grid', style: 'grid-template-columns:repeat(auto-fit,minmax(260px,1fr))' }, d.activities.map((a) => h('div', { class: 'card', style: 'box-shadow:none' }, h('div', { class: 'l', style: 'font-size:11px;font-weight:700;color:var(--muted)' }, '#' + a.no), h('b', {}, a.title), h('div', { class: 'sub', style: 'margin-top:4px' }, a.desc))))));
        (d.projects || []).forEach((p) => el.append(card(p.title, h('div', { class: 'sub' }, p.subtitle), p.facts.length ? h('div', { class: 'grid kpis', style: 'margin-top:8px' }, p.facts.map((f) => kpi(f.label, f.value, ''))) : null,
          p.steps.length ? h('div', { class: 'grid', style: 'grid-template-columns:repeat(auto-fit,minmax(220px,1fr));margin-top:8px' }, p.steps.map((s) => h('div', { class: 'card', style: 'box-shadow:none' }, h('div', { class: 'tools' }, h('b', {}, `${s.no}. ${s.title}`), h('div', { class: 'spacer' }), statusPill(s.status)), h('div', { class: 'sub' }, s.desc)))) : null, p.details.length ? h('ul', { class: 'findings', style: 'margin-top:8px' }, p.details.map((t) => h('li', {}, t))) : null)));
        return el;
      }

      /* ---------- All slides (generic viewer: works for any deck) ---------- */
      function allSlides(ds) {
        const el = h('div', {}); const later = [];
        ds.data.slides.forEach((s) => { const T = s.items.filter((i) => i.kind === 'text' && i.text !== s.title); const tb = s.items.filter((i) => i.kind === 'table'); const ch = s.items.filter((i) => i.kind === 'chart');
          const c = card(`Slide ${s.n}: ${s.title}`, T.length ? h('div', { class: 'sub', style: 'white-space:pre-line;margin-bottom:8px' }, T.map((t) => t.text.replace(/\n/g, ' ')).join('  ·  ')) : null, tb.map((t) => LM.table(t.rows[0].map((hh, i) => ({ k: 'c' + i, label: hh, l: i === 0 })), t.rows.slice(1).map((r) => Object.fromEntries(r.map((v, i) => ['c' + i, v]))), { sort: null })), ch.length ? h('div', { class: 'grid half' }, ch.map((x, i) => { const box = h('div', { class: 'chart', style: 'height:260px' }); later.push([box, x]); return h('div', {}, h('div', { class: 'sub' }, x.title || x.series.map((q) => q.name).join(', ')), box); })) : null, s.pics ? h('div', { class: 'sub' }, `${s.pics} picture(s) on this slide (not readable as data).`) : null); el.append(c); });
        setTimeout(() => later.forEach(([box, x]) => deckChart(box, x))); return el;
      }

      function uploads() {
        return h('div', { class: 'card' }, h('h3', {}, 'Uploaded training reports'), h('table', { class: 't' }, h('thead', {}, h('tr', {}, ['Week', 'File', 'Slides', 'Uploaded', ''].map((t) => h('th', { class: 'l' }, t)))), h('tbody', {}, sets.map((s) => h('tr', {}, h('td', { class: 'l' }, `${s.start} → ${s.end}`), h('td', { class: 'l' }, s.fileName), h('td', { class: 'l' }, (s.data.slides ? s.data.slides.length : `${s.data.pages.length} pages + ${s.data.data.length} data sheets`)), h('td', { class: 'l' }, s.uploadedAt.slice(0, 16).replace('T', ' ')),
          h('td', {}, LM.dlButton(s), ' ', h('button', { class: 'btn small danger', onclick: async () => { if (await LM.ask(`Delete the training week ${s.start} → ${s.end}?`)) { await LM.db.del('datasets', s.id); reload(); } } }, 'Delete')))))));
      }
      await reload();
    },
  };
})();

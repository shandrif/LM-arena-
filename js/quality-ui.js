/* Quality tab: drop any of the five weekly Quality files; each is recognised, checked and reviewed before it is saved. */
(function () {
  const LM = window.LM; const { h, num, num2, compact, dayLabel } = LM; const Q = LM.quality; const T = Q.TYPES; LM.depts = LM.depts || {};
  const today = () => new Date().toISOString().slice(0, 10);
  const p1 = (v) => (v == null || !isFinite(v) ? '–' : (v * 100).toFixed(1) + '%');
  const dd = (v, d = 2) => (v == null || !isFinite(v) ? '–' : (v > 0 ? '+' : '') + v.toFixed(d));
  const per = (s) => (s.start === s.end ? s.end : `${s.start} → ${s.end}`);
  const badge = (t, cls) => h('span', { class: 'pill ' + (cls || '') }, t);
  const kpi = (l, v, d) => h('div', { class: 'card kpi' }, h('div', { class: 'l' }, l), h('div', { class: 'v' }, v), h('div', { class: 'd' }, d));
  const pctColor = (v) => (v == null ? '' : v >= 1 ? 'up' : v < 0.8 ? 'down' : '');

  LM.depts.quality = {
    id: 'quality', label: 'Quality',
    async mount(panel) {
      let sets = [], sub = 'Complaints'; const sel = {}; // sel[type] = dataset id
      const reload = async () => { sets = (await LM.db.all('datasets')).filter((d) => d.dept === 'quality'); draw(); loadCoo(); };
      // the complaints trend uses every COO weekly update up to the chosen week (each covers only its last four weeks), not just the newest one
      let allCoo = []; const upTo = () => (LM.week && LM.week.selected) || '9999-12-31';
      const loadCoo = async () => { try { const isCoo = (d) => d && d.dept === 'quality' && d.type === 'coo';
        const got = LM.cloud && LM.cloud.datasets ? await LM.cloud.datasets((m) => m.dept === 'quality' && m.type === 'coo') : (await (LM.dbRaw || LM.db).all('datasets')).filter(isCoo);
        const fresh = got.filter((d) => isCoo(d) && (!d.week || d.week <= upTo())); const key = (a) => a.map((d) => d.id + d.uploadedAt).sort().join(); if (key(fresh) !== key(allCoo)) { allCoo = fresh; if (sub === 'Complaints' || sub === 'Overview') draw(); } } catch (e) { /* the newest update alone is still shown */ } };
      const seriesAll = () => { const ids = new Set(sets.map((s) => s.id)); return Q.complaintSeries([...sets, ...allCoo.filter((s) => !ids.has(s.id))]); };
      const of = (t) => sets.filter((s) => s.type === t).sort((a, b) => (a.end < b.end ? 1 : a.end > b.end ? -1 : a.uploadedAt < b.uploadedAt ? 1 : -1));
      const cur = (t) => { const l = of(t); return l.find((s) => s.id === sel[t]) || l[0] || null; };
      const picker = (t) => { const l = of(t); return l.length > 1 ? h('select', { class: 'sel', onchange: (e) => { sel[t] = e.target.value; draw(); } }, l.map((s) => h('option', { value: s.id, selected: cur(t) && s.id === cur(t).id }, per(s)))) : null; };

      /* ---------- upload (any number of files) ---------- */
      async function uploadMany(files) { for (const f of files) await uploadOne(f); }
      function uploadOne(file) {
        return new Promise(async (resolve) => {
          let rf, photos = []; try { rf = await LM.readFile(file); if (LM.qualityWeekly.is(rf.wb)) photos = await LM.qualityWeekly.photos(LM._files.get(rf.hash).buf, rf.wb); } catch (e) { LM.say(e.message); return resolve(); }
          const tpl = { dept: 'quality', ...((await LM.db.get('templates', 'quality')) || {}) };
          const ov = {}; const run = () => Q.analyze(rf.wb, rf.name, ov, tpl, sets, rf.hash, sets);
          let res = run();
          const facts = () => {
            const d = res.ds; if (!d) return [['Report type', 'Not recognised']];
            const f = [['Report type', T[res.type].label], ['Period', d.start ? per(d) : '–']];
            if (res.type === 'trend') f.push(['Weeks', d.data.weeks.length]); if (res.type === 'coo') f.push(['Critical issues', d.data.groups.reduce((s, g) => s + g.n, 0)], ['Complaint cases', d.data.cases.length]);
            if (res.type === 'audit') f.push(['Score', p1(d.data.score)], ['Open items', d.data.ncs.length]); if (res.type === 'visits') f.push(['People', d.data.people.length]); if (res.type === 'wifi') f.push(['Branches', d.data.rows.length]); if (res.type === 'tasting') f.push(['Branches', d.data.rows.length], ['Drinks', d.data.products.length]); if (res.type === 'water') f.push(['Branches', d.data.rows.length]); if (res.type === 'weekly') f.push(['Stores', d.data.stores.length], ['Complaints', d.data.complaints.length], ['CCTV observations', d.data.cctv.length], ['Google branches', d.data.google ? d.data.google.branches.length : 0], ['Google complaints', d.data.google ? d.data.google.reviews.length : 0], ['Photos', photos.length]);
            return f;
          };
          const info = () => ({
            title: `Review before processing: ${rf.name}`, facts: facts(), issues: res.issues,
            approveLabel: res.ds && sets.some((s) => s.type === res.type && s.start === res.ds.start && s.end === res.ds.end) ? 'Approve & replace existing' : 'Approve & process',
            onFix: (fix, val) => { if (fix.type === 'type') ov.type = val; else if (fix.type === 'asOf') ov.asOf = { date: val }; res = run(); dlg.update(info()); },
            onCancel: () => resolve(),
            onApprove: async () => {
              if (!res.ds || res.issues.some((i) => i.level === 'error')) throw new Error('Fix the errors first.');
              const d = res.ds; if (res.type === 'weekly') d.data.photos = photos; const old = sets.find((s) => s.type === res.type && s.start === d.start && s.end === d.end);
              if (old) { await LM.db.put('history', { ...old, id: LM.uid(), replacedAt: new Date().toISOString() }); await LM.db.del('datasets', old.id); }
              const rec = { id: LM.uid(), dept: 'quality', type: res.type, start: d.start, end: d.end, fileName: rf.name, hash: rf.hash, uploadedAt: new Date().toISOString(), data: d.data };
              await LM.db.put('datasets', rec);
              const t = { ...tpl }; if (res.type === 'wifi') t.wifiStatuses = [...new Set([...(t.wifiStatuses || []), ...d.data.rows.map((x) => x.status)])];
              await LM.db.put('templates', t); sets = (await LM.db.all('datasets')).filter((x) => x.dept === 'quality'); sel[res.type] = rec.id; sub = subFor(res.type);
              LM.toast(`${T[res.type].label} ${per(d)} processed`); draw(); setTimeout(resolve, 50);
            },
          });
          const dlg = LM.review(info());
        });
      }
      const subFor = (t) => ({ trend: 'Complaints', coo: 'Inspections', audit: 'Factory audit', visits: 'Store visits', wifi: 'Uploads', tasting: 'Beverage tasting', water: 'Water & TDS', weekly: 'Weekly report' }[t]);

      /* ---------- layout ---------- */
      const body = h('div');
      function draw() {
        LM.killCharts();
        panel.replaceChildren(h('div', { class: 'head' }, h('h2', {}, 'Quality'), h('span', { class: 'sub' }, 'Upload one or several of the weekly Quality files together; each is recognised automatically.'), h('div', { class: 'spacer' }), LM.filePicker(uploadMany, 'Upload Quality files', true)), body);
        LM.dropZone(panel, uploadMany, true);
        if (!sets.length) return body.replaceChildren(h('div', { class: 'empty' }, h('h3', {}, 'No Quality reports uploaded yet'), h('p', { class: 'sub' }, 'Recognised reports:'),
          h('div', { style: 'display:inline-grid;gap:4px;text-align:left' }, Object.values(T).map((t) => h('div', {}, h('b', {}, t.label), ' – ', h('span', { class: 'sub' }, t.hint))))));
        const tabs = ['Complaints', 'Inspections', ...(cur('weekly') ? ['Weekly report'] : []), 'Factory audit', 'Store visits', ...(cur('tasting') ? ['Beverage tasting'] : []), ...(cur('water') ? ['Water & TDS'] : []), 'Uploads'];
        body.replaceChildren(h('div', { class: 'subtabs' }, tabs.map((t) => h('button', { class: t === sub ? 'on' : '', onclick: () => { sub = t; draw(); } }, t))), { Overview: overview, Complaints: complaints, Inspections: inspections, 'Factory audit': audit, 'Store visits': visits, WiFi: wifi, 'Beverage tasting': tasting, 'Water & TDS': water, 'Weekly report': weekly, Uploads: uploads }[sub]());
      }
      const none = (t) => h('div', { class: 'banner' }, `No ${T[t].label} uploaded yet (${T[t].hint}).`);

      /* ---------- Overview ---------- */
      function overview() {
        const series = seriesAll(); const wk = Object.values(series).filter((w) => w.qC != null).sort((a, b) => (a.end < b.end ? -1 : 1)); const last = wk[wk.length - 1], prev = wk[wk.length - 2];
        const coo = cur('coo'), au = cur('audit'), vi = cur('visits');
        const ref = [last && last.end, coo && coo.end, au && au.end, vi && vi.end].filter(Boolean).sort().pop();
        const stale = (end) => (end && ref && (Date.parse(ref) - Date.parse(end)) / 86400000 > 7 ? h('span', { class: 'down' }, ` · ${Math.round((Date.parse(ref) - Date.parse(end)) / 86400000)} days behind the newest report`) : null);
        const card = (title, sub2, content, jump) => h('div', { class: 'card' }, h('div', { class: 'tools' }, h('b', {}, title), h('div', { class: 'spacer' }), jump ? h('button', { class: 'btn small', onclick: () => { sub = jump; draw(); } }, 'Open') : null), sub2, content);
        const grid = h('div', { class: 'grid half' });
        grid.append(card('Complaints', last ? h('div', { class: 'sub' }, `Week ending ${last.end}`, stale(last.end)) : null, last ? h('div', { class: 'grid kpis', style: 'margin:8px 0 0' }, kpi('Quality complaints', num(last.qC), prev ? `${dd(last.qC - prev.qC, 0)} vs prev week` : ''), kpi('Contact ratio', last.qR != null ? last.qR.toFixed(2) : '–', prev ? `${dd(last.qR - prev.qR)} vs prev week · per 100k customers` : 'per 100k customers')) : none('trend'), 'Complaints'));
        if (coo) { const k = coo.data.kpis; const dn = k.done / (k.done + k.pending); grid.append(card('Inspections (weekly update)', h('div', { class: 'sub' }, per(coo), stale(coo.end)), h('div', { class: 'grid kpis', style: 'margin:8px 0 0' }, kpi('Branches visited', num(k.branches), `${k.critical} critical · ${k.major} major · ${k.minor} minor`), kpi('Actions closed', p1(dn), `${num(k.done)} done · ${num(k.pending)} pending`)), 'Inspections')); } else grid.append(card('Inspections', null, none('coo')));
        if (au) { const a = au.data; const open = a.ncs.filter((n) => !n.target || n.target >= today()).length, over = a.ncs.filter((n) => n.target && n.target < today()).length; grid.append(card('Roasting factory audit', h('div', { class: 'sub' }, `Audit ${a.date}`, stale(au.end)), h('div', { class: 'grid kpis', style: 'margin:8px 0 0' }, kpi('Score', p1(a.score), `pass mark ${p1(a.passing)} · ${a.result}`), kpi('Corrective actions', a.ncs.length, `${over} overdue · ${open} not yet due`)), 'Factory audit')); } else grid.append(card('Roasting factory audit', null, none('audit')));
        if (vi) { const tot = (r) => { const L = vi.data.people.filter((p) => p.role.toUpperCase() === r); return { t: LM.sum(L, 'target'), a: LM.sum(L, 'achieved'), v: LM.sum(L, 'visited'), f: LM.sum(L, 'filled') }; }; const R = tot('ROM'), A = tot('AM'); grid.append(card('ROM & AM store visits', h('div', { class: 'sub' }, per(vi), stale(vi.end)), h('div', { class: 'grid kpis', style: 'margin:8px 0 0' }, kpi('ROM visits', p1(R.t ? R.a / R.t : null), `${R.a} of ${R.t}`), kpi('AM visits', p1(A.t ? A.a / A.t : null), `${A.a} of ${A.t}`), kpi('Geo compliance', p1(R.v + A.v ? (R.f + A.f) / (R.v + A.v) : null), `${R.f + A.f} of ${R.v + A.v} filled at location`)), 'Store visits')); } else grid.append(card('ROM & AM store visits', null, none('visits')));
        return grid;
      }

      /* ---------- Complaints ---------- */
      function complaints() {
        const series = seriesAll(); const wk = Object.values(series).sort((a, b) => (a.end < b.end ? -1 : 1)); if (!wk.length) return none('trend');
        wk.forEach((w, i) => { const p = wk[i - 1]; w.qWow = p && w.qR != null && p.qR != null ? w.qR - p.qR : null; w.oWow = p && w.oR != null && p.oR != null ? w.oR - p.oR : null; w.label = `${dayLabel(w.start)} – ${dayLabel(w.end)}`; });
        const q = wk.filter((w) => w.qC != null); const ytdC = LM.sum(q, 'qC'), ytdCust = LM.sum(q.filter((w) => w.cust), 'cust'), ytdC2 = LM.sum(q.filter((w) => w.cust), 'qC');
        const best = [...q].filter((w) => w.qR != null).sort((a, b) => a.qR - b.qR)[0], worst = [...q].filter((w) => w.qR != null).sort((a, b) => b.qR - a.qR)[0];
        const l4 = q.slice(-4), p4 = q.slice(-8, -4); const avg = (a) => (a.length ? LM.sum(a, 'qR') / a.length : null);
        const cols = [{ k: 'no', label: 'Wk' }, { k: 'label', label: 'Dates', l: 1 }, { k: 'qC', label: 'Quality complaints', fmt: num }, { k: 'cust', label: 'Customers', fmt: num }, { k: 'qR', label: 'Quality ratio', fmt: (v) => (v == null ? '–' : v.toFixed(2)) }, { k: 'qWow', label: 'WoW', fmt: (v) => (v == null ? '–' : h('span', { class: v > 0 ? 'down' : v < 0 ? 'up' : 'flat' }, dd(v))) },
          { k: 'oC', label: 'Ops complaints', fmt: num }, { k: 'oR', label: 'Ops ratio', fmt: (v) => (v == null ? '–' : v.toFixed(2)) }, { k: 'total', label: 'Total', fmt: num }, { k: 'countable', label: 'Countable', fmt: num }];
        const opsEnd = wk.filter((w) => w.oR != null).pop(); const wr = cur('weekly'); const types = wr ? Object.entries(wr.data.complaints.reduce((o, c) => { const k = c.cls ? c.cls[0].toUpperCase() + c.cls.slice(1) : 'No type'; o[k] = (o[k] || 0) + 1; return o; }, {})).sort((a, b) => b[1] - a[1]) : [];
        const cases = sets.filter((s) => s.type === 'coo').flatMap((s) => s.data.cases.map((c) => ({ ...c, period: per(s) }))).sort((a, b) => ((a.date || '') < (b.date || '') ? 1 : -1));
        const el = h('div', {}, h('div', { class: 'grid kpis' }, kpi('Complaints year to date', num(ytdC), `${q.length} weeks`), kpi('Contact ratio YTD', ytdCust ? ((ytdC2 / ytdCust) * 1e5).toFixed(2) : '–', 'complaints per 100k customers'),
          kpi('Last 4 weeks (avg ratio)', avg(l4) != null ? avg(l4).toFixed(2) : '–', p4.length ? `${dd(avg(l4) - avg(p4))} vs previous 4 weeks` : ''), kpi('Worst week', worst ? worst.qR.toFixed(2) : '–', worst ? worst.label : ''), kpi('Best week', best ? best.qR.toFixed(2) : '–', best ? best.label : '')),
          h('div', { class: types.length ? 'grid two' : 'grid', style: 'margin-bottom:16px' }, h('div', { class: 'card', style: 'min-width:0' }, h('h3', {}, 'Contact ratio per 100k customers'), opsEnd && opsEnd !== wk[wk.length - 1] ? h('div', { class: 'sub' }, `Operations has no data after ${dayLabel(opsEnd.end)}`) : null, h('div', { class: 'chart', id: 'c2', style: 'height:280px' }), h('div', { class: 'sub' }, 'Quality complaints per week'), h('div', { class: 'chart', id: 'c1', style: 'height:110px' })),
            types.length ? h('div', { class: 'card', style: 'min-width:0' }, h('h3', {}, 'Complaints by type'), h('div', { class: 'sub' }, `${wr.data.complaints.length} in the QA log, ${per(wr)}`), h('div', { class: 'types' }, types.map(([k, n]) => h('div', {}, h('span', {}, k), h('i', { style: `width:${(n / types[0][1]) * 100}%` }), h('b', {}, n))))) : null),
          LM.table(cols, wk.slice().reverse().map((w) => ({ ...w })), { sort: null }),
          cases.length ? h('div', { class: 'card', style: 'margin-top:12px' }, h('h3', {}, 'Complaint cases'), LM.table([{ k: 'date', label: 'Date', l: 1 }, { k: 'time', label: 'Time', l: 1 }, { k: 'store', label: 'Store', l: 1 }, { k: 'category', label: 'Type', l: 1 }, { k: 'text', label: 'Case', l: 1, cls: 'wrap' }], cases, { sort: 'date' })) : null);
        setTimeout(() => {
          const ac = LM.css('--accent'), ly = LM.css('--ly'); const L = wk.map((w) => dayLabel(w.end)); const lastQ = wk.reduce((a, w, i) => (w.qC != null ? i : a), -1);
          const month = (i) => { const m = (k) => wk[k].end.slice(5, 7); return i === 0 || m(i) !== m(i - 1) ? dayLabel(wk[i].end).replace(/\d+\s*/, '') : ''; }; const x = { grid: { display: false }, ticks: { autoSkip: false, maxRotation: 0, callback: (v, i) => month(i) } }; const y = (o) => ({ beginAtZero: true, border: { display: false }, afterFit: (s) => { s.width = 32; }, ...o });
          const line = (label, k, c) => ({ label, data: wk.map((w) => w[k]), borderColor: c, backgroundColor: c, borderWidth: k === 'qR' ? 2 : 1.5, tension: 0, pointRadius: wk.map((w, i) => (k === 'qR' && i === lastQ ? 4 : 0)), pointHoverRadius: 4 });
          LM.chart(el.querySelector('#c2'), { type: 'line', data: { labels: L, datasets: [line('Quality', 'qR', ac), line('Operations', 'oR', ly)] }, options: { plugins: { legend: { position: 'top', align: 'end' }, tooltip: { callbacks: { afterBody: (t) => { const w = wk[t[0].dataIndex]; return [`Quality complaints ${num(w.qC)}`, `Operations complaints ${num(w.oC)}`, `Customers ${num(w.cust)}`]; } } } }, scales: { x, y: y({}) } } });
          LM.chart(el.querySelector('#c1'), { type: 'bar', data: { labels: L, datasets: [{ label: 'Quality complaints', data: wk.map((w) => w.qC), backgroundColor: wk.map((w, i) => (i === lastQ ? ac : LM.css('--line'))), borderRadius: 2 }] }, options: { layout: { padding: { top: 18, right: 26, left: 4 } }, plugins: { legend: { display: false } }, scales: { x, y: y({ ticks: { maxTicksLimit: 3 } }) } } });
        }); return el;
      }

      /* ---------- Inspections ---------- */
      function inspections() {
        const s = cur('coo'); if (!s) return none('coo'); const d = s.data, k = d.kpis; const dn = k.done / (k.done + k.pending);
        const bar = h('div', { style: 'height:12px;border-radius:6px;background:var(--bad-bg);overflow:hidden;margin-top:6px' }, h('div', { style: `height:100%;width:${dn * 100}%;background:var(--good)` }));
        const wkb = d.blocks.map((b) => { const rowsN = Object.keys(b.data); return h('div', { class: 'card' }, h('h3', {}, b.name), h('table', { class: 't' }, h('thead', {}, h('tr', {}, h('th', { class: 'l' }, ''), b.labels.map((l) => h('th', {}, l)))), h('tbody', {}, rowsN.map((r) => h('tr', {}, h('td', { class: 'l' }, r), b.data[r].map((v) => h('td', {}, v == null ? '–' : r === '%' ? v.toFixed(2) : num(v)))))))); });
        return h('div', {}, h('div', { class: 'tools' }, picker('coo'), h('span', { class: 'sub' }, `${per(s)} · ${s.fileName}`)),
          h('div', { class: 'grid kpis' }, kpi('Branches visited', num(k.branches), ''), kpi('Critical observations', k.critical, ''), kpi('Major observations', num(k.major), ''), kpi('Minor observations', num(k.minor), ''), h('div', { class: 'card kpi' }, h('div', { class: 'l' }, 'Operations action items'), h('div', { class: 'v' }, p1(dn)), h('div', { class: 'd' }, `${num(k.done)} done · ${num(k.pending)} pending`), bar)),
          h('div', { class: 'card', style: 'margin-bottom:12px' }, h('h3', {}, 'Critical issues'), d.groups.length ? d.groups.map((g) => h('div', { style: 'margin-bottom:10px' }, h('b', {}, `${g.title} (${g.n})`), h('ul', { class: 'findings', style: 'margin-top:4px' }, g.items.map((i) => h('li', {}, i.store ? h('b', {}, i.store + ': ') : null, i.text))))) : h('span', { class: 'sub' }, 'None listed.')),
          h('div', { class: 'grid half', style: 'margin-bottom:12px' }, wkb),
          d.cases.length ? h('div', { class: 'card' }, h('h3', {}, 'Complaint cases'), LM.table([{ k: 'date', label: 'Date', l: 1 }, { k: 'time', label: 'Time', l: 1 }, { k: 'store', label: 'Store', l: 1 }, { k: 'category', label: 'Type', l: 1 }, { k: 'text', label: 'Case', l: 1, cls: 'wrap' }], d.cases, { sort: 'date', dir: 1 })) : null);
      }

      /* ---------- Factory audit ---------- */
      function audit() {
        const s = cur('audit'); if (!s) return none('audit'); const a = s.data; const t0 = today();
        const rows = a.ncs.map((n) => ({ ...n, days: n.target ? Math.round((Date.parse(n.target) - Date.parse(t0)) / 86400000) : null }));
        const hist = of('audit').slice().reverse();
        const el = h('div', {}, h('div', { class: 'tools' }, picker('audit'), h('span', { class: 'sub' }, s.fileName)),
          h('div', { class: 'grid kpis' }, kpi('Result', h('span', { class: a.result === 'PASS' ? 'up' : 'down' }, a.result || '–'), `audit ${a.date}`), kpi('Score', p1(a.score), `pass mark ${p1(a.passing)} (${a.score >= a.passing ? '+' : ''}${((a.score - a.passing) * 100).toFixed(1)} pts)`),
            kpi('Critical', a.critical, ''), kpi('Major', a.major, ''), kpi('Unanswered items', a.unanswered == null ? '–' : a.unanswered, '')),
          h('div', { class: 'card', style: 'margin-bottom:12px' }, h('h3', {}, 'Non-conformities & corrective actions'), LM.table([{ k: 'no', label: '#' }, { k: 'text', label: 'Non-conformity', l: 1, cls: 'wrap', fmt: (v, r) => h('span', { style: 'white-space:pre-line' }, v, r.criteria && r.criteria !== v ? h('div', { class: 'sub' }, 'Criteria: ' + r.criteria) : null) }, { k: 'category', label: 'Category', l: 1 }, { k: 'action', label: 'Corrective action', l: 1, cls: 'wrap', fmt: (v) => h('span', { style: 'white-space:pre-line' }, v) }, { k: 'target', label: 'Target date', l: 1, fmt: (v, r) => (v ? h('span', {}, v, r.targetNote ? h('div', { class: 'sub' }, r.targetNote) : null) : '–') },
            { k: 'days', label: 'Status', l: 1, fmt: (v) => (v == null ? '–' : v < 0 ? badge(`Overdue ${-v}d`, 'closed') : badge(v === 0 ? 'Due today' : `Due in ${v}d`)) }, { k: 'owner', label: 'Responsible', l: 1, cls: 'wrap' }], rows, { sort: 'no', dir: 1 })),
          a.prev && a.prev.length ? h('div', { class: 'card', style: 'margin-bottom:12px' }, h('h3', {}, 'Follow-up on the previous audit'), LM.table([{ k: 'text', label: 'Previous observation', l: 1, cls: 'wrap', fmt: (v) => h('span', { style: 'white-space:pre-line' }, v) }, { k: 'action', label: 'Corrective action required', l: 1, cls: 'wrap', fmt: (v) => h('span', { style: 'white-space:pre-line' }, v) }, { k: 'status', label: 'Status', l: 1, cls: 'wrap', fmt: (v) => h('span', { style: 'white-space:pre-line' }, v) }], a.prev, {})) : null,
          hist.length > 1 ? h('div', { class: 'card' }, h('h3', {}, 'Audit score history'), h('div', { class: 'chart', id: 'c1' })) : null);
        setTimeout(() => { const c = el.querySelector('#c1'); if (c) LM.chart(c, { type: 'line', data: { labels: hist.map((x) => x.data.date), datasets: [{ label: 'Score %', data: hist.map((x) => x.data.score * 100), borderColor: LM.css('--accent'), tension: 0 }, { label: 'Pass mark %', data: hist.map((x) => x.data.passing * 100), borderColor: LM.css('--ly'), borderDash: [5, 4], pointRadius: 0 }] }, options: { plugins: { legend: { position: 'bottom' } } } }); }); return el;
      }

      /* ---------- Store visits ---------- */
      function visits() {
        const s = cur('visits'); if (!s) return none('visits'); const P = s.data.people;
        const tbl = (role) => { const L = P.filter((p) => p.role.toUpperCase() === role).map((p) => ({ ...p, pct: p.target ? p.achieved / p.target : null, geoPct: p.visited ? p.filled / p.visited : null })); const T2 = { name: 'Total', target: LM.sum(L, 'target'), achieved: LM.sum(L, 'achieved'), visited: LM.sum(L, 'visited'), filled: LM.sum(L, 'filled') }; T2.pct = T2.target ? T2.achieved / T2.target : null; T2.geoPct = T2.visited ? T2.filled / T2.visited : null;
          return { L, T2, el: h('div', { class: 'card' }, h('h3', {}, role === 'ROM' ? 'Regional Operations Managers' : 'Area Managers'), LM.table([{ k: 'name', label: 'Name', l: 1 }, { k: 'target', label: 'Target', fmt: num }, { k: 'achieved', label: 'Visits', fmt: num }, { k: 'pct', label: 'Visits %', fmt: (v) => h('span', { class: pctColor(v) }, p1(v)) }, { k: 'visited', label: 'Stores visited (geo sheet)', fmt: num }, { k: 'filled', label: 'Filled at location', fmt: num }, { k: 'geoPct', label: 'Geo compliance', fmt: (v) => h('span', { class: pctColor(v) }, p1(v)) }], [...L, T2], { sort: null })) }; };
        const R = tbl('ROM'), A = tbl('AM'); const all = [...R.L, ...A.L];
        const el = h('div', {}, h('div', { class: 'tools' }, picker('visits'), h('span', { class: 'sub' }, `${per(s)} · ${s.fileName}`)),
          h('div', { class: 'grid kpis' }, kpi('ROM visits', p1(R.T2.pct), `${R.T2.achieved} of ${R.T2.target}`), kpi('AM visits', p1(A.T2.pct), `${A.T2.achieved} of ${A.T2.target}`), kpi('ROM geo compliance', p1(R.T2.geoPct), `${R.T2.filled} of ${R.T2.visited}`), kpi('AM geo compliance', p1(A.T2.geoPct), `${A.T2.filled} of ${A.T2.visited}`)),
          h('div', { class: 'card', style: 'margin-bottom:12px' }, h('h3', {}, 'Visits vs target, and geo-compliant visits'), h('div', { class: 'chart', id: 'c1', style: 'height:340px' })), h('div', { class: 'grid half' }, R.el, A.el));
        setTimeout(() => LM.chart(el.querySelector('#c1'), { type: 'bar', data: { labels: all.map((p) => p.name), datasets: [{ label: 'Target', data: all.map((p) => p.target), backgroundColor: LM.css('--ly') }, { label: 'Visits', data: all.map((p) => p.achieved), backgroundColor: LM.css('--accent') }, { label: 'Filled at location', data: all.map((p) => p.filled), backgroundColor: '#2c7a7b' }] }, options: { plugins: { legend: { position: 'bottom' } } } })); return el;
      }

      /* ---------- WiFi ---------- */
      function wifi() {
        const s = cur('wifi'); if (!s) return none('wifi'); const R = s.data.rows; const c = {}; R.forEach((r) => (c[r.status] = (c[r.status] || 0) + 1));
        const st = h('select', { class: 'sel' }, ['All statuses', ...Object.keys(c)].map((x) => h('option', {}, x)));
        const tbl = LM.table([{ k: 'code', label: 'Code', l: 1 }, { k: 'branch', label: 'Branch', l: 1 }, { k: 'status', label: 'Status', l: 1, fmt: (v) => badge(v, v === 'Good' ? '' : 'closed') }, { k: 'issue', label: 'Issue', l: 1, cls: 'wrap' }, { k: 'action', label: 'Action taken', l: 1, cls: 'wrap' }], R, { sort: 'code', dir: 1 });
        st.onchange = () => tbl.redraw(R.filter((r) => st.value === 'All statuses' || r.status === st.value));
        return h('div', {}, h('div', { class: 'tools' }, picker('wifi'), h('span', { class: 'sub' }, `As of ${s.end} · ${s.fileName}`)),
          h('div', { class: 'grid kpis' }, Object.entries(c).map(([k, v]) => kpi(k, v, `${p1(v / R.length)} of ${R.length} branches`)), kpi('With an issue noted', R.filter((r) => r.issue).length, '')),
          h('div', { class: 'tools' }, st), tbl);
      }

      const card = (t, ...k) => h('div', { class: 'card', style: 'margin-bottom:12px' }, h('h3', {}, t), ...k); const per0 = per; const sum = (a, f) => a.reduce((t, x) => t + (+f(x) || 0), 0);
      const ST = ['Okay', 'Not okay and fixed', 'Not fixed', 'Not checked', 'Not available']; const STC = { Okay: '#1d7a46', 'Not okay and fixed': '#c98a1b', 'Not fixed': '#b3261e', 'Not checked': '#7a7f87', 'Not available': '#b9bec6' };
      const stPill = (v) => (!v ? h('span', { class: 'sub' }, '–') : v === 'Okay' ? badge('Okay', 'new') : v === 'Not fixed' ? badge(v, 'closed') : h('span', { class: 'pill', style: `background:${STC[v] || '#999'}22;color:${STC[v] || '#555'}` }, v));
      function tasting() {
        const s = cur('tasting'); if (!s) return none('tasting'); const d = s.data; const R = d.rows; const P = d.products; const done = R.filter((r) => !r.notTasted);
        const tot = {}; ST.forEach((k) => (tot[k] = sum(R, (r) => r.counts[k]))); const checks = sum(ST, (k) => tot[k]); const assessed = tot.Okay + tot['Not okay and fixed'] + tot['Not fixed'];
        const per = P.map((p) => ({ name: p, ...Object.fromEntries(ST.map((k) => [k, R.filter((r) => r.res[p] === k).length])) })); per.forEach((x) => (x.rate = x.Okay + x['Not okay and fixed'] + x['Not fixed'] ? x.Okay / (x.Okay + x['Not okay and fixed'] + x['Not fixed']) : null));
        const am = {}; R.forEach((r) => { const o = (am[r.am] = am[r.am] || { am: r.am, branches: 0, tasted: 0, Okay: 0, fixed: 0, notFixed: 0, notChecked: 0 }); o.branches++; if (!r.notTasted) o.tasted++; o.Okay += r.counts.Okay; o.fixed += r.counts['Not okay and fixed']; o.notFixed += r.counts['Not fixed']; o.notChecked += r.counts['Not checked']; });
        const amL = Object.values(am).map((o) => ({ ...o, rate: o.Okay + o.fixed + o.notFixed ? o.Okay / (o.Okay + o.fixed + o.notFixed) : null }));
        const probs = R.filter((r) => r.counts['Not fixed'] || r.counts['Not okay and fixed'] || r.counts['Not checked'] || r.notTasted || r.remarks).map((r) => ({ ...r, what: [...P.filter((p) => r.res[p] && r.res[p] !== 'Okay' && r.res[p] !== 'Not available').map((p) => `${p}: ${r.res[p].toLowerCase()}`), r.notTasted ? 'no drinks tasted' : ''].filter(Boolean).join(' · ') }));
        const flt = h('select', { class: 'sel' }, ['All branches', 'With a problem', 'Not fixed', 'Not tasted'].map((x) => h('option', {}, x)));
        const cols = [{ k: 'code', label: 'Code', l: 1 }, { k: 'branch', label: 'Branch', l: 1 }, { k: 'am', label: 'Area manager', l: 1 }, ...P.map((p) => ({ k: 'p_' + p, label: p, l: 1, fmt: (v, r) => stPill(r.res[p]) })), { k: 'remarks', label: 'Remarks', l: 1, cls: 'wrap' }];
        const tbl = LM.table(cols, R, { sort: null }); flt.onchange = () => tbl.redraw(R.filter((r) => flt.value === 'All branches' || (flt.value === 'Not fixed' ? r.counts['Not fixed'] : flt.value === 'Not tasted' ? r.notTasted : probs.includes(probs.find((x) => x.code === r.code)))));
        const box = h('div', { class: 'chart', style: 'height:300px' });
        const el = h('div', {}, h('div', { class: 'tools' }, picker('tasting'), h('span', { class: 'sub' }, `${per0(s)} · ${s.fileName}`)),
          h('div', { class: 'grid kpis' }, kpi('Branches tasted', `${done.length} of ${R.length}`, `${R.length - done.length} with no results`), kpi('Drinks okay', p1(assessed ? tot.Okay / assessed : null), `${tot.Okay} of ${assessed} drinks assessed`), kpi('Not okay, fixed', tot['Not okay and fixed'], 'corrected on the spot'), kpi('Not fixed', tot['Not fixed'], `${R.filter((r) => r.counts['Not fixed']).length} branches`), kpi('Not checked', tot['Not checked'], ''), kpi('Not available', tot['Not available'], 'drink not offered / machine down')),
          h('div', { class: 'grid half', style: 'margin-bottom:12px' }, card('Results by drink', box), card('Summary by drink', LM.table([{ k: 'name', label: 'Drink', l: 1 }, ...ST.map((k) => ({ k, label: k, fmt: num })), { k: 'rate', label: 'Okay rate', fmt: (v) => p1(v) }], per, { sort: null }))),
          card(`Branches with a problem, not tasted or a remark (${probs.length})`, LM.table([{ k: 'code', label: 'Code', l: 1 }, { k: 'branch', label: 'Branch', l: 1 }, { k: 'am', label: 'Area manager', l: 1 }, { k: 'what', label: 'Result', l: 1, cls: 'wrap' }, { k: 'remarks', label: 'Remarks', l: 1, cls: 'wrap' }], probs, { sort: null })),
          card('By area manager', LM.table([{ k: 'am', label: 'Area manager', l: 1 }, { k: 'branches', label: 'Branches', fmt: num }, { k: 'tasted', label: 'Tasted', fmt: num }, { k: 'Okay', label: 'Okay', fmt: num }, { k: 'fixed', label: 'Not okay, fixed', fmt: num }, { k: 'notFixed', label: 'Not fixed', fmt: num }, { k: 'notChecked', label: 'Not checked', fmt: num }, { k: 'rate', label: 'Okay rate', fmt: (v) => p1(v) }], amL, { sort: 'am', dir: 1 })),
          card(`Every branch (${R.length})`, h('div', { class: 'tools' }, flt), tbl),
          d.sheetDate ? h('div', { class: 'sub' }, `The sheet’s own “Date” cell says ${d.sheetDate}; the week comes from the file name. ${checks} results in total.`) : null);
        setTimeout(() => LM.chart(box, { type: 'bar', data: { labels: P, datasets: ST.map((k) => ({ label: k, data: per.map((x) => x[k] || null), backgroundColor: STC[k] })) }, options: { indexAxis: 'y', plugins: { legend: { position: 'bottom' } }, scales: { x: { stacked: true, ticks: { precision: 0 } }, y: { stacked: true } } } }));
        return el;
      }
      function water() {
        const s = cur('water'); if (!s) return none('water'); const R = s.data.rows; const STD = s.data.std || { ...Q.WATER_STD, fromFile: [] }; const old = !s.data.std;
        const nf = (v, d) => (v == null ? '–' : (+v).toFixed(d)); const av = (f) => { const v = R.map(f).filter((x) => x != null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
        const stOf = (r, k) => (r.st ? r.st[k] : (() => { const v = { water: r.water, min: r.minBad ? null : r.min, max: r.maxBad ? null : r.max, ph: r.ph }[k]; const rg = { water: STD.water, min: STD.coffee, max: STD.coffee, ph: STD.ph }[k]; return v == null ? null : v < rg[0] ? 'below' : v > rg[1] ? 'above' : 'ok'; })());
        const coffeeSt = (r) => { const a = stOf(r, 'min'), b = stOf(r, 'max'); return a == null && b == null ? null : [a, b].includes('below') ? 'below' : [a, b].includes('above') ? 'above' : 'ok'; };
        const ST = (r, k) => (k === 'coffee' ? coffeeSt(r) : stOf(r, k));
        const COLR = { ok: '#1d7a46', below: '#c98a1b', above: '#b3261e' };
        const cell = (v, st, d, bad) => (bad ? h('span', { style: 'color:var(--warn);font-weight:600' }, String(v)) : v == null ? h('span', { class: 'sub' }, '–') : h('span', { style: st ? `color:${COLR[st]};font-weight:${st === 'ok' ? 400 : 700}` : '' }, nf(v, d), st && st !== 'ok' ? (st === 'above' ? ' ▲' : ' ▼') : ''));
        const MEAS = [['water', 'Water TDS', `${STD.water[0]}–${STD.water[1]} ppm`], ['coffee', 'Coffee TDS', `${STD.coffee[0].toFixed(2)}–${STD.coffee[1].toFixed(2)}%`], ['ph', 'Water pH', `${STD.ph[0]}–${STD.ph[1]}`]];
        const comp = MEAS.map(([k, l, rg]) => { const m = R.filter((r) => ST(r, k)); const c = { ok: 0, below: 0, above: 0 }; m.forEach((r) => c[ST(r, k)]++); return { k, l, rg, n: m.length, ...c }; });
        const outside = (r) => MEAS.some(([k]) => ST(r, k) && ST(r, k) !== 'ok');
        const flt = h('select', { class: 'sel' }, ['All branches', 'Outside a standard', 'Water TDS outside', 'Coffee TDS outside', 'pH outside', 'Readings to check'].map((x) => h('option', {}, x)));
        const q = h('input', { type: 'search', class: 'sel', placeholder: 'Search branch or area…' });
        const cols = [{ k: 'branch', label: 'Branch', l: 1 }, { k: 'area', label: 'Area', l: 1 }, { k: 'water', label: `Water TDS (${STD.water.join('–')})`, fmt: (v, r) => (r.waterZero ? h('span', { style: 'color:var(--warn)' }, '0') : cell(v, ST(r, 'water'), v != null && v % 1 ? 1 : 0)) }, { k: 'min', label: `Coffee TDS min (≥${STD.coffee[0].toFixed(2)})`, fmt: (v, r) => cell(v, stOf(r, 'min'), 2, r.minBad) }, { k: 'max', label: `Coffee TDS max (≤${STD.coffee[1].toFixed(2)})`, fmt: (v, r) => cell(v, stOf(r, 'max'), 2, r.maxBad) }, ...(s.data.hasGround ? [{ k: 'ground', label: 'Ground size', fmt: (v, r) => (v == null ? h('span', { class: 'sub' }, r.groundText || '–') : nf(v, 1)) }] : []), { k: 'ph', label: `pH (${STD.ph.join('–')})`, fmt: (v, r) => (r.phZero ? h('span', { style: 'color:var(--warn)' }, '0') : cell(v, stOf(r, 'ph'), 2, r.phBad)) }, { k: 'flag', label: 'To check', l: 1, cls: 'wrap', fmt: (v, r) => (r.flags.length ? h('span', { style: 'color:var(--warn)' }, r.flags.join('; ')) : '') }];
        const tbl = LM.table(cols, R, { sort: 'branch', dir: 1 }); const cnt = h('span', { class: 'sub' });
        const apply = () => { const t = q.value.toLowerCase(); const f = flt.value; const x = R.filter((r) => (!t || `${r.branch} ${r.area}`.toLowerCase().includes(t)) && (f === 'All branches' || (f === 'Outside a standard' && outside(r)) || (f === 'Water TDS outside' && ST(r, 'water') && ST(r, 'water') !== 'ok') || (f === 'Coffee TDS outside' && ST(r, 'coffee') && ST(r, 'coffee') !== 'ok') || (f === 'pH outside' && ST(r, 'ph') && ST(r, 'ph') !== 'ok') || (f === 'Readings to check' && r.flags.length))); tbl.redraw(x); cnt.textContent = `${x.length} of ${R.length} branches`; };
        flt.onchange = apply; q.oninput = apply; setTimeout(apply);
        const bc = h('div', { class: 'chart', style: 'height:220px' }); const g1 = h('div', { class: 'chart', style: 'height:220px' }); const gr = R.filter((r) => r.ground != null);
        const el = h('div', {}, h('div', { class: 'tools' }, picker('water'), h('span', { class: 'sub' }, `${per(s)} · sheet “${s.data.sheet}” · ${s.fileName}`)),
          h('div', { class: 'grid kpis' }, kpi('Branches in the report', R.length, `${R.filter((r) => !r.flags.some((f) => /^no readings/i.test(f))).length} with readings`), ...comp.map((c) => kpi(`${c.l} within standard`, c.n ? p1(c.ok / c.n) : '–', `${c.ok} of ${c.n} · ${c.rg}${c.below || c.above ? ` · ${c.below} below, ${c.above} above` : ''}`)), s.data.hasGround ? kpi('Average ground size', av((r) => r.ground) == null ? '–' : av((r) => r.ground).toFixed(1), `${gr.length} branches · standard ${STD.ground}`) : null, kpi('Readings to check', R.filter((r) => r.flags.length).length, 'blank, 0 or impossible values')),
          h('div', { class: 'grid half', style: 'margin-bottom:12px' }, h('div', { class: 'card' }, h('h3', {}, 'Against the ½M standard'), bc), h('div', { class: 'card' }, h('h3', {}, 'Averages (readings that are not 0 or impossible)'), h('div', { class: 'grid kpis' }, kpi('Water TDS', nf(av((r) => r.water), 0), `ppm · standard ${STD.water.join('–')}`), kpi('Coffee TDS (max)', nf(av((r) => (r.maxBad ? null : r.max)), 2), `% · standard ${STD.coffee.map((v) => v.toFixed(2)).join('–')}`), kpi('Water pH', nf(av((r) => (r.phBad ? null : r.ph)), 2), `standard ${STD.ph.join('–')}`)), s.data.hasGround ? h('div', {}, h('div', { class: 'sub', style: 'margin-top:6px' }, 'Ground size by branch (as entered)'), g1) : null)),
          h('div', { class: 'card' }, h('div', { class: 'tools' }, h('b', {}, `Every branch (${R.length})`), h('div', { class: 'spacer' }), q, flt, cnt), tbl,
            h('div', { class: 'sub', style: 'margin-top:6px' }, `Green = within the ½M standard, amber ▼ = below, red ▲ = above. A value of 0 is treated as not measured and left out of the counts and averages.${old ? ' This week’s file had no standards in its headers; the ½M standards from the later report are used.' : STD.fromFile.length ? ' Standards as printed in the report’s headers.' : ''}${s.data.hasGround ? ` Ground size is shown as entered (standard: ${STD.ground}).` : ''}`)));
        setTimeout(() => { LM.chart(bc, { type: 'bar', data: { labels: comp.map((c) => `${c.l} (${c.rg})`), datasets: [{ label: 'Within', data: comp.map((c) => c.ok), backgroundColor: COLR.ok }, { label: 'Below', data: comp.map((c) => c.below), backgroundColor: COLR.below }, { label: 'Above', data: comp.map((c) => c.above), backgroundColor: COLR.above }] }, options: { indexAxis: 'y', plugins: { legend: { position: 'bottom' } }, scales: { x: { stacked: true, ticks: { precision: 0 } }, y: { stacked: true } } } });
          if (gr.length) { const bins = {}; gr.forEach((r) => { const k = (Math.round(r.ground * 2) / 2).toFixed(1); bins[k] = (bins[k] || 0) + 1; }); const ks = Object.keys(bins).sort((a, b) => a - b); LM.chart(g1, { type: 'bar', data: { labels: ks, datasets: [{ label: 'Branches', data: ks.map((k) => bins[k]), backgroundColor: '#7a4a2b' }] }, options: { plugins: { legend: { display: false } }, scales: { y: { ticks: { precision: 0 } } } } }); } });
        return el;
      }
      function weekly() { const s = cur('weekly'); return s ? LM.qualityWeekly.view(s, [picker('weekly'), h('span', { class: 'sub' }, `${per(s)} · ${s.fileName}`)], draw) : none('weekly'); }
      function uploads() {
        const l = sets.slice().sort((a, b) => (a.uploadedAt < b.uploadedAt ? 1 : -1));
        return h('div', { class: 'card' }, h('h3', {}, 'Uploaded Quality reports'), h('table', { class: 't' }, h('thead', {}, h('tr', {}, ['Report', 'Period', 'File', 'Uploaded', ''].map((t) => h('th', { class: 'l' }, t)))),
          h('tbody', {}, l.map((s) => h('tr', {}, h('td', { class: 'l' }, T[s.type].label), h('td', { class: 'l' }, per(s)), h('td', { class: 'l' }, s.fileName), h('td', { class: 'l' }, s.uploadedAt.slice(0, 16).replace('T', ' ')),
            h('td', {}, LM.dlButton(s), ' ', h('button', { class: 'btn small danger', onclick: async () => { if (await LM.ask(`Delete this ${T[s.type].label} (${per(s)})?`)) { await LM.db.del('datasets', s.id); reload(); } } }, 'Delete')))))));
      }
      await reload();
    },
  };
  LM.sum = (a, k) => a.reduce((s, x) => s + (+x[k] || 0), 0);
})();

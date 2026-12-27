/* Procurement tab: pending POs and pending PRs, uploaded as dated snapshots. */
(function () {
  const LM = window.LM; const { h, num, num2, compact } = LM; const P = LM.procurement; const T = P.TYPES; LM.depts = LM.depts || {};
  const kpi = (l, v, d) => h('div', { class: 'card kpi' }, h('div', { class: 'l' }, l), h('div', { class: 'v' }, v), h('div', { class: 'd' }, d));
  const age = (v) => h('span', { class: v > 180 ? 'down' : v > 90 ? 'flat' : '', style: v > 90 ? 'font-weight:700' : '' }, v + 'd');
  const day = (d) => LM.dayLabel(d); const cat = (c) => String(c || '').replace(/_/g, ' ').split(/\s*\.\s*/).map((x) => x.trim()).join(' / ');
  const diff = (a, b, f = num) => (a === b ? 'same as' : `${a > b ? '+' : '−'}${f(Math.abs(a - b))} vs`);

  LM.depts.procurement = {
    id: 'procurement', label: 'Procurement',
    async mount(panel) {
      let sets = [], tpl = { dept: 'procurement' }, sub = 'Overview', prView = 'Requisitions'; const sel = {};
      const reload = async () => { sets = (await LM.db.all('datasets')).filter((d) => d.dept === 'procurement'); tpl = { dept: 'procurement', ...((await LM.db.get('templates', 'procurement')) || {}) }; await loadMeet(); await loadOther(); draw(); loadPast(); };
      // every procurement report up to the chosen week, so this week can be compared with the last one
      let past = [];
      const loadPast = async () => { try { const mine = (d) => d && d.dept === 'procurement'; const got = LM.cloud && LM.cloud.datasets ? await LM.cloud.datasets(mine) : (await (LM.dbRaw || LM.db).all('datasets')).filter(mine); const upTo = (LM.week && LM.week.selected) || '9999'; past = got.filter((d) => mine(d) && (!d.week || d.week <= upTo)); if (['Overview', 'Pending POs', 'Pending PRs'].includes(sub)) draw(); } catch (e) { /* this week alone is still shown */ } };
      const series = (t) => { const m = new Map(); [...past, ...sets].filter((s) => s.type === t).sort((a, b) => (a.uploadedAt < b.uploadedAt ? -1 : 1)).forEach((s) => m.set(s.end, s)); return [...m.values()].sort((a, b) => (a.end < b.end ? -1 : 1)); };
      const of = (t) => sets.filter((s) => s.type === t).sort((a, b) => (a.end < b.end ? 1 : -1));
      const cur = (t) => { const l = of(t); return l.find((s) => s.id === sel[t]) || l[0] || null; };
      const prev = (t) => { const c = cur(t); return c ? series(t).filter((s) => s.end < c.end).pop() || null : null; };
      const fx = () => ({ ...P.DEFAULT_FX, ...(tpl.fx || {}) });
      const picker = (t) => { const l = of(t); return l.length > 1 ? h('select', { class: 'sel', onchange: (e) => { sel[t] = e.target.value; draw(); } }, l.map((s) => h('option', { value: s.id, selected: s.id === cur(t).id }, 'As of ' + s.end))) : null; };
      const poC = (s) => P.computePO(s, { ...fx(), ...(s.fx || {}) });
      const poReqs = () => { const c = cur('po'); return c ? new Set(c.data.rows.map((x) => x.req)) : new Set(); };

      async function uploadMany(files) { for (const f of files) await uploadOne(f); }
      function uploadOne(file) {
        return new Promise(async (resolve) => {
          let rf; try { rf = await LM.readFile(file); } catch (e) { LM.say(e.message); return resolve(); }
          const parts = P.parts(rf.wb), ov = parts.map(() => ({})); let res;
          const run = () => (res = parts.map((p, n) => { const r = P.analyze(rf.wb, rf.name, ov[n], tpl, [...sets, ...past.filter((x) => !sets.some((s) => s.id === x.id))], rf.hash, p); return { ...r, issues: r.issues.map((i) => ({ ...i, msg: p ? `${T[p].label}: ${i.msg}` : i.msg, fix: i.fix && { ...i.fix, part: n } })) }; })); run();
          const facts = () => res.flatMap((r) => { const d = r.ds; if (!d) return [['Report type', 'Not recognised']]; const R = d.data.rows; return [['Report type', T[r.type].label], ['As of', d.end || '–'], [r.type === 'pr' ? 'Lines' : 'Orders', num(R.length)], r.type === 'pr' ? ['Requisitions', num(new Set(R.map((x) => x.req)).size)] : ['Value (SAR)', num(P.computePO({ data: d.data, end: d.end }, { ...fx(), ...(d.fx || {}) }).total)]]; });
          const info = () => ({
            title: `Review before processing: ${rf.name}`, facts: facts(), issues: res.flatMap((r) => r.issues),
            approveLabel: res.some((r) => r.ds && sets.some((s) => s.type === r.type && s.end === r.ds.end)) ? 'Approve & replace snapshot' : 'Approve & process',
            onFix: (fix, val) => { const o = ov[fix.part]; if (fix.type === 'type') o.type = val; else if (fix.type === 'asOf') o.asOf = { date: val }; else if (fix.type === 'fx') o.fx = { ...(o.fx || {}), [fix.id]: +val }; else if (fix.type === 'col') o.cols = { ...(o.cols || {}), [fix.id]: val }; else if (fix.type === 'sheet') o.sheets = { ...(o.sheets || {}), [fix.key]: val }; run(); dlg.update(info()); },
            onCancel: () => resolve(),
            onApprove: async () => {
              if (res.some((r) => !r.ds || r.issues.some((i) => i.level === 'error'))) throw new Error('Fix the errors first.');
              const t = { ...tpl }; t.colAliases = { ...(t.colAliases || {}) };
              for (const [n, r] of res.entries()) {
                const d = r.ds; const old = sets.find((s) => s.type === r.type && s.end === d.end);
                if (old) { await LM.db.put('history', { ...old, id: LM.uid(), replacedAt: new Date().toISOString() }); await LM.db.del('datasets', old.id); }
                const rec = { id: LM.uid(), dept: 'procurement', type: r.type, start: d.start, end: d.end, fileName: rf.name, hash: rf.hash, uploadedAt: new Date().toISOString(), data: d.data, fx: d.fx };
                await LM.db.put('datasets', rec); P.learn(t, r.type, d, ov[n]); sel[r.type] = rec.id;
                Object.entries(ov[n].cols || {}).forEach(([k, v]) => (t.colAliases[k] = [...new Set([...(t.colAliases[k] || []), v])]));
              }
              await LM.db.put('templates', t); sub = res.length > 1 ? 'Overview' : res[0].type === 'po' ? 'Pending POs' : 'Pending PRs'; LM.toast(`${res.map((r) => T[r.type].label).join(' and ')} as of ${res[0].ds.end} processed`); await reload(); setTimeout(resolve, 50);
            },
          });
          const dlg = LM.review(info());
        });
      }

      /* ---------- supplier meetings (free text, kept across weeks; 'templates' store so Clear dashboard keeps it) ---------- */
      const MK = 'procurement-meetings'; let meet = []; const roMeet = () => !!(LM.viewOnly || (LM.snapshot && LM.snapshot.active));
      const SEED = [{ supplier: 'Perfect Chef', topic: 'Discussed chocolate prices for next year and consumption.' }, { supplier: 'CDC', topic: 'Discussed finding alternative brands for Lotus and compound chocolate.' }];
      const lastWeekEnd = () => { if (LM.week && LM.week.selected) return LM.week.selected; const d = new Date(); d.setUTCHours(0, 0, 0, 0); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7) - 1); return d.toISOString().slice(0, 10); };
      async function loadMeet() { const r = await LM.db.get('templates', MK); if (r) { meet = r.items || []; return; }
        if (roMeet()) { meet = []; return; } meet = SEED.map((x) => ({ id: LM.uid(), week: '2026-10-25', ...x, createdAt: new Date().toISOString() })); await saveMeet(); }
      const saveMeet = () => LM.db.put('templates', { dept: MK, items: meet });
      const wk = (d) => { const e = new Date(d + 'T00:00:00Z'); if (isNaN(e)) return d; const st = new Date(e - 6 * 86400000); const f = (x) => x.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }); return `${f(st)} – ${f(e)} ${e.getUTCFullYear()}`; };
      function meetingsCard(onlyLatest) {
        const weeks = [...new Set(meet.map((m) => m.week))].sort().reverse(); const show = onlyLatest ? weeks.slice(0, 1) : weeks; let editing = null;
        const wrap = h('div', { class: 'card', style: 'margin-bottom:12px' });
        const render = () => { wrap.replaceChildren(h('div', { class: 'tools' }, h('h3', { style: 'margin:0' }, onlyLatest ? 'Last week’s supplier meetings' : 'Supplier meetings'), onlyLatest && weeks[0] ? h('span', { class: 'sub' }, wk(weeks[0])) : null, h('div', { class: 'spacer' }), onlyLatest ? h('button', { class: 'btn small', onclick: () => { sub = 'Supplier meetings'; draw(); } }, 'Open') : null),
          ...(!show.length ? [h('div', { class: 'sub', style: 'margin-top:6px' }, 'No supplier meetings recorded yet.')] : show.map((w) => h('div', { style: 'margin-top:8px' }, onlyLatest ? null : h('div', { class: 'sub', style: 'font-weight:600' }, wk(w)),
            meet.filter((m) => m.week === w).map((m) => editing === m.id ? editRow(m) : h('div', { style: 'display:flex;gap:10px;align-items:flex-start;padding:6px 0;border-top:1px solid var(--line)' }, h('div', { style: 'flex:1;min-width:0' }, h('b', {}, m.supplier), h('div', { dir: 'auto', style: 'white-space:pre-wrap;word-break:break-word' }, m.topic)),
              roMeet() || onlyLatest ? null : h('span', {}, h('button', { class: 'btn small', onclick: () => { editing = m.id; render(); } }, 'Edit'), ' ', h('button', { class: 'btn small danger', onclick: async () => { if (await LM.ask(`Delete the note for ${m.supplier}?`)) { meet = meet.filter((x) => x.id !== m.id); await saveMeet(); draw(); } } }, 'Delete'))))))),
          onlyLatest || roMeet() ? null : addForm()); };
        const editRow = (m) => { const a = h('input', { value: m.supplier, style: 'padding:6px 8px;border:1px solid var(--line);border-radius:8px;background:var(--surface);color:var(--ink)' }), t = h('textarea', { rows: 3, style: 'width:100%;margin-top:6px;padding:8px;border:1px solid var(--line);border-radius:8px;font:inherit;background:var(--surface);color:var(--ink)' }); t.value = m.topic;
          return h('div', { style: 'padding:6px 0;border-top:1px solid var(--line)' }, a, t, h('div', { class: 'tools', style: 'margin-top:6px' }, h('button', { class: 'btn primary small', onclick: async () => { if (!a.value.trim() || !t.value.trim()) return; m.supplier = a.value.trim(); m.topic = t.value.trim(); editing = null; await saveMeet(); draw(); } }, 'Save'), h('button', { class: 'btn small', onclick: () => { editing = null; render(); } }, 'Cancel'))); };
        const addForm = () => { const d = h('input', { type: 'date', value: lastWeekEnd() }), a = h('input', { placeholder: 'Supplier', style: 'padding:6px 8px;border:1px solid var(--line);border-radius:8px;background:var(--surface);color:var(--ink)' }), t = h('textarea', { rows: 3, placeholder: 'What was discussed…', style: 'width:100%;margin-top:6px;padding:8px;border:1px solid var(--line);border-radius:8px;font:inherit;background:var(--surface);color:var(--ink)' });
          return h('div', { style: 'margin-top:12px;border-top:1px solid var(--line);padding-top:10px' }, h('div', { class: 'tools' }, h('b', {}, 'Add a meeting'), h('span', { class: 'sub' }, 'week ending'), d, a), t, h('button', { class: 'btn primary small', style: 'margin-top:6px', onclick: async () => { if (!a.value.trim() || !t.value.trim() || !d.value) return LM.say('Enter the supplier, what was discussed and the week-ending date.'); meet.unshift({ id: LM.uid(), week: d.value, supplier: a.value.trim(), topic: t.value.trim(), createdAt: new Date().toISOString() }); await saveMeet(); LM.toast('Meeting note saved'); draw(); } }, 'Add')); };
        render(); return wrap; }

      /* ---------- critical & overstock (built from the Warehouse and Roasting reports + open PRs) ---------- */
      let other = { wh: null, roast: null }; let crQ = '';
      async function loadOther() { const all = await LM.db.all('datasets'); const last = (d, t) => all.filter((x) => x.dept === d && (!t || x.type === t)).sort((a, b) => (a.end < b.end ? 1 : -1))[0] || null; other = { wh: last('warehouse'), roast: last('roasting', 'roasting') }; }
      function bucketsView(buckets, summary) {
        const exp = (summary && summary.expired) || [];
        return h('div', {}, h('table', { class: 't' }, h('thead', {}, h('tr', {}, ['Expiry bucket', 'Value (SAR)'].map((t, i) => h('th', { class: i ? '' : 'l' }, t)))), h('tbody', {}, buckets.map((b) => h('tr', {}, h('td', { class: 'l' }, b.name), h('td', {}, LM.num(b.value)))))),
          exp.length ? h('div', { style: 'margin-top:12px' }, h('b', {}, 'Expired items'), LM.table([{ k: 'name', label: 'Item', l: 1, cls: 'wrap' }, { k: 'qty', label: 'Quantity', fmt: (v) => LM.num(v) }, { k: 'expiry', label: 'Expiry date', l: 1 }, { k: 'shelf', label: 'Days past expiry', fmt: (v) => (v == null ? '' : Math.abs(v)) }, { k: 'supplier', label: 'Supplier', l: 1 }, { k: 'value', label: 'Value at risk (SAR)', fmt: (v) => LM.num(v) }], exp, { sort: null }), summary.expiredSubtotal ? h('div', { class: 'sub', style: 'margin-top:4px' }, `Subtotal ${LM.num(summary.expiredSubtotal.qty)} units · SAR ${LM.num(summary.expiredSubtotal.value)}`) : null) : null);
      }
      function critical() {
        const num = LM.num, compact = LM.compact;         const el = h('div', {}, h('div', { class: 'banner', style: 'margin-bottom:12px' }, 'Critical = zero stock, or under 7 days of cover. Overstock = the dead stock list. Covers all items in the reports below.'));
        const wh = other.wh; const cnt = wh && wh.data.inventory, abc = wh && wh.data.abc; const inv = cnt ? { src: 'Warehouse inventory count', items: cnt.items.map((i) => ({ code: i.code, name: i.name, unit: i.unit, cost: i.cost, soh: i.totalQty })) } : abc && abc.items && abc.items.length ? { src: 'Item classification sheet (stock on hand per item)', items: abc.items.map((i) => ({ code: i.code, name: i.name, unit: i.unit, cost: i.cost, soh: i.soh })) } : null;
        const zero = inv ? inv.items.filter((i) => !(i.soh > 0)).map((i) => ({ code: i.code, name: i.name, unit: i.unit, cost: i.cost, soh: i.soh })) : [];
        zero.sort((a, b) => (a.name.toLowerCase() < b.name.toLowerCase() ? -1 : 1));
        const roast = other.roast && other.roast.data.soh ? LM.roasting.byUse(other.roast.data.soh) : null; const low = [], watch = [];
        if (roast) { roast.roast.forEach((r) => { if (r.doh != null && r.doh < 7) low.push({ use: r.use, kind: 'Roasted', soh: r.soh, doh: r.doh, note: '' }); }); roast.green.forEach((g) => { if (g.doh != null && g.doh < 7) { const r = roast.roast.find((x) => x.use === g.use); (g.covered ? watch : low).push({ use: g.use, kind: 'Green', soh: g.soh, doh: g.doh, rdoh: r && r.doh != null ? r.doh : null, note: g.incoming.join(' | ') }); } }); low.sort((a, b) => a.doh - b.doh); watch.sort((a, b) => a.doh - b.doh); }
        const dead = wh && wh.data.dead; const ex = dead ? dead.exec : {}; const exv = (k) => (ex[k] ? ex[k] : null);
        el.append(h('div', { class: 'grid kpis' }, kpi('Zero-stock items', inv ? num(zero.length) : '–', inv ? `of ${num(inv.items.length)} items · ${cnt ? 'inventory count' : 'item classification sheet'}` : wh ? 'no item stock list in this week’s warehouse report' : 'no warehouse report'), kpi('Coffee under 7 days', roast ? num(low.length) : '–', roast ? `as of ${other.roast.end}${watch.length ? ` · ${watch.length} green bean(s) to watch` : ''}` : 'no roasting report'), kpi('Dead stock', exv('totaldeadstock') ? exv('totaldeadstock').text : '–', exv('totaldeadstock') ? exv('totaldeadstock').sub : 'no warehouse report')));
        const q = crQ.toLowerCase(); const zr = zero.filter((z) => !q || (z.name + ' ' + z.code).toLowerCase().includes(q));
        const zc = [{ k: 'code', label: 'Code', l: 1 }, { k: 'name', label: 'Item', l: 1, cls: 'wrap' }, { k: 'unit', label: 'Unit', l: 1 }, { k: 'soh', label: 'Stock on hand', fmt: (v) => (v == null || v === '' ? 'blank' : num(v)) }, { k: 'cost', label: 'Avg cost (SAR)', fmt: (v) => (v == null ? '–' : LM.num2(v)) }];
        const search = h('input', { type: 'search', placeholder: 'Search items…', value: crQ, oninput: (e) => { crQ = e.target.value; const t = zt; if (t && t.redraw) t.redraw(zero.filter((z) => !crQ || (z.name + ' ' + z.code).toLowerCase().includes(crQ.toLowerCase()))); } });
        const zt = LM.table(zc, zr, { sort: null });
        el.append(h('div', { class: 'card', style: 'margin-bottom:12px' }, h('div', { class: 'tools' }, h('h3', { style: 'margin:0' }, 'Critical: zero stock in all warehouses'), inv ? h('span', { class: 'sub' }, `${inv.src} · ${other.wh.end}`) : null, h('div', { class: 'spacer' }), inv ? search : null, zero.length ? h('button', { class: 'btn small', onclick: () => LM.csv(zc.map((c) => ({ ...c, fmt: undefined })), zero, 'zero-stock-items.csv') }, 'Export CSV') : null),
          wh ? (inv ? [h('div', { class: 'sub', style: 'margin:4px 0 8px' }, 'Items with no stock in any warehouse. The pending PR file uses different item codes from the warehouse count, so open PRs cannot be matched automatically; check the Pending PRs tab.'), zt] : h('div', { class: 'banner' }, `This week’s warehouse report (${other.wh.end}) has neither an inventory count nor an item classification sheet, so zero-stock items cannot be listed.`)) : h('div', { class: 'banner' }, 'Upload the Warehouse report to see zero-stock items.')));
        el.append(h('div', { class: 'card', style: 'margin-bottom:12px' }, h('h3', {}, 'Critical: coffee under 7 days of cover'), roast ? (low.length ? LM.table([{ k: 'use', label: 'Used for', l: 1 }, { k: 'kind', label: 'Beans', l: 1 }, { k: 'soh', label: 'Total stock', fmt: (v) => num(v) }, { k: 'doh', label: 'Days on hand', fmt: (v) => v.toFixed(1) }, { k: 'note', label: 'Orders in pipeline', l: 1, cls: 'wrap' }], low, { sort: null }) : h('div', { class: 'sub', style: 'margin-top:6px' }, 'None: every coffee use has 7+ days of roasted (or green) stock.')) : h('div', { class: 'banner' }, 'Upload the Roasting report to see coffee cover.'),
          roast && watch.length ? h('div', { style: 'margin-top:12px' }, h('b', {}, `Watch: green beans under 7 days (${watch.length})`), h('div', { class: 'sub', style: 'margin:2px 0 6px' }, 'Not critical yet, because roasted stock for the same use still covers 14+ days, but the green beans for the next roasts are low.'), LM.table([{ k: 'use', label: 'Used for', l: 1 }, { k: 'soh', label: 'Green stock', fmt: (v) => num(v) }, { k: 'doh', label: 'Green days on hand', fmt: (v) => v.toFixed(1) }, { k: 'rdoh', label: 'Roasted days on hand', fmt: (v) => (v == null ? '–' : v.toFixed(1)) }, { k: 'note', label: 'Orders in pipeline', l: 1, cls: 'wrap' }], watch, { sort: null })) : null,
          h('div', { class: 'sub', style: 'margin-top:8px' }, 'Days of cover for other items (packaging, chocolate, Lotus …) needs a monthly usage figure per item, which is not in the current reports.')));
        el.append(h('div', { class: 'card' }, h('h3', {}, 'Overstock: dead stock'), dead ? [h('div', { class: 'grid kpis', style: 'margin-top:6px' }, ['totaldeadstock', 'valueatrisk', 'recoverableorconsumable'].map((k) => (exv(k) ? kpi(exv(k).label, exv(k).text, exv(k).sub) : null)), exv('writeoffdisposal') ? kpi(exv('writeoffdisposal').label, exv('writeoffdisposal').text, exv('writeoffdisposal').sub) : null),
          dead.buckets.length ? bucketsView(dead.buckets, wh.data.summary) : null,
          h('div', { class: 'sub', style: 'margin-top:8px' }, `From the Dead Stock sheet (${other.wh.end}). Only the expired items are listed by name; for the other buckets the sheet gives totals (${exv('totaldeadstock') ? exv('totaldeadstock').sub : ''}). Send the item-level dead stock list to show every item here.`)] : h('div', { class: 'banner' }, 'Upload the Warehouse report to see dead stock.')));
        return el;
      }
      const body = h('div');
      function draw() {
        LM.killCharts();
        panel.replaceChildren(h('div', { class: 'head' }, h('h2', {}, 'Procurement'), h('span', { class: 'sub' }, 'Upload the HM Procurement workbook, or the pending PR and pending PO files.'), h('div', { class: 'spacer' }), LM.filePicker(uploadMany, 'Upload Procurement files', true)), body);
        LM.dropZone(panel, uploadMany, true);
        if (!sets.length) return body.replaceChildren(meetingsCard(false), h('div', { class: 'empty' }, h('h3', {}, 'No procurement reports uploaded yet'), h('div', { style: 'display:inline-grid;gap:4px;text-align:left' }, Object.values(T).map((t) => h('div', {}, h('b', {}, t.label), ' – ', h('span', { class: 'sub' }, t.hint))))));
        const tabs = ['Overview', 'Pending POs', 'Pending PRs', 'Critical & overstock', 'Supplier meetings', 'Uploads'];
        body.replaceChildren(h('div', { class: 'subtabs' }, tabs.map((t) => h('button', { class: t === sub ? 'on' : '', onclick: () => { sub = t; draw(); } }, t))), { Overview: overview, 'Pending POs': poTab, 'Pending PRs': prTab, 'Critical & overstock': critical, 'Supplier meetings': () => h('div', {}, cur('po') && cur('po').data.meetings ? meetNote(cur('po')) : null, meetingsCard(false)), Uploads: uploads }[sub]());
      }
      const none = (t) => h('div', { class: 'banner' }, `No ${T[t].label} uploaded yet.`);
      const barChart = (host, labels, data, horizontal, fmt) => LM.chart(host, { type: 'bar', data: { labels, datasets: [{ data, backgroundColor: LM.css('--accent') }] }, options: { indexAxis: horizontal ? 'y' : 'x', plugins: { legend: { display: false } }, scales: { [horizontal ? 'x' : 'y']: { ticks: { callback: (v) => (fmt ? fmt(v) : v) } } } } });
      const poKey = (x) => x.order, lineKey = (x) => x.req + '|' + x.line;
      const move = (t) => { const c = cur(t), p = prev(t); if (!c || !p) return null; return t === 'po' ? { since: p.end, ...P.movement(poC(p).rows, poC(c).rows, poKey, (x) => x.sar) } : { since: p.end, ...P.movement(p.data.rows, c.data.rows, lineKey), reqs: P.movement(p.data.rows, c.data.rows, (x) => x.req) }; };
      const card = (title, note, ...kids) => h('div', { class: 'card', style: 'min-width:0' }, h('h3', {}, title), note ? h('div', { class: 'sub', style: 'margin-bottom:8px' }, note) : null, kids);

      /* ---------- Overview ---------- */
      function overview() {
        const po = cur('po'), pr = cur('pr'); const c = po && poC(po), r = pr && P.computePR(pr, poReqs()); const m = move('po'), l = move('pr'); const pc = m && poC(prev('po')), prv = l && P.computePR(prev('pr'));
        const el = h('div', {}, h('div', { class: 'sub', style: 'margin-bottom:8px' }, [po && `Pending POs as of ${day(po.end)}`, pr && `Pending PRs as of ${day(pr.end)}`].filter(Boolean).join(' · ')),
          h('div', { class: 'grid kpis' }, c ? [kpi('Orders waiting for approval', num(c.n), m ? `${diff(c.n, pc.n)} ${day(m.since)}` : `${c.suppliers.length} suppliers`), kpi('Value waiting (SAR)', num(c.total), m ? `${diff(Math.round(c.total), Math.round(pc.total))} ${day(m.since)}` : ''), kpi('Oldest order', c.oldest ? c.oldest.age + ' days' : '–', c.oldest ? `${c.oldest.order} · ${c.oldest.supplier}` : '')] : null,
            r ? [kpi('Requisitions waiting', num(r.nReq), l ? `${diff(r.nReq, prv.nReq)} ${day(l.since)} · ${num(r.n)} lines` : `${num(r.n)} lines`), kpi('Requisitions with no buyer', num(r.unassignedReq), `${num(r.unassigned)} lines`)] : null));
        if (!po) el.append(none('po')); if (!pr) el.append(none('pr'));
        const small = (heads, rows) => h('div', { class: 'tscroll' }, h('table', { class: 't' }, h('thead', {}, h('tr', {}, heads.map((x, i) => h('th', { class: i ? '' : 'l' }, x)))), h('tbody', {}, rows.map((x) => h('tr', {}, x.map((v, i) => h('td', { class: i ? '' : 'l', style: x.strong ? 'font-weight:600' : '' }, v)))))));
        const strong = (a) => Object.assign(a, { strong: true });
        const moved = () => { const dash = '–'; const o = (n, v) => (m ? [n, v] : [dash, dash]), q = (a, b) => (l ? [a, b] : [dash, dash]); const signed = (v) => (Math.round(v) > 0 ? '+' : Math.round(v) < 0 ? '−' : '') + num(Math.abs(v)); const re = m ? m.changed.reduce((s, x) => s + x.sar - x.was, 0) : 0;
          return card('What moved since the last report', 'No longer pending means approved, rejected or cancelled; the report does not say which.', small(['', 'Orders', 'Value (SAR)', 'Requisitions', 'PR lines'], [
            strong([`Pending on ${day((m || l).since)}`, ...o(m && num(m.before), m && num(pc.total)), ...q(l && num(l.reqs.before), l && num(l.before))]), ['No longer pending', ...o(m && signed(-m.gone.length), m && signed(-m.sum(m.gone))), ...q(l && signed(-l.reqs.gone.length), l && signed(-l.gone.length))], ['New', ...o(m && signed(m.added.length), m && signed(m.sum(m.added))), ...q(l && signed(l.reqs.added.length), l && signed(l.added.length))],
            ...(m && m.changed.length ? [[`Amount changed (${m.changed.map((x) => x.order).join(', ')})`, dash, signed(re), dash, dash]] : []), strong([`Pending on ${day((po || pr).end)}`, ...o(m && num(m.now), m && num(c.total)), ...q(l && num(l.reqs.now), l && num(l.now))])]));
        };
        const names = [...new Set([...(c ? c.rows.map((x) => x.buyer || '') : []), ...(r ? r.rows.map((x) => x.buyer || '') : [])])]; const by = names.map((b) => { const O = c ? c.rows.filter((x) => (x.buyer || '') === b) : [], L = r ? r.rows.filter((x) => (x.buyer || '') === b) : []; return { b, o: O.length, v: O.reduce((s, x) => s + (x.sar || 0), 0), q: new Set(L.map((x) => x.req)).size, l: L.length }; }).sort((a, b) => b.v - a.v || b.l - a.l);
        const shared = r ? by.reduce((s, x) => s + x.q, 0) - r.nReq : 0;
        const buyers = card('By buyer', shared ? `Requisitions add up to ${r.nReq + shared}, not ${r.nReq}, because some are split between buyers.` : null, small(['Buyer', 'Orders', 'Value (SAR)', 'Requisitions', 'PR lines'], [...by.map((x) => [x.b || 'No buyer yet', num(x.o), num(x.v), num(x.q), num(x.l)]), strong(['Total', num(c ? c.n : 0), num(c ? c.total : 0), num(r ? r.nReq : 0), num(r ? r.n : 0)])]));
        el.append(h('div', { class: m || l ? 'grid half' : 'grid', style: 'margin-bottom:12px;align-items:start' }, m || l ? moved() : null, buyers));
        const sp = series('po').filter((s) => !po || s.end <= po.end), sr = series('pr').filter((s) => !pr || s.end <= pr.end); const trend = sp.length > 1 || sr.length > 1;
        if (trend) el.append(h('div', { class: 'grid half', style: 'margin-bottom:12px' }, card('Value waiting for approval by week (SAR)', null, h('div', { class: 'chart', id: 'c1' })), card('Orders and requisitions waiting by week', null, h('div', { class: 'chart', id: 'c2' }))));
        const oc = (x) => [{ k: 'order', label: 'PO', l: 1 }, { k: 'supplier', label: 'Supplier', l: 1, cls: 'wrap' }, { k: 'desc', label: 'What for', l: 1, cls: 'wrap', fmt: (v) => h('span', { dir: 'auto' }, v) }, { k: 'buyer', label: 'Buyer', l: 1 }, { k: 'sar', label: 'Value (SAR)', fmt: num }, { k: 'age', label: x, fmt: age }];
        if (c) { const big = [...c.rows].sort((a, b) => b.sar - a.sar).slice(0, 5); const v = big.reduce((s, x) => s + x.sar, 0); if (big.length) el.append(h('div', { style: 'margin-bottom:12px' }, card('Largest orders waiting', `These ${big.length} are ${c.total ? Math.round((v / c.total) * 100) : 0}% of the value waiting.`, LM.table(oc('Waiting'), big, { sort: 'sar' })))); }
        if (r && r.unassigned) el.append(h('div', { style: 'margin-bottom:12px' }, card('Requisitions with no buyer yet', null, LM.table([{ k: 'req', label: 'PR', l: 1 }, { k: 'items', label: 'Items', l: 1, cls: 'wrap' }, { k: 'n', label: 'Lines', fmt: num }, { k: 'requester', label: 'Requester', l: 1 }, { k: 'location', label: 'Deliver to', l: 1, cls: 'wrap' }, { k: 'age', label: 'Waiting', fmt: age }],
          [...new Set(r.rows.filter((x) => !x.buyer).map((x) => x.req))].map((q) => { const L = r.rows.filter((x) => x.req === q && !x.buyer); return { ...L[0], n: L.length, items: [...new Set(L.map((x) => x.desc))].join(', ') }; }), { sort: 'age' }))));
        if (m && m.gone.length) el.append(h('div', { style: 'margin-bottom:12px' }, card(`Orders no longer pending since ${day(m.since)}`, `${num(m.gone.length)} orders, SAR ${num(m.sum(m.gone))}. Approved, rejected or cancelled.`, h('div', { style: 'max-height:360px;overflow:auto' }, LM.table(oc(`Waiting on ${day(m.since)}`), m.gone, { sort: 'sar' })))));
        if (meet.some((x) => LM.week && x.week === LM.week.selected)) el.append(meetingsCard(true)); else if (po && po.data.meetings) el.append(meetNote(po));
        if (trend) setTimeout(() => { if (!el.isConnected) return; barChart(el.querySelector('#c1'), sp.map((s) => day(s.end)), sp.map((s) => poC(s).total), false, compact);
          const ends = [...new Set([...sp, ...sr].map((s) => s.end))].sort(); const at = (S, f) => ends.map((e) => { const s = S.find((x) => x.end === e); return s ? f(s) : null; }); const line = (label, data, col) => ({ label, data, borderColor: col, backgroundColor: col, borderWidth: 2, tension: 0, pointRadius: 3, spanGaps: true });
          LM.chart(el.querySelector('#c2'), { type: 'line', data: { labels: ends.map(day), datasets: [line('Orders (POs)', at(sp, (s) => s.data.rows.length), LM.css('--accent')), line('Requisitions (PRs)', at(sr, (s) => new Set(s.data.rows.map((x) => x.req)).size), LM.css('--ly'))] }, options: { plugins: { legend: { position: 'bottom' } }, scales: { y: { beginAtZero: true } } } }); });
        return el;
      }
      const meetNote = (s) => h('div', { class: 'banner', style: 'margin-bottom:12px' }, s.data.meetings.had ? `${s.data.meetings.by} reported supplier meetings on ${day(s.end)}, but the file does not say what was discussed. Add it under Supplier meetings.` : `No supplier meetings, reported by ${s.data.meetings.by} on ${day(s.end)}.`);

      /* ---------- Pending POs ---------- */
      function poTab() {
        const s = cur('po'); if (!s) return none('po'); const c = poC(s); const m = move('po'); if (m) { const old = new Set(m.kept.map(poKey)); c.rows.forEach((x) => (x.since = old.has(x.order) ? 'Still waiting' : 'New')); } const f = { ...fx(), ...(s.fx || {}) };
        const fxBox = h('div', { class: 'card', style: 'margin-bottom:12px' }, h('h3', {}, 'Exchange rates (SAR per 1 unit)'), h('div', { class: 'builder' }, Object.keys(f).filter((k) => k !== 'SAR').map((k) => h('label', {}, k, h('input', { type: 'number', step: 'any', value: f[k], 'data-cur': k, style: 'width:120px;padding:5px;border:1px solid var(--line);border-radius:8px' }))),
          h('button', { class: 'btn small', onclick: async () => { const t = { ...tpl, fx: { ...(tpl.fx || {}) } }; fxBox.querySelectorAll('input[data-cur]').forEach((i) => (t.fx[i.dataset.cur] = +i.value)); await LM.db.put('templates', t); const upd = { ...s, fx: { ...(s.fx || {}), ...t.fx } }; await LM.db.put('datasets', upd); LM.toast('Rates saved'); reload(); } }, 'Save rates')), h('div', { class: 'sub' }, 'Used only to show one SAR total. Original currency amounts are always kept in the table.'));
        const cols = [{ k: 'order', label: 'PO', l: 1 }, { k: 'supplier', label: 'Supplier', l: 1, cls: 'wrap' }, { k: 'buyer', label: 'Buyer', l: 1 }, { k: 'amount', label: 'Amount', fmt: num2 }, { k: 'currency', label: 'Cur.', l: 1 }, { k: 'sar', label: 'SAR', fmt: (v) => (v == null ? '–' : num(v)) }, { k: 'created', label: 'Created', l: 1 }, { k: 'age', label: 'Age', fmt: age }, m ? { k: 'since', label: `Since ${day(m.since)}`, l: 1, fmt: (v) => h('span', { class: v === 'New' ? 'pill new' : 'pill' }, v) } : null, { k: 'req', label: 'PR', l: 1 }, { k: 'desc', label: 'Description', l: 1, cls: 'wrap' }].filter(Boolean);
        const search = h('input', { type: 'search', placeholder: 'Search PO, supplier, description…' }); const tbl = LM.table(cols, c.rows, { sort: 'age' });
        search.oninput = () => tbl.redraw(c.rows.filter((r) => [r.order, r.supplier, r.desc, r.buyer, r.req, r.since].join(' ').toLowerCase().includes(search.value.toLowerCase())));
        const el = h('div', {}, h('div', { class: 'tools' }, picker('po'), h('span', { class: 'sub' }, `As of ${s.end} · ${s.fileName}`)),
          h('div', { class: 'grid kpis' }, kpi('Pending orders', num(c.n), 'all “Pending Approval”'), kpi('Total value (SAR)', num(c.total), c.byCur.map((x) => `${x.name} ${compact(x.value)}`).join(' · ')), kpi('Average age', c.avgAge == null ? '–' : Math.round(c.avgAge) + ' days', `${c.over90} older than 90 days`), kpi('Oldest', c.oldest ? c.oldest.age + ' days' : '–', c.oldest ? `${c.oldest.order} · ${c.oldest.supplier}` : '')),
          h('div', { class: 'grid half', style: 'margin-bottom:12px' }, h('div', { class: 'card' }, h('h3', {}, 'Orders by age'), h('div', { class: 'chart', id: 'c1' })), h('div', { class: 'card' }, h('h3', {}, 'Value waiting by buyer (SAR)'), h('div', { class: 'chart', id: 'c2' }))),
          h('div', { class: 'card', style: 'margin-bottom:12px' }, h('h3', {}, 'Top suppliers by value waiting (SAR)'), h('div', { class: 'chart', id: 'c3' })),
          h('div', { class: 'tools' }, search, h('button', { class: 'btn small', onclick: () => LM.csv(cols, c.rows, `pending-pos-${s.end}.csv`) }, 'Export CSV')), tbl, h('div', { style: 'height:12px' }), fxBox);
        setTimeout(() => { barChart(el.querySelector('#c1'), c.buckets.map((b) => b.name), c.buckets.map((b) => b.n)); barChart(el.querySelector('#c2'), c.buyers.map((b) => b.name), c.buyers.map((b) => b.value), true, compact); const t = c.suppliers.slice(0, 10); barChart(el.querySelector('#c3'), t.map((b) => b.name.slice(0, 34)), t.map((b) => b.value), true, compact); }); return el;
      }

      /* ---------- Pending PRs ---------- */
      function prTab() {
        const s = cur('pr'); if (!s) return none('pr'); const c = P.computePR(s, poReqs()); const m = move('pr'); if (m) { const a = new Set(m.reqs.kept.map((x) => x.req)), b = new Set(m.kept.map(lineKey)); c.reqs.forEach((x) => (x.since = a.has(x.req) ? 'Still waiting' : 'New')); c.rows.forEach((x) => (x.since = b.has(lineKey(x)) ? 'Still waiting' : 'New')); }
        const since = m ? [{ k: 'since', label: `Since ${day(m.since)}`, l: 1, fmt: (v) => h('span', { class: v === 'New' ? 'pill new' : 'pill' }, v) }] : [];
        const rq = [{ k: 'req', label: 'PR', l: 1 }, { k: 'lines', label: 'Lines', fmt: num }, { k: 'created', label: 'Created', l: 1 }, { k: 'age', label: 'Age', fmt: age }, ...since, { k: 'buyer', label: 'Buyer', l: 1 }, { k: 'requester', label: 'Requester', l: 1 }, { k: 'location', label: 'Deliver to', l: 1, cls: 'wrap' }, { k: 'group', label: 'Category', l: 1, cls: 'wrap' }, { k: 'poPending', label: 'PO waiting approval', l: 1, fmt: (v) => (v ? h('span', { class: 'pill new' }, 'Yes') : '') }];
        const ln = [{ k: 'req', label: 'PR', l: 1 }, { k: 'line', label: 'Line', fmt: num }, { k: 'item', label: 'Item', l: 1 }, { k: 'desc', label: 'Description', l: 1, cls: 'wrap' }, { k: 'qty', label: 'Quantity', fmt: num }, { k: 'uom', label: 'Unit', l: 1 }, { k: 'buyer', label: 'Buyer', l: 1, fmt: (v) => v || h('span', { class: 'down' }, 'unassigned') }, { k: 'requester', label: 'Requester', l: 1 }, { k: 'location', label: 'Deliver to', l: 1, cls: 'wrap' }, { k: 'category', label: 'Category', l: 1, cls: 'wrap', fmt: cat }, { k: 'created', label: 'Created', l: 1 }, { k: 'age', label: 'Age', fmt: age }, ...since];
        const data = prView === 'Requisitions' ? c.reqs : c.rows; const cols = prView === 'Requisitions' ? rq : ln;
        const search = h('input', { type: 'search', placeholder: 'Search…' }); const tbl = LM.table(cols, data, { sort: 'age' });
        search.oninput = () => tbl.redraw(data.filter((r) => Object.values(r).filter((v) => typeof v !== 'object').join(' ').toLowerCase().includes(search.value.toLowerCase())));
        const el = h('div', {}, h('div', { class: 'tools' }, picker('pr'), h('span', { class: 'sub' }, `As of ${s.end} · ${s.fileName}`)),
          h('div', { class: 'grid kpis' }, kpi('Pending requisitions', num(c.nReq), `${num(c.n)} lines`), kpi('No buyer assigned', c.unassignedReq, `${c.unassigned} lines`), kpi('Older than 90 days', c.over90Req, 'requisitions'), kpi('Oldest', c.oldest ? c.oldest.age + ' days' : '–', c.oldest ? c.oldest.req : ''), kpi('Already have a PO waiting approval', c.withPO, 'requisitions')),
          h('div', { class: 'grid half', style: 'margin-bottom:12px' }, h('div', { class: 'card' }, h('h3', {}, 'Requisitions by age'), h('div', { class: 'chart', id: 'c1' })), h('div', { class: 'card' }, h('h3', {}, 'Lines by buyer'), h('div', { class: 'chart', id: 'c2' }))),
          h('div', { class: 'grid half', style: 'margin-bottom:12px' }, h('div', { class: 'card' }, h('h3', {}, 'Lines by category group'), h('div', { class: 'chart', id: 'c3' })), h('div', { class: 'card' }, h('h3', {}, 'Lines by deliver-to location'), h('div', { class: 'chart', id: 'c4' }))),
          h('div', { class: 'subtabs' }, ['Requisitions', 'Lines'].map((v) => h('button', { class: v === prView ? 'on' : '', onclick: () => { prView = v; draw(); } }, v))),
          h('div', { class: 'tools' }, search, h('span', { class: 'sub' }, 'Quantities are never added across different units.'), h('button', { class: 'btn small', onclick: () => LM.csv(cols, data, `pending-prs-${s.end}.csv`) }, 'Export CSV')), tbl);
        setTimeout(() => { barChart(el.querySelector('#c1'), c.buckets.map((b) => b.name), c.buckets.map((b) => b.n)); barChart(el.querySelector('#c2'), c.buyers.map((b) => b.name), c.buyers.map((b) => b.n), true); barChart(el.querySelector('#c3'), c.groups.slice(0, 8).map((b) => b.name.slice(0, 28)), c.groups.slice(0, 8).map((b) => b.n), true); barChart(el.querySelector('#c4'), c.locations.map((b) => b.name.slice(0, 28)), c.locations.map((b) => b.n), true); }); return el;
      }

      function uploads() {
        const l = sets.slice().sort((a, b) => (a.uploadedAt < b.uploadedAt ? 1 : -1));
        return h('div', { class: 'card' }, h('h3', {}, 'Uploaded procurement snapshots'), h('table', { class: 't' }, h('thead', {}, h('tr', {}, ['Report', 'As of', 'Rows', 'File', 'Uploaded', ''].map((t) => h('th', { class: 'l' }, t)))),
          h('tbody', {}, l.map((s) => h('tr', {}, h('td', { class: 'l' }, T[s.type].label), h('td', { class: 'l' }, s.end), h('td', { class: 'l' }, s.data.rows.length), h('td', { class: 'l' }, s.fileName), h('td', { class: 'l' }, s.uploadedAt.slice(0, 16).replace('T', ' ')),
            h('td', {}, LM.dlButton(s), ' ', h('button', { class: 'btn small danger', onclick: async () => { if (await LM.ask(`Delete this ${T[s.type].label} snapshot (${s.end})?`)) { await LM.db.del('datasets', s.id); reload(); } } }, 'Delete')))))));
      }
      await reload();
    },
  };
})();

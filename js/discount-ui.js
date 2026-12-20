/* Discount report tab: upload -> review -> store -> every discount by type, branch and day, and staff usage per branch. */
(function () {
  const LM = window.LM; const { h, num } = LM; const X = LM.discount; LM.depts = LM.depts || {};
  const kpi = (l, v, d) => h('div', { class: 'card kpi' }, h('div', { class: 'l' }, l), h('div', { class: 'v' }, v), h('div', { class: 'd' }, d));
  const card = (t, ...k) => h('div', { class: 'card', style: 'margin-bottom:12px' }, t ? h('h3', {}, t) : null, ...k);
  const sar = (v) => (v == null ? '–' : (+v).toLocaleString('en-US', { maximumFractionDigits: 0 }));
  const sar2 = (v) => (v == null ? '–' : (+v).toLocaleString('en-US', { maximumFractionDigits: 2 }));
  const pc = (v, d = 2) => (v == null || !isFinite(v) ? '–' : (v * 100).toFixed(d) + '%');
  const dow = (d) => ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][new Date(d + 'T00:00:00Z').getUTCDay()];
  function modal(title, subtitle, ...kids) {
    const ov = h('div', { class: 'overlay' }); const close = () => ov.remove(); ov.onclick = (e) => { if (e.target === ov) close(); };
    ov.append(h('div', { class: 'modal', style: 'width:min(1000px,100%)' }, h('div', { class: 'mh' }, h('h3', {}, title), subtitle ? h('div', { class: 'sub' }, subtitle) : null), h('div', { class: 'mb' }, ...kids), h('div', { class: 'mf' }, h('div', { class: 'spacer' }), h('button', { class: 'btn primary', onclick: close }, 'Close'))));
    document.body.append(ov);
  }
  // a searchable table; `onRow` opens the detail of a row
  function searchTable(cols, rows, o) {
    const tbl = LM.table(cols, rows, o); const cnt = h('span', { class: 'sub' }, `${num(rows.length)} ${o.what || 'rows'}`);
    const inp = h('input', { type: 'search', class: 'sel', placeholder: o.placeholder || 'Search…', oninput: () => { const t = inp.value.toLowerCase(); const x = rows.filter((r) => !t || o.text(r).toLowerCase().includes(t)); tbl.redraw(x); cnt.textContent = `${num(x.length)} ${o.what || 'rows'}`; } });
    return h('div', {}, h('div', { class: 'tools' }, inp, cnt, o.csv ? h('button', { class: 'btn small', onclick: () => LM.csv(cols, rows, o.csv) }, 'Export CSV') : null), tbl);
  }

  LM.depts.discount = {
    id: 'discount', label: 'Discount report',
    async mount(panel) {
      let sets = [], cur = null, sub = 'Summary';
      const reload = async () => { sets = (await LM.db.all('datasets')).filter((d) => d.dept === 'discount').sort((a, b) => (a.end < b.end ? 1 : -1)); if (!sets.find((s) => s.id === cur)) cur = sets[0] ? sets[0].id : null; draw(); };

      async function upload(file) {
        let rf; try { rf = await LM.readFile(file); } catch (e) { return LM.say(e.message); }
        const res = X.analyze(rf.wb, rf.name, rf.hash, sets); const D = res.ds && res.ds.data;
        const tot = D ? D.rows.reduce((t, r) => ({ g: t.g + r[3], d: t.d + r[4] }), { g: 0, d: 0 }) : null;
        LM.review({ title: `Review before processing: ${rf.name}`, issues: res.issues,
          facts: D ? [['Period', `${res.ds.start} → ${res.ds.end}`], ['Branches', D.stores.length], ['Discount types', D.types.filter((t) => t !== X.NONE).length], ['Gross sales (SAR)', sar(tot.g)], ['Discount (SAR)', sar(tot.d)]] : [['Report', 'Not recognised']],
          approveLabel: res.ds && sets.some((s) => s.start === res.ds.start && s.end === res.ds.end) ? 'Approve & replace existing' : 'Approve & process',
          onApprove: async () => { if (!res.ds || res.issues.some((i) => i.level === 'error')) throw new Error('Fix the errors first.'); const d = res.ds;
            const old = sets.find((s) => s.start === d.start && s.end === d.end); if (old) { await LM.db.put('history', { ...old, id: LM.uid(), replacedAt: new Date().toISOString() }); await LM.db.del('datasets', old.id); }
            const rec = { id: LM.uid(), dept: 'discount', type: 'discount', start: d.start, end: d.end, fileName: rf.name, hash: rf.hash, uploadedAt: new Date().toISOString(), data: d.data };
            await LM.db.put('datasets', rec); cur = rec.id; sub = 'Summary'; LM.toast(`Discount report ${d.start} → ${d.end} processed`); await reload(); } });
      }

      const body = h('div');
      function draw() {
        LM.killCharts();
        const sel = sets.length > 1 ? h('select', { class: 'sel', onchange: (e) => { cur = e.target.value; draw(); } }, sets.map((s) => h('option', { value: s.id, selected: s.id === cur }, `${s.start} → ${s.end}`))) : null;
        panel.replaceChildren(h('div', { class: 'head' }, h('h2', {}, 'Discount report'), sel, h('div', { class: 'spacer' }), LM.filePicker(upload, 'Upload Discount Report (.xlsx)')), body);
        LM.dropZone(panel, upload);
        const ds = sets.find((s) => s.id === cur);
        if (!ds) return body.replaceChildren(h('div', { class: 'empty' }, h('h3', {}, 'No discount report uploaded yet'), h('p', { class: 'sub' }, 'Drop the POS Discount Report (.xlsx) here: Store, Discount type, Accounting day, Gross Sales before and after discount, Discount amount, Number of items.')));
        const tabs = ['Summary', 'Discount types', 'Branches', 'Staff usage', 'All rows', 'Uploads']; if (!tabs.includes(sub)) sub = 'Summary';
        body.replaceChildren(h('div', { class: 'sub', style: 'margin-bottom:8px' }, `${ds.data.title} · ${ds.start} → ${ds.end} · ${ds.fileName} · uploaded ${ds.uploadedAt.slice(0, 16).replace('T', ' ')}`),
          h('div', { class: 'subtabs' }, tabs.map((t) => h('button', { class: t === sub ? 'on' : '', onclick: () => { sub = t; draw(); } }, t))),
          { Summary: summary, 'Discount types': typesView, Branches: branches, 'Staff usage': staff, 'All rows': allRows, Uploads: uploads }[sub](ds, ds.data));
      }

      const disc = (D) => (r) => !X.isNone(D, r);
      const net = (D) => D.rows.reduce((t, r) => ({ g: t.g + r[3], d: t.d + r[4], n: t.n + r[5] }), { g: 0, d: 0, n: 0 });
      const storeGross = (D) => by(D, (r) => r[0]);
      const by = (D, f, pick) => X.by(D, f, pick);

      function summary(ds, D) {
        const T = net(D); const dd = [...by(D, (r) => r[1], disc(D)).entries()].map(([t, o]) => ({ name: D.types[t], ...o })).sort((a, b) => b.d - a.d);
        const dsum = dd.reduce((t, x) => ({ g: t.g + x.g, n: t.n + x.n }), { g: 0, n: 0 }); const S = net({ rows: D.rows.filter((r) => X.isStaff(D, r)) });
        const dayAll = by(D, (r) => r[2]), dayDisc = by(D, (r) => r[2], disc(D));
        const days = [...dayAll.entries()].map(([i, o]) => ({ day: D.days[i], dow: dow(D.days[i]), g: o.g, d: o.d, pct: o.g ? o.d / o.g : null, dn: (dayDisc.get(i) || {}).n || 0 })).sort((a, b) => (a.day < b.day ? -1 : 1));
        return h('div', {},
          h('div', { class: 'grid kpis' }, kpi('Gross sales before discount', `${sar(T.g)} SAR`, `${num(T.n)} items · ${D.stores.length} branches`), kpi('Discount given', `${sar(T.d)} SAR`, `${pc(T.g ? T.d / T.g : null)} of gross sales`),
            kpi('Sales with a discount', `${sar(dsum.g)} SAR`, `${pc(T.g ? dsum.g / T.g : null, 1)} of gross · ${num(dsum.n)} items`), kpi('Staff usage', `${sar(S.d)} SAR`, `${pc(T.d ? S.d / T.d : null, 1)} of all discount · ${num(S.n)} items`)),
          card('Discount types (largest first)', LM.table([{ k: 'name', label: 'Discount type', l: 1, cls: 'wrap' }, { k: 'd', label: 'Discount (SAR)', fmt: sar }, { k: 'sh', label: 'Share of discount', fmt: (v) => pc(v, 1) }, { k: 'g', label: 'Gross before (SAR)', fmt: sar }, { k: 'n', label: 'Items', fmt: num }],
            dd.slice(0, 12).map((x) => ({ ...x, sh: T.d ? x.d / T.d : null })), { sort: null }), h('div', { class: 'sub', style: 'margin-top:6px' }, `${dd.length} discount types in all; see Discount types for every one.`)),
          card('By day', LM.table([{ k: 'day', label: 'Date', l: 1 }, { k: 'dow', label: 'Day', l: 1 }, { k: 'g', label: 'Gross sales (SAR)', fmt: sar }, { k: 'd', label: 'Discount (SAR)', fmt: sar }, { k: 'pct', label: 'Discount %', fmt: (v) => pc(v) }, { k: 'dn', label: 'Discounted items', fmt: num }], days, { sort: null })));
      }

      function typeModal(D, t) {
        const sg = storeGross(D); const m = by(D, (r) => r[0], (r) => r[1] === t);
        const rows = [...m.entries()].map(([s, o]) => ({ name: D.stores[s], ...o, pct: sg.get(s).g ? o.d / sg.get(s).g : null })); const T = net({ rows: D.rows.filter((r) => r[1] === t) });
        modal(D.types[t], `${num(rows.length)} branches · ${sar2(T.d)} SAR discount on ${sar(T.g)} SAR · ${num(T.n)} items`,
          LM.table([{ k: 'name', label: 'Branch', l: 1, cls: 'wrap' }, { k: 'd', label: 'Discount (SAR)', fmt: sar2 }, { k: 'g', label: 'Gross before (SAR)', fmt: sar }, { k: 'n', label: 'Items', fmt: num }, { k: 'lines', label: 'Days used', fmt: num }, { k: 'pct', label: '% of branch gross', fmt: (v) => pc(v) }], rows, { sort: 'd' }));
      }
      function typesView(ds, D) {
        const T = net(D); const m = by(D, (r) => r[1], disc(D)); const br = new Map(); D.rows.forEach((r) => { if (!br.has(r[1])) br.set(r[1], new Set()); br.get(r[1]).add(r[0]); });
        const rows = [...m.entries()].map(([t, o]) => ({ t, name: D.types[t], ...o, sh: T.d ? o.d / T.d : null, rate: o.g ? o.d / o.g : null, nb: br.get(t).size, staff: X.STAFF.test(D.types[t]) ? 'Staff' : '' }));
        return card(`Every discount type (${rows.length})`, searchTable([{ k: 'name', label: 'Discount type', l: 1, cls: 'wrap' }, { k: 'staff', label: '', l: 1 }, { k: 'd', label: 'Discount (SAR)', fmt: sar2 }, { k: 'sh', label: 'Share of discount', fmt: (v) => pc(v, 1) }, { k: 'g', label: 'Gross before (SAR)', fmt: sar }, { k: 'rate', label: 'Discount rate', fmt: (v) => pc(v, 1) }, { k: 'n', label: 'Items', fmt: num }, { k: 'nb', label: 'Branches', fmt: num }],
          rows, { sort: 'd', what: 'types', placeholder: 'Search discount type…', text: (r) => r.name, csv: `discount-types-${ds.start}.csv`, onRow: (r) => typeModal(D, r.t), rowTitle: 'Click to see this discount by branch' }),
          h('div', { class: 'sub', style: 'margin-top:6px' }, 'Click a discount type to see it by branch. Discount rate = discount ÷ gross sales before discount on those items. A type made of several names (e.g. “Free Hot Mug, promotion new Mug”) is a bill that had all of them.'));
      }

      function branchModal(D, s) {
        const rows = D.rows.filter((r) => r[0] === s); const T = net({ rows }); const dr = rows.filter((r) => !X.isNone(D, r)); const S = net({ rows: rows.filter((r) => X.isStaff(D, r)) });
        const tt = [...by({ rows }, (r) => r[1], disc(D)).entries()].map(([t, o]) => ({ name: D.types[t], ...o, sh: T.d ? o.d / T.d : null }));
        const dd = [...by({ rows }, (r) => r[2]).entries()].map(([i, o]) => ({ day: D.days[i], dow: dow(D.days[i]), ...o, pct: o.g ? o.d / o.g : null })).sort((a, b) => (a.day < b.day ? -1 : 1));
        modal(D.stores[s], '',
          h('div', { class: 'grid kpis' }, kpi('Gross sales', `${sar(T.g)} SAR`, `${num(T.n)} items`), kpi('Discount', `${sar2(T.d)} SAR`, `${pc(T.g ? T.d / T.g : null)} of gross sales`), kpi('Staff usage', `${sar2(S.d)} SAR`, `${num(S.n)} items`), kpi('Discount types used', num(tt.length), `${num(dr.length)} type-days`)),
          card('By discount type', LM.table([{ k: 'name', label: 'Discount type', l: 1, cls: 'wrap' }, { k: 'd', label: 'Discount (SAR)', fmt: sar2 }, { k: 'sh', label: 'Share', fmt: (v) => pc(v, 1) }, { k: 'g', label: 'Gross before (SAR)', fmt: sar }, { k: 'n', label: 'Items', fmt: num }, { k: 'lines', label: 'Days used', fmt: num }], tt, { sort: 'd' })),
          card('By day', LM.table([{ k: 'day', label: 'Date', l: 1 }, { k: 'dow', label: 'Day', l: 1 }, { k: 'g', label: 'Gross sales (SAR)', fmt: sar }, { k: 'd', label: 'Discount (SAR)', fmt: sar2 }, { k: 'pct', label: 'Discount %', fmt: (v) => pc(v) }], dd, { sort: null })),
          card('Every discount line', LM.table([{ k: 'day', label: 'Date', l: 1 }, { k: 'type', label: 'Discount type', l: 1, cls: 'wrap' }, { k: 'g', label: 'Gross before', fmt: sar2 }, { k: 'd', label: 'Discount', fmt: sar2 }, { k: 'a', label: 'After discount', fmt: sar2 }, { k: 'n', label: 'Items', fmt: num }],
            dr.map((r) => ({ day: D.days[r[2]], type: D.types[r[1]], g: r[3], d: r[4], a: r[3] - r[4], n: r[5] })), { sort: 'day', dir: 1 })));
      }
      function branches(ds, D) {
        const all = by(D, (r) => r[0]), dsc = by(D, (r) => r[0], disc(D)), stf = by(D, (r) => r[0], (r) => X.isStaff(D, r)); const nt = new Map(); D.rows.forEach((r) => { if (X.isNone(D, r)) return; if (!nt.has(r[0])) nt.set(r[0], new Set()); nt.get(r[0]).add(r[1]); });
        const rows = [...all.entries()].map(([s, o]) => { const d = dsc.get(s) || { g: 0, d: 0, n: 0 }, f = stf.get(s) || { d: 0, n: 0 }; return { s, name: D.stores[s], g: o.g, d: o.d, pct: o.g ? o.d / o.g : null, dg: d.g, dn: d.n, sd: f.d, sn: f.n, nt: nt.has(s) ? nt.get(s).size : 0 }; });
        const T = net(D);
        return card(`Discount by branch (${rows.length})`, searchTable([{ k: 'name', label: 'Branch', l: 1, cls: 'wrap' }, { k: 'g', label: 'Gross sales (SAR)', fmt: sar }, { k: 'd', label: 'Discount (SAR)', fmt: sar2 }, { k: 'pct', label: 'Discount %', fmt: (v) => h('b', { style: v > (T.g ? (2 * T.d) / T.g : 1) ? 'color:var(--bad)' : '' }, pc(v)) }, { k: 'dg', label: 'Discounted sales (SAR)', fmt: sar }, { k: 'dn', label: 'Discounted items', fmt: num }, { k: 'sd', label: 'Staff usage (SAR)', fmt: sar2 }, { k: 'nt', label: 'Types used', fmt: num }],
          rows, { sort: 'd', what: 'branches', placeholder: 'Search branch…', text: (r) => r.name, csv: `discount-branches-${ds.start}.csv`, onRow: (r) => branchModal(D, r.s), rowTitle: 'Click to see this branch in detail' }),
          h('div', { class: 'sub', style: 'margin-top:6px' }, `Click a branch for its discounts by type and day and every discount line. Discount % = discount ÷ gross sales before discount (network ${pc(T.g ? T.d / T.g : null)}); red = twice the network rate or more.`));
      }

      function staffModal(D, s) {
        const rows = D.rows.filter((r) => r[0] === s && X.isStaff(D, r)).map((r) => ({ day: D.days[r[2]], dow: dow(D.days[r[2]]), type: D.types[r[1]], g: r[3], d: r[4], a: r[3] - r[4], n: r[5] })); const T = net({ rows: D.rows.filter((r) => r[0] === s && X.isStaff(D, r)) });
        modal(`${D.stores[s]} · staff usage`, `${sar2(T.d)} SAR discount on ${sar2(T.g)} SAR · ${num(T.n)} items`,
          LM.table([{ k: 'day', label: 'Date', l: 1 }, { k: 'dow', label: 'Day', l: 1 }, { k: 'type', label: 'Discount type', l: 1, cls: 'wrap' }, { k: 'g', label: 'Gross before', fmt: sar2 }, { k: 'd', label: 'Discount', fmt: sar2 }, { k: 'a', label: 'Paid', fmt: sar2 }, { k: 'n', label: 'Items', fmt: num }], rows, { sort: 'day', dir: 1 }));
      }
      function staff(ds, D) {
        const st = D.types.filter((t) => X.STAFF.test(t)); const grp = (i) => (/staff\s*usage/i.test(D.types[i]) ? 'a' : 'e'); const sg = storeGross(D); // two columns: Staff Usage Auto, and Employee Usage (with any discount combined with it)
        const per = new Map(); D.rows.forEach((r) => { if (!X.isStaff(D, r)) return; const o = per.get(r[0]) || { s: r[0], name: D.stores[r[0]], d: 0, g: 0, n: 0, days: new Set() }; o.d += r[4]; o.g += r[3]; o.n += r[5]; o.days.add(r[2]); const k = grp(r[1]); o['d' + k] = (o['d' + k] || 0) + r[4]; o['n' + k] = (o['n' + k] || 0) + r[5]; per.set(r[0], o); });
        const rows = [...per.values()].map((o) => ({ ...o, nd: o.days.size, pct: sg.get(o.s).g ? o.d / sg.get(o.s).g : null, perDay: o.days.size ? o.n / o.days.size : null }));
        const T = net({ rows: D.rows.filter((r) => X.isStaff(D, r)) }); const N = net(D);
        const tcols = [['a', 'Staff Usage Auto'], ['e', 'Employee Usage 30%']].flatMap(([k, t]) => [{ k: 'd' + k, label: `${t} (SAR)`, fmt: (v) => (v ? sar2(v) : '–') }, { k: 'n' + k, label: `${t} items`, fmt: (v) => (v ? num(v) : '–') }]);
        return h('div', {},
          h('div', { class: 'grid kpis' }, kpi('Staff discount', `${sar2(T.d)} SAR`, `${pc(N.d ? T.d / N.d : null, 1)} of all discount`), kpi('Items', num(T.n), `gross before ${sar(T.g)} SAR`), kpi('Branches', `${rows.length} of ${D.stores.length}`, 'with staff usage'), kpi('Share of gross sales', pc(N.g ? T.d / N.g : null), 'staff discount ÷ network gross')),
          card('Staff usage by branch', searchTable([{ k: 'name', label: 'Branch', l: 1, cls: 'wrap' }, { k: 'd', label: 'Staff discount (SAR)', fmt: sar2 }, { k: 'n', label: 'Items', fmt: num }, ...tcols, { k: 'nd', label: 'Days used', fmt: num }, { k: 'perDay', label: 'Items / day used', fmt: (v) => (v == null ? '–' : v.toFixed(1)) }, { k: 'pct', label: '% of branch gross', fmt: (v) => pc(v) }],
            rows, { sort: 'd', what: 'branches', placeholder: 'Search branch…', text: (r) => r.name, csv: `staff-usage-${ds.start}.csv`, onRow: (r) => staffModal(D, r.s), rowTitle: 'Click to see this branch day by day' }),
            h('div', { class: 'sub', style: 'margin-top:6px' }, `Staff usage = the discount types ${st.map((t) => `“${t}”`).join(', ')}; a bill with Employee Usage and another discount counts under Employee Usage 30%. Corporate staff deals such as STC or CITC employees are customers and are not counted here. Click a branch to see its staff usage day by day.`)));
      }

      function allRows(ds, D) {
        const rows = D.rows.filter(disc(D)).map((r) => ({ day: D.days[r[2]], store: D.stores[r[0]], type: D.types[r[1]], g: r[3], d: r[4], a: r[3] - r[4], n: r[5] }));
        return card(`Every discount line (${num(rows.length)})`, searchTable([{ k: 'day', label: 'Date', l: 1 }, { k: 'store', label: 'Branch', l: 1, cls: 'wrap' }, { k: 'type', label: 'Discount type', l: 1, cls: 'wrap' }, { k: 'g', label: 'Gross before', fmt: sar2 }, { k: 'd', label: 'Discount', fmt: sar2 }, { k: 'a', label: 'After discount', fmt: sar2 }, { k: 'n', label: 'Items', fmt: num }],
          rows, { sort: 'd', limit: 500, what: 'lines', placeholder: 'Search branch, discount type or date…', text: (r) => `${r.store} ${r.type} ${r.day}`, csv: `discount-lines-${ds.start}.csv` }), h('div', { class: 'sub', style: 'margin-top:6px' }, 'One line per branch, discount type and day. The 500 largest matching lines are shown; Export CSV has them all.'));
      }

      function uploads() {
        return card('Uploaded discount reports', LM.table([{ k: 'start', label: 'Period', l: 1, fmt: (v, r) => `${r.start} → ${r.end}` }, { k: 'fileName', label: 'File', l: 1 }, { k: 'uploadedAt', label: 'Uploaded', l: 1, fmt: (v) => v.slice(0, 16).replace('T', ' ') },
          { k: 'x', label: '', fmt: (v, r) => h('span', { style: 'white-space:nowrap' }, LM.dlButton(r), ' ', h('button', { class: 'btn small danger', onclick: async () => { if (await LM.ask(`Delete the discount report ${r.start} → ${r.end}?`)) { await LM.db.del('datasets', r.id); reload(); } } }, 'Delete')) }], sets, { sort: 'start' }));
      }
      await reload();
    },
  };
})();

/* Sales > Mugs, table "Mugs by store": Store | Mug | Qty | Value, from the mugs-sold-by-store export of the week.
   Mug stock is no longer shown here: stock on hand is the warehouse's, in Warehouse > Mugs. */
(function () {
  const LM = window.LM; const { h } = LM; const n0 = (v) => Math.round(v).toLocaleString('en-US');
  const bkey = (name) => { const m = /^B\s*0*(\d+)/i.exec(String(name).trim()); return m ? 'B' + m[1] : null; };
  // area manager / ROM of some stores, as given by the owner (22 Nov 2026)
  const EXTRA = { B13: { am: 'Khalid Anwar', rom: 'Mahmoud Samy' }, B54: { am: 'Khalid Anwar', rom: 'Mahmoud Samy' }, B05: { am: 'Irfan', rom: 'Irfan' }, B11: { am: 'Irfan', rom: 'Irfan' }, EVENT: { am: 'Nasser', rom: 'Nasser' } };
  const infoOf = (name) => EXTRA[bkey(name) || (/^\s*event\b/i.test(String(name)) ? 'EVENT' : '')] || null;

  /** day = the week's mugs-sold record (LM.mugdaily) */
  function card(day) {
    if (!day || !day.hasStores) return null;
    const C = LM.mugdaily.compute(day); const sold = new Map();
    C.byStore.forEach((r) => { const k = r.store + '|' + r.mug; const o = sold.get(k) || { store: r.store, mug: r.mug, qty: 0, value: 0 }; o.qty += r.qty; o.value += r.sales; sold.set(k, o); });
    const order = new Map(C.list.map((m, i) => [m.name, i]));
    const rows = [...sold.values()].filter((r) => r.qty || r.value).map((r) => { const i = infoOf(r.store); return { ...r, am: i ? i.am : '', rom: i ? i.rom : '' }; })
      .sort((a, b) => (a.store < b.store ? -1 : a.store > b.store ? 1 : (order.get(a.mug) ?? 999) - (order.get(b.mug) ?? 999)));
    const qtyTable = rows.reduce((a, r) => a + r.qty, 0);
    const recon = Math.abs(qtyTable - C.total) < 0.5 ? h('div', { class: 'sub', style: 'margin-top:4px' }, `✓ Every mug of the file is in this table: ${n0(qtyTable)} mugs = ${n0(C.total)} in the file.`)
      : h('div', { class: 'banner', style: 'margin-top:4px;background:var(--warn-bg);color:var(--warn)' }, `⚠ This table has ${n0(qtyTable)} mugs but the file has ${n0(C.total)}.`);
    const q = { s: '', store: '', max: 150 }; const body = h('tbody'); const cnt = h('span', { class: 'sub' }); const more = h('div', { style: 'margin-top:8px' });
    const draw = () => { const t = q.s.toLowerCase(); const list = rows.filter((d) => (!q.store || d.store === q.store) && (!t || (d.store + ' ' + d.mug).toLowerCase().includes(t))); const shown = list.slice(0, q.max); let last = null; // only the first rows are drawn so the page stays fast
      body.replaceChildren(...shown.map((d) => { const first = d.store !== last; last = d.store; return h('tr', { style: first ? 'border-top:2px solid var(--line)' : '' }, h('td', { class: 'l' }, first ? h('b', {}, d.store) : '', first && d.am ? h('div', { class: 'sub' }, `AM ${d.am} · ROM ${d.rom}`) : ''), h('td', { class: 'l' }, d.mug), h('td', {}, n0(d.qty)), h('td', {}, n0(d.value))); }));
      cnt.textContent = `${list.length} rows`;
      more.replaceChildren(...(list.length > shown.length ? [h('button', { class: 'btn small', onclick: () => { q.max += 300; draw(); } }, `Show 300 more (${list.length - shown.length} not shown yet)`), ' ', h('button', { class: 'btn small', onclick: () => { q.max = 1e9; draw(); } }, 'Show all')] : [])); };
    draw();
    const names = [...new Set(rows.map((d) => d.store))]; const cols = [{ k: 'store', label: 'Store' }, { k: 'mug', label: 'Mug' }, { k: 'qty', label: 'Qty sold' }, { k: 'value', label: 'Sales value (SAR)' }];
    return h('div', { class: 'card', style: 'margin-bottom:12px' }, h('div', { class: 'tools' }, h('h3', { style: 'margin:0' }, 'Mugs sold by store'), h('div', { class: 'spacer' }), h('input', { type: 'search', placeholder: 'Search store or mug…', oninput: (e) => { q.s = e.target.value; q.max = 150; draw(); } }), h('select', { class: 'sel', onchange: (e) => { q.store = e.target.value; q.max = 150; draw(); } }, h('option', { value: '' }, 'All stores'), ...names.map((n) => h('option', { value: n }, n))), cnt, h('button', { class: 'btn small', onclick: () => LM.csv(cols, rows, 'mugs-by-store.csv') }, 'Export CSV')),
      recon, h('div', { class: 'tscroll', style: 'max-height:560px;overflow:auto;margin-top:8px' }, h('table', { class: 't' }, h('thead', {}, h('tr', {}, h('th', { class: 'l' }, 'Store'), h('th', { class: 'l' }, 'Mug'), h('th', {}, 'Qty sold'), h('th', {}, 'Value (SAR)'))), body)), more,
      h('div', { class: 'sub', style: 'margin-top:6px' }, `From the “mugs sold” report ${day.start} → ${day.end}, per store. Mug stock on hand is in Warehouse → Mugs.`));
  }
  LM.mugsByStore = { card };
})();

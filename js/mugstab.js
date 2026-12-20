/* Warehouse > Mugs, “Mugs sold” section: built only from the mugs-sold-by-store export uploaded here (record: dept "sales", type "mugs-sales", one per week).
   Shown under the warehouse's own mug stock on hand. */
(function () {
  const LM = window.LM; const { h, num } = LM; const T_SALES = 'mugs-sales';
  const stamp = (d) => String(d.uploadedAt || '').slice(0, 16).replace('T', ' ');
  function create(env) {
    let sales = null;
    const weekEnd = () => (LM.week && LM.week.selected) || new Date().toISOString().slice(0, 10);
    const weekStart = () => new Date(Date.parse(weekEnd() + 'T00:00:00Z') - 6 * 864e5).toISOString().slice(0, 10);
    async function load() {
      const all = await LM.db.all('datasets'); sales = all.find((d) => d.dept === 'sales' && d.type === T_SALES) || null;
    }
    const replaceOld = async (old) => { if (old) { await LM.db.put('history', { ...old, id: LM.uid(), replacedAt: new Date().toISOString() }); await LM.db.del('datasets', old.id); } };

    /* ---- upload 1: mugs sold by store ---- */
    async function uploadSales(file) {
      let rf; try { rf = await LM.readFile(file); } catch (e) { return LM.say(e.message); }
      if (LM.hmPlus && LM.hmPlus.isFile(rf.wb)) return LM.say('This is the 1/2M+ Sales By Product file. Upload it in Sales → 1/2M+.');
      if (!LM.mugdaily.detect(rf.wb)) return LM.say('This is not the mugs-sold report (Store / Accounting day / Item group / Item / Sold with item / Net sales / Number of items).');
      const res = LM.mugdaily.parse(rf.wb, rf.name, sales ? [sales] : [], rf.hash); const ds = res.ds;
      if (ds && !ds.hasStores) res.issues.push({ level: 'error', msg: 'This file has no Store column. Upload the mugs-sold report that is split by store.' });
      const C = ds && ds.hasStores ? LM.mugdaily.compute(ds) : null; const stores = ds ? new Set(ds.rows.map((x) => x.store).filter(Boolean)).size : 0;
      const info = () => ({ title: `Review before processing: ${rf.name}`, issues: res.issues, facts: C ? [['Report', 'Mugs sold by store'], ['Period', `${ds.start} → ${ds.end}`], ['Stores', num(stores)], ['Mugs counted', num(C.total)], ['Net sales (SAR)', num(Math.round(C.totalSales))], ['Mug types', num(C.list.length)]] : [['Report', 'Not recognised']],
        approveLabel: sales ? 'Approve & replace this week’s file' : 'Approve & process', onCancel: () => {},
        onApprove: async () => { if (!ds || res.issues.some((i) => i.level === 'error')) throw new Error('Fix the errors first.'); await replaceOld(sales); await LM.db.put('datasets', { ...ds, id: LM.uid(), dept: 'sales', type: T_SALES, fileName: rf.name, hash: rf.hash, uploadedAt: new Date().toISOString() }); await load(); env.draw(); LM.toast('Mugs sold by store processed'); } });
      LM.review(info());
    }
    function box(title, step, rec, label, onFile, hint) {
      return h('div', { class: 'card', style: 'flex:1;min-width:300px' }, h('h3', {}, title),
        rec ? h('div', { class: 'sub', style: 'margin-bottom:8px' }, `${rec.fileName} · ${rec.start && rec.end ? rec.start + ' → ' + rec.end + ' · ' : ''}uploaded ${stamp(rec)}`) : h('div', { class: 'sub', style: 'margin-bottom:8px' }, hint),
        LM.viewOnly ? null : LM.filePicker(onFile, rec ? `Replace ${label}` : `Upload ${label}`, false, '.xlsx,.xls,.xlsm'));
    }
    function view() {
      const top = h('div', { style: 'display:flex;gap:12px;flex-wrap:wrap;margin-bottom:12px' }, box('Mugs sold, by store', 1, sales, 'mugs sales file', uploadSales, 'Upload the “mugs sold” export (Sales By Product, split by store and day). It must have a Store column.'));
      const el = h('div', {}, top, h('div', { class: 'sub', style: 'margin-bottom:10px' }, 'Mugs sold in the week you have open, from the mugs sold by store file.'));
      if (!sales) { el.append(h('div', { class: 'empty' }, h('h3', {}, 'Nothing uploaded yet'), h('p', { class: 'sub' }, 'Upload the mugs sold file above.'))); return el; }
      if (LM.mugsByStore) el.append(LM.mugsByStore.card(sales));
      if (LM.mugdaily) el.append(LM.mugdaily.card(sales, null, null));
      return el;
    }
    return { load, view, upload: uploadSales };
  }
  LM.mugsTab = { create };
})();

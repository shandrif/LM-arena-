/* Roasting → Packaging: stock of the bean packaging taken from the Warehouse report (inventory count, or the item
   classification sheet when the count is absent). Items are found by name, because the warehouse changed its item codes.
   Days of cover = stock ÷ average daily use, where use = the drops in stock between two different warehouse counts
   (rises are deliveries, so those gaps are left out). No DOM. */
(function (root) {
  const LM = (root.LM = root.LM || {});
  const N = (s) => String(s || '').toLowerCase().replace(/[\u2010-\u2015]/g, '-').replace(/\s+/g, ' ').trim();
  const ITEMS = [
    { key: 'b2c-eth', group: 'B2C 250G bags', label: 'B2C film roll Ethiopian 250G', re: /^b2c film roll ethiopian 250/ },
    { key: 'b2c-bra', group: 'B2C 250G bags', label: 'B2C film roll Brazilian 250G', re: /^b2c film roll brazilian 250/ },
    { key: 'b2c-col', group: 'B2C 250G bags', label: 'B2C film roll Colombian 250G', re: /^b2c film roll colombian 250/ },
    { key: 'b2c-bag', group: 'B2C 250G bags', label: 'B2C coffee bag 250G', re: /^b2c coffee bag 250/ },
    { key: 'zip', group: 'B2C 250G bags', label: 'Coffee bag with zipper', re: /^coffee bag with zipper/ },
    { key: 'b2c-ctn', group: 'B2C 250G bags', label: 'Carton for B2C 250G coffee bags', re: /^cart(o|oo)n for b2c/ },
    { key: 'ctn-roast', group: 'B2C 250G bags', label: 'Empty carton for roasted coffee', re: /^empty carton for roasted coffee/ },
    { key: 'b2b-eth', group: 'B2B 1kg bags', label: 'B2B film roll Ethiopian 1000G', re: /^b2b film roll ethiopian 1000/ },
    { key: 'b2b-bra', group: 'B2B 1kg bags', label: 'B2B film roll Brazilian 1000G', re: /^b2b film roll brazilian 1000/ },
    { key: 'b2b-col', group: 'B2B 1kg bags', label: 'B2B film roll Colombian 1000G', re: /^b2b film roll colombian 1000/ },
    { key: 'b2b-buff', group: 'B2B 1kg bags', label: 'B2B film roll Buff BG (coffee bean) 1000G', re: /^b2b film roll buff/ },
    { key: 'film-esp', group: 'Branch 1kg bags', label: 'Film roll Blue (Espresso)', re: /^film roll -? ?blue/ },
    { key: 'film-drip', group: 'Branch 1kg bags', label: 'Film roll Brown (Drip)', re: /^film roll -? ?brown/ },
    { key: 'bags', group: 'Branch 1kg bags', label: 'Coffee bags', re: /^coffee bags$/ },
    { key: 'ufo-filter', group: 'UFO drip filters', label: 'Round UFO coffee filter', re: /^round ufo coffee filter/ },
    { key: 'ufo-box', group: 'UFO drip filters', label: 'Coffee filter box', re: /^coffee filter box/ },
    { key: 'ufo-roll', group: 'UFO drip filters', label: 'Coffee filter outer bag roll', re: /^coffee filter outer bag roll/ },
    { key: 'ufo-ctn', group: 'UFO drip filters', label: 'UFO filter outer carton (white)', re: /^ufo filter coffee outer cart/ },
  ];
  const strip = (n) => N(n).replace(/,\s*(kg|pcs|pc|ltr|l)$/, '');
  const DAY = 86400000; const days = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / DAY);

  /** One warehouse report → {date, src, sig, items:{key:{soh, unit, lines:[{code,name,soh}]}}} or null. */
  function snapshot(ds) {
    const d = ds && ds.data; if (!d) return null;
    const cnt = d.inventory && d.inventory.items && d.inventory.items.length ? d.inventory.items.map((i) => ({ code: i.code, name: i.name, unit: i.unit, soh: i.totalQty != null ? i.totalQty : (i.qty || []).reduce((s, v) => s + (v || 0), 0) })) : null;
    const abc = !cnt && d.abc && d.abc.items && d.abc.items.length ? d.abc.items.map((i) => ({ code: i.code, name: i.name, unit: i.unit, soh: i.soh })) : null;
    const list = cnt || abc; if (!list) return null;
    const items = {};
    list.forEach((x) => { const n = strip(x.name); const it = ITEMS.find((t) => t.re.test(n)); if (!it) return; const o = (items[it.key] = items[it.key] || { soh: 0, unit: '', lines: [] }); o.soh += x.soh || 0; if (!o.unit && x.unit) o.unit = String(x.unit).toUpperCase(); o.lines.push({ code: x.code, name: x.name, soh: x.soh }); });
    const sig = JSON.stringify(ITEMS.map((t) => (items[t.key] ? items[t.key].soh : null))); // the packaging figures only
    return { date: ds.end, week: ds.week, file: ds.fileName, src: cnt ? 'count' : 'abc', sig, items };
  }

  /** whSets: warehouse datasets of any week; upTo: the selected week (reports after it are ignored). */
  function compute(whSets, upTo) {
    const snaps = whSets.filter((s) => s && s.dept === 'warehouse' && s.end && (!upTo || !s.week || s.week <= upTo)).sort((a, b) => (a.end < b.end ? -1 : a.end > b.end ? 1 : (a.uploadedAt || '') < (b.uploadedAt || '') ? -1 : 1)).map(snapshot).filter(Boolean);
    const byDate = new Map(); snaps.forEach((s) => byDate.set(s.date, s)); const all = [...byDate.values()];
    const cur = all[all.length - 1]; if (!cur) return null;
    // the same packaging figures as the report before it = the warehouse did not update them
    let since = cur; for (let i = all.length - 2; i >= 0 && all[i].src === cur.src && all[i].sig === cur.sig; i--) since = all[i];
    // distinct counts of the same kind as the current one, oldest first, last ~10 weeks
    const dist = []; all.filter((s) => s.src === cur.src && days(s.date, cur.date) <= 70).forEach((s) => { if (!dist.length || dist[dist.length - 1].sig !== s.sig) dist.push(s); });
    const rows = ITEMS.map((t) => {
      const o = cur.items[t.key]; let used = 0, span = 0;
      for (let i = 1; i < dist.length; i++) { const a = dist[i - 1].items[t.key], b = dist[i].items[t.key]; if (!a || !b) continue; const dd = days(dist[i - 1].date, dist[i].date); if (dd <= 0 || b.soh > a.soh) continue; used += a.soh - b.soh; span += dd; }
      const perDay = span ? used / span : null; const cover = o && perDay ? o.soh / perDay : null;
      return { key: t.key, group: t.group, item: t.label, unit: o ? o.unit : '', soh: o ? o.soh : null, perWeek: perDay != null ? perDay * 7 : null, cover, noUse: span > 0 && used === 0, codes: o ? o.lines.map((l) => l.code).filter(Boolean).join(', ') : '', lines: o ? o.lines : [] };
    });
    return { date: cur.date, file: cur.file, src: cur.src, stale: since !== cur ? since.date : null, counts: dist.length, firstCount: dist[0] && dist[0].date, rows };
  }

  LM.roastPack = { ITEMS, snapshot, compute };
})(typeof window !== 'undefined' ? window : globalThis);

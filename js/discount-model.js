/* Discount report (POS "Discount Report" .xlsx): one sheet, per store blocks of discount types, each with a row per accounting day,
   a "<type> Total" row after each type, a "<store> Total" row and a "Grand Total". A blank discount type = sales without a discount.
   Every daily row is kept (compact) and every total row of the file is checked against the rows it covers. No DOM. */
(function (root) {
  const LM = (root.LM = root.LM || {});
  const STAFF = /staff\s*usage|employee\s*usage/i; // HM staff discounts; corporate “EMP”/“Employee” deals (STC, CITC) are customers, not staff
  const NONE = 'No discount';
  const cl = (v) => String(v == null ? '' : v).replace(/\s+/g, ' ').trim();
  const isTotal = (v) => /\btotal$/i.test(cl(v));
  const r2 = (v) => Math.round(v * 100) / 100;

  function analyze(wb, name, hash, existing) {
    const issues = []; const I = (level, msg) => issues.push({ level, msg });
    const sn = wb.SheetNames.find((n) => /discount/i.test(n)) || wb.SheetNames[0];
    const g = root.XLSX.utils.sheet_to_json(wb.Sheets[sn], { header: 1, raw: true, defval: null });
    const hi = g.findIndex((r) => r && r.some((x) => /^store$/i.test(cl(x))) && r.some((x) => /discount type/i.test(cl(x))));
    if (hi < 0) { I('error', 'This does not look like a Discount Report: no header row with “Store” and “Discount type”.'); return { ds: null, issues }; }
    const H = g[hi].map(cl); const col = (re) => H.findIndex((x) => re.test(x));
    const c = { store: col(/^store$/i), type: col(/discount type/i), day: col(/accounting day|^date$/i), gross: col(/before discount/i), disc: col(/discount amount/i), after: col(/after discount/i), items: col(/number of.*items/i) };
    const miss = Object.entries(c).filter(([, i]) => i < 0).map(([k]) => k); if (miss.length) { I('error', `Columns not found: ${miss.join(', ')}.`); return { ds: null, issues }; }
    const num = (v) => (typeof v === 'number' ? v : +String(v || '').replace(/,/g, '') || 0);
    const stores = [], sIx = new Map(), types = [], tIx = new Map(), days = [], dIx = new Map(); const rows = [];
    const ix = (arr, map, k) => { if (!map.has(k)) { map.set(k, arr.length); arr.push(k); } return map.get(k); };
    let store = null, type = null, grand = null; const grp = { g: 0, d: 0, n: 0 }, st = { g: 0, d: 0, n: 0 }; let bad = 0; const badList = [];
    const ck = (what, a, b) => { if (Math.abs(a.g - b.g) > 0.5 || Math.abs(a.d - b.d) > 0.05 || Math.abs(a.n - b.n) > 0.5) { bad++; if (badList.length < 5) badList.push(`${what}: file ${Math.round(b.g)} / ${r2(b.d)}, rows ${Math.round(a.g)} / ${r2(a.d)}`); } };
    const zero = (o) => { o.g = 0; o.d = 0; o.n = 0; };
    for (let i = hi + 1; i < g.length; i++) {
      const r = g[i] || []; const a = cl(r[c.store]), b = cl(r[c.type]); const tot = { g: num(r[c.gross]), d: num(r[c.disc]), n: num(r[c.items]) };
      if (a && isTotal(a)) { if (/^grand total$/i.test(a)) grand = tot; else ck(a, st, tot); store = null; type = null; zero(st); zero(grp); continue; }
      if (a) { store = a; type = null; zero(grp); }
      if (b && isTotal(b)) { ck(`${store} · ${cl(b.replace(/total$/i, '')) || NONE}`, grp, tot); type = null; zero(grp); continue; }
      if (b) { type = b; zero(grp); }
      const d = LM.parseDay ? LM.parseDay(r[c.day]) : null; if (!d || !store) continue;
      rows.push([ix(stores, sIx, store), ix(types, tIx, type || NONE), ix(days, dIx, d), tot.g, r2(tot.d), tot.n]);
      grp.g += tot.g; grp.d += tot.d; grp.n += tot.n; st.g += tot.g; st.d += tot.d; st.n += tot.n;
    }
    if (!rows.length) { I('error', 'No daily rows were found under the header.'); return { ds: null, issues }; }
    const sum = rows.reduce((t, x) => ({ g: t.g + x[3], d: t.d + x[4], n: t.n + x[5] }), { g: 0, d: 0, n: 0 });
    if (grand) ck('Grand Total', sum, grand); else I('warn', 'The file has no Grand Total row to check the rows against.');
    if (bad) I('warn', `${bad} total row(s) in the file do not match the daily rows above them: ${badList.join('; ')}${bad > 5 ? '; …' : ''}.`);
    const sd = [...days].sort(); let start = sd[0], end = sd[sd.length - 1];
    const pm = /from\s+(\d{1,2})\/(\d{1,2})\/(\d{4})\s+to\s+(\d{1,2})\/(\d{1,2})\/(\d{4})/i.exec(g.slice(0, hi).flat().map(cl).join(' ')); // “Period: from 12/13/2026 to 12/19/2026” (month/day/year)
    if (pm) { const p = (y, m, d) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`; const ps = p(pm[3], pm[1], pm[2]), pe = p(pm[6], pm[4], pm[5]); if (ps !== start || pe !== end) I('info', `The heading says ${ps} to ${pe}; the rows run ${start} to ${end}.`); start = ps; end = pe; }
    (existing || []).forEach((e) => { if (e.hash === hash) I('warn', `This exact file was already uploaded on ${String(e.uploadedAt).slice(0, 10)}.`); else if (e.start === start && e.end === end) I('warn', `A discount report for ${start} to ${end} already exists. Approving replaces it (the old one is kept in history).`); });
    I('info', `Read ${rows.length.toLocaleString('en-US')} daily rows: ${stores.length} branches, ${types.length - (tIx.has(NONE) ? 1 : 0)} discount types, ${days.length} days.${bad || !grand ? '' : ' Every total row of the file matches.'}`);
    return { ds: { start, end, data: { title: cl((g[0] || [])[0]) || 'Discount Report', stores, types, days, rows } }, issues };
  }

  /** totals by any key of the rows: 0 store, 1 type, 2 day */
  function by(D, f, pick) { const m = new Map(); D.rows.forEach((r) => { if (pick && !pick(r)) return; const k = f(r); const o = m.get(k) || { g: 0, d: 0, n: 0, lines: 0 }; o.g += r[3]; o.d += r[4]; o.n += r[5]; o.lines++; m.set(k, o); }); return m; }
  const isStaff = (D, r) => STAFF.test(D.types[r[1]]);
  const isNone = (D, r) => D.types[r[1]] === NONE;

  LM.discount = { analyze, by, isStaff, isNone, NONE, STAFF };
})(typeof window !== 'undefined' ? window : globalThis);

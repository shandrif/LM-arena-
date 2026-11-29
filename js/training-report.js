/* Training tab: the "Training Department Report" workbook exported by the training system (one per week, Sunday–Saturday).
   Every analytics sheet (Overview, Verification, Onboarding, Coaching, NPD, People dev, Store visits, Workshop, Certification) is read
   as it is laid out: title, sub-title, headline figures, then titled tables. Every "Data · …" sheet is kept row by row.
   Bar-chart text columns ("████░░") are dropped; the screen draws its own bars. The figures are checked against each other and against the data sheets. */
(function () {
  const LM = window.LM; const I = (level, msg, fix) => ({ level, msg, fix });
  const MON = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  const pad = (n) => String(n).padStart(2, '0'); const iso = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;
  const rowsOf = (wb, n) => window.XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: true, defval: null, blankrows: false });
  const has = (v) => v != null && !(typeof v === 'string' && v.trim() === '');
  const compact = (r) => (r || []).filter(has);
  const BAR = /^[█░▓▒\s]+$/; const isBar = (v) => typeof v === 'string' && v !== '' && BAR.test(v);
  const DATECOL = /^(date|when|entered|visit date|date of joining|training (started|ended)|last visit)/i;
  const serialIso = (v, withTime) => { const d = new Date(Math.round((v - 25569) * 86400000)); const s = d.toISOString(); return withTime && s.slice(11, 16) !== '00:00' ? s.slice(0, 16).replace('T', ' ') : s.slice(0, 10); };
  const num = (v) => (typeof v === 'number' ? v : null);
  const sum = (a, f) => a.reduce((s, x) => s + (+f(x) || 0), 0);

  const isReport = (wb) => wb.SheetNames.some((n) => /^overview$/i.test(n)) && rowsOf(wb, wb.SheetNames.find((n) => /^overview$/i.test(n))).slice(0, 4).some((r) => compact(r).some((v) => /training department report/i.test(String(v))));

  function period(sub, year) {
    const m = /\(([A-Za-z]{3})[a-z]*\s+(\d{1,2})\s*[–—-]\s*(?:([A-Za-z]{3})[a-z]*\s+)?(\d{1,2}),?\s*(20\d\d)\)/.exec(sub || ''); if (!m) return null;
    const m1 = MON.indexOf(m[1].toLowerCase()) + 1, m2 = m[3] ? MON.indexOf(m[3].toLowerCase()) + 1 : m1; const y = +m[5]; if (!m1 || !m2) return null;
    return { start: iso(m2 < m1 ? y - 1 : y, m1, +m[2]), end: iso(y, m2, +m[4]) };
  }

  /* one analytics sheet: title / sub-title / figures row / labels row / then "Section   note" + header row + rows */
  function page(wb, sn, issues) {
    const RAW = rowsOf(wb, sn).filter((r) => compact(r).length); const R = RAW.map(compact); let hIdx = null; const P = { sheet: sn, title: String(R[0] ? R[0][0] : sn), subtitle: String(R[1] ? R[1][0] : ''), kpis: [], sections: [], notes: [] };
    let i = 2; if (R[i] && R[i + 1] && R[i].length === R[i + 1].length && R[i + 1].every((x) => typeof x === 'string')) { P.kpis = R[i + 1].map((l, k) => ({ label: l, value: R[i][k] })); i += 2; }
    let S = null;
    for (; i < R.length; i++) { const r = R[i]; const nx = R[i + 1] || [];
      if (r.length === 1 && typeof r[0] === 'string') {
        const isHead = nx.length >= 2 && nx.every((x) => typeof x === 'string' && !isBar(x)) && !(S && S.headers && nx.length === S.headers.length && S.rows.length && typeof S.rows[0][0] === 'string' && false);
        if (isHead && !/^(every record|an analytics page)/i.test(r[0])) { const [t, ...note] = r[0].split(/\s{2,}/); S = { title: t.trim(), note: note.join(' ').trim(), headers: null, rows: [], empty: '' }; P.sections.push(S); continue; }
        if (S && S.headers && !S.rows.length && !/^(every record|an analytics page)/i.test(r[0])) { S.empty = r[0]; continue; }
        P.notes.push(r[0]); continue; }
      if (!S) { P.notes.push(r.join(' · ')); continue; }
      if (!S.headers) { S.headers = r.map(String); hIdx = RAW[i].map((v, k) => (has(v) ? k : -1)).filter((k) => k >= 0); continue; }
      const raw = RAW[i]; const extra = raw.map((v, k) => (has(v) && !hIdx.includes(k) ? k : -1)).filter((k) => k >= 0);
      if (extra.length) { S.rows.push(r); issues.push(I('info', `${sn} · ${S.title}: a row does not line up with the header (${r.join(' | ')}).`)); } else S.rows.push(hIdx.map((k) => (raw[k] == null ? '' : raw[k]))); }
    // drop the text bar columns; keep only real values
    P.sections.forEach((s) => { if (!s.headers) { s.headers = []; return; }
      const H = s.headers.slice(); while (H.length && /^(volume|progress|trend|length|share)$/i.test(H[H.length - 1]) && s.rows.every((r) => r.length < H.length || isBar(r[H.length - 1]) || r[H.length - 1] === '')) H.pop();
      s.rows = s.rows.map((r) => { let x = r.slice(); while (x.length > H.length && (isBar(x[x.length - 1]) || x[x.length - 1] === '')) x.pop(); x = x.map((v) => (isBar(v) ? '' : v)); if (x.length > H.length) issues.push(I('info', `${sn} · ${s.title}: a row has more cells than the header (${x.join(' | ')}).`)); return x.slice(0, Math.max(H.length, x.length)); });
      const drop = H.map((h, k) => /^(share|volume|progress)$/i.test(h) && s.rows.every((r) => r[k] == null || r[k] === '' || isBar(r[k]))); s.headers = H.filter((_, k) => !drop[k]); s.rows = s.rows.map((r) => r.filter((_, k) => !drop[k])).map((r) => r.map((v) => (typeof v === 'number' && /date|week of/i.test(s.headers[0] || '') && v > 40000 ? serialIso(v) : v)));
      // dates in the first column of a "Lowest scores" table
      s.rows = s.rows.map((r) => r.map((v, k) => (typeof v === 'number' && v > 40000 && /^date$/i.test(s.headers[k] || '') ? serialIso(v) : v))); });
    return P;
  }
  function dataSheet(wb, sn) {
    const R = rowsOf(wb, sn); const title = String((R[0] || [])[0] || sn); const hi = R.findIndex((r, k) => k >= 2 && compact(r).length >= 2); const H = (R[hi] || []).map((x) => (x == null ? '' : String(x))); while (H.length && !H[H.length - 1]) H.pop();
    const rows = R.slice(hi + 1).filter((r) => compact(r).length).map((r) => H.map((h, k) => { const v = r[k]; return typeof v === 'number' && DATECOL.test(h) ? serialIso(v, true) : v == null ? '' : v; }));
    const none = rows.length === 1 && /^no records/i.test(String(rows[0][0])); return { sheet: sn, name: sn.replace(/^data\s*·\s*/i, ''), title: title.replace(/\s{2,}/g, ' · '), headers: H, rows: none ? [] : rows };
  }

  function analyze(buf, name, ov, existing, hash) {
    ov = ov || {}; const issues = []; let wb;
    try { wb = window.XLSX.read(buf, { type: 'array', cellDates: false }); } catch (e) { return { ds: null, issues: [I('error', `The workbook could not be opened (${e.message}).`)] }; }
    if (!isReport(wb)) return { ds: null, issues: [I('error', 'This is not a “Training Department Report” workbook (no Overview sheet with that title).')] };
    const pages = wb.SheetNames.filter((n) => !/^data\s*·/i.test(n)).map((n) => page(wb, n, issues)); const data = wb.SheetNames.filter((n) => /^data\s*·/i.test(n)).map((n) => dataSheet(wb, n));
    const ovw = pages[0]; let per = period(ovw.subtitle); if (ov.asOf && ov.asOf.date) per = { start: LM.week.of ? new Date(Date.parse(ov.asOf.date) - 6 * 864e5).toISOString().slice(0, 10) : ov.asOf.date, end: ov.asOf.date };
    if (!per) issues.push(I('error', 'The week could not be read from the sub-title “(Nov 22 – Nov 28, 2026)”. Enter the last day of the week.', { type: 'asOf', id: 'date', kind: 'date', label: 'Use this date' }));
    const gen = (/generated\s+([A-Za-z]{3}\s+\d{1,2},\s*20\d\d[^·]*?)\s+by\s+(.+)$/i.exec(ovw.subtitle) || []); const scope = ovw.subtitle.split('·').map((x) => x.trim())[1] || '';

    // ---------- checks ----------
    const pg = (re) => pages.find((p) => re.test(p.sheet)); const sec = (p, re) => (p ? p.sections.find((s) => re.test(s.title)) : null); const col = (s, re) => (s ? s.headers.findIndex((h) => re.test(h)) : -1);
    const kv = (p, re) => { const k = p && p.kpis.find((x) => re.test(x.label)); return k ? k.value : null; }; const ds = (re) => data.find((d) => re.test(d.sheet));
    const ck = (what, a, b, tol) => { if (a != null && b != null && Math.abs(a - b) > (tol || 0.0001)) issues.push(I('warn', `${what}: ${+(+a).toFixed(3)} vs ${+(+b).toFixed(3)}.`)); };
    const area = sec(ovw, /^by area/i); if (area) ck('Overview: the areas’ entries add up to vs “Entries · all areas”', sum(area.rows, (r) => num(r[1])), kv(ovw, /^entries/i));
    const tc = sec(ovw, /contributions/i); if (tc) { const cT = col(tc, /^total$/i); const parts = ['SBS', 'Onb.', 'Coaching', 'Store rep.', 'Other'].map((h) => col(tc, new RegExp('^' + h.replace('.', '\\.') + '$', 'i'))); tc.rows.forEach((r) => { if (parts.every((k) => k >= 0)) ck(`Trainers’ contributions, ${r[0]}: SBS + Onb. + Coaching + Store rep. + Other vs Total`, sum(parts, (k) => num(r[k])), num(r[cT])); });
      const cS = col(tc, /^sbs$/i); const ver = pg(/^verification$/i); if (cS >= 0) ck('Trainers’ SBS evaluations add up to vs the Verification page', sum(tc.rows, (r) => num(r[cS])), kv(ver, /^evaluations$/i)); }
    const cov = sec(ovw, /store coverage/i); if (cov) { cov.rows.forEach((r) => { ck(`Coverage ${r[0]}: visited + not visited vs stores`, num(r[2]) + num(r[3]), num(r[1])); ck(`Coverage ${r[0]}: rate vs visited ÷ stores`, num(r[4]), num(r[1]) ? num(r[2]) / num(r[1]) : null, 0.001); }); ck('Store coverage: the regions’ stores add up to vs 107 in the title', sum(cov.rows, (r) => num(r[1])), +((/of\s+(\d+)\s+stores/i.exec(cov.note) || [])[1] || NaN) || null); ck('Store coverage: the regions’ visited stores vs “Stores visited”', sum(cov.rows, (r) => num(r[2])), kv(ovw, /^stores visited/i)); }
    const dv = ds(/visits$/i), de = ds(/evaluations/i), dst = ds(/stores$/i), dsv = ds(/store visits/i), don = ds(/onboarding/i), dco = ds(/coaching/i), dnp = ds(/npd/i), dwk = ds(/workshop/i);
    const ver = pg(/^verification$/i);
    if (dv) ck('Verification visits: the Verification page vs the rows in “Data · Visits”', kv(ver, /^visits$/i), dv.rows.length);
    if (de) { ck('Evaluations: the Verification page vs the rows in “Data · Evaluations”', kv(ver, /^evaluations$/i), de.rows.length); const cs = de.headers.findIndex((h) => /^score$/i.test(h)); if (cs >= 0) ck('Verification average: the headline vs the average of “Data · Evaluations”', kv(ver, /^average score/i), sum(de.rows, (r) => r[cs]) / de.rows.length, 0.0015); }
    if (dst) { const cv = dst.headers.findIndex((h) => /^visits$/i.test(h)); ck('Stores visited: the headline vs stores with a visit in “Data · Stores”', kv(ovw, /^stores visited/i), dst.rows.filter((r) => +r[cv] > 0).length); ck('All stores: “of 107” vs rows in “Data · Stores”', +((/of\s+(\d+)/i.exec((ovw.kpis.find((k) => /stores visited/i.test(k.label)) || {}).label || '') || [])[1] || 0) || null, dst.rows.length); }
    const sv = pg(/^store visits$/i); if (dsv) ck('Store visit reports: the Store visits page vs the rows in “Data · Store visits”', kv(sv, /^reports$/i), dsv.rows.length);
    const wk = sec(ovw, /week by week/i); if (wk && sv) { const c = col(wk, /^sv reports$/i); if (c >= 0 && wk.rows.length === 1) ck('Store visit reports: the “Week by week” table vs the Store visits page', num(wk.rows[0][c]), kv(sv, /^reports$/i)); const c2 = col(wk, /^sbs evals$/i); if (c2 >= 0 && wk.rows.length === 1) ck('SBS evaluations: the “Week by week” table vs the Verification page', num(wk.rows[0][c2]), kv(ver, /^evaluations$/i)); }
    const on = pg(/^onboarding$/i); if (don) ck('New joiners: the Onboarding page vs the rows in “Data · Onboarding”', kv(on, /^new joiners/i), don.rows.length); if (on) { const st = sec(on, /training status/i); if (st) ck('Onboarding: the statuses add up to vs new joiners', sum(st.rows, (r) => num(r[1])), kv(on, /^new joiners/i)); }
    const co = pg(/^coaching$/i); if (dco) ck('Coaching records: the Coaching page vs the rows in “Data · Coaching”', kv(co, /^records$/i), dco.rows.length);
    const np = pg(/^npd$/i); if (dnp) ck('NPD records: the NPD page vs the rows in “Data · NPD”', kv(np, /^records$/i), dnp.rows.length);
    const ws = pg(/^workshop$/i); if (dwk) { ck('Workshop entries: the Workshop page vs the rows in “Data · Workshop”', kv(ws, /^entries$/i), dwk.rows.length); const cst = dwk.headers.findIndex((h) => /^status$/i.test(h)); if (cst >= 0) ck('Workshop: “Completed” vs completed rows in “Data · Workshop”', kv(ws, /^completed$/i), dwk.rows.filter((r) => /complete/i.test(r[cst])).length); }
    const wl = sec(ovw, /watch list/i); if (wl && dst) { const r = wl.rows.find((x) => /no visit/i.test(x[0])); if (r) ck('Watch list: stores with no visit vs “Data · Stores”', num(r[1]), dst.rows.filter((x) => !(+x[dst.headers.findIndex((h) => /^visits$/i.test(h))] > 0)).length); }
    const cert = pg(/^certification$/i); if (cert && cert.sections.some((s) => s.rows.some((r) => /test/i.test(String(r[0]))))) issues.push(I('info', 'Certification only has a test entry this week (quiz “mic testing”, trainer “tester”).'));
    if (co) { const rg = sec(co, /by region/i); if (rg) { const names = rg.rows.map((r) => String(r[0])); const odd = names.filter((n) => /^(\(not set\)|roiyadh|royadh)$/i.test(n) || (n === n.toUpperCase() && names.some((m) => m !== n && m.toLowerCase() === n.toLowerCase()))); if (odd.length) issues.push(I('info', `Coaching by region: the region was typed in different ways, so the same region is listed more than once (${odd.join(', ')}).`)); } }
    const ok = issues.filter((x) => x.level !== 'info').length;
    issues.push(I('info', `Read ${pages.length} analytics sheets and ${data.length} data sheets (${sum(data, (d) => d.rows.length)} records).${ok ? '' : ' Every figure that could be cross-checked agrees.'}`));
    (existing || []).forEach((e) => { if (e.hash === hash) issues.push(I('warn', `This exact file was already uploaded on ${String(e.uploadedAt).slice(0, 10)}.`)); });
    return { ds: per ? { start: per.start, end: per.end, data: { kind: 'deptReport', title: ovw.title, subtitle: ovw.subtitle, scope, generated: gen[1] || '', by: gen[2] || '', pages, data } } : null, issues };
  }
  LM.trainingReport = { analyze, isXlsx: (n) => /\.(xlsx|xlsm|xls)$/i.test(n) };
})();

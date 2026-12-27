/* Quality Assurance "Weekly Report" workbook: store grades, area managers, daily contact ratio, HM London, Google Map reviews
   and the Log (complaints investigation, findings, CCTV observations, Google review list). Read by label. No DOM except the picture reader. */
(function (root) {
  const LM = (root.LM = root.LM || {}); const { norm, clean } = LM;
  const rows = (wb, n) => LM.engine.rowsOf(wb, n);
  const txt = (v) => (v == null ? '' : clean(v));
  const long = (v) => String(v == null ? '' : v).replace(/\r/g, '').replace(/\u00a0/g, ' ').replace(/[ \t]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  const isN = (v) => typeof v === 'number' && isFinite(v);
  const day = (v) => (isN(v) && v > 30000 && v < 80000 ? LM.parseDay(v) : typeof v === 'string' && v.trim() ? LM.parseDay(v) : null);
  const time = (v) => { if (!isN(v)) return txt(v); const m = Math.round((v % 1) * 1440) % 1440; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
  const sum = (a, f) => a.reduce((s, x) => s + (f(x) || 0), 0);
  const count = (a, f) => { const m = {}; a.forEach((x) => { const k = f(x); m[k] = (m[k] || 0) + 1; }); return m; };
  const I = (level, msg) => ({ level, msg });
  const G = ['A', 'B', 'C', 'D'];
  /* the file's own rule: A = 1 critical / 12+ major / 5+ complaints · B = 9–11 major / 2–4 complaints · C = 6–8 major / 1 complaint · D = the rest */
  const gradeOf = (s) => (s.critical >= 1 || s.major >= 12 || s.complaints >= 5 ? 'A' : s.major >= 9 || s.complaints >= 2 ? 'B' : s.major >= 6 || s.complaints >= 1 ? 'C' : 'D');
  const find = (g, re, from = 0, to = g.length) => { for (let r = from; r < Math.min(to, g.length); r++) { const row = g[r] || []; for (let c = 0; c < row.length; c++) if (typeof row[c] === 'string' && re.test(row[c].trim())) return [r, c]; } return null; };
  const sheetWith = (wb, re) => wb.SheetNames.find((n) => find(rows(wb, n), re));
  const numsAfter = (row, c) => (row || []).slice(c + 1).filter(isN);
  const is = (wb) => !!(sheetWith(wb, /^contact ratio and findings report$/i) || sheetWith(wb, /^customer complaints investigation report$/i));

  /* groups used to compare the log with the store table */
  const TECH = /technical|application/i; const isQuality = (c) => !TECH.test(c.cls) && !/^other$/i.test(c.cls);

  function parse(wb, name, ov, allSets) {
    const issues = []; const warn = (m) => issues.push(I('warn', m)), info = (m) => issues.push(I('info', m)), err = (m) => issues.push(I('error', m));
    const d = { legend: [], fileGrades: null, stores: [], ams: [], days: [], london: null, google: null, complaints: [], findings: [], cctv: [], notes: [], photos: [] };

    /* ---- store table (area manager version) ---- */
    const sb = sheetWith(wb, /^contact ratio and findings report$/i);
    if (!sb) err('The “Contact ratio and findings report” sheet (stores by area manager) was not found.');
    else {
      const g = rows(wb, sb); const heads = []; g.forEach((r, i) => { const c = (r || []).findIndex((v) => typeof v === 'string' && /^store name$/i.test(v.trim())); if (c >= 0) heads.push([i, c]); });
      if (!heads.length) err(`Sheet “${sb}”: no “Store name” row found.`);
      heads.forEach(([hr, c0], hi) => {
        const end = heads[hi + 1] ? heads[hi + 1][0] - 4 : g.length; const below = (re) => { for (let r = hr + 1; r < end; r++) if (typeof (g[r] || [])[c0] === 'string' && re.test(g[r][c0].trim())) return g[r]; return null; };
        const R = { critical: below(/^critical$/i), major: below(/^major$/i), minor: below(/^minor$/i), others: below(/^others?$/i), fileSum: below(/^sum$/i), complaints: below(/^customer complaints$/i), score: below(/^score ?%?$/i), am: below(/^am score$/i), cc: below(/^customer complaints score$/i) };
        ['critical', 'major', 'minor', 'others', 'fileSum', 'complaints', 'score', 'am'].forEach((k) => { if (!R[k]) err(`Sheet “${sb}”: row “${k}” was not found under the store names in row ${hr + 1}.`); });
        const gradeRow = g[hr - 1] || [], noRow = g[hr - 2] || []; const amr = g.slice(Math.max(0, hr - 4), hr).find((r) => (r || []).some((v) => typeof v === 'string' && /^area manager$/i.test(v.trim()))) || [];
        let am = null;
        for (let c = c0 + 1; c < (g[hr] || []).length; c++) {
          const n = txt(g[hr][c]); if (!n) continue; const at = (k) => (R[k] ? R[k][c] : null);
          if (txt(amr[c])) { am = { name: txt(amr[c]).replace(/\s+/g, ' '), score: isN(at('am')) ? at('am') : null, cc: isN(at('cc')) ? at('cc') : null }; d.ams.push(am); }
          const s = { no: isN(noRow[c]) ? noRow[c] : null, name: n, am: am ? am.name : '', grade: txt(gradeRow[c]).toUpperCase() };
          ['critical', 'major', 'minor', 'others', 'fileSum', 'complaints', 'score'].forEach((k) => { s[k] = isN(at(k)) ? at(k) : null; if (s[k] == null) warn(`${n}: no number in the “${k}” row.`); });
          s.sum = (s.critical || 0) + (s.major || 0) + (s.minor || 0); s.visited = !(s.score === 0 && s.sum === 0); if (!s.visited) s.score = null; d.stores.push(s);
        }
      });
      const wrong = d.stores.filter((s) => s.grade !== gradeOf(s)); if (wrong.length) warn(`Grade does not follow the legend for: ${wrong.map((s) => `${s.name} (${s.grade}, should be ${gradeOf(s)})`).join(', ')}.`);
      d.stores.filter((s) => s.fileSum !== s.sum).forEach((s) => warn(`${s.name}: the SUM row says ${s.fileSum} but critical + major + minor = ${s.sum}. The dashboard shows ${s.sum}.`));
      const nv = d.stores.filter((s) => !s.visited); if (nv.length) info(`${nv.length} stores have no inspection this week (all zeros): ${nv.map((s) => s.name).join(', ')}. They are shown as “not inspected”; the file still grades them on complaints only.`);
      d.ams.forEach((a) => { const l = d.stores.filter((s) => s.am === a.name && s.score != null); const m = l.length ? sum(l, (s) => s.score) / l.length : null; if (m != null && a.score != null && Math.abs(m - a.score) > 0.0006) warn(`${a.name}: AM score is ${(a.score * 100).toFixed(2)}% in the file but the average of the inspected stores is ${(m * 100).toFixed(2)}%.`); });
      /* daily contact ratio */
      const cr = find(g, /^customer complaint$/i), tr = find(g, /^transactions?$/i), rr = find(g, /^contact ratio$/i);
      if (cr && tr) {
        const dn = g[cr[0] - 1] || []; dn.forEach((v, c) => { if (!/day$/i.test(txt(v))) return; const o = { day: txt(v), complaints: g[cr[0]][c], tx: g[tr[0]][c], ratio: rr ? g[rr[0]][c] : null }; d.days.push(o); if (isN(o.ratio) && o.tx && Math.abs((o.complaints / o.tx) * 1000 - o.ratio) > 0.0005) warn(`${o.day}: contact ratio ${o.ratio.toFixed(4)} is not complaints ÷ transactions × 1,000.`); });
      } else warn('The daily contact ratio table was not found.');
      if (d.days.length && d.days.length !== 7) warn(`The daily contact ratio table has ${d.days.length} days instead of 7.`);
      const dc = sum(d.days, (x) => x.complaints), sc = sum(d.stores, (s) => s.complaints); if (d.days.length && dc !== sc) warn(`Customer complaints: the daily table adds up to ${dc} but the store table to ${sc}.`);
    }

    /* ---- same table sorted by grade: only compared ---- */
    const sa = wb.SheetNames.find((n) => norm(n) === 'qualitya');
    if (sa && d.stores.length) {
      const g = rows(wb, sa); const seen = new Map();
      g.forEach((r, i) => { const L = (r || []).filter((v) => typeof v === 'string' && v.trim()); if (L.length < 5 || !L.every((v) => /^[ABCD]$/.test(v.trim()))) return; (g[i + 1] || []).forEach((v, c) => { if (txt(v)) seen.set(txt(v), [txt(r[c]), ...[2, 3, 4, 5, 6, 7].map((k) => (g[i + k] || [])[c])]); }); });
      const diff = [], F = ['grade', 'critical', 'major', 'minor', 'others', 'fileSum', 'complaints'];
      d.stores.forEach((s) => { const x = seen.get(s.name); if (!x) return diff.push(`${s.name} is missing`); F.forEach((k, i) => { if (x[i] !== s[k]) diff.push(`${s.name} ${k} ${x[i]} vs ${s[k]}`); }); seen.delete(s.name); }); [...seen.keys()].forEach((n) => diff.push(`${n} only there`));
      if (diff.length) warn(`Sheet “${sa.trim()}” differs from the area-manager sheet: ${diff.slice(0, 8).join('; ')}${diff.length > 8 ? ` and ${diff.length - 8} more` : ''}.`); else info(`Both store sheets agree on all ${d.stores.length} stores.`);
    }
    const ss = wb.SheetNames.find((n) => /dashboard/i.test(n));
    if (ss) {
      const g = rows(wb, ss); const r = g.findIndex((x, i) => { const L = (x || []).filter((v) => v != null).map(txt); return G.every((k) => L.includes(k)) && (g[i + 1] || []).some(isN); });
      if (r >= 0) { d.fileGrades = {}; g[r].forEach((v, c) => { if (G.includes(txt(v))) d.fileGrades[txt(v)] = g[r + 1][c]; }); const cnt = count(d.stores, (s) => s.grade); if (d.stores.length && G.some((k) => (cnt[k] || 0) !== d.fileGrades[k])) warn(`Summary sheet grades (${G.map((k) => `${k} ${d.fileGrades[k]}`).join(', ')}) differ from the store table (${G.map((k) => `${k} ${cnt[k] || 0}`).join(', ')}).`); }
      const l = find(g, /^legend/i); if (l) for (let i = l[0] + 1; i < g.length; i++) { const x = (g[i] || []).filter((v) => v != null).map(txt).filter(Boolean); if (x.length >= 2 && G.includes(x[0])) d.legend.push({ g: x[0], text: x[1] }); }
    }

    /* ---- London ---- */
    const sl = wb.SheetNames.find((n) => /london/i.test(n));
    if (sl) {
      const g = rows(wb, sl); const v = (re) => { const f = find(g, re); return f ? (numsAfter((g[f[0]] || []).slice(0, f[1] + 17), f[1])[0] ?? null) : null; }; // the count sits in the same box, a few columns to the right
      const L = { critical: v(/^critical$/i), major: v(/^major$/i), minor: v(/^minor$/i), other: v(/^others?$/i), sum: v(/^sum$/i), cctv: [], periods: [], obs: [], notes: [] };
      const cc = find(g, /^chp$/i); if (cc) (g[cc[0]] || []).forEach((n, c) => { if (c >= cc[1] && typeof n === 'string' && n.trim() && isN((g[cc[0] + 1] || [])[c])) L.cctv.push({ name: txt(n).replace(/_/g, ' '), n: g[cc[0] + 1][c] }); });
      const p = find(g, /^period$/i); if (p) { const rr = (re) => { const f = find(g, re, p[0]); return f ? g[f[0]] : []; }; const T = rr(/^transactions?$/i), C = rr(/^complaints$/i), P = rr(/^%$/); (g[p[0]] || []).forEach((n, c) => { if (c > p[1] && typeof n === 'string' && n.trim()) L.periods.push({ label: txt(n), tx: T[c], complaints: C[c], ratio: isN(P[c]) ? P[c] : null }); }); }
      else warn('HM London: the contact ratio table was not found.');
      const o = find(g, /^observation$/i), oe = find(g, /^customer complaints$/i, o ? o[0] : 0); if (o) { const ca = (g[o[0]] || []).findIndex((x) => /^cases$/i.test(txt(x))); for (let r = o[0] + 1; r < (oe ? oe[0] : g.length); r++) { const x = g[r] || []; if (txt(x[o[1]])) L.obs.push({ text: txt(x[o[1]]), cases: ca >= 0 ? x[ca] : null }); } }
      g.forEach((r) => (r || []).forEach((x) => { if (typeof x === 'string' && x.length > 150) L.notes.push(long(x)); }));
      const ob = sum(L.obs, (x) => x.cases), cn = sum(L.cctv, (x) => x.n); if (L.obs.length && ob !== cn) warn(`HM London: the CCTV category boxes add up to ${cn} but ${ob} observations are listed under them.`);
      d.london = L;
    } else info('No HM London sheet in this file.');

    /* ---- Google ---- */
    const sg = sheetWith(wb, /^top comment$/i);
    if (sg) {
      const g = rows(wb, sg); const row = (re) => g.find((r) => typeof (r || [])[0] === 'string' && re.test(r[0].trim())) || []; const RG = row(/^region$/i), B = row(/^branch$/i), O = row(/^overall$/i), P = row(/^last week$/i), T = row(/^this week$/i), N = row(/^reviews$/i), C = row(/^top comment$/i);
      const q = { branches: [], bands: [], pos: null, neg: null, other: null, repeated: [], reviews: [] }; let reg = ''; const nn = (v) => (isN(v) ? v : null);
      for (let c = 1; c < B.length; c++) { if (txt(RG[c])) reg = txt(RG[c]); if (txt(B[c])) q.branches.push({ region: reg, name: txt(B[c]), overall: nn(O[c]), last: nn(P[c]), now: nn(T[c]), reviews: nn(N[c]), top: /^[–-]?$/.test(txt(C[c])) ? '' : txt(C[c]) }); }
      const R = q.branches.filter((b) => b.now != null); const mine = [['4.70 to 5', (v) => v >= 4.7], ['4.50 to 4.69', (v) => v >= 4.5 && v < 4.7], ['4.00 to 4.49', (v) => v >= 4 && v < 4.5], ['Below 4', (v) => v < 4]].map(([label, f]) => ({ label, n: R.filter((b) => f(b.now)).length }));
      const bh = find(g, /^4\.70? to 5$/i); if (bh) { const v = (g[bh[0]] || []).map((x, c) => (typeof x === 'string' ? (g[bh[0] + 1] || [])[c] ?? (g[bh[0] + 2] || [])[c] : null)).filter(isN); if (v.length === 4 && v.some((x, i) => x !== mine[i].n)) warn(`Google rating bands in the file (${v.join(' / ')}) differ from the branch ratings (${mine.map((x) => x.n).join(' / ')}).`); }
      q.bands = mine; const val = (re) => { const f = find(g, re); return f ? numsAfter(g[f[0]], f[1])[0] ?? null : null; };
      q.pos = val(/^positive$/i); q.neg = val(/^negative$/i); q.other = val(/^other$/i); const tot = val(/^total$/i); if (tot != null && q.pos + q.neg + q.other !== tot) warn(`Google sentiment: ${q.pos} + ${q.neg} + ${q.other} is not the total ${tot}.`); q.total = q.pos + q.neg + q.other;
      const rv = sum(q.branches, (b) => b.reviews); q.reviewSum = rv; if (rv !== q.total) warn(`Google: the branch table counts ${rv} reviews this week but the sentiment table only ${q.total}. Both are shown as in the file.`);
      const rp = find(g, /^repeated google map/i); if (rp) for (let r = rp[0] + 1; r < g.length; r++) { const x = g[r] || []; const n = numsAfter(x, 1); if (isN(x[0]) && txt(x[1]) && n.length) q.repeated.push({ name: txt(x[1]), n: n[n.length - 1] }); }
      d.google = q;
    } else warn('The Google Map reviews sheet was not found.');

    /* ---- Log ---- */
    const sg2 = sheetWith(wb, /^customer voice$/i);
    if (!sg2) err('The Log sheet (header “Customer voice”) was not found.');
    else {
      const g = rows(wb, sg2); const off = XLSX.utils.decode_range(wb.Sheets[sg2]['!ref']).s.r; let mode = null, h = {}, sec = 'Critical', prev = 0;
      const col = (r, m) => { const o = {}; Object.entries(m).forEach(([k, re]) => { o[k] = r.findIndex((v) => typeof v === 'string' && re.test(v.trim())); }); return o; };
      g.forEach((r, i) => {
        r = r || []; const a = txt(r[0]); const has = (re) => r.some((v) => typeof v === 'string' && re.test(v.trim())); const at = (k) => (h[k] >= 0 ? r[h[k]] : null);
        if (a === 'SN') {
          const base = { cls: /^classification$/i, branch: /^branch$/i, time: /^time$/i, date: /^(date|actual)$/i, platform: /^platform$/i, findings: /^findings$/i, corrective: /^corrective action$/i, preventive: /^preventive action$/i, remarks: /^remarks$/i };
          if (has(/^customer voice$/i)) { mode = 'complaints'; h = col(r, { ...base, text: /^customer voice$/i, channel: /^channel$/i, quality: /^quality$/i, refund: /^refund$/i }); }
          else if (has(/^deviation$/i)) { mode = 'findings'; h = col(r, { ...base, text: /^deviation$/i }); sec = 'Critical'; prev = 0; }
          else if (has(/^purpose$/i)) { mode = 'reviews'; h = col(r, { ...base, text: /^purpose$/i, star: /^stars?$/i }); }
          else { mode = null; warn(`Log row ${i + off + 1}: a table with an unknown header was not read.`); }
          Object.entries(h).forEach(([k, c]) => { if (c < 0 && !(mode === 'reviews' && !['cls', 'branch', 'date', 'star'].includes(k))) warn(`Log, ${mode}: column “${k}” was not found.`); }); return;
        }
        if (/^cctv observations?$/i.test(a)) { mode = 'cctv'; h = { ...h, date: h.time }; return; } // no header of its own: same columns, the date sits under “Time”
        if (!isN(r[0]) || !txt(r[1])) return;
        if (mode === 'complaints') d.complaints.push({ sn: r[0], row: i + off + 1, text: long(at('text')), channel: txt(at('channel')), cls: txt(at('cls')), branch: txt(at('branch')), time: time(at('time')), date: day(at('date')), platform: txt(at('platform')), findings: long(at('findings')), corrective: long(at('corrective')), preventive: long(at('preventive')), remarks: long(at('remarks')), quality: isN(at('quality')) ? at('quality') : null, refund: isN(at('refund')) ? at('refund') : null });
        else if (mode === 'findings') {
          if (r[0] <= prev) sec = 'QA audit'; prev = r[0]; const bt = String(at('branch') || ''); const m = /\((\d+)\)/.exec(bt); const names = bt.replace(/\(\d+\)/, '').split(/[,\n]+/).map(clean).filter(Boolean); const t = long(at('text')); const k = t.indexOf('\n'); const n = m ? +m[1] : names.length;
          if (names.length !== n) warn(`Finding “${clean(t.slice(0, 40))}” says ${n} branches but lists ${names.length}.`);
          d.findings.push({ sec, sn: r[0], title: clean(k < 0 ? t : t.slice(0, k)).replace(/\s*[:.\-–\s]+$/, ''), text: k < 0 ? '' : t.slice(k).trim(), n, branches: names, platform: txt(at('platform')), corrective: long(at('corrective')), preventive: long(at('preventive')), remarks: long(at('remarks')) });
        } else if (mode === 'cctv') d.cctv.push({ sn: r[0], text: txt(at('text')), cls: txt(at('cls')).replace(/_/g, ' '), branch: txt(at('branch')), date: day(at('date')) });
        else if (mode === 'reviews' && d.google) { const st = /(\d)/.exec(txt(at('star'))); d.google.reviews.push({ sn: r[0], text: txt(at('text')), cls: txt(at('cls')), branch: txt(at('branch')), date: day(at('date')), star: st ? +st[1] : null }); }
      });
      if (!d.complaints.length) err('No customer complaints were found in the Log.'); if (!d.findings.length) warn('No quality findings were found in the Log.'); if (!d.cctv.length) warn('No CCTV observations were found in the Log.');
      ['complaints', 'cctv'].forEach((k) => d[k].forEach((x, i) => { if (x.sn !== i + 1 && !(k === 'cctv')) warn(`Log ${k}: number ${x.sn} is out of sequence.`); }));
    }
    /* loose notes on otherwise empty sheets (e.g. the cover) */
    wb.SheetNames.forEach((n) => { if ([sb, sa, ss, sl, sg, sg2].includes(n)) return; rows(wb, n).forEach((r) => (r || []).forEach((v) => { if (typeof v === 'string' && v.trim().length > 40) d.notes.push({ sheet: n.trim(), text: long(v) }); })); });

    /* ---- period ---- */
    const yh = +((/(20\d\d)/.exec(name || '') || [])[1]) || new Date().getFullYear(); const Q = LM.quality; let p = Q.periodFromName(name, yh) || Q.parseRange(String(name || '').replace(/_/g, ' '), yh);
    const lp = d.london && d.london.periods.length ? Q.parseRange(d.london.periods[d.london.periods.length - 1].label, yh) : null; if (!p) p = lp; else if (lp && lp.end !== p.end) warn(`The file name says ${p.start} → ${p.end} but the latest London period is ${lp.start} → ${lp.end}.`);
    const start = p && p.start, end = p && p.end; if (start) d.days.forEach((x, i) => (x.date = Q.addDays(start, i)));

    /* ---- cross-checks between the parts ---- */
    if (start) {
      const out = d.complaints.filter((c) => !c.date || c.date < start || c.date > end); if (out.length) warn(`${out.length} of the ${d.complaints.length} complaints in the Log happened outside ${start} → ${end}: ${out.map((c) => `#${c.sn} (${c.date || 'no date'})`).join(', ')}.`);
      const co = d.cctv.filter((c) => !c.date || c.date < start || c.date > end); if (co.length) warn(`${co.length} CCTV observation(s) dated outside the week: ${co.slice(0, 6).map((c) => `#${c.sn} ${c.branch} ${c.date || 'no date'}`).join(', ')}.`);
      const rl = d.google ? d.google.reviews : []; const ro = rl.filter((c) => !c.date || c.date < start || c.date > end); if (ro.length) warn(`${ro.length} of the ${rl.length} Google reviews in the Log are dated outside ${start} → ${end} (the list runs ${rl.map((x) => x.date).filter(Boolean).sort()[0]} → ${rl.map((x) => x.date).filter(Boolean).sort().pop()}).`);
    }
    const crit = sum(d.stores, (s) => s.critical), cf = sum(d.findings.filter((f) => f.sec === 'Critical'), (f) => f.n); if (d.findings.length && crit !== cf) warn(`Critical findings: ${crit} in the store table but ${cf} described in the Log.`);
    const ql = d.complaints.filter(isQuality).length, qs = sum(d.stores, (s) => s.complaints); if (d.stores.length && ql !== qs) warn(`Quality complaints: the Log has ${ql} (all types except technical, application and other) but the store and daily tables count ${qs}.`);
    const nb = d.complaints.filter((c) => !c.branch).length; if (nb) info(`${nb} complaints in the Log have no branch (app problems).`);
    if (d.google && d.google.reviews.length) {
      const rc = count(d.google.reviews, (r) => norm(r.cls)); const rd = d.google.repeated.filter((x) => (rc[norm(x.name)] || 0) !== x.n); if (rd.length) warn(`Google complaint types differ from the Log list: ${rd.map((x) => `${x.name} ${x.n} vs ${rc[norm(x.name)] || 0}`).join(', ')}.`);
      const hi = d.google.reviews.filter((r) => r.star >= 4).length; if (hi) info(`${hi} of the ${d.google.reviews.length} Google complaints carry 4 or 5 stars.`);
      if (d.google.neg != null && d.google.neg + d.google.other !== d.google.reviews.length) warn(`Google: ${d.google.neg} negative + ${d.google.other} other is not the ${d.google.reviews.length} reviews listed in the Log.`);
    }
    if (d.london && d.london.obs.length) { const n = d.cctv.filter((c) => /london/i.test(c.branch) && (!start || (c.date >= start && c.date <= end))).length; if (n !== d.london.obs.length) warn(`HM London lists ${d.london.obs.length} CCTV observations but the Log has ${n} for this week.`); }
    /* against the COO weekly update of the same week */
    const coo = (allSets || []).filter((s) => s.type === 'coo' && s.end === end)[0]; if (coo) {
      const k = coo.data.kpis; const vis = d.stores.filter((s) => s.visited).length; const cmp = [['branches inspected', vis, k.branches], ['critical', crit, k.critical], ['major', sum(d.stores, (s) => s.major), k.major], ['minor', sum(d.stores, (s) => s.minor), k.minor]].filter(([, a, b]) => b != null && a !== b);
      const tb = (coo.data.blocks || []).find((b) => /total/i.test(b.name)); const tc = tb && tb.data.Complains ? tb.data.Complains[tb.ends.indexOf(end)] : null; if (tc != null && tc !== d.complaints.length) cmp.push(['total complaints', d.complaints.length, tc]);
      if (cmp.length) warn(`Different from the weekly update (COO) of the same week: ${cmp.map(([l, a, b]) => `${l} ${a} here, ${b} there`).join('; ')}.`); else info('Agrees with the weekly update (COO) of the same week.');
    }
    info('The heat maps in the file are pictures. The dashboard draws its own from the Log rows.');
    d.checks = issues.filter((x) => x.level !== 'error').map((x) => ({ level: x.level, msg: x.msg }));
    return { issues, start: start || null, end: end || null, data: d };
  }

  /* customer photos placed on the Log sheet: shrunk, with the row they sit on */
  async function photos(buf, wb) {
    const zip = await JSZip.loadAsync(buf); const xml = async (p) => { const f = zip.file(p); return f ? new DOMParser().parseFromString(await f.async('string'), 'text/xml') : null; };
    const els = (n, t) => [...n.getElementsByTagNameNS('*', t)]; const RN = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
    const rel = async (p) => { const dir = p.replace(/[^/]*$/, ''); const x = await xml(`${dir}_rels/${p.slice(dir.length)}.rels`); const m = {}; if (x) els(x, 'Relationship').forEach((r) => { const t = r.getAttribute('Target'); const o = []; (t[0] === '/' ? t.slice(1) : dir + t).split('/').forEach((s) => (s === '..' ? o.pop() : s !== '.' && o.push(s))); m[r.getAttribute('Id')] = { p: o.join('/'), t: r.getAttribute('Type') }; }); return m; };
    const sn = sheetWith(wb, /^customer voice$/i); const book = await xml('xl/workbook.xml'); if (!sn || !book) return []; const br = await rel('xl/workbook.xml'); const s = els(book, 'sheet').find((x) => x.getAttribute('name') === sn); const sp = s && br[s.getAttributeNS(RN, 'id')]; if (!sp) return [];
    const out = []; for (const dr of Object.values(await rel(sp.p)).filter((x) => /\/drawing$/.test(x.t))) {
      const x = await xml(dr.p), m = await rel(dr.p); for (const pic of x ? els(x, 'pic') : []) {
        const a = pic.closest ? pic.parentNode : null; const from = a && els(a, 'from')[0]; const row = from ? +els(from, 'row')[0].textContent + 1 : null; const b = els(pic, 'blip')[0]; const t = b && m[b.getAttributeNS(RN, 'embed')]; const f = t && zip.file(t.p); if (!f || !row || row < 4) continue;
        const ext = (/\.(png|jpe?g)$/i.exec(t.p) || [])[1]; if (!ext) continue; const img = await createImageBitmap(new Blob([await f.async('arraybuffer')], { type: /png/i.test(ext) ? 'image/png' : 'image/jpeg' })); const k = Math.min(1, 420 / Math.max(img.width, img.height)); const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); const cx = c.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, c.width, c.height); cx.drawImage(img, 0, 0, c.width, c.height); out.push({ row, src: c.toDataURL('image/jpeg', 0.72) });
      } } return out;
  }
  LM.qualityWeekly = { is, parse, photos, isQuality, GRADES: G };
})(typeof window !== 'undefined' ? window : globalThis);

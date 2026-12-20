/* Cloud storage: when the dashboard is opened as its own website (not inside claude.ai), the records live in the D1 database behind
   /api/* (see cloud/worker.js). Everyone who can sign in sees the same data; only the administrators can upload, delete or restore.
   If /api is not there (local testing, a saved HTML copy, a plain file) it falls back to the browser's own storage exactly as before. */
(function () {
  const LM = window.LM; if (LM.snapshot && LM.snapshot.active) return; if (window.claude) return; if (!/^https?:$/.test(location.protocol)) return;
  const STORES = ['datasets', 'templates', 'history']; const KP = (s) => (s === 'templates' ? 'dept' : 'id');
  const { encode, decode } = LM.codec; const idOf = (s, k) => `${s}-${String(k).slice(0, 120)}`.replace(/[^A-Za-z0-9_\-.~:@+]/g, '_');

  function loginScreen() {
    const { h } = LM; const msg = h('div', { class: 'sub', style: 'color:var(--bad);min-height:18px;margin-top:8px' });
    const pw = h('input', { type: 'password', placeholder: 'Password', autocomplete: 'current-password', autofocus: true, style: 'width:100%;padding:10px 12px;margin-top:8px;border:1px solid var(--line);border-radius:8px;font:inherit;background:var(--surface);color:var(--ink)' });
    const go = h('button', { type: 'submit', class: 'btn primary', style: 'width:100%;margin-top:12px' }, 'Open dashboard');
    const form = h('form', { onsubmit: async (e) => { e.preventDefault(); go.disabled = true; msg.textContent = ''; try { const r = await fetch('/api/login', { method: 'POST', headers: { 'content-type': 'application/json', 'x-lm-request': '1' }, body: JSON.stringify({ password: pw.value }) }); if (r.ok) return location.reload(); let m = 'Could not sign in.'; try { m = (await r.json()).error || m; } catch (x) { /* ignore */ } msg.textContent = m; } catch (x) { msg.textContent = 'No connection. Try again.'; } go.disabled = false; } }, pw, go, msg);
    document.body.append(h('div', { class: 'overlay', style: 'align-items:center' }, h('div', { class: 'modal', style: 'max-width:380px' }, h('div', { class: 'mh' }, h('h3', {}, h('span', { class: 'brand' }, 'Weekly Department Dashboard'))), h('div', { class: 'mb' }, h('div', { class: 'sub' }, 'Enter the password to open the dashboard.'), form))));
    setTimeout(() => pw.focus(), 50);
  }
  LM.ready = (async () => {
    let me; let res;
    const strict = !!window.LM_CLOUD_SITE; // the real website: never fall back to this browser's own storage
    const blocked = (msg) => { LM.notice = msg; LM.viewOnly = true; const no = async () => { throw new Error(msg); }; LM.db = { all: async () => [], get: async () => undefined, put: no, del: no, clear: no }; };
    try { res = await fetch('/api/ping', { cache: 'no-store' }); } catch (e) { if (strict) blocked('No connection to the server. Reload the page in a moment; nothing is shown or saved until it is back.'); return; }
    if (res.status === 404 || res.status === 405 || !(res.headers.get('content-type') || '').includes('json')) { if (strict) blocked('The server did not answer correctly (it may still be updating). Reload the page in a moment; nothing is shown or saved until it does.'); return; } // no cloud back-end here
    if (res.status === 401) { let j = {}; try { j = await res.json(); } catch (e) { /* not json */ } if (j.login) { loginScreen(); await new Promise(() => {}); return; } } // not signed in: show the sign-in form and stop here
    if (!res.ok) { LM.notice = 'The website could not verify your sign-in, or it is not configured yet (Cloudflare Access settings). Nothing is shown or saved until that is fixed.'; LM.viewOnly = true; LM.db = { all: async () => [], get: async () => undefined, put: async () => { throw new Error(LM.notice); }, del: async () => { throw new Error(LM.notice); }, clear: async () => { throw new Error(LM.notice); } }; return; }
    me = await res.json();
    const cache = {}; STORES.forEach((s) => (cache[s] = new Map()));
    const call = async (path, opt = {}) => { const r = await fetch('/api' + path, { cache: 'no-store', ...opt, headers: { 'content-type': 'application/json', 'x-lm-request': '1', ...(opt.headers || {}) } }); if (!r.ok) { let m = ''; try { m = (await r.json()).error; } catch (e) { /* not json */ } throw new Error(m || `Server answered ${r.status}`); } return r.json(); };
    async function pool(items, n, fn) { let i = 0; await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (i < items.length) { const it = items[i++]; await fn(it); } })); }
    let stamp = null; const markStamp = async () => { try { stamp = (await call('/stamp')).stamp; } catch (e) { /* next poll */ } };
    // records already in this page are reused (same id and same updated_at); the rest come in batches of about 600 KB, so no request is heavy for the server
    const known = new Map();
    async function fetchAll(week) {
      let idx; try { idx = (await call('/index?week=' + encodeURIComponent(week))).records; } catch (e) { return (await call(week === 'all' ? '/export' : '/load?week=' + encodeURIComponent(week))).records; } // older server: one big request
      const need = idx.filter((r) => { const k = known.get(r.id); return !(k && k.u === r.updated_at); }); const batches = []; let cur = [], size = 0;
      need.sort((a, b) => (b.size || 0) - (a.size || 0)).forEach((r) => { if (cur.length && (size + (r.size || 0) > 600000 || cur.length >= 60)) { batches.push(cur); cur = []; size = 0; } cur.push(r.id); size += r.size || 0; }); if (cur.length) batches.push(cur);
      await pool(batches, 4, async (ids) => { const { records } = await call('/recs?ids=' + ids.map(encodeURIComponent).join(',')); records.forEach((r) => known.set(r.id, { u: r.updated_at, r })); });
      return idx.map((r) => known.get(r.id)).filter(Boolean).map((k) => k.r);
    }
    async function load(week) {
      const records = await fetchAll(week); const fresh = {}; STORES.forEach((s) => (fresh[s] = new Map()));
      await pool(records, 8, async (r) => { if (!fresh[r.store]) return; try { const rec = await decode(r.data); if (r.week && !rec.week && r.store !== 'templates') rec.week = r.week; fresh[r.store].set(r.key, rec); } catch (e) { console.warn('record not read', r.id, e.message); } });
      STORES.forEach((s) => (cache[s] = fresh[s])); await markStamp();
    }
    const meta = (store, rec) => ({ store, key: String(rec[KP(store)]), dept: rec.dept || null, type: rec.type || null, week: store === 'templates' ? null : rec.week || null, start: rec.start || null, end: rec.end || null, file_name: rec.fileName || null, uploaded_at: rec.uploadedAt || null });
    let chain = Promise.resolve(); const serial = (fn) => (chain = chain.then(fn, fn));
    const denied = () => { throw new Error('View only: your account is not allowed to change data.'); };
    /* originals of uploaded files: store "files", one row per piece of 1.4 MB (key = file hash.piece), never loaded with the weeks */
    const PIECE = 1400000; const b64 = (u8) => { let t = ''; for (let i = 0; i < u8.length; i += 0x8000) t += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(t); };
    async function keepFile(rec, f) { const u8 = new Uint8Array(f.buf); const n = Math.max(1, Math.ceil(u8.length / PIECE));
      for (let i = 0; i < n; i++) await call('/rec', { method: 'PUT', body: JSON.stringify({ store: 'files', key: `${rec.hash}.${i}`, dept: rec.dept || null, type: f.type || null, file_name: f.name, uploaded_at: rec.uploadedAt || null, data: b64(u8.subarray(i * PIECE, (i + 1) * PIECE)) }) }); }
    async function file(hash) { const parts = [];
      for (let i = 0; ; i += 3) { const ids = [i, i + 1, i + 2].map((k) => idOf('files', `${hash}.${k}`)); const { records } = await call('/recs?ids=' + ids.map(encodeURIComponent).join(','));
        ids.forEach((id) => { const r = records.find((x) => x.id === id); if (r) parts.push(Uint8Array.from(atob(r.data), (c) => c.charCodeAt(0))); }); if (records.length < 3) break; }
      return parts.length ? new Blob(parts, { type: 'application/octet-stream' }) : null; }
    /* every saved report matching `pick` (index fields: store, dept, type, week), from any week, not only the weeks this page loaded */
    async function datasets(pick) { const idx = (await call('/index?week=all')).records.filter((r) => r.store === 'datasets' && pick(r)); const need = idx.filter((r) => { const k = known.get(r.id); return !(k && k.u === r.updated_at); }).map((r) => r.id); const b = []; for (let i = 0; i < need.length; i += 40) b.push(need.slice(i, i + 40));
      await pool(b, 4, async (ids) => { const { records } = await call('/recs?ids=' + ids.map(encodeURIComponent).join(',')); records.forEach((r) => known.set(r.id, { u: r.updated_at, r })); });
      const out = []; for (const m of idx) { const k = known.get(m.id); if (!k) continue; try { const rec = await decode(k.r.data); if (m.week && !rec.week) rec.week = m.week; out.push(rec); } catch (e) { /* skip unreadable */ } } return out; }
    LM.cloud = { me, file, datasets, signOut: async () => { try { await call('/logout', { method: 'POST', body: '{}' }); } catch (e) { /* ignore */ } location.reload(); }, load, weeks: async () => (await call('/weeks')).weeks, async exportAll() { const records = await fetchAll('all'); const out = { datasets: [], templates: [], history: [] }; await pool(records, 8, async (r) => { try { const rec = await decode(r.data); if (r.week && !rec.week && r.store !== 'templates') rec.week = r.week; if (out[r.store]) out[r.store].push(rec); } catch (e) { /* skip unreadable */ } }); return out; }, clearWeek: (week) => call('/clear', { method: 'POST', body: JSON.stringify({ week }) }) };
    LM.sharedMode = true; LM.cloudMode = true; LM.viewOnly = !me.canWrite;
    LM.db = {
      all: async (s) => [...cache[s].values()],
      get: async (s, k) => cache[s].get(k),
      put: async (s, v) => { if (!me.canWrite) denied(); cache[s].set(String(v[KP(s)]), v); await serial(async () => { await call('/rec', { method: 'PUT', body: JSON.stringify({ ...meta(s, v), data: await encode(v) }) }); await markStamp(); });
        const f = s === 'datasets' && v.hash && LM._files && LM._files.get(v.hash); if (f) { LM._files.delete(v.hash); serial(() => keepFile(v, f)).catch((e) => LM.toast && LM.toast('The original file could not be kept: ' + e.message)); } },
      del: async (s, k) => { if (!me.canWrite) denied(); cache[s].delete(String(k)); await serial(async () => { await call('/rec?id=' + encodeURIComponent(idOf(s, k)), { method: 'DELETE' }); await markStamp(); }); },
      clear: async (s) => { if (!me.canWrite) denied(); for (const k of [...cache[s].keys()]) await LM.db.del(s, k); },
    };
    if (!me.canWrite) { LM.filePicker = () => document.createElement('span'); LM.dropZone = () => {}; document.documentElement.classList.add('snap'); }
    // other people's uploads appear without a reload (one cheap request every few minutes while the page is open)
    setInterval(async () => { if (document.hidden) return; try { const s = (await call('/stamp')).stamp; if (stamp && s && s !== stamp) { await (LM.week ? LM.week.reload() : load('9999-12-31')); if (LM.refresh) LM.refresh(); if (LM.toast) LM.toast('Dashboard updated with new data'); } } catch (e) { /* offline: try again later */ } }, 180000);
  })();
})();

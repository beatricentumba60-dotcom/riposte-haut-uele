/* Stockage : IndexedDB sur l'appareil, avec partage facultatif par Supabase */
const Base = (() => {
  const mem = new Map(); let db = null, sb = null, user = null, role = null, onChange = () => {};
  const cfg = window.TABLEAU_CONFIG || {}, partage = !!(cfg.supabaseUrl && cfg.supabaseKey);
  // Contenus lourds (« pg| » rapport complet, « img| » image) : rangés à part et lus seulement à l'ouverture
  const lourd = id => /^(pg|img)\|/.test(id), memL = new Map();
  const tx = (nom, mode, fn) => new Promise((ok, ko) => { if (!db) return ok(); const t = db.transaction(nom, mode); fn(t.objectStore(nom)); t.oncomplete = () => ok(); t.onerror = t.onabort = () => ko(t.error || new Error("Espace de stockage insuffisant sur cet appareil.")); });
  const req = r => new Promise((ok, ko) => { r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });
  async function ouvrir(){
    try { db = await new Promise((ok, ko) => { const r = indexedDB.open("riposte-haut-uele", 2); r.onupgradeneeded = () => { const d = r.result; if (!d.objectStoreNames.contains("docs")) d.createObjectStore("docs", {keyPath:"id"}); if (!d.objectStoreNames.contains("lourd")) d.createObjectStore("lourd", {keyPath:"id"}); }; r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); setTimeout(() => ko(new Error("délai")), 6000); }); db.onversionchange = () => db.close(); } catch { db = null; }
    if (db) try { (await req(db.transaction("docs").objectStore("docs").getAll())).forEach(d => mem.set(d.id, d)); } catch {}
  }
  async function local(docs){
    const L = docs.filter(d => lourd(d.id)), fiches = docs.map(d => { if (!lourd(d.id)) return d; const {data, ...f} = d; return f; });
    const plein = L.filter(d => d.data), vide = L.filter(d => d.data === null).map(d => d.id);
    if (L.length) { if (!db) { plein.forEach(d => memL.set(d.id, d.data)); vide.forEach(x => memL.delete(x)); } await tx("lourd", "readwrite", s => { plein.forEach(d => s.put({id:d.id, data:d.data})); vide.forEach(x => s.delete(x)); }); }
    fiches.forEach(d => mem.set(d.id, d)); await tx("docs", "readwrite", s => fiches.forEach(d => s.put(d)));
  }
  const lireLocal = async id => db ? ((await req(db.transaction("lourd").objectStore("lourd").get(id))) || {}).data : memL.get(id);
  // Renvoie un contenu lourd : depuis l'appareil, sinon depuis la base partagée
  async function lire(id){
    const f = mem.get(id); if (!f || f.supprime) return null;
    const d = await lireLocal(id); if (d) return d;
    if (!partage || !navigator.onLine) return undefined;
    const {data, error} = await sb.from("documents").select("id,data").eq("id", id); if (error || !data[0] || !data[0].data) return undefined;
    await local([{...f, data:data[0].data}]); return data[0].data;
  }
  const vider = async () => { mem.clear(); memL.clear(); await tx("docs", "readwrite", s => s.clear()); await tx("lourd", "readwrite", s => s.clear()); };
  // Chaque document : {id, data, maj, supprime, envoye}
  async function ecrire(list){
    if (partage && !peutEcrire()) throw new Error("Votre compte permet la consultation, pas l'importation.");
    const maj = new Date().toISOString(), docs = list.map(d => ({id:d.id, data:d.data, maj, supprime:!!d.supprime, envoye:!partage}));
    await local(docs); if (partage) await synchroniser();
  }
  const peutEcrire = () => !partage || role === "importateur" || role === "admin";
  let encours = null;
  function synchroniser(){ return encours || (encours = _sync().finally(() => encours = null)); }
  async function _sync(){
    if (!partage || !user || !navigator.onLine) return false;
    const pend = [...mem.values()].filter(d => d.envoye === false).sort((a, b) => lourd(b.id) - lourd(a.id)); // les pages et images d'abord
    if (pend.length && peutEcrire()){
      for (let i = 0; i < pend.length;){
        const n = lourd(pend[i].id) ? 5 : 20, lot = pend.slice(i, i + n), pleins = await Promise.all(lot.map(async d => ({id:d.id, supprime:d.supprime, data:d.supprime ? null : lourd(d.id) ? (await lireLocal(d.id)) || null : d.data})));
        const {error} = await sb.from("documents").upsert(pleins); if (error) throw error;
        await local(lot.map(d => ({...d, envoye:true}))); i += n;
      }
    }
    const tirer = async (cols, filtre, f) => {
      const last = [...mem.values()].filter(d => d.serveur && f(d.id)).reduce((a, d) => d.serveur > a ? d.serveur : a, "");
      for (let from = 0; ; from += 200){
        let q = filtre(sb.from("documents").select(cols)).order("maj").order("id").range(from, from + 199); if (last) q = q.gte("maj", last);
        const {data, error} = await q; if (error) throw error;
        await local(data.filter(d => (mem.get(d.id) || {}).envoye !== false).map(d => { const o = mem.get(d.id), r = {...d, serveur:d.maj, envoye:true}; if (lourd(d.id) && (d.supprime || (o && o.serveur && o.serveur !== d.maj))) r.data = null; return r; }));
        if (data.length < 200) break;
      }
    };
    await tirer("id,data,maj,supprime", q => q.not("id", "like", "pg|%").not("id", "like", "img|%"), id => !lourd(id));
    for (const p of ["pg|", "img|"]) await tirer("id,maj,supprime", q => q.like("id", p + "%"), id => id.startsWith(p));
    onChange(); return true;
  }
  async function connexion(){
    sb = sb || supabase.createClient(cfg.supabaseUrl, cfg.supabaseKey);
    const {data} = await sb.auth.getSession(); user = data.session ? data.session.user : null; if (!user) return "login";
    try { const c = JSON.parse(localStorage.getItem("riposte-role") || "null"); if (c && c.id === user.id) role = c.role; } catch {}
    if (navigator.onLine){ const {data:p, error} = await sb.from("profils").select("id,email,role"); if (!error) { profils = p; role = (p.find(x => x.id === user.id) || {}).role || "attente"; try { localStorage.setItem("riposte-role", JSON.stringify({id:user.id, role})); } catch {} } }
    if (!role || role === "attente") { await vider(); return "attente"; }
    return "ok";
  }
  let profils = [];
  async function entrer(email, password){ const {error} = await sb.auth.signInWithPassword({email, password}); if (error) throw error; }
  async function sortir(){ if ([...mem.values()].some(d => d.envoye === false)) await synchroniser().catch(() => {}); await vider(); try { localStorage.removeItem("riposte-role"); } catch {} user = role = null; await sb.auth.signOut(); }
  async function changerRole(id, r){ const {error} = await sb.from("profils").update({role:r}).eq("id", id); if (error) throw error; const p = profils.find(x => x.id === id); if (p) p.role = r; }
  return {ouvrir, ecrire, lire, existe: id => mem.has(id) && !mem.get(id).supprime, synchroniser, connexion, entrer, sortir, changerRole, peutEcrire, partage, profils: () => profils, email: () => user && user.email, role: () => role, tous: () => [...mem.values()].filter(d => !d.supprime), attente: () => [...mem.values()].filter(d => d.envoye === false).length, set onChange(f){ onChange = f; }, durable: () => !!db};
})();

/* Stockage : IndexedDB sur l'appareil, avec partage facultatif par Supabase */
const Base = (() => {
  const mem = new Map(); let db = null, sb = null, user = null, role = null, onChange = () => {};
  const cfg = window.TABLEAU_CONFIG || {}, partage = !!(cfg.supabaseUrl && cfg.supabaseKey);
  const tx = (mode, fn) => new Promise((ok, ko) => { if (!db) return ok(); const t = db.transaction("docs", mode); fn(t.objectStore("docs")); t.oncomplete = () => ok(); t.onerror = t.onabort = () => ko(t.error); });
  async function ouvrir(){
    try { db = await new Promise((ok, ko) => { const r = indexedDB.open("riposte-haut-uele", 1); r.onupgradeneeded = () => r.result.createObjectStore("docs", {keyPath:"id"}); r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); setTimeout(() => ko(new Error("délai")), 4000); }); } catch { db = null; }
    if (db) await new Promise(ok => { const r = db.transaction("docs").objectStore("docs").getAll(); r.onsuccess = () => { r.result.forEach(d => mem.set(d.id, d)); ok(); }; r.onerror = () => ok(); });
  }
  const local = docs => { docs.forEach(d => mem.set(d.id, d)); return tx("readwrite", s => docs.forEach(d => s.put(d))); };
  const vider = () => { mem.clear(); return tx("readwrite", s => s.clear()); };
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
    const pend = [...mem.values()].filter(d => d.envoye === false);
    if (pend.length && peutEcrire()){
      for (let i = 0; i < pend.length; i += 20){
        const lot = pend.slice(i, i + 20), {error} = await sb.from("documents").upsert(lot.map(d => ({id:d.id, data:d.data, supprime:d.supprime}))); if (error) throw error;
        await local(lot.map(d => ({...d, envoye:true})));
      }
    }
    const last = [...mem.values()].filter(d => d.serveur).reduce((a, d) => d.serveur > a ? d.serveur : a, "");
    for (let from = 0; ; from += 200){
      let q = sb.from("documents").select("id,data,maj,supprime").order("maj").order("id").range(from, from + 199); if (last) q = q.gte("maj", last);
      const {data, error} = await q; if (error) throw error;
      await local(data.filter(d => (mem.get(d.id) || {}).envoye !== false).map(d => ({...d, serveur:d.maj, envoye:true})));
      if (data.length < 200) break;
    }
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
  return {ouvrir, ecrire, synchroniser, connexion, entrer, sortir, changerRole, peutEcrire, partage, profils: () => profils, email: () => user && user.email, role: () => role, tous: () => [...mem.values()].filter(d => !d.supprime), attente: () => [...mem.values()].filter(d => d.envoye === false).length, set onChange(f){ onChange = f; }, durable: () => !!db};
})();

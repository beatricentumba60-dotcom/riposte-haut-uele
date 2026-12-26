/* Stockage : IndexedDB sur l'appareil, synchronisé avec le serveur (Supabase) quand config.js est rempli.
   Accès par code : « administrateur » lit et importe, « utilisateur » lit seulement. Le contrôle est fait par le serveur. */
const Base = (() => {
  const mem = new Map(); let db = null, sb = null, user = null, role = null, onChange = () => {}, onVerrou = () => {}, etat = {};
  const COMPTES = {lecteur:"lecture@riposte.invalid", admin:"admin@riposte.invalid"}, CLE = "riposte-session";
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
  // Efface de l'appareil ce que le serveur possède déjà ; un rapport pas encore envoyé n'est jamais effacé
  async function vider(){
    const ids = [...mem.values()].filter(d => d.serveur && d.envoye !== false).map(d => d.id);
    ids.forEach(x => { mem.delete(x); memL.delete(x); }); await tx("docs", "readwrite", s => ids.forEach(x => s.delete(x))); await tx("lourd", "readwrite", s => ids.filter(lourd).forEach(x => s.delete(x)));
  }
  // Chaque document : {id, data, maj, supprime, envoye}
  async function ecrire(list){
    if (partage && !peutEcrire()) throw new Error("Ce code permet de consulter les données, pas de les modifier.");
    const maj = new Date().toISOString(), docs = list.map(d => ({id:d.id, data:d.data, maj, supprime:!!d.supprime, envoye:!partage}));
    await local(docs); if (partage) { await synchroniser(); if (attente() && navigator.onLine) await synchroniser(); }
  }
  const peutEcrire = () => !partage || role === "admin";
  const attente = () => [...mem.values()].filter(d => d.envoye === false || (partage && !d.serveur && !d.supprime)).length;
  let encours = null;
  function synchroniser(){ return encours || (encours = _sync().then(ok => { if (ok) { etat.heure = new Date(); etat.erreur = ""; } return ok; }, e => { etat.erreur = e.message || "erreur"; throw e; }).finally(() => { encours = null; })); }
  const reseau = e => e && (e.name === "AuthRetryableFetchError" || e.status === 0 || e.status >= 500 || /fetch|network/i.test(e.message || ""));
  async function _sync(){
    if (!partage || !user || !navigator.onLine) return false;
    const {data:ses, error:es} = await sb.auth.getSession();
    if (!ses.session) { if (reseau(es) || !navigator.onLine) { etat.erreur = "réseau"; return false; } await oublier(); onVerrou(); return false; } // code changé : il faut le saisir de nouveau
    let nouveau = false;
    const pousser = async () => {
      const pend = [...mem.values()].filter(d => d.envoye === false).sort((a, b) => lourd(b.id) - lourd(a.id)); // les pages et images d'abord
      for (let i = 0; i < pend.length;){
        const n = lourd(pend[i].id) ? 5 : 20, lot = pend.slice(i, i + n), pleins = await Promise.all(lot.map(async d => ({id:d.id, supprime:d.supprime, data:d.supprime ? null : lourd(d.id) ? (await lireLocal(d.id)) || null : d.data})));
        const {error} = await sb.from("documents").upsert(pleins); if (error) throw error;
        await local(lot.filter(d => mem.get(d.id) === d).map(d => ({...d, envoye:true}))); i += n; // modifié pendant l'envoi : renvoyé au prochain passage
      }
    };
    const tirer = async (cols, filtre, f) => {
      const last = [...mem.values()].filter(d => d.serveur && f(d.id)).reduce((a, d) => d.serveur > a ? d.serveur : a, ""), depuis = last && new Date(Date.parse(last) - 120000).toISOString(); // marge de 2 minutes : deux envois simultanés
      for (let from = 0; ; from += 200){
        let q = filtre(sb.from("documents").select(cols)).order("maj").order("id").range(from, from + 199); if (depuis) q = q.gte("maj", depuis);
        const {data, error} = await q; if (error) throw error;
        const change = data.filter(d => { const o = mem.get(d.id); return !o || (o.envoye !== false && o.serveur !== d.maj); }); if (change.some(d => { const o = mem.get(d.id); return !o || o.serveur || o.supprime !== d.supprime; })) nouveau = true;
        if (change.length) await local(change.map(d => { const o = mem.get(d.id), r = {...d, serveur:d.maj, envoye:true}; if (lourd(d.id) && (d.supprime || (o && o.serveur))) r.data = null; return r; }));
        if (data.length < 200) break;
      }
    };
    const recevoir = async () => {
      for (const p of ["pg|", "img|"]) await tirer("id,maj,supprime", q => q.like("id", p + "%"), id => id.startsWith(p));
      await tirer("id,data,maj,supprime", q => q.not("id", "like", "pg|%").not("id", "like", "img|%"), id => !lourd(id));
    };
    if (peutEcrire()) await pousser();
    await recevoir();
    // Rapports importés avant l'installation du serveur, et que le serveur n'a pas : on les envoie
    if (peutEcrire()) { const seuls = [...mem.values()].filter(d => !d.serveur && d.envoye !== false && !d.supprime); if (seuls.length) { for (const d of seuls) await local([lourd(d.id) ? {...d, envoye:false, data:undefined} : {...d, envoye:false}]); await pousser(); await recevoir(); } }
    onChange(nouveau); return true;
  }
  const memoire = v => { try { if (v === undefined) return JSON.parse(localStorage.getItem("riposte-role") || "null"); if (v) localStorage.setItem("riposte-role", JSON.stringify(v)); else localStorage.removeItem("riposte-role"); } catch {} return null; };
  async function oublier(){ memoire(null); user = role = null; try { localStorage.removeItem(CLE); } catch {} await vider(); }
  const client = () => sb = sb || supabase.createClient(cfg.supabaseUrl, cfg.supabaseKey, {auth:{storageKey:CLE, persistSession:true, autoRefreshToken:true, detectSessionInUrl:false}});
  async function connexion(){
    client(); const cache = memoire();
    if (cache) { user = {id:cache.id}; role = cache.role; return "ok"; } // appareil déjà autorisé : ouverture immédiate, la session est vérifiée à la synchronisation
    const {data} = await sb.auth.getSession(); user = data.session ? data.session.user : null; if (!user) return "code";
    if (navigator.onLine){ const {data:p, error:e} = await sb.from("profils").select("id,role").eq("id", user.id); if (!e) { role = (p[0] || {}).role || "attente"; if (role !== "attente") memoire({id:user.id, role}); } else if (!role) throw e; }
    return !role || role === "attente" ? "attente" : "ok";
  }
  // Un seul champ : le code est essayé pour l'utilisateur, puis pour l'administrateur
  async function entrer(code){
    client(); let err; for (const r of ["lecteur", "admin"]) { const {error} = await sb.auth.signInWithPassword({email:COMPTES[r], password:code}); if (!error) return; err = error; if (reseau(error) || error.status === 429) break; }
    throw new Error(reseau(err) ? "Serveur injoignable. Vérifiez la connexion Internet." : err.status === 429 ? "Trop d'essais. Attendez quelques minutes, puis recommencez." : "Code incorrect.");
  }
  async function sortir(){ if (peutEcrire() && attente()) await synchroniser().catch(() => {}); try { await sb.auth.signOut({scope:"local"}); } catch {} await oublier(); } // « local » : les autres appareils restent connectés
  async function changerCode(cible, nouveau){ const {error} = await sb.rpc("changer_code", {cible, nouveau}); if (error) throw error; }
  return {ouvrir, ecrire, lire, existe: id => mem.has(id) && !mem.get(id).supprime, synchroniser, connexion, entrer, sortir, changerCode, peutEcrire, partage, attente, etat, role: () => role, enCours: () => !!encours, tous: () => [...mem.values()].filter(d => !d.supprime && (peutEcrire() || d.serveur)), set onChange(f){ onChange = f; }, set onVerrou(f){ onVerrou = f; }, durable: () => !!db};
})();

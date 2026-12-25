/* Piliers ajoutés par l'utilisateur : définition, page et réglages */
let ciblePilier = null, brouillon = "";
const court = (s, n = 60) => s.length > n ? s.slice(0, n - 1) + "…" : s;
const defPiliers = () => piliers.map(({reps, ...p}) => p);
async function ecrirePiliers(l, g = regles){ await Base.ecrire([{id:"piliers", data:{piliers:l, regles:g}}]); charger(); }
const indPilier = p => [...new Set(p.reps.flatMap(r => r.data.ordre || []))];
const pctPilier = (p, n) => p.reps.some(r => (r.data.pct || []).includes(n));
// Mode d'un indicateur : dernier (valeur du dernier rapport), somme (sur la période) ou non (masqué)
const modePilier = (p, n) => (p.ind || {})[n] || (indPilier(p).indexOf(n) < 8 ? "dernier" : "non");
function valPilier(r, n, z){
  if (z) return ((r.data.zones || {})[z] || {})[n] ?? null;
  if ((r.data.prov || {})[n] != null) return r.data.prov[n];
  if ((r.data.pct || []).includes(n)) return (r.data.tot || {})[n] ?? null;
  const l = Object.values(r.data.zones || {}).map(x => x[n]).filter(v => v != null); return l.length ? som(l, x => x) : (r.data.tot || {})[n] ?? null;
}
function aggPilier(p, n, z){
  const l = dans(p.reps).map(r => [r.date, valPilier(r, n, z)]).filter(x => x[1] != null); if (!l.length) return {v:null};
  return modePilier(p, n) === "somme" && !pctPilier(p, n) ? {v:som(l, x => x[1]), s:`somme de ${l.length} rapport${l.length > 1 ? "s" : ""}`} : {v:der(l)[1], d:der(l)[0], s:`le ${jd(der(l)[0])}`};
}
const fmtP = (p, n, v) => pctPilier(p, n) ? pct(v) : nf(v, 1);
function vPilier(p){
  const ed = Base.peutEcrire(), R = dans(p.reps), L = der(R), tous = indPilier(p), vis = tous.filter(n => modePilier(p, n) !== "non"), zs = zones().filter(z => R.some(r => (r.data.zones || {})[z]));
  const tete = `<div class="tete"><h1>${esc(p.nom)}${L ? `, au ${jl(L.date)}` : ""}</h1><p class="mu">${lieu()}. ${R.length} rapport${R.length > 1 ? "s" : ""} sur la période.</p></div>`;
  const boutons = ed ? `<div class="rang"><button class="b p" data-ipp="">Importer un rapport PowerPoint</button><button class="b" data-ipp="${p.id}">Importer un tableau Excel ou CSV</button>${APERCU ? "" : `<button class="b" data-modele="${p.id}">Modèle Excel (CSV)</button>`}</div>` : "";
  if (!p.reps.length) return tete + vide(`Aucun rapport pour ce pilier. L'application reconnaît ses PowerPoint quand la première diapositive contient « ${esc(p.mot)} ». Vous pouvez aussi importer un tableau avec les colonnes date, zone de santé et une colonne par indicateur.`) + boutons;
  if (!L) return tete + vide("Aucun rapport sur cette période.") + boutons;
  const choix = vis.includes(p.vue) ? p.vue : vis.find(n => zs.some(z => aggPilier(p, n, z).v != null)) || vis[0], J = jours(), zv = choix ? zs.map(z => ({z, a:aggPilier(p, choix, z)})).filter(x => x.a.v != null).sort((a, b) => b.a.v - a.a.v) : [];
  const parZone = vis.filter(n => zs.some(z => aggPilier(p, n, z).v != null)), A = R.flatMap(r => (r.data.aires || []).map(a => ({...a, date:r.date}))).filter(a => (!F.zs || a.zs === F.zs) && (!F.as || Lecture.up(a.as) === Lecture.up(F.as))).reverse(), ia = [...new Set(A.flatMap(a => Object.keys(a)))].filter(k => !["zs", "as", "date"].includes(k));
  const sel = `<select class="ch-in" data-vue="${p.id}" aria-label="Indicateur affiché" style="max-width:100%">${vis.map(n => `<option value="${esc(n)}" ${n === choix ? "selected" : ""}>${esc(court(n))}</option>`).join("")}</select>`;
  return tete + (F.as && !A.length ? noteAire() : "") + `<div class="kpis">${vis.slice(0, 12).map(n => { const a = aggPilier(p, n, F.zs); return kpi(esc(court(n, 70)), fmtP(p, n, a.v), a.s || "non disponible pour ce filtre"); }).join("")}</div>
  ${choix ? `<div class="g2">${J.length > 1 ? carte("Évolution par jour", esc(court(choix, 90)), graph(el => { const v = J.map(d => { const r = R.find(x => x.date === d); return r ? valPilier(r, choix, F.zs) : null; }); G.lignes(el, {xs:J, series:[{nom:court(choix, 40), c:C1, v}], f:x => nf(x, 1), titre:choix}); }), sel) : ""}
  ${carte("Par zone de santé", esc(court(choix, 90)), zv.length ? G.barres(zv.map(({z, a}) => ({nom:cap(z), segs:[{v:Math.max(0, a.v), c:C1}], txt:fmtP(p, choix, a.v), tip:`${cap(z)}\n${choix} : ${fmtP(p, choix, a.v)}\n${a.s}`})), Math.max(1e-9, ...zv.map(x => x.a.v))) : `<p class="mu">Cet indicateur n'est pas détaillé par zone.</p>`, J.length > 1 ? "" : sel)}</div>` : ""}
  ${parZone.length ? carte("Tableau par zone", "", tab(["Zone", ...parZone.map(n => esc(court(n, 40)))], zs.map(z => ({zs:z, c:[`<b>${cap(z)}</b>`, ...parZone.map(n => fmtP(p, n, aggPilier(p, n, z).v))]})))) : ""}
  ${A.length ? carte("Chiffres par aire de santé", "", tab(["Aire", "Zone", "Date", ...ia.map(n => esc(court(n, 40)))], A.slice(0, 200).map(a => ({c:[`<b>${esc(a.as)}</b>`, cap(a.zs), jd(a.date), ...ia.map(n => fmtP(p, n, a[n]))]})))) : ""}
  <div class="g2">${carte("Points saillants et activités", `Rapport du ${jd(L.date)}`, liste([...L.data.points, ...L.data.activites]) + btComplet(p.id, L.date))}${carte("Défis et solutions", `Rapport du ${jd(L.date)}`, liste([...L.data.defis, ...L.data.solutions]))}</div>
  ${boutons}
  ${ed ? `<section class="c"><details class="tv"><summary>Régler les indicateurs de ce pilier (${tous.length} trouvés dans les rapports)</summary><p class="mu pt-s">« Somme » convient à ce qui se compte chaque jour (prélèvements, séances). « Dernière valeur » convient aux cumuls, aux stocks et aux taux.</p><div class="tw"><table><tbody>${tous.map(n => `<tr><td class="w">${esc(n)}</td><td><select class="ch-in" style="width:auto" data-mode="${p.id}" data-n="${esc(n)}" aria-label="Mode">${[["dernier", "Dernière valeur"], ...(pctPilier(p, n) ? [] : [["somme", "Somme sur la période"]]), ["non", "Masqué"]].map(([k, l]) => `<option value="${k}" ${k === modePilier(p, n) ? "selected" : ""}>${l}</option>`).join("")}</select></td></tr>`).join("")}</tbody></table></div></details></section>` : ""}`;
}
function cartePiliers(ed){
  return carte("Piliers", "Chaque pilier a son onglet, et ses indicateurs entrent dans les contrôles de qualité.", `<div class="tw"><table><tbody>
    <tr><td><b>Surveillance</b></td><td class="mu">Intégré</td><td>${surv.length} rapports</td><td></td></tr><tr><td><b>Prise en charge</b></td><td class="mu">Intégré</td><td>${pech.length} rapports</td><td></td></tr>
    ${piliers.map(p => `<tr><td><a href="#${p.id}"><b>${esc(p.nom)}</b></a></td><td class="mu">Reconnu par « ${esc(p.mot)} »</td><td>${p.reps.length} rapports</td><td>${ed ? `<button class="b s d" data-sp="${p.id}">Supprimer</button>` : ""}</td></tr>`).join("")}</tbody></table></div>
    ${ed ? `<form class="rang" id="f-pil"><input class="ch-in" id="pi-nom" placeholder="Nom du pilier, ex. Laboratoire" aria-label="Nom du pilier" value="${esc(brouillon)}" maxlength="40" style="flex:1 1 180px;width:auto"><input class="ch-in" id="pi-mot" placeholder="Mots de la 1re diapositive (facultatif)" aria-label="Mots qui identifient ses rapports" maxlength="60" style="flex:1 1 220px;width:auto"><button class="b p">Ajouter le pilier</button></form><p class="mu pt-s">Les mots servent à reconnaître les PowerPoint de ce pilier. Sans précision, l'application cherche le nom du pilier sur la première diapositive.</p>` : ""}`);
}
function soumetPiliers(e){
  if (e.target.id === "f-regle") { e.preventDefault(); ajouterRegle(); return true; }
  if (e.target.id !== "f-pil") return false; e.preventDefault();
  const nom = $("#pi-nom").value.trim(), mot = $("#pi-mot").value.trim() || nom, plat = s => Lecture.up(s).replace(/[^A-Z0-9]+/g, " ").trim(), m = plat(mot);
  if (!nom) { msg("Indiquez le nom du pilier."); return true; }
  if (m.length < 3 || ["PILIER SURVEILLANCE", "PILIER PRISE EN CHARGE", "HAUT UELE", "PROVINCE DU HAUT UELE"].some(x => x.includes(m))) { msg("Ces mots sont trop courts ou figurent déjà dans les rapports des autres piliers. Choisissez-en de plus précis.", 5000); return true; }
  if (piliers.some(p => plat(p.mot) === m || plat(p.nom) === plat(nom))) { msg("Ce pilier existe déjà."); return true; }
  (async () => { const id = "p_" + (plat(nom).toLowerCase().replace(/ /g, "").slice(0, 14) || "x") + Date.now().toString(36).slice(-3);
    try { await ecrirePiliers([...defPiliers(), {id, nom, mot, ind:{}}]); } catch (er) { msg(er.message); return; }
    brouillon = ""; const f = attentePilier; if (f.length) await importer(f); else { rendre(); msg(`Pilier « ${nom} » ajouté`); } })();
  return true;
}
async function clicPiliers(t, q){
  let x;
  if ((x = q("[data-cp]"))) { brouillon = x.dataset.cp.trim(); if (brouillon === brouillon.toUpperCase()) brouillon = brouillon.charAt(0) + brouillon.slice(1).toLowerCase(); rendre(); $("#pi-nom").focus(); $("#f-pil").scrollIntoView({block:"center"}); return true; }
  if ((x = q("[data-ipp]"))) { ciblePilier = x.dataset.ipp || null; $("#fichiers").click(); return true; }
  if ((x = q("[data-modele]"))) { const p = piliers.find(y => y.id === x.dataset.modele), ind = indPilier(p).filter(n => modePilier(p, n) !== "non"), d = (fin() || new Date().toISOString().slice(0, 10)).split("-").reverse().join("/"); telecharger(`modele_${p.id.slice(2)}.csv`, csv([["date", "zone de sante", ...(ind.length ? ind : ["indicateur 1", "indicateur 2"])], ...ZONES.map(z => [d, cap(z)])]), "text/csv"); return true; }
  if ((x = q("[data-sp]"))) { if (!x.dataset.ok) { x.dataset.ok = 1; x.textContent = "Supprimer le pilier et ses rapports ?"; return true; } const p = piliers.find(y => y.id === x.dataset.sp); try { await Base.ecrire([{id:"piliers", data:{piliers:defPiliers().filter(y => y.id !== p.id), regles:regles.filter(r => !r.a.startsWith(p.id + ":") && !r.b.startsWith(p.id + ":"))}}, ...(await docsSuppr(p.reps.map(r => r.id)))]); } catch (er) { msg(er.message); } charger(); rendre(); return true; }
  if ((x = q("[data-sr]"))) { try { await ecrirePiliers(defPiliers(), regles.filter((_, i) => i !== +x.dataset.sr)); } catch (er) { msg(er.message); } rendre(); return true; }
  if (t.id === "q-csv") { exportQualite(); return true; }
  return false;
}
async function changePiliers(t, v){
  const id = t.dataset.mode || t.dataset.vue; if (!id) { if (t.id === "q-mat") { F.mat = v; rendre(); return true; } return false; }
  if (t.dataset.vue && !Base.peutEcrire()) { piliers.find(p => p.id === id).vue = v; rendre(); return true; }
  try { await ecrirePiliers(defPiliers().map(p => p.id !== id ? p : t.dataset.vue ? {...p, vue:v} : {...p, ind:{...p.ind, [t.dataset.n]:v}})); } catch (e) { msg(e.message); }
  const ouvert = !!t.dataset.mode; rendre(); if (ouvert) { const d = $("#main details.tv:last-of-type"), y = $$("#main details").pop(); (y || d).open = true; } return true;
}

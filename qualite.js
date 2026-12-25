/* Qualité des données : complétude, cohérence dans chaque rapport, cohérence entre piliers */
const pluriel = (n, s) => `${nf(n)} ${s}${n > 1 ? "s" : ""}`;
/* Contrôles d'un rapport. Renvoie {n: contrôles faits, l: anomalies [{cat, cle, zs, t}]} */
function controles(r){
  const l = [], d = r.data; let n = 0;
  const test = (ok, cat, cle, zs, t) => { n++; if (!ok) l.push({cat, cle, zs, t}); }, egal = (a, b, ...x) => { if (a != null && b != null) test(Math.abs(a - b) <= .05, ...x); };
  (r.avis || []).forEach(t => l.push({cat:"Structure du fichier", cle:t, zs:"", t})); n += (r.avis || []).length;
  if (r.type === "surv"){
    const ap = d.apercu || {}, ct = d.casTot || {}, TX = "Totaux différents", BA = "Cumul en baisse";
    if (d.cas) { const T = k => som(Object.values(d.cas), x => x[k]);
      egal(T("cas"), ap.cumul, TX, "Cas : aperçu et tableau par zone", "", `Cumul des cas : ${ap.cumul} dans l'aperçu, ${T("cas")} en additionnant les zones.`);
      egal(T("deces"), ap.deces, TX, "Décès : aperçu et tableau par zone", "", `Décès cumulés : ${ap.deces} dans l'aperçu, ${T("deces")} dans le tableau par zone.`);
      egal(T("gueris"), ct.gueris, TX, "Guéris : total affiché et somme des zones", "", `Guéris : total affiché ${ct.gueris}, somme des zones ${T("gueris")}.`);
      Object.entries(d.cas).forEach(([z, c]) => test(c.gueris + c.deces <= c.cas, "Valeurs impossibles", "Guéris et décès dépassent les cas", z, `Guéris (${c.gueris}) et décès (${c.deces}) dépassent les cas (${c.cas}).`));
      const p = avant(r.date); if (p) Object.entries(d.cas).forEach(([z, c]) => { const q = casZ(p, z); [["cas", "cas"], ["gueris", "guéris"], ["deces", "décès"]].forEach(([k, x]) => test(c[k] >= q[k], BA, `Cumul des ${x} en baisse`, z, `Le cumul des ${x} passe de ${q[k]} (${jd(p.date)}) à ${c[k]}.`)); }); }
    casDuJour(r).ecarts.forEach(e => test(false, "Nouveaux cas", "Nouveaux cas annoncés et cumul de la zone", e.z, `${nf(e.a)} nouveau(x) cas annoncé(s), mais le cumul change de ${e.b > 0 ? "+" : ""}${nf(e.b)}.`));
    if (ap.vivants != null) egal(ap.vivants + ap.deces, ap.cumul, TX, "Aperçu : vivants + décès et cumul", "", `Vivants (${ap.vivants}) + décès (${ap.deces}) = ${ap.vivants + ap.deces}, mais cumul = ${ap.cumul}.`);
    if (ap.agentsTotal && Object.keys(ap.agents || {}).length) { const s = som(Object.values(ap.agents), a => a.cas); egal(s, ap.agentsTotal, TX, "Agents de santé : total et somme des zones", "", `Agents de santé : total affiché ${ap.agentsTotal}, somme des zones ${s}.`); }
    if (d.alertes) { const x = Object.entries(d.alertes).filter(y => y[1]), T = k => som(x, y => y[1][k]), t = d.alertesTot || {};
      [["total", "reçues"], ["ver", "vérifiées"], ["val", "validées"], ["inv", "invalidées"]].forEach(([k, m]) => egal(T(k), t[k], TX, `Alertes ${m} : total et somme des zones`, "", `Alertes ${m} : total affiché ${t[k]}, somme des zones ${T(k)}.`));
      x.forEach(([z, a]) => { if (a.total != null && a.ver != null) test(a.ver >= a.total, "Alertes non vérifiées", "Alertes non vérifiées", z, `${a.total - a.ver} alerte(s) non vérifiée(s) sur ${a.total}.`); if (a.val != null && a.inv != null && a.ver != null) test(a.val + a.inv === a.ver, "Valeurs impossibles", "Validées + invalidées ≠ vérifiées", z, `Validées (${a.val}) + invalidées (${a.inv}) ≠ vérifiées (${a.ver}).`); });
      const s = serie[r.date]; if (s) egal(s.alertes, T("total"), TX, "Alertes : courbe et tableau par zone", "", `Courbe des alertes : ${s.alertes} pour ce jour, contre ${T("total")} dans le tableau.`);
      if (d.sources && d.sources.total) egal(d.sources.total.total, T("total"), TX, "Alertes : par source et par zone", "", `Alertes par source : ${d.sources.total.total}, contre ${T("total")} par zone.`); }
    if (d.contacts) { const p = der(surv.filter(x => x.date < r.date && x.data.contacts)); Object.entries(d.contacts).forEach(([z, c]) => { if (!c) return; const m = som(["absence", "perdus", "jamais", "refus", "deplaces"], k => c[k]);
      egal(m, c.suivre - c.vus, "Suivi des contacts", "Raisons des non-vus incomplètes", z, `${c.suivre - c.vus} contacts non vus, mais ${m} raisons données.`);
      const q = p && plus(p.date, 1) === r.date && p.data.contacts[z]; if (q && q.reste != null) egal(c.report, q.reste, "Suivi des contacts", "Report différent du reste de la veille", z, `Report de ${c.report} contacts, alors que ${q.reste} restaient à suivre la veille.`); }); }
    if (d.sites && d.sitesTot) { const a = som(d.sites, s => s.vis); egal(a, d.sitesTot.vis, TX, "Sites visités : total et somme", "", `Sites visités : total affiché ${d.sitesTot.vis}, somme ${a}.`); }
  }
  if ((d.images || []).length) { const p = der(tousRapports().filter(x => x.type === r.type && x.date < r.date && x.data.images)); if (p) d.images.forEach(im => test(!p.data.images.some(y => y.h === im.h), "Image non mise à jour", `Image inchangée, diapositive ${im.d}`, "", `« ${im.ti} » (diapositive ${im.d}) : même image que dans le rapport du ${jd(p.date)}.`)); }
  if (r.type === "surv") { /* contrôles faits plus haut */ } else if (r.type === "pech"){
    const N = {litsC:"Lits confirmés", hospC:"Confirmés hospitalisés", hospS:"Suspects hospitalisés", admS:"Admissions de suspects", gueris:"Guéris", decC:"Décès de confirmés", decS:"Décès de suspects", decS24:"Décès de suspects en moins de 24 h", legerC:"Confirmés légers", cumC:"Cumul confirmés", cumS:"Cumul suspects", cumG:"Cumul guéris", cumD:"Cumul décès"}, s = k => som(CTES, c => d.cte[c][k]), zc = c => CTE_ZS[c] || c;
    Object.entries(N).forEach(([k, m]) => egal(s(k), d.tot[k], "Totaux différents", `${m} : total et somme des centres`, "", `${m} : total affiché ${d.tot[k]}, somme des centres ${s(k)}.`));
    CTES.forEach(c => { const x = d.cte[c]; [["C", "confirmés"], ["S", "suspects"]].forEach(([k, m]) => { const a = (x["leger" + k] || 0) + (x["modere" + k] || 0) + (x["severe" + k] || 0); if (x["hosp" + k] != null) test(a === x["hosp" + k], "Valeurs impossibles", `Gravité incomplète des ${m}`, zc(c), `${nomCte(c)} : ${x["hosp" + k]} ${m} hospitalisés, mais ${a} classés par gravité.`); if (x["hosp" + k] != null && x["lits" + k] != null) test(x["hosp" + k] <= x["lits" + k], "Valeurs impossibles", "Plus de malades que de lits", zc(c), `${nomCte(c)} : ${x["hosp" + k]} ${m} pour ${x["lits" + k]} lits.`); }); });
    const p = der(pech.filter(x => x.date < r.date)); if (p) CTES.forEach(c => { const x = d.cte[c], q = p.data.cte[c]; ["cumC", "cumS", "cumG", "cumD"].forEach(k => { if (x[k] != null && q[k] != null) test(x[k] >= q[k], "Cumul en baisse", `${N[k]} en baisse`, zc(c), `${nomCte(c)} : ${N[k].toLowerCase()} passe de ${q[k]} (${jd(p.date)}) à ${x[k]}.`); });
      if (plus(p.date, 1) === r.date) [["C", "confirmés"], ["S", "suspects"]].forEach(([k, m]) => egal(x["rep" + k], q["hosp" + k], "Mouvements des malades", `Report des ${m} différent de la veille`, zc(c), `${nomCte(c)} : report de ${x["rep" + k]} ${m}, contre ${q["hosp" + k]} hospitalisés la veille.`)); });
  } else {
    const p0 = piliers.find(x => x.id === r.type), prev = p0 && der(p0.reps.filter(x => x.date < r.date));
    (d.ordre || []).forEach(k => { const v = Object.entries(d.zones || {}).filter(x => x[1][k] != null), px = (d.pct || []).includes(k);
      if (v.length && !px && (d.tot || {})[k] != null) { const s = som(v, x => x[1][k]); egal(s, d.tot[k], "Totaux différents", `${k} : total et somme des zones`, "", `${k} : total affiché ${nf(d.tot[k], 1)}, somme des zones ${nf(s, 1)}.`); }
      if (px) v.forEach(([z, o]) => test(o[k] >= 0 && o[k] <= 100, "Valeurs impossibles", `${k} hors de 0 à 100 %`, z, `${k} : ${pct(o[k])}.`));
      if (/CUMUL/.test(Lecture.up(k)) && prev) v.forEach(([z, o]) => { const q = ((prev.data.zones || {})[z] || {})[k]; if (q != null) test(o[k] >= q, "Cumul en baisse", `${k} en baisse`, z, `${k} passe de ${nf(q)} (${jd(prev.date)}) à ${nf(o[k])}.`); }); });
  }
  return {n, l};
}

/* ---------- valeurs inhabituelles, à confirmer auprès de la zone ---------- */
function inhabituelles(){
  const [a, b] = periode(), o = [];
  ZONES.forEach(z => { const s = surv.filter(r => (r.data.alertes || {})[z]).map(r => ({d:r.date, v:r.data.alertes[z].total})).filter(x => x.v != null);
    s.forEach(x => { if (x.d < a || x.d > b || s.length < 5) return; const w = s.filter(y => y !== x).map(y => y.v).sort((p, q) => p - q), m = w[w.length >> 1]; if (x.v >= 10 && x.v >= 3 * Math.max(1, m)) o.push({zs:z, d:x.d, t:`${x.v} alertes le ${jd(x.d)}, contre ${m} un jour habituel (médiane).`}); });
    const p = s.filter(x => x.d >= a && x.d <= b); let k = 0; for (let i = p.length - 1; i >= 0 && p[i].v === 0; i--) k++; if (k >= 3) o.push({zs:z, d:der(p).d, t:`Zéro alerte dans ses ${k} derniers rapports : la zone est-elle vraiment silencieuse ?`}); });
  return o.filter(x => !F.zs || x.zs === F.zs);
}

/* ---------- cohérence entre piliers ---------- */
// flux = se compte chaque jour (on additionne) ; stock = situation du jour (on compare la dernière date commune)
function indicateurs(){
  const o = {}, cz = k => (r, z) => r.data.cas ? casZ(r, z)[k] : null, al = k => (r, z) => ((r.data.alertes || {})[z] || {})[k] ?? null, co = k => (r, z) => ((r.data.contacts || {})[z] || {})[k] ?? null;
  const cte = k => (r, z) => { const l = CTES.filter(c => (CTE_ZS[c] || c) === z).map(c => r.data.cte[c][k]).filter(v => v != null); return l.length ? som(l, x => x) : null; };
  const aj = (p, reps, k, nom, m, f) => o[`${p}:${k}`] = {id:`${p}:${k}`, pil:p, nom, m, reps, f};
  [["cas", "Cas confirmés (cumul)"], ["gueris", "Guéris (cumul)"], ["deces", "Décès (cumul)"]].forEach(([k, n]) => aj("surv", surv, k, n, "stock", cz(k)));
  aj("surv", surv, "actifs", "Cas ni guéris ni décédés", "stock", (r, z) => { if (!r.data.cas) return null; const c = casZ(r, z); return c.cas - c.gueris - c.deces; });
  [["total", "Alertes reçues"], ["val", "Suspects validés"], ["transf", "Suspects transférés au CT/CTE"]].forEach(([k, n]) => aj("surv", surv, k, n, "flux", al(k)));
  [["suivre", "Contacts à suivre"], ["vus", "Contacts vus"]].forEach(([k, n]) => aj("surv", surv, k, n, "stock", co(k)));
  [["cumC", "Confirmés (cumul)"], ["cumS", "Suspects (cumul)"], ["cumG", "Guéris (cumul)"], ["cumD", "Décès (cumul)"], ["hospC", "Confirmés hospitalisés"], ["hospS", "Suspects hospitalisés"]].forEach(([k, n]) => aj("pech", pech, k, n, "stock", cte(k)));
  [["admS", "Admissions de suspects"], ["admC", "Admissions de confirmés"], ["gueris", "Guéris sortis"], ["decC", "Décès de confirmés"], ["nonCas", "Non-cas sortis"], ["prel", "Prélèvements"]].forEach(([k, n]) => aj("pech", pech, k, n, "flux", cte(k)));
  piliers.forEach(p => indPilier(p).filter(n => !pctPilier(p, n)).forEach(n => aj(p.id, p.reps, n, n, modePilier(p, n) === "somme" ? "flux" : "stock", (r, z) => valPilier(r, n, z))));
  return o;
}
const REGLES0 = [
  {a:"surv:transf", b:"pech:admS", rel:"egal", t:"Suspects transférés et suspects admis", x:"Chaque suspect transféré devrait être admis dans un centre. Un malade venu de lui-même, ou admis le lendemain, peut expliquer un petit écart."},
  {a:"surv:actifs", b:"pech:hospC", rel:"egal", t:"Cas en cours et confirmés hospitalisés", x:"Un cas confirmé qui n'est ni guéri ni décédé devrait être dans un centre. Sinon : guérison ou décès non enregistré, évasion, ou soins hors centre."},
  {a:"surv:gueris", b:"pech:cumG", rel:"egal", t:"Guéris", x:"Les deux piliers comptent les mêmes personnes. L'écart vient souvent d'une zone d'origine différente de la zone du centre."},
  {a:"surv:cas", b:"pech:cumC", rel:"sup", t:"Cas confirmés", x:"La surveillance peut en compter plus (décès communautaires confirmés), mais pas moins que les centres."},
  {a:"surv:deces", b:"pech:cumD", rel:"sup", t:"Décès", x:"La surveillance compte aussi les décès hors des centres : son total ne devrait pas être plus bas."}
];
function comparer(g, I){
  const A = I[g.a], B = I[g.b]; if (!A || !B) return null;
  const da = dans(A.reps), db = dans(B.reps), flux = A.m === "flux" && B.m === "flux";
  const lg = zones().map(z => { const p = da.map(r => { const q = db.find(x => x.date === r.date); return q ? [r.date, A.f(r, z), B.f(q, z)] : null; }).filter(x => x && x[1] != null && x[2] != null); if (!p.length) return null; const u = flux ? [`${p.length} j`, som(p, x => x[1]), som(p, x => x[2])] : der(p); return {z, d:u[0], a:u[1], b:u[2]}; }).filter(x => x && (x.a || x.b));
  lg.forEach(x => { x.e = x.a - x.b; x.ok = g.rel === "sup" ? x.e >= 0 : Math.abs(x.e) < .05; }); return {A, B, flux, lg, ok:lg.filter(x => x.ok).length};
}
const relTxt = r => r === "sup" ? "au moins égal à" : "égal à";
function blocRegle(g, c, i){
  if (!c || !c.lg.length) return `<section class="c"><header><div><h2>${esc(g.t)}</h2><p>Aucune date commune aux deux piliers sur cette période.</p></div>${i != null && Base.peutEcrire() ? `<button class="b s d" data-sr="${i}">Retirer</button>` : ""}</header></section>`;
  const dt = c.flux ? "Sommes des jours où les deux piliers ont rapporté" : `Dernière date commune : ${jd(c.lg.map(x => x.d).sort().pop())}`, lg = [...c.lg].sort((x, y) => x.ok - y.ok || Math.abs(y.e) - Math.abs(x.e)), T = k => som(c.lg, x => x[k]);
  return `<section class="c"><header><div><h2>${esc(g.t)}</h2><p>${dt}. Attendu : ${esc(nomType(c.A.pil))} ${relTxt(g.rel)} ${esc(nomType(c.B.pil))}.</p></div><span class="et ${c.ok === c.lg.length ? "ok" : "wa"}">${c.ok} sur ${c.lg.length} ${c.lg.length > 1 ? "concordent" : "concorde"}</span>${i != null && Base.peutEcrire() ? `<button class="b s d" data-sr="${i}">Retirer</button>` : ""}</header>
  ${tab(["Zone", `${esc(nomType(c.A.pil))} : ${esc(court(c.A.nom, 34))}`, `${esc(nomType(c.B.pil))} : ${esc(court(c.B.nom, 34))}`, "Écart"], lg.map(x => ({zs:x.z, c:[`<b>${cap(x.z)}</b>`, nf(x.a, 1), nf(x.b, 1), `<span class="et ${x.ok ? "ok" : "wa"}" title="${x.ok ? "Concorde" : "Ne concorde pas"}">${x.ok ? "✓ " : ""}${(x.e > 0 ? "+" : "") + nf(x.e, 1)}</span>`]})), lg.length > 1 ? ["Total", nf(T("a"), 1), nf(T("b"), 1), (T("e") > 0 ? "+" : "") + nf(T("e"), 1)] : null, "fix cmp")}
  ${g.x ? `<p class="mu pt-s">${esc(g.x)}</p>` : ""}</section>`;
}
async function ajouterRegle(){
  const a = $("#r-a").value, b = $("#r-b").value, rel = $("#r-r").value, I = indicateurs();
  if (a === b) { msg("Choisissez deux indicateurs différents."); return; }
  if (I[a].m !== I[b].m) { msg("Ces indicateurs ne se comparent pas : l'un s'additionne par jour, l'autre est une valeur du jour. Changez le mode dans l'onglet du pilier.", 6000); return; }
  try { await ecrirePiliers(defPiliers(), [...regles, {a, b, rel, t:`${I[a].nom} et ${I[b].nom}`.slice(0, 120)}]); rendre(); msg("Comparaison ajoutée"); } catch (e) { msg(e.message); }
}

/* ---------- page ---------- */
function anomalies(){ const f = l => l.filter(x => !F.zs || x.zs === F.zs); return dans(tousRapports()).sort((a, b) => a.date < b.date ? 1 : -1).map(r => { const c = controles(r); return {r, n:c.n, l:f(c.l)}; }); }
function vQualite(){
  if (!dates.length) return vide("Aucune donnée à contrôler.");
  const J = jours().filter(d => d >= dates[0]), S = dans(surv), A = anomalies(), nb = som(A, x => x.l.length), nc = som(A, x => x.n), I = indicateurs(), C0 = REGLES0.map(g => [g, comparer(g, I)]), C1p = regles.map((g, i) => [g, comparer(g, I), i]), CC = [...C0, ...C1p].filter(x => x[1] && x[1].lg.length), tc = som(CC, x => x[1].lg.length), ok = som(CC, x => x[1].ok);
  const pils = [["surv", "Surveillance", surv], ["pech", "Prise en charge", pech], ...piliers.map(p => [p.id, p.nom, p.reps])], attendus = som(pils, p => p[2].length ? J.filter(d => d >= p[2][0].date).length : 0), recus = som(pils, p => dans(p[2]).length);
  const za = zones(), RA = som(S, r => za.filter(z => (r.data.alertes || {})[z]).length), zc = za.filter(z => ZC.includes(z)), RC = som(S, r => zc.filter(z => (r.data.contacts || {})[z]).length);
  const grp = {}; A.forEach(({r, l}) => l.forEach(x => { const k = r.type + "|" + x.cle + "|" + x.zs, g = grp[k] = grp[k] || {type:r.type, cat:x.cat, cle:x.cle, zs:x.zs, dt:new Set(), t:x.t, d:r.date, n:0}; g.dt.add(r.date); g.n++; })); const G1 = Object.values(grp).sort((a, b) => b.dt.size - a.dt.size || (a.d < b.d ? 1 : -1));
  const cats = {}; G1.forEach(g => cats[g.cat] = (cats[g.cat] || 0) + g.n); const cl = Object.entries(cats).sort((a, b) => b[1] - a[1]), pz = ZONES.map(z => [z, som(G1.filter(g => g.zs === z), g => g.n)]).filter(x => x[1]).sort((a, b) => b[1] - a[1]), inh = inhabituelles();
  const MAT = {pil:["Rapports reçus par pilier", ""], alertes:["Zones : alertes", ""], contacts:["Zones : contacts", ""]}, mat = MAT[F.mat] ? F.mat : "pil", Jm = J.slice(-21);
  const lignes = mat === "pil" ? pils.map(([id, n, reps]) => [n, Jm.map(d => reps.some(r => r.date === d) ? ["ok", "Reçu"] : reps.length && d >= reps[0].date ? ["ko", "Absent"] : null)]) : (mat === "alertes" ? za : zc).map(z => [cap(z), Jm.map(d => { const r = surv.find(x => x.date === d); if (!r) return null; const v = (r.data[mat] || {})[z]; return v ? ["ok", nf(mat === "alertes" ? v.total : v.suivre)] : ["ko", "ND"]; })]);
  const opt = m => { const by = {}; Object.values(I).forEach(x => (by[x.pil] = by[x.pil] || []).push(x)); return Object.entries(by).map(([p, l]) => `<optgroup label="${esc(nomType(p))}">${l.map(x => `<option value="${esc(x.id)}">${esc(court(x.nom))}${x.m === "flux" ? " (par jour)" : ""}</option>`).join("")}</optgroup>`).join(""); };
  const pire = CC.map(([g, c]) => [g, c.lg.length - c.ok]).sort((a, b) => b[1] - a[1])[0];
  return `<div class="tete"><h1>Qualité : ${tc ? `les piliers concordent dans ${ok} comparaison${ok > 1 ? "s" : ""} sur ${tc}` : pluriel(nb, "anomalie") + " dans les rapports"}</h1><p class="mu">${lieu()}. L'application montre les écarts, mais ne corrige aucun chiffre.${pire && pire[1] ? ` La comparaison la moins concordante est « ${esc(pire[0].t)} ».` : ""}</p></div>
  <div class="kpis">${kpi("Rapports reçus", `${recus}/${attendus}`, attendus ? pct(recus / attendus * 100) : "")}${kpi("Complétude des alertes", S.length ? pct(RA / (S.length * za.length) * 100) : "ND", `${nf(RA)} envois sur ${nf(S.length * za.length)} attendus`)}${zc.length ? kpi("Complétude des contacts", S.length ? pct(RC / (S.length * zc.length) * 100) : "ND", `${nf(RC)} envois sur ${nf(S.length * zc.length)} attendus`) : ""}${kpi("Anomalies dans les rapports", nf(nb), F.zs ? "pour cette zone" : `sur ${nf(nc)} contrôles`)}${kpi("Écarts entre piliers", tc ? `${tc - ok}/${tc}` : "ND", "comparaisons par zone")}</div>
  <h2 style="margin-top:8px">Cohérence entre les piliers</h2>
  <div class="g2">${[...C0.map(([g, c]) => blocRegle(g, c)), ...C1p.map(([g, c, i]) => blocRegle(g, c, i))].join("")}
  ${Base.peutEcrire() ? carte("Ajouter une comparaison", "Tout indicateur d'un pilier peut être comparé à celui d'un autre, y compris ceux que vous ajoutez.", `<form class="rang" id="f-regle"><select class="ch-in" id="r-a" aria-label="Premier indicateur" style="flex:1 1 220px;width:auto">${opt()}</select><select class="ch-in" id="r-r" aria-label="Relation attendue" style="width:auto"><option value="egal">doit être égal à</option><option value="sup">doit être au moins égal à</option></select><select class="ch-in" id="r-b" aria-label="Second indicateur" style="flex:1 1 220px;width:auto">${opt()}</select><button class="b">Ajouter</button></form>`) : ""}</div>
  <h2 style="margin-top:8px">Complétude</h2>
  ${carte("Rapports et envois reçus", mat === "pil" ? "Un rapport par pilier et par jour" : mat === "alertes" ? "Alertes reçues ; ND = la zone n'a pas rapporté" : "Contacts à suivre ; ND = la zone n'a pas rapporté", lignes.length ? `<div class="tw"><table class="mat fix"><thead><tr><th></th>${Jm.map(d => `<th>${jd(d)}</th>`).join("")}<th>Reçus</th></tr></thead><tbody>${lignes.map(([n, l]) => { const v = l.filter(Boolean); return `<tr><td>${esc(n)}</td>${l.map(x => `<td>${x ? `<i class="${x[0]}">${x[1]}</i>` : ""}</td>`).join("")}<td><b>${v.length ? pct(v.filter(x => x[0] === "ok").length / v.length * 100) : "—"}</b></td></tr>`; }).join("")}</tbody></table></div>` : `<p class="mu">Cette zone n'a pas de suivi de contacts attendu.</p>`, `<select class="ch-in" id="q-mat" aria-label="Tableau de complétude">${Object.entries(MAT).map(([k, x]) => `<option value="${k}" ${k === mat ? "selected" : ""}>${x[0]}</option>`).join("")}</select>`)}
  <h2 style="margin-top:8px">Cohérence dans chaque rapport</h2>
  <div class="g2">${carte("Anomalies par type", "", cl.length ? G.barres(cl.map(([k, v]) => ({nom:k, segs:[{v, c:C2}], txt:nf(v), tip:`${k} : ${v}`})), cl[0][1]) : `<p class="mu">Aucune anomalie.</p>`)}${F.zs ? "" : carte("Anomalies par zone", "Hors écarts sur les totaux de la province", pz.length ? G.barres(pz.map(([z, v]) => ({nom:cap(z), segs:[{v, c:C2}], txt:nf(v), tip:`${cap(z)} : ${v}`})), pz[0][1]) : `<p class="mu">Aucune anomalie.</p>`)}</div>
  ${carte("Anomalies à corriger", "Les plus fréquentes d'abord. Une anomalie qui revient chaque jour vient souvent du modèle de rapport.", G1.length ? `<div class="tw"><table class="anom"><thead><tr><th>Anomalie</th><th>Zone</th><th>Pilier</th><th>Jours</th><th>Dernier exemple</th></tr></thead><tbody>${G1.slice(0, 60).map(g => `<tr><td class="w"><b>${esc(g.cle)}</b></td><td>${g.zs ? cap(g.zs) : "Province"}</td><td>${esc(nomType(g.type))}</td><td>${g.dt.size}</td><td class="w"><span class="mu">${jd(g.d)} :</span> ${esc(g.t)}</td></tr>`).join("")}</tbody></table></div>${G1.length > 60 ? `<p class="mu pt-s">60 premières sur ${G1.length}. L'export les contient toutes.</p>` : ""}` : `<p class="mu">Aucune anomalie sur cette période.</p>`, APERCU ? "" : `<button class="b s" id="q-csv">Exporter vers Excel (CSV)</button>`)}
  ${carte("Valeurs inhabituelles à confirmer", "Alertes trois fois plus nombreuses que d'habitude (10 au moins), ou zéro alerte dans trois rapports de suite. Ce ne sont pas forcément des erreurs.", inh.length ? `<ul class="l">${inh.map(x => `<li><b>${cap(x.zs)}</b> : ${esc(x.t)}</li>`).join("")}</ul>` : `<p class="mu">Rien d'inhabituel sur cette période.</p>`)}`;
}
function exportQualite(){
  const I = indicateurs(), l = [["Type", "Date", "Pilier", "Zone de santé", "Anomalie", "Détail"]];
  anomalies().forEach(({r, l:x}) => x.forEach(a => l.push([a.cat, r.date, nomType(r.type), a.zs ? cap(a.zs) : "Province", a.cle, a.t])));
  [...REGLES0, ...regles].forEach(g => { const c = comparer(g, I); if (c) c.lg.filter(x => !x.ok).forEach(x => l.push(["Écart entre piliers", c.flux ? periode().join(" au ") : x.d, `${nomType(c.A.pil)} / ${nomType(c.B.pil)}`, cap(x.z), g.t, `${c.A.nom} : ${x.a} ; ${c.B.nom} : ${x.b} ; écart ${x.e}`])); });
  inhabituelles().forEach(x => l.push(["Valeur inhabituelle", x.d, "Surveillance", cap(x.zs), "À confirmer", x.t]));
  telecharger(`qualite_${periode().join("_au_")}.csv`, csv(l), "text/csv");
}

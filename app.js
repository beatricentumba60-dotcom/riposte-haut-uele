/* Tableau de bord : filtres, indicateurs, pages et importation */
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const cap = z => z.toLowerCase().replace(/(^|\s)\S/g, c => c.toUpperCase());
const ONG = [["vue", "Vue d'ensemble"], ["alertes", "Alertes"], ["contacts", "Contacts"], ["cas", "Cas confirmés"], ["pech", "Prise en charge"], ["terrain", "Terrain et aires"], ["donnees", "Données"]];
const APERCU = !!window.APERCU;
const C1 = "var(--c1)", C2 = "var(--c2)", C3 = "var(--c3)", GR = "var(--gris)";
const REPERE = 90; // repère de suivi des contacts, en %
// Aires citées dans les rapports du 14 au 20/12/2026 ; liste modifiable dans « Données »
const AIRES0 = [["ISIRO","Telalingbi"],["ISIRO","Tuluba"],["RUNGU","Nangazizi"],["WATSA","Durba"],["WATSA","Toyota"],["WATSA","Bethanie"],["WAMBA","Mambati"],["WAMBA","Abanagomu"],["WAMBA","Bolebole"],["PAWA","Abiangama"],["PAWA","Babonde"],["DUNGU","Mussa"],["GOMBARI","Apodo"],["","Dilolo"]].map(([zs, nom]) => ({zs, nom}));

let F = {zs:"", as:"", per:"7", de:"", a:"", carte:"cas"};
try { F = {...F, ...JSON.parse(localStorage.getItem("riposte-filtres") || "{}")}; } catch {}
let surv = [], pech = [], serie = {}, dates = [], aires = [], asDocs = [], mentions = [], dessins = [], journal = [];

/* ---------- préparation des données ---------- */
function charger(){
  const d = Base.tous(), par = t => d.filter(x => x.id.startsWith(t + "|") && x.data).map(x => x.data).sort((a, b) => a.date < b.date ? -1 : 1);
  surv = par("surv"); pech = par("pech"); asDocs = par("as");
  aires = ((d.find(x => x.id === "aires") || {}).data || {aires:AIRES0}).aires;
  serie = {}; surv.forEach(r => Object.entries(r.data.serie || {}).forEach(([k, v]) => serie[k] = {...serie[k], ...v})); // le rapport le plus récent prime
  dates = [...new Set([...surv, ...pech, ...asDocs].map(r => r.date))].sort();
  mentions = []; const n = s => Lecture.up(s);
  [...surv, ...pech].forEach(r => [["points", "Points saillants"], ["activites", "Activités"], ["defis", "Défis"], ["solutions", "Solutions"]].forEach(([k, l]) => (r.data[k] || []).forEach(t => { const u = " " + n(t).replace(/[^A-Z0-9]+/g, " ") + " "; aires.forEach(a => { if (u.includes(" " + n(a.nom).replace(/[^A-Z0-9]+/g, " ").trim() + " ")) mentions.push({date:r.date, type:r.type, rub:l, zs:a.zs, as:a.nom, t}); }); })));
}
const fin = () => dates[dates.length - 1] || "";
const plus = (d, n) => new Date(Date.parse(d + "T00:00Z") + n * 864e5).toISOString().slice(0, 10);
function periode(){
  const z = fin(), deb = [Object.keys(serie).sort()[0], dates[0]].filter(Boolean).sort()[0] || z;
  if (F.per === "perso" && F.de && F.a) return F.de <= F.a ? [F.de, F.a] : [F.a, F.de];
  if (F.per === "tout" || !z) return [deb, z];
  return [plus(z, 1 - (+F.per || 7)), z];
}
const dans = l => { const [a, b] = periode(); return l.filter(r => r.date >= a && r.date <= b); };
const jours = () => { const [a, b] = periode(), o = []; if (!a) return o; for (let d = a; d <= b && o.length < 800; d = plus(d, 1)) o.push(d); return o; };
const zones = () => F.zs ? [F.zs] : ZONES;
const der = l => l[l.length - 1];
const som = (l, f) => l.reduce((s, x) => s + (f(x) || 0), 0);
const lignesA = r => zones().map(z => r.data.alertes && r.data.alertes[z]).filter(Boolean);
const sA = (r, k) => { const l = lignesA(r); return l.length ? som(l, x => x[k]) : null; };
const lignesC = (r, zs = zones()) => zs.map(z => r.data.contacts && r.data.contacts[z]).filter(Boolean);
const taux = l => { const a = som(l, x => x.suivre); return a ? som(l, x => x.vus) / a * 100 : null; };
const casZ = (r, z) => (r.data.cas || {})[z] || {cas:0, gueris:0, deces:0};
const sCas = (r, k) => som(zones(), z => casZ(r, z)[k]);
const avant = d => der(surv.filter(r => r.date < d && r.data.cas));
// Nouveaux cas : chiffre du rapport pour la province, différence de cumul pour une zone
function nouveaux(d){
  const r = surv.find(x => x.date === d);
  if (!F.zs) return r && r.data.apercu && r.data.apercu.nouveaux != null ? r.data.apercu.nouveaux : serie[d] ? serie[d].cas ?? null : null;
  const p = avant(d); return r && r.data.cas && p ? casZ(r, F.zs).cas - casZ(p, F.zs).cas : null;
}
function alertesJour(d){ const r = surv.find(x => x.date === d); if (r && r.data.alertes) return sA(r, "total"); return !F.zs && serie[d] ? serie[d].alertes ?? null : null; }
const ctes = () => CTES.filter(c => !F.zs || (CTE_ZS[c] || c) === F.zs);
const sP = (r, k) => { const l = ctes().map(c => r.data.cte[c][k]).filter(v => v != null); return l.length ? som(l, x => x) : null; };
const nomCte = c => ({BOLEBOLE:"Bolebole (Wamba)", "WATSA COMM":"Watsa communautaire"}[c] || cap(c));
const lieu = () => F.zs ? "ZS " + cap(F.zs) : "Province";
const etTaux = v => v == null ? `<span class="et nd">ND</span>` : `<span class="et ${v >= REPERE ? "ok" : v >= 70 ? "wa" : "ko"}">${pct(v)}</span>`;

/* ---------- petits composants ---------- */
const kpi = (l, v, s = "") => `<div class="kpi"><span>${l}</span><b>${v}</b><small>${s}</small></div>`;
const carte = (t, s, corps, extra = "") => `<section class="c"><header><div><h2>${t}</h2>${s ? `<p>${s}</p>` : ""}</div>${extra}</header>${corps}</section>`;
const graph = fn => { dessins.push(fn); return `<div data-g="${dessins.length - 1}"></div>`; };
const tab = (h, rows, tot, cls = "fix") => `<div class="tw"><table class="${cls}"><thead><tr>${h.map((x, i) => `<th class="${i ? "n" : ""}">${x}</th>`).join("")}</tr></thead><tbody>${rows.map(r => `<tr ${r.zs ? `data-zs="${r.zs}"` : ""}>${r.c.map((x, i) => `<td class="${i ? "n" : ""}">${x}</td>`).join("")}</tr>`).join("")}${tot ? `<tr class="tot">${tot.map((x, i) => `<td class="${i ? "n" : ""}">${x}</td>`).join("")}</tr>` : ""}</tbody></table></div>`;
const liste = l => l.length ? `<ul class="l">${l.map(t => `<li>${esc(t)}</li>`).join("")}</ul>` : `<p class="mu">Rien à signaler dans les rapports de cette période.</p>`;
const vide = t => `<div class="info">${t}</div>`;
const noteAire = () => F.as ? `<div class="info">Les rapports ne donnent pas ces chiffres par aire de santé. Vous voyez donc ceux de ${F.zs ? "la zone " + cap(F.zs) : "la province"}. Les informations sur l'aire <b>${esc(F.as)}</b> sont dans <a href="#terrain">Terrain et aires</a>.</div>` : "";
function dSerie(v, prec, d){ if (v == null || prec == null) return ""; const x = v - prec; return `${x > 0 ? "+" : x < 0 ? "−" : "±"}${nf(Math.abs(x), 1)} par rapport au ${jd(d)}`; }

/* ---------- page : vue d'ensemble ---------- */
const INDIC = {
  cas:["Cas confirmés (cumul)", z => { const r = der(dans(surv).filter(r => r.data.cas)); return r ? casZ(r, z).cas : null; }, nf],
  alertes:["Alertes sur la période", z => { const l = dans(surv).map(r => (r.data.alertes || {})[z]).filter(Boolean); return l.length ? som(l, x => x.total) : null; }, nf],
  contacts:["Contacts vus, dernier chiffre connu", z => { const x = dernierContact(z); return x ? x.r.vus / x.r.suivre * 100 : null; }, pct, [50, 70, 80, 90]],
  jours:["Jours sans nouveau cas confirmé", z => { const r = der(dans(surv).filter(r => r.data.joursSans)); return r ? r.data.joursSans[z] ?? null : null; }, nf, [7, 14, 21, 42]],
  hosp:["Malades hospitalisés", z => { const r = der(dans(pech)); if (!r) return null; const l = CTES.filter(c => (CTE_ZS[c] || c) === z); return l.length ? som(l, c => (r.data.cte[c].hospC || 0) + (r.data.cte[c].hospS || 0)) : null; }, nf]
};
function dernierContact(z){ const l = dans(surv).filter(r => r.data.contacts && r.data.contacts[z] && r.data.contacts[z].suivre); const r = der(l); return r ? {d:r.date, r:r.data.contacts[z]} : null; }
function vCarte(){
  const [t, f, fmt, br] = INDIC[F.carte] || INDIC.cas, v = Object.fromEntries(ZONES.map(z => [z, f(z)])), max = Math.max(1, ...ZONES.map(z => v[z] || 0));
  const b = br || [.05, .2, .5, .8].map(k => Math.max(1, Math.round(max * k))), cl = x => x == null ? -1 : !br && x === 0 ? 0 : 1 + b.filter(k => br ? x >= k : x > k).length;
  const u = [...new Set(b)], pc = F.carte === "contacts" ? " %" : "";
  const leg = br ? [[`< ${b[0]}${pc}`, 1], ...b.slice(0, 3).map((x, i) => [`${x} à ${b[i + 1] - 1}${pc}`, i + 2]), [`≥ ${b[3]}${pc}`, 5]] : [["0", 0], ...(u.length === 4 ? [[`1 à ${b[0]}`, 1], ...b.slice(0, 3).map((x, i) => [`${x + 1} à ${b[i + 1]}`, i + 2]), [`> ${b[3]}`, 5]] : [])];
  return carte("Carte des zones de santé", t + ". Touchez une zone pour filtrer.", `<div class="carte"><svg viewBox="0 0 1060 1085" role="img" aria-label="${esc(t)}"><defs><pattern id="hach" width="14" height="14" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="14" height="14" fill="var(--s2)"/><line y2="14" stroke="var(--gris)" stroke-width="4"/></pattern></defs>
    ${[...ZONES].sort((x, y) => (x === F.zs) - (y === F.zs)).map(z => `<path d="${CARTE[z].d}" class="${z === F.zs ? "sel" : ""}" data-zs="${z}" fill="${cl(v[z]) < 0 ? "url(#hach)" : `var(--q${cl(v[z])})`}" data-t="${esc(`${cap(z)}\n${t} : ${fmt(v[z])}`)}"/>`).join("")}
    ${ZONES.map(z => { const k = cl(v[z]), c = k < 1 ? "var(--ink)" : `var(--t${k})`; return `<text x="${CARTE[z].x}" y="${CARTE[z].y}" style="fill:${c}" class="nom">${z === "BOMA MANGBETU" ? "Boma" : cap(z)}</text><text x="${CARTE[z].x}" y="${CARTE[z].y + 32}" style="fill:${c}" class="v">${v[z] == null ? "ND" : nf(v[z])}</text>`; }).join("")}</svg></div>
    ${G.legende([...leg.map(([n, k]) => [n, `var(--q${k})`]), ...(ZONES.some(z => v[z] == null) ? [["Pas de donnée", "repeating-linear-gradient(45deg,var(--gris) 0 2px,var(--s2) 2px 5px)"]] : [])])}<p class="mu pt-s">Contours schématiques tracés d'après la carte des rapports.</p>`,
    `<select class="ch-in" id="f-carte" aria-label="Indicateur de la carte">${Object.entries(INDIC).map(([k, x]) => `<option value="${k}" ${k === F.carte ? "selected" : ""}>${x[0]}</option>`).join("")}</select>`);
}
function vVue(){
  const S = dans(surv), P = dans(pech), L = der(S), H = der(P), J = jours();
  if (!L && !H) return vide("Aucun rapport sur cette période. Élargissez la période, ou importez les rapports manquants.");
  const prev = L && der(surv.filter(r => r.date < L.date)), hPrev = H && der(pech.filter(r => r.date < H.date));
  const nc = J.map(nouveaux), ncT = nc.some(v => v != null) ? som(nc, x => x) : null, al = J.map(alertesJour), alT = al.some(v => v != null) ? som(al, x => x) : null;
  const nA = L && L.data.alertes ? ZONES.filter(z => L.data.alertes[z]).length : 0, C = L ? lignesC(L) : [], dc = F.zs ? dernierContact(F.zs) : null, tC = F.zs ? dc && dc.r.vus / dc.r.suivre * 100 : taux(C);
  const suspects = S.map(r => sA(r, "val")).filter(v => v != null), cas = L && L.data.cas ? sCas(L, "cas") : null, dec = L && L.data.cas ? sCas(L, "deces") : null;
  const hC = H ? sP(H, "hospC") : null, hS = H ? sP(H, "hospS") : null, un = J.length === 1;
  const titre = L ? `Au ${jl(L.date)} : ${nf(cas)} cas confirmés, ${ncT === 0 ? "aucun nouveau cas" : ncT == null ? "nouveaux cas non connus" : `${ncT} nouveau${ncT > 1 ? "x" : ""}`} ${un ? "ce jour" : "sur la période"}` : `Prise en charge au ${jl(H.date)}`;
  const rows = ZONES.filter(z => !F.zs || z === F.zs).map(z => { const c = L ? casZ(L, z) : {}, a = S.map(r => (r.data.alertes || {})[z]).filter(Boolean), x = dernierContact(z), h = INDIC.hosp[1](z);
    return {zs:z, k:c.cas || 0, c:[`<b>${cap(z)}</b>`, nf(c.cas), nf(c.gueris), nf(c.deces), c.cas ? pct(c.deces / c.cas * 100) : "—", a.length ? nf(som(a, y => y.total)) : "ND", a.length ? nf(som(a, y => y.val)) : "ND", x ? etTaux(x.r.vus / x.r.suivre * 100) + (x.d !== L.date ? ` <span class="mu pt-s">le ${jd(x.d)}</span>` : "") : "—", h == null ? "—" : nf(h), `${a.length}/${S.length}`]}; }).sort((a, b) => b.k - a.k);
  return `<div class="tete"><h1>${titre}</h1><p class="mu">${lieu()}. ${L ? `${nA} zones sur 13 ont envoyé leurs alertes le ${jd(L.date)}${prev && prev.data.alertes ? `, contre ${ZONES.filter(z => prev.data.alertes[z]).length} le ${jd(prev.date)}` : ""} : une baisse peut venir de rapports manquants.` : ""}</p></div>${noteAire()}
  <div class="kpis">${kpi("Nouveaux cas confirmés", nf(ncT), F.zs ? (i => i < 0 ? "pas de rapport antérieur" : `variation du cumul depuis le ${jd(avant(J[i]).date)}`)(nc.findIndex(v => v != null)) : un ? "ce jour" : `sur ${J.length} jours`)}
  ${kpi("Alertes", nf(alT), L ? `${jd(L.date)} : ${nf(sA(L, "total"))}${prev ? ` (${jd(prev.date)} : ${nf(sA(prev, "total"))})` : ""}` : "")}
  ${kpi("Suspects validés", suspects.length ? nf(som(suspects, x => x)) : "ND", L ? `${jd(L.date)} : ${nf(sA(L, "val"))}, dont ${nf(sA(L, "transf"))} transférés` : "")}
  ${kpi("Contacts vus", pct(tC), F.zs ? (dc ? `${nf(dc.r.vus)} sur ${nf(dc.r.suivre)}, le ${jd(dc.d)}` : "") : `${nf(som(C, x => x.vus))} sur ${nf(som(C, x => x.suivre))} ; ${C.length} zones sur 6`)}
  ${kpi("Malades hospitalisés", H ? nf((hC || 0) + (hS || 0)) : "ND", H ? `${nf(hC)} confirmés, ${nf(hS)} suspects, le ${jd(H.date)}` : "")}
  ${kpi("Décès (cumul)", nf(dec), cas ? `létalité ${pct(dec / cas * 100)}${!F.zs && L.data.apercu && L.data.apercu.deces != null && L.data.apercu.deces !== dec ? ` ; l'aperçu du rapport indique ${nf(L.data.apercu.deces)}` : ""}` : "")}</div>
  <div class="g2 g53">${vCarte()}<div style="display:grid;gap:16px;align-content:start">${gAlertes()}${carte("Points saillants", L ? `Rapport de surveillance du ${jd(L.date)}` : "", L ? liste(L.data.points) : "")}</div></div>
  ${carte("Situation par zone de santé", `Cumuls au ${L ? jd(L.date) : "—"} ; alertes et suspects sur la période. Touchez une ligne pour filtrer.`, tab(["Zone", "Cas", "Guéris", "Décès", "Létalité", "Alertes", "Suspects validés", "Contacts vus", "Hospitalisés", "Rapports reçus"], rows))}`;
}
function gAlertes(){
  const J = jours(), v = J.map(alertesJour), note = J.map(d => { const r = surv.find(x => x.date === d); return r && r.data.alertes ? `${ZONES.filter(z => r.data.alertes[z]).length} zones sur 13 ont rapporté` : serie[d] ? "Chiffre repris de la courbe des rapports" : ""; });
  if (J.length < 2) return "";
  return carte("Alertes reçues par jour", lieu(), graph(el => G.lignes(el, {xs:J, series:[{nom:"Alertes", c:C1, v}], note, titre:"Alertes par jour"})) + G.table(["Jour", "Alertes", "Origine"], J.map((d, i) => [jd(d), nf(v[i]), note[i]])));
}

/* ---------- page : alertes ---------- */
function vAlertes(){
  const S = dans(surv).filter(r => r.data.alertes), L = der(S); if (!L) return vide("Aucune donnée d'alerte sur cette période.");
  const T = k => som(S, r => sA(r, k)), rows = zones().map(z => { const l = S.map(r => r.data.alertes[z]).filter(Boolean), s = k => som(l, x => x[k]); return {z, n:l.length, total:s("total"), ver:s("ver"), val:s("val"), inv:s("inv"), iq:s("iq"), transf:s("transf"), dec:s("repD") + s("newD"), non:s("nonInv")}; }).sort((a, b) => b.total - a.total);
  const max = Math.max(1, ...rows.map(r => r.total)), J = jours(), src = ["ESS / recherche passive", "Recherche active", "Communauté", "PoE / PoC"].map(k => ({k, viv:som(S, r => ((r.data.sources || {})[k] || {}).viv), dec:som(S, r => ((r.data.sources || {})[k] || {}).dec)})), sm = Math.max(1, ...src.map(s => s.viv + s.dec));
  const sites = {}; S.forEach(r => (r.data.sites || []).forEach(s => { const o = sites[s.type] = sites[s.type] || {p:0, v:0}; o.p += s.plan || 0; o.v += s.vis || 0; }));
  const sl = Object.entries(sites).filter(([, s]) => s.p || s.v).sort((a, b) => b[1].p - a[1].p), smx = Math.max(1, ...sl.map(([, s]) => Math.max(s.p, s.v))), sp = som(sl, x => x[1].p), sv = som(sl, x => x[1].v), RA = k => som(S, r => (r.data.recherche || {})[k]);
  return `<div class="tete"><h1>Alertes : ${nf(T("total"))} reçues, ${nf(T("val"))} validées comme cas suspects</h1><p class="mu">${lieu()}, sur ${S.length} rapport${S.length > 1 ? "s" : ""} de la période.</p></div>${noteAire()}
  <div class="kpis">${kpi("Alertes reçues", nf(T("total")), `dont ${nf(T("repD") + T("newD"))} décès`)}${kpi("Vérifiées", T("total") ? pct(T("ver") / T("total") * 100) : "—", `${nf(T("ver"))} alertes`)}${kpi("Suspects validés", nf(T("val")), T("ver") ? `${pct(T("val") / T("ver") * 100)} des alertes vérifiées` : "")}${kpi("Suspects investigués", T("val") ? pct(T("iq") / T("val") * 100) : "—", `${nf(T("nonInv"))} non investigués`)}${kpi("Transférés au CT/CTE", nf(T("transf")), `sur ${nf(T("valV"))} suspects vivants`)}</div>
  <div class="g2">${gAlertes()}${J.length > 1 ? carte("Suspects validés par jour", lieu(), graph(el => { const v = J.map(d => { const r = S.find(x => x.date === d); return r ? sA(r, "val") : null; }); G.colonnes(el, {xs:J.map(jd), v, c:C2, tips:J.map((d, i) => `${jl(d)}\nSuspects validés : ${nf(v[i])}`)}); })) : ""}
  ${carte("Alertes par zone de santé", "Validées comme cas suspects et autres alertes", G.legende([["Suspects validés", C2], ["Autres alertes", C1]]) + G.barres(rows.map(r => ({nom:cap(r.z), segs:[{v:r.val, c:C2}, {v:r.total - r.val, c:C1}], txt:r.n ? nf(r.total) : "ND", tip:`${cap(r.z)}\nAlertes : ${r.n ? r.total : "ND"}\nSuspects validés : ${r.val}\nRapports reçus : ${r.n} sur ${S.length}`})), max))}
  ${carte("Origine des alertes", "Province entière : les rapports ne détaillent pas l'origine par zone", G.legende([["Vivants", C1], ["Décès", C2]]) + G.barres(src.map(s => ({nom:s.k, segs:[{v:s.viv, c:C1}, {v:s.dec, c:C2}], txt:nf(s.viv + s.dec), tip:`${s.k}\nVivants : ${s.viv}\nDécès : ${s.dec}`})), sm))}</div>
  ${carte("Traitement des alertes par zone", "Somme sur la période", tab(["Zone", "Rapports reçus", "Reçues", "dont décès", "Vérifiées", "Validées", "Invalidées", "Investiguées", "Transférés", "Non investigués"], rows.map(r => ({zs:r.z, c:[`<b>${cap(r.z)}</b>`, `${r.n}/${S.length}`, ...["total", "dec", "ver", "val", "inv", "iq", "transf", "non"].map(k => r.n ? nf(r[k]) : "ND")]})), rows.length > 1 ? ["Total", "", ...["total", "dec", "ver", "val", "inv", "iq", "transf", "non"].map(k => nf(som(rows, r => r[k])))] : null))}
  ${carte("Recherche active", `Province entière : ${nf(sv)} sites visités sur ${nf(sp)} planifiés (${sp ? pct(sv / sp * 100) : "ND"}), ${nf(RA("dossiers"))} dossiers examinés, ${nf(RA("detectees"))} alertes détectées dans les structures`, G.barres(sl.map(([k, s]) => ({nom:k, segs:[{v:s.v, c:C3}, {v:Math.max(0, s.p - s.v), c:GR}], txt:`${nf(s.v)}/${nf(s.p)}`, tip:`${k}\nVisités : ${s.v}\nPlanifiés : ${s.p}`})), smx) + G.legende([["Visités", C3], ["Planifiés non visités", GR]]))}`;
}

/* ---------- page : contacts ---------- */
const ZC = ["BOMA MANGBETU", "ISIRO", "PAWA", "WAMBA", "RUNGU", "WATSA"];
function vContacts(){
  const S = dans(surv).filter(r => r.data.contacts), L = der(S); if (!L) return vide("Aucune donnée de suivi des contacts sur cette période.");
  const zs = F.zs ? [F.zs] : [...new Set([...ZC, ...S.flatMap(r => Object.keys(r.data.contacts))])];
  const D = zs.map(z => ({z, x:dernierContact(z)})), ok = D.filter(d => d.x);
  if (!ok.length) return `<div class="tete"><h1>Suivi des contacts</h1></div>${vide(`Aucun suivi de contacts rapporté pour ${lieu()} sur cette période.`)}`;
  const jour = F.zs ? ok.map(d => d.x.r) : lignesC(L, zs), date = F.zs ? ok[0].x.d : L.date, t = taux(jour), s = k => som(jour, x => x[k]), max = Math.max(1, ...ok.map(d => d.x.r.suivre));
  const R = [["absence", "Simple absence"], ["perdus", "Perdus de vue (≥ 72 h)"], ["jamais", "Jamais vus"], ["refus", "Refus"], ["deplaces", "Déplacés"]], rm = Math.max(1, ...R.map(([k]) => s(k)));
  const J = jours(), v = J.map(d => { const r = S.find(x => x.date === d); return r ? taux(lignesC(r, zs)) : null; }), nz = J.map(d => { const r = S.find(x => x.date === d); return r ? `${lignesC(r, zs).length} zone(s) : ${lignesC(r, zs).length ? zs.filter(z => r.data.contacts[z]).map(cap).join(", ") : "aucune"}` : ""; });
  return `<div class="tete"><h1>${pct(t)} des contacts vus le ${jd(date)}</h1><p class="mu">${lieu()}${F.zs ? "" : `. Seules ${jour.length} zones sur 6 ont envoyé leurs chiffres ce jour-là : le taux ne concerne qu'elles.`}</p></div>${noteAire()}
  <div class="kpis">${kpi("À suivre", nf(s("suivre")), `le ${jd(date)}`)}${kpi("Vus", nf(s("vus")), pct(t))}${kpi("Non vus", nf(s("suivre") - s("vus")), `dont ${nf(s("deplaces"))} déplacés`)}${kpi("Nouveaux contacts", nf(som(S, r => som(lignesC(r, zs), x => x.nouveaux))), "sur la période")}${kpi("Sorties à 21 jours", nf(som(S, r => som(lignesC(r, zs), x => x.sorties))), "sur la période")}${kpi("Devenus suspects", nf(som(S, r => som(lignesC(r, zs), x => x.suspects))), "sur la période")}</div>
  <div class="g2">${carte("Contacts par zone de santé", "Dernier chiffre connu de chaque zone", G.legende([["Vus", C3], ["Non vus", GR]]) + G.barres(D.sort((a, b) => (b.x ? b.x.r.suivre : -1) - (a.x ? a.x.r.suivre : -1)).map(({z, x}) => x ? {nom:cap(z), segs:[{v:x.r.vus, c:C3}, {v:x.r.suivre - x.r.vus, c:GR}], txt:pct(x.r.vus / x.r.suivre * 100), tip:`${cap(z)}, le ${jd(x.d)}\nVus : ${x.r.vus} sur ${x.r.suivre}`} : {nom:cap(z), segs:[], txt:"ND"}), max))}
  ${carte("Raisons des contacts non vus", `Le ${jd(date)}`, G.barres(R.map(([k, l]) => ({nom:l, segs:[{v:s(k), c:C2}], txt:nf(s(k)), tip:`${l} : ${s(k)}`})), rm))}</div>
  ${J.length > 1 ? carte("Taux de suivi par jour", `${lieu()}. Le nombre de zones qui rapportent change d'un jour à l'autre.`, graph(el => G.lignes(el, {xs:J, series:[{nom:"Contacts vus", c:C3, v}], max:100, f:x => nf(x, 1) + " %", ref:{v:REPERE, t:`Repère ${REPERE} %`}, note:nz, titre:"Taux de suivi"})) + G.table(["Jour", "Taux", "Zones"], J.map((d, i) => [jd(d), pct(v[i]), nz[i]]))) : ""}
  ${carte("Détail par zone", "Dernier chiffre connu", tab(["Zone", "Date", "À suivre", "Vus", "Taux", "Absents", "Perdus de vue", "Jamais vus", "Refus", "Déplacés", "Reste à suivre"], ok.map(({z, x}) => ({zs:z, c:[`<b>${cap(z)}</b>`, jd(x.d), nf(x.r.suivre), nf(x.r.vus), etTaux(x.r.vus / x.r.suivre * 100), nf(x.r.absence), nf(x.r.perdus), nf(x.r.jamais), nf(x.r.refus), nf(x.r.deplaces), nf(x.r.reste)]}))))}`;
}

/* ---------- page : cas confirmés ---------- */
function vCas(){
  const S = dans(surv).filter(r => r.data.cas), L = der(S); if (!L) return vide("Aucun tableau des cas sur cette période.");
  const rows = zones().map(z => ({z, ...casZ(L, z), j:(L.data.joursSans || {})[z], a:(L.data.apercu && L.data.apercu.agents || {})[z], n:(L.data.narratifs || {})[z]})).filter(r => r.cas || F.zs).sort((a, b) => b.cas - a.cas), T = k => som(rows, r => r[k]), ap = L.data.apercu || {}, W = Object.entries(L.data.semaines || {}).map(([k, v]) => [+k, v]).sort((a, b) => a[0] - b[0]), max = Math.max(1, ...rows.map(r => r.cas));
  const vus = rows.some(r => r.cas - r.gueris - r.deces < 0);
  return `<div class="tete"><h1>${nf(T("cas"))} cas confirmés au ${jl(L.date)}</h1><p class="mu">${lieu()}. ${nf(T("gueris"))} guéris et ${nf(T("deces"))} décès, selon le tableau par zone.</p></div>${noteAire()}
  <div class="kpis">${kpi("Cas confirmés", nf(T("cas")), "cumul")}${kpi("Guéris", nf(T("gueris")), T("cas") ? pct(T("gueris") / T("cas") * 100) : "")}${kpi("Décès", nf(T("deces")), T("cas") ? `létalité ${pct(T("deces") / T("cas") * 100)}` : "")}${F.zs ? kpi("Jours sans nouveau cas", nf(rows[0] && rows[0].j), "") : kpi("Zones touchées", ap.zsAff ? `${ap.zsAff[0]}/${ap.zsAff[1]}` : "ND", "") + kpi("Aires touchées", ap.asAff ? `${ap.asAff[0]}/${ap.asAff[1]}` : "ND", "") + kpi("Enfants de moins de 5 ans", nf(ap.u5), "cas confirmés")}${kpi("Agents de santé", F.zs ? nf(rows[0] && rows[0].a ? rows[0].a.cas : 0) : nf(ap.agentsTotal), "cas confirmés, cumul")}</div>
  ${W.length ? carte("Cas confirmés par semaine épidémiologique", `Province entière, courbe du rapport du ${jd(L.date)}. La dernière semaine peut être incomplète.`, graph(el => G.colonnes(el, {h:250, xs:W.map(w => "S" + w[0]), v:W.map(w => w[1]), c:C1, tips:W.map(w => `Semaine ${w[0]}\nCas confirmés : ${w[1]}`)})) + G.table(["Semaine", "Cas confirmés"], W.map(w => ["S" + w[0], w[1]]))) : ""}
  <div class="g2">${carte("Devenir des cas par zone", vus ? "Attention : dans certaines zones, guéris et décès dépassent le nombre de cas" : "", G.legende([["Guéris", C3], ["Décès", C2], ["Autres (sous traitement ou à préciser)", GR]]) + G.barres(rows.map(r => ({nom:cap(r.z), segs:[{v:r.gueris, c:C3}, {v:r.deces, c:C2}, {v:Math.max(0, r.cas - r.gueris - r.deces), c:GR}], txt:nf(r.cas), tip:`${cap(r.z)}\nCas : ${r.cas}\nGuéris : ${r.gueris}\nDécès : ${r.deces}`})), max))}
  ${carte("Jours sans nouveau cas confirmé", `Au ${jd(L.date)}, d'après le graphique du rapport`, (l => l.length ? G.barres(l.map(r => ({nom:cap(r.z), segs:[{v:r.j, c:C1}], txt:nf(r.j), tip:`${cap(r.z)} : ${r.j} jours`})), Math.max(1, ...l.map(r => r.j))) : `<p class="mu">Pas de donnée.</p>`)(rows.filter(r => r.j != null).sort((a, b) => a.j - b.j)))}</div>
  ${carte("Tableau par zone", "", tab(["Zone", "Cas", "Guéris", "Taux de guérison", "Décès", "Létalité", "Agents de santé", "Narratifs élaborés"], rows.map(r => ({zs:r.z, c:[`<b>${cap(r.z)}</b>`, nf(r.cas), nf(r.gueris), r.cas ? pct(r.gueris / r.cas * 100) : "—", nf(r.deces), r.cas ? pct(r.deces / r.cas * 100) : "—", r.a ? nf(r.a.cas) : "—", r.n ? `${nf(r.n.elabores)}/${nf(r.n.attendus)}` : "—"]})), rows.length > 1 ? ["Total", nf(T("cas")), nf(T("gueris")), pct(T("gueris") / T("cas") * 100), nf(T("deces")), pct(T("deces") / T("cas") * 100), nf(som(rows, r => r.a && r.a.cas)), ""] : null))}`;
}

/* ---------- page : prise en charge ---------- */
function vPech(){
  const P = dans(pech), H = der(P); if (!H) return vide("Aucun rapport de prise en charge sur cette période.");
  const cs = ctes(); if (!cs.length) return `<div class="tete"><h1>Prise en charge</h1></div>${vide(`Les rapports ne citent aucun centre de traitement dans la ZS ${cap(F.zs)}.`)}`;
  const v = k => sP(H, k), t = k => som(P, r => sP(r, k)), J = jours(), x = (c, k) => H.data.cte[c][k], occ = (a, b) => b ? pct(a / b * 100) : "—", grav = [["leger", "Léger"], ["modere", "Modéré"], ["severe", "Sévère ou critique"]], gm = Math.max(1, ...grav.map(([k]) => (v(k + "C") || 0) + (v(k + "S") || 0)));
  const amb = H.data.ambulance || {}, rep = H.data.repas || {}, aS = P.map(r => Object.entries(r.data.ambulance || {}).filter(([z]) => !F.zs || z === F.zs).map(e => e[1])).flat();
  return `<div class="tete"><h1>${nf((v("hospC") || 0) + (v("hospS") || 0))} malades hospitalisés le ${jd(H.date)}</h1><p class="mu">${lieu()} : ${nf(v("hospC"))} confirmés et ${nf(v("hospS"))} suspects. Totaux recalculés à partir des colonnes des centres.</p></div>${noteAire()}
  <div class="kpis">${kpi("Lits « confirmés » occupés", occ(v("hospC"), v("litsC")), `${nf(v("hospC"))} sur ${nf(v("litsC"))} lits`)}${kpi("Lits « suspects » occupés", occ(v("hospS"), v("litsS")), `${nf(v("hospS"))} sur ${nf(v("litsS"))} lits`)}${kpi("Admissions", nf(t("admC") + t("admS")), `${nf(t("admC"))} confirmés, ${nf(t("admS"))} suspects, sur la période`)}${kpi("Guéris sortis", nf(t("gueris")), "sur la période")}${kpi("Décès de confirmés", nf(t("decC")), "au centre, sur la période")}${kpi("Non-cas sortis", nf(t("nonCas")), "sur la période")}</div>
  <div class="g2">${J.length > 1 ? carte("Malades hospitalisés par jour", lieu(), G.legende([["Confirmés", C1], ["Suspects", C2]]) + graph(el => G.lignes(el, {xs:J, series:[{nom:"Confirmés", c:C1, v:J.map(d => { const r = P.find(y => y.date === d); return r ? sP(r, "hospC") : null; })}, {nom:"Suspects", c:C2, v:J.map(d => { const r = P.find(y => y.date === d); return r ? sP(r, "hospS") : null; })}], sansBout:true, titre:"Hospitalisés par jour"})) + G.table(["Jour", "Confirmés", "Suspects"], P.map(r => [jd(r.date), nf(sP(r, "hospC")), nf(sP(r, "hospS"))]))) : ""}
  ${carte("Gravité des malades hospitalisés", `Le ${jd(H.date)}`, G.legende([["Confirmés", C1], ["Suspects", C2]]) + G.barres(grav.map(([k, l]) => ({nom:l, segs:[{v:v(k + "C"), c:C1}, {v:v(k + "S"), c:C2}], txt:nf((v(k + "C") || 0) + (v(k + "S") || 0)), tip:`${l}\nConfirmés : ${nf(v(k + "C"))}\nSuspects : ${nf(v(k + "S"))}`})), gm) + `<p class="mu pt-s">Parmi les hospitalisés : ${nf((v("u5C") || 0) + (v("u5S") || 0))} enfants de moins de 5 ans, ${nf((v("feC") || 0) + (v("feS") || 0))} femmes enceintes, ${nf((v("faC") || 0) + (v("faS") || 0))} femmes allaitantes.</p>`)}</div>
  ${carte("Situation par centre de traitement", `Hospitalisés et cumuls au ${jd(H.date)} ; mouvements sur la période`, tab(["Centre", "Lits confirmés occupés", "Lits suspects occupés", "Admissions", "Guéris", "Décès de confirmés", "Non-cas", "Cumul confirmés", "Cumul suspects", "Cumul guéris", "Cumul décès"], cs.map(c => ({zs:CTE_ZS[c] || c, c:[`<b>${nomCte(c)}</b>`, `${nf(x(c, "hospC"))}/${nf(x(c, "litsC"))}`, `${nf(x(c, "hospS"))}/${nf(x(c, "litsS"))}`, nf(som(P, r => (r.data.cte[c].admC || 0) + (r.data.cte[c].admS || 0))), ...["gueris", "decC", "nonCas"].map(k => nf(som(P, r => r.data.cte[c][k]))), ...["cumC", "cumS", "cumG", "cumD"].map(k => nf(x(c, k)))]})), cs.length > 1 ? ["Total", `${nf(v("hospC"))}/${nf(v("litsC"))}`, `${nf(v("hospS"))}/${nf(v("litsS"))}`, nf(t("admC") + t("admS")), nf(t("gueris")), nf(t("decC")), nf(t("nonCas")), ...["cumC", "cumS", "cumG", "cumD"].map(k => nf(v(k)))] : null))}
  <div class="g2">${carte("Repas chauds et ambulances", `Repas du ${jd(H.date)} ; courses sur la période`, `<ul class="l"><li>Repas : ${nf(som(cs, c => (rep[c] || {}).patients))} malades, ${nf(som(cs, c => (rep[c] || {}).accomp))} accompagnants et ${nf(som(cs, c => (rep[c] || {}).ppl))} membres du personnel.</li><li>Ambulances : ${nf(som(aS, a => a.courses))} courses et ${nf(som(aS, a => a.patients))} malades transportés.</li></ul>`)}${carte("Points saillants et défis", `Rapport du ${jd(H.date)}`, liste([...H.data.points, ...H.data.defis]))}</div>
  <p class="mu pt-s">Les fiches cliniques individuelles (« état critique ») ne sont jamais importées, pour protéger les malades.</p>`;
}

/* ---------- page : terrain et aires de santé ---------- */
function vTerrain(){
  const S = dans(surv), P = dans(pech), M = dans(mentions).filter(m => (!F.zs || m.zs === F.zs || !m.zs) && (!F.as || m.as === F.as)).sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : 0), A = dans(asDocs).flatMap(d => d.rows.map(r => ({...r, date:d.date}))).filter(r => (!F.zs || r.zs === F.zs) && (!F.as || Lecture.up(r.as) === Lecture.up(F.as)));
  const parAs = {}; A.forEach(r => { const o = parAs[r.zs + "|" + r.as] = parAs[r.zs + "|" + r.as] || {zs:r.zs, as:r.as, j:0, alertes:0, suspects:0, confirmes:0, deces:0, suivre:null, vus:null}; o.j++; ["alertes", "suspects", "confirmes", "deces"].forEach(k => o[k] += r[k] || 0); if (r.suivre != null) { o.suivre = r.suivre; o.vus = r.vus; } });
  const u = F.zs && Lecture.up(F.zs), filt = l => l.filter(t => !u || Lecture.up(t).replace(/-/g, " ").includes(u) || (F.zs === "BOMA MANGBETU" && /BOMA/.test(Lecture.up(t)))), L = der(S), nb = {}; M.forEach(m => nb[m.as] = (nb[m.as] || 0) + 1);
  const T = [...S, ...P].sort((a, b) => a.date < b.date ? 1 : -1), bloc = k => T.map(r => [r, filt(r.data[k] || [])]).filter(x => x[1].length);
  const jourL = k => bloc(k).map(([r, l]) => `<div><h3>${jd(r.date)} · ${r.type === "surv" ? "Surveillance" : "Prise en charge"}</h3>${liste(l)}</div>`).join("") || `<p class="mu">Rien pour ce filtre.</p>`;
  return `<div class="tete"><h1>${F.as ? `Aire de santé ${esc(F.as)}` : "Terrain et aires de santé"}</h1><p class="mu">${F.as ? "" : `${Object.keys(nb).length} aires de santé citées dans les rapports de la période.`}</p></div>
  ${carte("Chiffres par aire de santé", "Données importées par fichier Excel ou CSV", A.length ? tab(["Aire", "Zone", "Jours", "Alertes", "Suspects", "Confirmés", "Décès", "Contacts vus"], Object.values(parAs).sort((a, b) => b.alertes - a.alertes).map(o => ({c:[`<b>${esc(o.as)}</b>`, cap(o.zs), o.j, nf(o.alertes), nf(o.suspects), nf(o.confirmes), nf(o.deces), o.suivre ? `${nf(o.vus)}/${nf(o.suivre)} ${etTaux(o.vus / o.suivre * 100)}` : "—"]}))) : vide(`Les rapports PowerPoint ne contiennent aucun tableau par aire de santé. Pour avoir ces chiffres, importez chaque jour le modèle à remplir, disponible dans <a href="#donnees">Données</a>.`))}
  ${carte("Ce que disent les rapports sur les aires de santé", "Phrases des rapports où une aire est nommée", M.length ? `<div class="aires">${Object.entries(M.reduce((o, m) => ((o[m.zs + "|" + m.as] = o[m.zs + "|" + m.as] || []).push(m), o), {})).sort((a, b) => b[1].length - a[1].length).map(([k, l]) => { const [zs, as] = k.split("|"), vu = new Set(); return `<div><div class="rang"><h3>${esc(as)}</h3>${zs ? `<span class="mu pt-s">${cap(zs)}</span>` : `<span class="et wa">Zone à préciser</span>`}${F.as ? "" : `<button class="b s" data-as="${esc(as)}" data-asz="${esc(zs)}">Filtrer</button>`}</div><ul class="l">${l.map(m => { const x = extrait(m.t, m.as); if (vu.has(x)) return ""; vu.add(x); return `<li><span class="mu pt-s">${jd(m.date)} · ${m.rub}</span><br>${x}</li>`; }).join("")}</ul></div>`; }).join("")}</div>` : `<p class="mu">Aucune mention sur cette période avec ces filtres.</p>`)}
  <div class="g2">${carte("Défis signalés", F.zs ? `Phrases qui citent ${cap(F.zs)}` : "", jourL("defis"))}${carte("Pistes de solution", F.zs ? `Phrases qui citent ${cap(F.zs)}` : "", jourL("solutions"))}</div>
  ${carte("Activités réalisées", F.zs ? `Phrases qui citent ${cap(F.zs)}` : "", jourL("activites"))}
  ${(r => r ? carte("Suivi des recommandations", `Rapport du ${jd(r.date)}`, `<div class="tw"><table><thead><tr>${r.data.recos[0].map(x => `<th>${esc(x)}</th>`).join("")}</tr></thead><tbody>${r.data.recos.slice(1).map(l => `<tr>${l.map(x => `<td class="${x.length > 25 ? "w" : ""}">${esc(x)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`) : "")(der(S.filter(r => r.data.recos)))}`;
}
function extrait(t, as){ const p = t.split(/\s*[;.]\s+/).filter(x => Lecture.up(x).includes(Lecture.up(as))).join(" ; ") || t, i = p.toLowerCase().indexOf(as.toLowerCase()); return i < 0 ? esc(p) : esc(p.slice(0, i)) + "<b>" + esc(p.slice(i, i + as.length)) + "</b>" + esc(p.slice(i + as.length)); }

/* ---------- contrôles de cohérence ---------- */
function controles(r){
  const o = [], d = r.data, e = (a, b, t) => { if (a != null && b != null && Math.abs(a - b) > .05) o.push(t); };
  if (r.type === "surv"){
    const ap = d.apercu || {}, ct = d.casTot || {};
    if (d.cas) { const T = k => som(Object.values(d.cas), x => x[k]); e(T("cas"), ap.cumul, `Cumul des cas : ${ap.cumul} dans l'aperçu, ${T("cas")} en additionnant les zones.`); e(T("deces"), ap.deces, `Décès cumulés : ${ap.deces} dans l'aperçu, ${T("deces")} dans le tableau par zone.`); e(T("gueris"), ct.gueris, `Guéris : total affiché ${ct.gueris}, somme des zones ${T("gueris")}.`);
      Object.entries(d.cas).forEach(([z, c]) => { if (c.gueris + c.deces > c.cas) o.push(`${cap(z)} : guéris (${c.gueris}) et décès (${c.deces}) dépassent les cas (${c.cas}).`); });
      const p = avant(r.date); if (p) Object.entries(d.cas).forEach(([z, c]) => { const q = casZ(p, z); [["cas", "cas"], ["gueris", "guéris"], ["deces", "décès"]].forEach(([k, l]) => { if (c[k] < q[k]) o.push(`${cap(z)} : le cumul des ${l} baisse, de ${q[k]} (${jd(p.date)}) à ${c[k]}.`); }); }); }
    if (ap.vivants != null) e(ap.vivants + ap.deces, ap.cumul, `Aperçu : vivants (${ap.vivants}) + décès (${ap.deces}) = ${ap.vivants + ap.deces}, mais cumul = ${ap.cumul}.`);
    if (ap.agentsTotal && Object.keys(ap.agents || {}).length) { const s = som(Object.values(ap.agents), a => a.cas); e(s, ap.agentsTotal, `Agents de santé : total affiché ${ap.agentsTotal}, somme des zones ${s}.`); }
    if (d.alertes) { const l = Object.entries(d.alertes).filter(x => x[1]), T = k => som(l, x => x[1][k]), t = d.alertesTot || {}; [["total", "reçues"], ["ver", "vérifiées"], ["val", "validées"], ["inv", "invalidées"]].forEach(([k, n]) => e(T(k), t[k], `Alertes ${n} : total affiché ${t[k]}, somme des zones ${T(k)}.`));
      l.forEach(([z, a]) => { if (a.total != null && a.ver != null && a.ver < a.total) o.push(`${cap(z)} : ${a.total - a.ver} alerte(s) non vérifiée(s) sur ${a.total}.`); if (a.val != null && a.inv != null && a.ver != null && a.val + a.inv !== a.ver) o.push(`${cap(z)} : validées (${a.val}) + invalidées (${a.inv}) ≠ vérifiées (${a.ver}).`); });
      const s = serie[r.date]; if (s) e(s.alertes, T("total"), `Courbe des alertes : ${s.alertes} pour ce jour, contre ${T("total")} dans le tableau.`);
      if (d.sources && d.sources.total) e(d.sources.total.total, T("total"), `Alertes par source : ${d.sources.total.total}, contre ${T("total")} par zone.`); }
    if (d.contacts) { const p = der(surv.filter(x => x.date < r.date && x.data.contacts)); Object.entries(d.contacts).forEach(([z, c]) => { if (!c) return; const m = som(["absence", "perdus", "jamais", "refus", "deplaces"], k => c[k]); e(m, c.suivre - c.vus, `${cap(z)} : ${c.suivre - c.vus} contacts non vus, mais ${m} raisons données.`); const q = p && plus(p.date, 1) === r.date && p.data.contacts[z]; if (q && q.reste != null) e(c.report, q.reste, `${cap(z)} : report de ${c.report} contacts, alors que ${q.reste} restaient à suivre la veille.`); }); }
    if (d.sites && d.sitesTot) { const a = som(d.sites, s => s.vis); e(a, d.sitesTot.vis, `Sites visités : total affiché ${d.sitesTot.vis}, somme ${a}.`); }
  } else {
    const N = {litsC:"Lits confirmés", hospC:"Confirmés hospitalisés", hospS:"Suspects hospitalisés", admS:"Admissions de suspects", gueris:"Guéris", decC:"Décès de confirmés", decS:"Décès de suspects", decS24:"Décès de suspects en moins de 24 h", legerC:"Confirmés légers", cumC:"Cumul confirmés", cumS:"Cumul suspects", cumG:"Cumul guéris", cumD:"Cumul décès"}, s = k => som(CTES, c => d.cte[c][k]);
    Object.entries(N).forEach(([k, n]) => e(s(k), d.tot[k], `${n} : total affiché ${d.tot[k]}, somme des centres ${s(k)}.`));
    CTES.forEach(c => { const x = d.cte[c], a = (x.legerC || 0) + (x.modereC || 0) + (x.severeC || 0); if (x.hospC != null && a !== x.hospC) o.push(`${nomCte(c)} : ${x.hospC} confirmés hospitalisés, mais ${a} classés par gravité.`); });
    const p = der(pech.filter(x => x.date < r.date)); if (p) CTES.forEach(c => ["cumC", "cumS", "cumG", "cumD"].forEach(k => { if (d.cte[c][k] < p.data.cte[c][k]) o.push(`${nomCte(c)} : ${N[k].toLowerCase()} baisse, de ${p.data.cte[c][k]} (${jd(p.date)}) à ${d.cte[c][k]}.`); }));
  }
  return [...(r.avis || []), ...o];
}

/* ---------- page : données ---------- */
function proposees(){
  const connu = new Set(aires.map(a => Lecture.up(a.nom))), o = {}, non = /^(DC|DONT|AS|ZS|HGR|CTE|CT|CREC|EDS|EPI|POC|RA|ESS|ET|LA|LE|LES|DE|DU)$/;
  const aj = (zs, nom) => { const u = Lecture.up(nom); if (nom.length > 3 && !connu.has(u) && !non.test(u) && !Lecture.zoneOf(nom)) o[u] = {zs, nom:nom[0].toUpperCase() + nom.slice(1).toLowerCase()}; };
  surv.forEach(r => ["points", "activites", "defis", "solutions"].forEach(k => (r.data[k] || []).forEach(t => {
    for (const m of t.matchAll(/\bAS\s+(?:de\s+|d['’])?([A-ZÀ-Ý][\wÀ-ÿ-]+)/g)) { const z = ZONES.find(z => Lecture.up(t.slice(Math.max(0, m.index - 30), m.index + 50)).includes(z)); aj(z || "", m[1]); }
    for (const m of t.matchAll(/([A-ZÀ-Ý][a-zà-ÿ]+)\s+\d+\s*\(([^)]+)\)/g)) { const z = Lecture.zoneOf(m[1]); if (z) for (const x of m[2].matchAll(/([A-ZÀ-Ý][a-zà-ÿ]{3,})\s+\d+/g)) aj(z, x[1]); }
  })));
  return Object.values(o);
}
function vDonnees(){
  const ed = Base.peutEcrire(), J = dates.slice(-14), tout = [...surv, ...pech].sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : a.type < b.type ? 1 : -1), Q = dans([...surv, ...pech].sort((a, b) => a.date < b.date ? 1 : -1)).map(r => [r, controles(r)]).filter(x => x[1].length), pr = proposees();
  const manque = dates.length ? (() => { const o = []; for (let d = dates[0]; d <= fin(); d = plus(d, 1)) { if (!surv.some(r => r.date === d)) o.push(`surveillance du ${jd(d)}`); if (!pech.some(r => r.date === d)) o.push(`prise en charge du ${jd(d)}`); } return o; })() : [];
  return `<div class="tete"><h1>Données</h1><p class="mu">${surv.length} rapports de surveillance et ${pech.length} de prise en charge${dates.length ? `, du ${jd(dates[0])} au ${jd(fin())}` : ""}.</p></div>
  ${ed ? depot() : vide("Votre compte permet la consultation. Seuls un importateur ou un administrateur ajoutent des rapports.")}
  ${manque.length ? vide(`<b>Rapports manquants :</b> ${manque.slice(-12).join(", ")}.`) : ""}
  ${J.length ? carte("Complétude des rapports d'alerte", "Alertes reçues par zone et par jour ; ND = la zone n'a pas rapporté", `<div class="tw"><table class="mat fix"><thead><tr><th>Zone</th>${J.map(d => `<th>${jd(d)}</th>`).join("")}</tr></thead><tbody>${ZONES.map(z => `<tr><td>${cap(z)}</td>${J.map(d => { const r = surv.find(x => x.date === d), a = r && r.data.alertes && r.data.alertes[z]; return `<td>${!r ? "" : a ? `<i class="ok">${nf(a.total)}</i>` : `<i class="ko">ND</i>`}</td>`; }).join("")}</tr>`).join("")}<tr class="tot"><td>Zones</td>${J.map(d => { const r = surv.find(x => x.date === d); return `<td>${r && r.data.alertes ? ZONES.filter(z => r.data.alertes[z]).length + "/13" : "—"}</td>`; }).join("")}</tr></tbody></table></div>`) : ""}
  ${carte("Points à vérifier dans les rapports", "Écarts trouvés automatiquement sur la période. L'application affiche les chiffres tels qu'ils sont écrits et ne corrige rien.", Q.length ? Q.map(([r, l], i) => `<details class="tv" ${i < 1 ? "open" : ""}><summary>${jd(r.date)} · ${r.type === "surv" ? "Surveillance" : "Prise en charge"} : ${l.length} point${l.length > 1 ? "s" : ""}</summary>${liste(l)}</details>`).join("") : `<p class="mu">Aucun écart détecté.</p>`)}
  <div class="g2">${carte("Rapports importés", "Réimporter un rapport remplace la version précédente", tout.length ? `<div class="tw" style="max-height:380px;overflow:auto"><table><tbody>${tout.map(r => `<tr><td>${jd(r.date)}/${r.date.slice(0, 4)}</td><td>${r.type === "surv" ? "Surveillance" : "Prise en charge"}</td><td>${ed ? `<button class="b s d" data-suppr="${r.id}">Supprimer</button>` : ""}</td></tr>`).join("")}</tbody></table></div>` : `<p class="mu">Aucun rapport.</p>`)}
  ${carte("Aires de santé", `${aires.length} aires enregistrées. Elles servent au filtre et à la recherche dans les textes.`, `${pr.length && ed ? `<div class="info">Aires repérées dans les textes, à confirmer :<div class="rang" style="margin-top:6px">${pr.map(a => `<button class="b s" data-aj="${esc(a.zs + "|" + a.nom)}">+ ${esc(a.nom)}${a.zs ? ` (${cap(a.zs)})` : ""}</button>`).join("")}</div></div>` : ""}
    ${ed ? `<form class="rang" id="f-aire"><select class="ch-in" id="a-zs" style="width:auto" aria-label="Zone">${ZONES.map(z => `<option value="${z}">${cap(z)}</option>`).join("")}</select><input class="ch-in" id="a-nom" placeholder="Nom de l'aire" aria-label="Nom de l'aire" style="flex:1 1 130px;width:auto"><button class="b">Ajouter</button></form>` : ""}
    <div class="tw" style="max-height:300px;overflow:auto"><table><tbody>${[...aires].sort((a, b) => (a.zs || "").localeCompare(b.zs || "") || a.nom.localeCompare(b.nom)).map(a => `<tr><td>${a.zs ? cap(a.zs) : `<span class="et wa">Zone à préciser</span>`}</td><td><b>${esc(a.nom)}</b></td><td>${ed ? `<button class="b s d" data-ra="${esc(a.zs + "|" + a.nom)}">Retirer</button>` : ""}</td></tr>`).join("")}</tbody></table></div>`)}</div>
  ${APERCU ? "" : carte("Sauvegarde et export", "", `<div class="rang"><button class="b" id="x-save">Sauvegarder toutes les données</button><button class="b" id="x-csv">Exporter vers Excel (CSV)</button><button class="b" id="x-mod">Modèle par aire de santé</button></div><p class="mu pt-s">La sauvegarde se restaure en l'important comme un rapport, sur n'importe quel appareil.</p>`)}
  ${Base.partage ? carte("Compte et accès", `${esc(Base.email())} · ${Base.role()}`, `<div class="rang"><button class="b" id="x-sync">Synchroniser maintenant</button><button class="b" id="x-out">Se déconnecter</button></div>${Base.role() === "admin" ? `<div class="tw"><table><tbody>${Base.profils().map(p => `<tr><td>${esc(p.email)}</td><td><select class="ch-in" style="width:auto" data-role="${p.id}" aria-label="Rôle">${[["attente", "En attente (aucun accès)"], ["lecteur", "Lecteur"], ["importateur", "Importateur"], ["admin", "Administrateur"]].map(([k, l]) => `<option value="${k}" ${k === p.role ? "selected" : ""}>${l}</option>`).join("")}</select></td></tr>`).join("")}</tbody></table></div>` : ""}`) : ""}`;
}
const depot = () => `<div class="depot" id="depot"><h2>Importer les rapports du jour</h2><p class="mu">Rapports PowerPoint de surveillance et de prise en charge (.pptx), données par aire (.csv, .xlsx) ou sauvegarde (.json). Plusieurs fichiers à la fois.</p><button class="b p" data-import>Choisir les fichiers</button></div>${journal.length ? `<section class="c"><h2>Dernière importation</h2><ul class="l">${journal.map(j => `<li><span class="et ${j.k}">${{ok:"Importé", wa:"À vérifier", ko:"Refusé"}[j.k]}</span> ${esc(j.t)}</li>`).join("")}</ul></section>` : ""}`;
async function importer(files){
  journal = []; const docs = []; let nd = [...aires], ndChange = false; msg("Lecture des fichiers…", 60000);
  const asMap = Object.fromEntries(asDocs.map(d => [d.date, d.rows]));
  for (const f of files){
    try {
      const u8 = new Uint8Array(await f.arrayBuffer());
      if (/\.json$/i.test(f.name)){
        const j = JSON.parse(fflate.strFromU8(u8)); if (j.app !== "riposte-haut-uele" || !Array.isArray(j.docs)) throw new Error("Ce fichier n'est pas une sauvegarde de l'application.");
        j.docs.forEach(d => { if (/^(surv|pech|as)\|\d{4}-\d{2}-\d{2}$|^aires$/.test(d.id) && d.data) { docs.push({id:d.id, data:d.data}); if (d.id === "aires") { nd = d.data.aires; } else if (d.id.startsWith("as|")) asMap[d.data.date] = d.data.rows; } }); journal.push({k:"ok", t:`${f.name} : ${j.docs.length} éléments restaurés`});
      } else if (/\.(csv|xlsx|txt)$/i.test(f.name)){
        const {lignes, rejets} = Lecture.lireAires(u8, f.name); if (!lignes.length) throw new Error("Aucune ligne valable.");
        const touche = new Set(); lignes.forEach(({chiffres, date, ...r}) => { if (!nd.some(a => a.zs === r.zs && Lecture.up(a.nom) === Lecture.up(r.as))) { nd = nd.filter(a => a.zs || Lecture.up(a.nom) !== Lecture.up(r.as)).concat({zs:r.zs, nom:r.as}); ndChange = true; } if (chiffres) { asMap[date] = (asMap[date] || []).filter(x => !(x.zs === r.zs && Lecture.up(x.as) === Lecture.up(r.as))).concat(r); touche.add(date); } });
        touche.forEach(d => docs.push({id:"as|" + d, data:{date:d, rows:asMap[d]}})); journal.push({k:rejets.length ? "wa" : "ok", t:`${f.name} : ${lignes.length} lignes par aire de santé${rejets.length ? ` ; lignes ignorées : ${rejets.slice(0, 15).join(", ")} (zone, aire ou date non reconnue)` : ""}`});
      } else if (/\.pptx$/i.test(f.name)){
        const r = Lecture.lire(u8, f.name), rem = Base.tous().some(d => d.id === r.id) || docs.some(d => d.id === r.id); docs.push({id:r.id, data:r});
        journal.push({k:r.avis.length ? "wa" : "ok", t:`${r.type === "surv" ? "Surveillance" : "Prise en charge"} du ${jd(r.date)}/${r.date.slice(0, 4)}${rem ? " (remplace la version précédente)" : ""}${r.data.cliniqueIgnoree ? " ; fiche clinique individuelle ignorée" : ""}${r.avis.length ? " : " + r.avis.join(" ") : ""}`});
      } else throw new Error(/\.ppt$/i.test(f.name) ? "Ancien format .ppt : enregistrez le fichier en .pptx." : "Format non pris en charge.");
    } catch (e) { journal.push({k:"ko", t:`${f.name} : ${e.message}`}); }
  }
  if (ndChange) docs.push({id:"aires", data:{aires:nd}});
  const n = journal.filter(j => j.k !== "ko").length;
  try { if (docs.length) await Base.ecrire(docs); msg(n ? `${n} fichier${n > 1 ? "s" : ""} importé${n > 1 ? "s" : ""}` : "Aucun fichier importé"); }
  catch (e) { journal.push({k:"wa", t:`Enregistré sur cet appareil, mais pas encore partagé : ${e.message}`}); msg("Partage impossible pour le moment"); }
  charger(); location.hash = "donnees"; rendre();
}

/* ---------- export ---------- */
function telecharger(nom, txt, type){ const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([txt], {type})); a.download = nom; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }
const csv = l => "\ufeff" + l.map(r => r.map(x => { x = x == null ? "" : typeof x === "number" ? String(x).replace(".", ",") : String(x); if (/^[=+\-@]/.test(x) && !/^-?\d/.test(x)) x = "'" + x; return /[;"\n]/.test(x) ? `"${x.replace(/"/g, '""')}"` : x; }).join(";")).join("\r\n");
function exportCsv(){
  const A = ["total", "newV", "newD", "ver", "val", "inv", "iq", "transf", "nonInv"], C = ["suivre", "nouveaux", "vus", "sorties", "absence", "perdus", "jamais", "refus", "deplaces"], rows = [["Date", "Zone de santé", "Cas cumulés", "Guéris cumulés", "Décès cumulés", "Alertes", "Nouvelles vivants", "Nouvelles décès", "Vérifiées", "Validées", "Invalidées", "Investiguées", "Transférés", "Non investigués", "Contacts à suivre", "Nouveaux contacts", "Contacts vus", "Sorties 21 j", "Absents", "Perdus de vue", "Jamais vus", "Refus", "Déplacés", "Hospitalisés confirmés", "Hospitalisés suspects"]];
  dans(surv).forEach(r => zones().forEach(z => { const a = (r.data.alertes || {})[z] || {}, c = (r.data.contacts || {})[z] || {}, k = casZ(r, z), h = pech.find(p => p.date === r.date), cs = CTES.filter(x => (CTE_ZS[x] || x) === z); rows.push([r.date, cap(z), k.cas, k.gueris, k.deces, ...A.map(x => a[x]), ...C.map(x => c[x]), h && cs.length ? som(cs, x => h.data.cte[x].hospC) : null, h && cs.length ? som(cs, x => h.data.cte[x].hospS) : null]); }));
  telecharger(`riposte_${periode().join("_au_")}.csv`, csv(rows), "text/csv");
}

/* ---------- cadre général ---------- */
const PAGES = {vue:vVue, alertes:vAlertes, contacts:vContacts, cas:vCas, pech:vPech, terrain:vTerrain, donnees:vDonnees};
const page = () => { const h = location.hash.slice(1); return PAGES[h] ? h : "vue"; };
let msgT; function msg(t, d = 3500){ let m = $(".msg"); if (!m) m = document.body.appendChild(Object.assign(document.createElement("div"), {className:"msg"})); m.setAttribute("role", "status"); m.textContent = t; clearTimeout(msgT); msgT = setTimeout(() => m.remove(), d); }
function filtres(){
  const [a, b] = periode(), la = aires.filter(x => !F.zs || x.zs === F.zs || !x.zs).sort((x, y) => x.nom.localeCompare(y.nom)), o = (v, l, s) => `<option value="${esc(v)}" ${s ? "selected" : ""}>${esc(l)}</option>`;
  $("#filtres").innerHTML = `<label>Zone de santé<select id="f-zs">${o("", "Toutes les zones", !F.zs)}${ZONES.map(z => o(z, cap(z), z === F.zs)).join("")}</select></label>
  <label>Aire de santé<select id="f-as">${o("", F.zs && !la.length ? "Aucune aire enregistrée" : "Toutes les aires", !F.as)}${la.map(x => o(x.nom, F.zs ? x.nom : `${x.nom}${x.zs ? ` (${cap(x.zs)})` : ""}`, x.nom === F.as)).join("")}</select></label>
  <label>Période<select id="f-per">${[["1", "Dernier jour"], ["7", "7 derniers jours"], ["21", "21 derniers jours"], ["tout", "Toute la période"], ["perso", "Dates au choix"]].map(([k, l]) => o(k, l, k === F.per)).join("")}</select></label>
  ${F.per === "perso" ? `<label>Du<input type="date" id="f-de" value="${a}"></label><label>Au<input type="date" id="f-a" value="${b}"></label>` : `<span class="mu pt-s" style="padding-bottom:10px">${a === b ? jl(b) : `Du ${jd(a)} au ${jl(b)}`}</span>`}
  ${F.zs || F.as ? `<button class="b" id="f-raz">Effacer les filtres</button>` : ""}`;
}
let derniere;
function rendre(){
  const p = page(); dessins = [];
  if (F.as && !aires.some(a => a.nom === F.as && (!F.zs || !a.zs || a.zs === F.zs))) F.as = "";
  $("#nav").innerHTML = ONG.map(([k, l]) => `<a href="#${k}" ${k === p ? 'aria-current="page"' : ""}>${l}</a>`).join("");
  if (p !== derniere) { derniere = p; const c = $("#nav [aria-current]"), n = $("#nav"); n.scrollLeft = c.offsetLeft - n.offsetLeft - 60; }
  const vd = !surv.length && !pech.length; $("#filtres").hidden = vd; $("#bt-import").hidden = !Base.peutEcrire();
  $("#etat").textContent = vd ? "Aucune donnée importée" : `Dernier rapport : ${jl(fin())}${Base.attente() ? " · en attente de partage" : Base.partage && !navigator.onLine ? " · hors connexion" : ""}`;
  if (!vd) filtres();
  if (vd && p !== "donnees") $("#main").innerHTML = `<div class="tete"><h1>Commencez par importer vos rapports</h1><p class="mu">Sélectionnez en une fois tous les rapports quotidiens déjà disponibles. Le tableau de bord se remplit aussitôt.</p></div>${Base.peutEcrire() ? depot() : vide("Aucun rapport n'a encore été partagé.")}`;
  else $("#main").innerHTML = PAGES[p]();
  dessiner(); try { localStorage.setItem("riposte-filtres", JSON.stringify(F)); } catch {}
}
const dessiner = () => $$("[data-g]").forEach(e => dessins[+e.dataset.g](e));
let larg = innerWidth; addEventListener("resize", () => { if (innerWidth !== larg) { larg = innerWidth; dessiner(); } });
addEventListener("hashchange", () => { if ($("#nav").children.length) { rendre(); scrollTo(0, 0); } });
const ecrireAires = async l => { try { await Base.ecrire([{id:"aires", data:{aires:l}}]); } catch (e) { msg(e.message); } charger(); rendre(); };
document.addEventListener("click", async e => {
  const t = e.target, q = s => t.closest(s); let x;
  if (t.id === "bt-import" || q("[data-import]")) $("#fichiers").click();
  else if (t.id === "f-raz") { F.zs = F.as = ""; rendre(); }
  else if ((x = q("[data-as]"))) { F.as = x.dataset.as; if (x.dataset.asz) F.zs = x.dataset.asz; rendre(); scrollTo(0, 0); }
  else if ((x = q("[data-zs]"))) { F.zs = F.zs === x.dataset.zs ? "" : x.dataset.zs; F.as = ""; rendre(); }
  else if ((x = q("[data-suppr]"))) { if (x.dataset.ok) { try { await Base.ecrire([{id:x.dataset.suppr, data:null, supprime:true}]); } catch (er) { msg(er.message); } charger(); rendre(); } else { x.dataset.ok = 1; x.textContent = "Confirmer"; } }
  else if ((x = q("[data-aj]"))) { const [zs, nom] = x.dataset.aj.split("|"); ecrireAires([...aires, {zs, nom}]); }
  else if ((x = q("[data-ra]"))) ecrireAires(aires.filter(a => a.zs + "|" + a.nom !== x.dataset.ra));
  else if (t.id === "x-save") telecharger(`sauvegarde_riposte_${fin() || "vide"}.json`, JSON.stringify({app:"riposte-haut-uele", docs:Base.tous().map(d => ({id:d.id, data:d.data}))}), "application/json");
  else if (t.id === "x-csv") exportCsv();
  else if (t.id === "x-mod") telecharger("modele_aires_de_sante.csv", csv([["date", "zone de sante", "aire de sante", "alertes", "suspects", "confirmes", "deces", "contacts a suivre", "contacts vus"], ...[...aires].filter(a => a.zs).sort((a, b) => a.zs.localeCompare(b.zs)).map(a => [fin() ? fin().split("-").reverse().join("/") : "", cap(a.zs), a.nom, "", "", "", "", "", ""])]), "text/csv");
  else if (t.id === "x-sync") Base.synchroniser().then(ok => msg(ok ? "Données à jour" : "Pas de connexion Internet")).catch(er => msg(er.message));
  else if (t.id === "x-out") { await Base.sortir(); location.reload(); }
  else if (t.id === "installer" && invite) { invite.prompt(); invite = null; t.hidden = true; }
});
document.addEventListener("submit", e => { if (e.target.id !== "f-aire") return; e.preventDefault(); const nom = $("#a-nom").value.trim(), zs = $("#a-zs").value; if (nom && !aires.some(a => a.zs === zs && Lecture.up(a.nom) === Lecture.up(nom))) ecrireAires([...aires.filter(a => a.zs || Lecture.up(a.nom) !== Lecture.up(nom)), {zs, nom}]); });
document.addEventListener("change", async e => {
  const t = e.target, v = t.value;
  if (t.id === "fichiers") { const f = [...t.files]; t.value = ""; if (f.length) importer(f); return; }
  if (t.dataset.role) { try { await Base.changerRole(t.dataset.role, v); msg("Rôle modifié"); } catch (er) { msg(er.message); } rendre(); return; }
  if (t.id === "f-zs") { F.zs = v; F.as = ""; } else if (t.id === "f-as") { F.as = v; const a = aires.find(x => x.nom === v); if (a && a.zs) F.zs = a.zs; }
  else if (t.id === "f-per") { if (v === "perso") [F.de, F.a] = periode(); F.per = v; } else if (t.id === "f-de" && v) F.de = v; else if (t.id === "f-a" && v) F.a = v; else if (t.id === "f-carte") F.carte = v; else return;
  rendre();
});
["dragover", "dragleave", "drop"].forEach(n => document.addEventListener(n, e => { if (!e.dataTransfer || ![...e.dataTransfer.types].includes("Files")) return; e.preventDefault(); const d = $("#depot"); if (d) d.classList.toggle("on", n === "dragover"); if (n === "drop" && Base.peutEcrire()) importer([...e.dataTransfer.files]); }));
let invite = null; addEventListener("beforeinstallprompt", e => { e.preventDefault(); invite = e; $("#installer").hidden = false; });
addEventListener("online", () => Base.synchroniser().catch(() => {})); document.addEventListener("visibilitychange", () => { if (!document.hidden) Base.synchroniser().catch(() => {}); });
function porte(html){ $("#nav").innerHTML = ""; $("#filtres").hidden = true; $("#bt-import").hidden = true; $("#etat").textContent = "Accès réservé"; $("#main").innerHTML = html; }
async function demarrer(){
  await Base.ouvrir(); Base.onChange = () => { charger(); rendre(); };
  if (Base.partage){
    let e; try { e = await Base.connexion(); } catch (er) { e = "login"; }
    if (e === "login") { porte(`<form class="porte" id="f-log"><h1>Connexion</h1><label>E-mail<input class="ch-in" id="l-e" type="email" autocomplete="username" required></label><label>Mot de passe<input class="ch-in" id="l-p" type="password" autocomplete="current-password" required></label><p class="mu" id="l-m" role="alert"></p><button class="b p">Se connecter</button></form>`); $("#f-log").onsubmit = async ev => { ev.preventDefault(); $("#l-m").textContent = "Connexion…"; try { await Base.entrer($("#l-e").value.trim(), $("#l-p").value); demarrer(); } catch (er) { $("#l-m").textContent = /invalid/i.test(er.message) ? "E-mail ou mot de passe incorrect." : "Connexion impossible. Vérifiez Internet."; } }; return; }
    if (e === "attente") { porte(`<div class="porte"><h1>Accès en attente</h1><p>Votre compte existe, mais l'administrateur doit encore lui donner un rôle.</p><button class="b p" onclick="location.reload()">Vérifier à nouveau</button><button class="b" id="x-out">Se déconnecter</button></div>`); return; }
  }
  charger(); rendre(); if (Base.partage) Base.synchroniser().catch(er => msg("Synchronisation impossible : " + er.message));
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
}
if ("serviceWorker" in navigator && location.protocol.startsWith("http") && !APERCU) navigator.serviceWorker.register("sw.js").catch(() => {});
demarrer();

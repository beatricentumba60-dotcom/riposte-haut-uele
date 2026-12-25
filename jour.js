/* Situation du jour par zone de santé : nouveaux cas, alertes, contacts */
const ALIAS_Z = ZONES.map(z => [z, z === "BOMA MANGBETU" ? "BOMA(?: ?M(?:ANGBETU)?)?" : z]);
/* Nouveaux cas par zone d'un rapport.
   1. la phrase du rapport (« 1 NC confirmé à Watsa »), si elle explique tout le total annoncé ;
   2. sinon l'évolution du cumul de chaque zone depuis le rapport précédent. */
function casDuJour(r){
  if (r._cj) return r._cj;
  const tot = r.data.apercu && r.data.apercu.nouveaux != null ? r.data.apercu.nouveaux : (serie[r.date] || {}).cas ?? null, p = avant(r.date), vide0 = () => Object.fromEntries(ZONES.map(z => [z, 0]));
  let diff = null; if (p && r.data.cas) { diff = vide0(); ZONES.forEach(z => diff[z] = casZ(r, z).cas - casZ(p, z).cas); }
  const suivi = p && plus(p.date, 1) === r.date, sd = diff ? som(ZONES, z => diff[z]) : null, o = {tot, diff, prec:p && p.date};
  let par = null;
  if (tot === 0) { par = vide0(); o.src = "Aucun nouveau cas annoncé"; }
  else if (tot) {
    const phrases = [...r.data.points, ...r.data.activites].flatMap(t => t.split(/[;.]\s/)).map(t => Lecture.up(t).replace(/[^A-Z0-9]+/g, " ")).filter(t => /\b(NC|NCC|NOUVEAUX?( CAS)?)\b/.test(t) && /CONFIRME/.test(t) && !/AUCUN/.test(t));
    for (const t of phrases) for (const f of [(n) => `(\\d+) (?:[A-Z]+ ){0,6}?(?:A|DE|DANS|ZS) (?:LA )?(?:ZS )?(?:DE )?${n}\\b`, (n) => `\\b${n} (\\d+)\\b`]) {
      if (par) break; const x = vide0(); ALIAS_Z.forEach(([z, n]) => { for (const m of t.matchAll(new RegExp(f(n), "g"))) x[z] += +m[1]; }); const citees = ALIAS_Z.filter(([, n]) => new RegExp(`\\b${n}\\b`).test(t)).map(a => a[0]); // une zone citée sans nombre rend la phrase ambiguë
      if (som(ZONES, z => x[z]) === tot && citees.every(z => x[z])) par = x;
    }
    if (par) o.src = "D'après les points saillants du rapport";
  }
  if (!par && diff && suivi && (tot == null || sd === tot)) { par = diff; o.src = `Différence de cumul avec le ${jd(p.date)}`; }
  if (!par && diff) { par = diff; o.doute = true; o.src = suivi ? `Différence de cumul avec le ${jd(p.date)}. Elle ne correspond pas au total annoncé (${nf(tot)})` : `Cumul depuis le rapport du ${jd(p.date)} : il manque des rapports entre les deux dates`; }
  if (!par) o.src = "Répartition impossible : pas de rapport précédent, et le texte ne précise pas les zones";
  o.par = par;
  // Écart entre la phrase et l'évolution du cumul
  o.ecarts = par && diff && suivi && par !== diff ? ZONES.filter(z => par[z] !== diff[z]).map(z => ({z, a:par[z], b:diff[z]})) : [];
  Object.defineProperty(r, "_cj", {value:o, configurable:true}); return o;
}
const IND_J = {
  cas:["Nouveaux cas confirmés", (r, z) => { const c = casDuJour(r); return c.par ? c.par[z] : null; }, r => casDuJour(r).tot],
  alertes:["Alertes", (r, z) => ((r.data.alertes || {})[z] || {}).total ?? null],
  suspects:["Suspects validés", (r, z) => ((r.data.alertes || {})[z] || {}).val ?? null],
  ncont:["Nouveaux contacts", (r, z) => ((r.data.contacts || {})[z] || {}).nouveaux ?? null],
  suivre:["Contacts à suivre", (r, z) => ((r.data.contacts || {})[z] || {}).suivre ?? null],
  vus:["Contacts vus (%)", (r, z) => { const c = (r.data.contacts || {})[z]; return c && c.suivre ? c.vus / c.suivre * 100 : null; }, r => taux(lignesC(r, ZONES))]
};
const signe = v => v == null ? "ND" : v < 0 ? "−" + nf(-v) : nf(v);
function blocJour(titre, sous, r, k, coul, zs, extra = ""){
  const f = IND_J[k][1], l = zs.map(z => ({z, v:f(r, z)})), pos = l.filter(x => x.v).sort((a, b) => b.v - a.v), zero = l.filter(x => x.v === 0), nd = l.filter(x => x.v == null), t = l.some(x => x.v != null) ? som(l, x => x.v) : null;
  return carte(titre, sous, `<div class="grand">${nf(!F.zs && IND_J[k][2] ? IND_J[k][2](r) : t)}</div>
  ${pos.length ? G.barres(pos.map(x => ({nom:cap(x.z), segs:[{v:Math.max(0, x.v), c:coul}], txt:signe(x.v), tip:`${cap(x.z)} : ${signe(x.v)}`})), Math.max(1, ...pos.map(x => x.v))) : ""}
  ${zero.length ? `<p class="mu pt-s"><b>Zéro :</b> ${zero.map(x => cap(x.z)).join(", ")}</p>` : ""}${nd.length ? `<p class="mu pt-s"><b>Pas de donnée :</b> ${nd.map(x => cap(x.z)).join(", ")}</p>` : ""}${extra}`);
}
function vJour(){
  const L = [...surv].reverse(); if (!L.length) return vide("Importez au moins un rapport de surveillance.");
  let i = L.findIndex(r => r.date === F.jour); if (i < 0) i = 0; const r = L[i], c = casDuJour(r), zs = zones(), zc = zs.filter(z => ZC.includes(z) || (r.data.contacts || {})[z]), J = dans(surv).slice(-31), ind = IND_J[F.jind] ? F.jind : "cas", f = IND_J[ind][1];
  const C = zc.map(z => (r.data.contacts || {})[z]).filter(Boolean), al = zs.filter(z => (r.data.alertes || {})[z]).length, tA = al ? som(zs, z => IND_J.alertes[1](r, z)) : null, tC = C.length ? som(C, x => x.nouveaux) : null, nc = F.zs ? (c.par ? c.par[F.zs] : null) : c.tot;
  const rows = zs.map(z => { const a = (r.data.alertes || {})[z] || {}, k = (r.data.contacts || {})[z] || {}, n = c.par ? c.par[z] : null, ct = ZC.includes(z) || k.suivre != null;
    return {zs:z, k:[n || 0, a.total || 0, k.suivre || 0], c:[`<b>${cap(z)}</b>`, n ? `<span class="et ${n > 0 ? "ko" : "wa"}">${signe(n)}</span>` : signe(n), nf(a.total), a.total == null ? "ND" : nf((a.repD || 0) + (a.newD || 0)), nf(a.val), nf(a.transf), ...(ct ? [nf(k.nouveaux), nf(k.suivre), nf(k.vus), k.suivre ? etTaux(k.vus / k.suivre * 100) : `<span class="et nd">ND</span>`] : ["—", "—", "—", "—"])]}; }).sort((a, b) => b.k[0] - a.k[0] || b.k[1] - a.k[1] || b.k[2] - a.k[2]);
  const S = (g, l) => l.length ? nf(som(l, g)) : "ND", la = zs.map(z => (r.data.alertes || {})[z]).filter(Boolean);
  const max = Math.max(1, ...J.flatMap(x => zs.map(z => f(x, z) || 0))), pc = ind === "vus", nivo = v => v <= 0 ? 0 : Math.min(5, 1 + Math.floor(v / max * 4.999)), zm = ["ncont", "suivre", "vus"].includes(ind) ? zs.filter(z => ZC.includes(z) || J.some(x => f(x, z) != null)) : zs;
  const totJ = x => !F.zs && IND_J[ind][2] ? IND_J[ind][2](x) : (l => l.length ? som(l, v => v) : null)(zm.map(z => f(x, z)).filter(v => v != null));
  return `<div class="tete"><h1>${jl(r.date)}\u00a0: ${nc == null ? "nouveaux cas non connus" : nc === 0 ? "aucun nouveau cas" : `${signe(nc)} nouveau${nc > 1 ? "x" : ""} cas`}, ${tA == null ? "alertes non reçues" : `${nf(tA)} alerte${tA > 1 ? "s" : ""}`}, ${tC == null ? "contacts non reçus" : tC === 0 ? "aucun nouveau contact" : `${nf(tC)} nouveau${tC > 1 ? "x" : ""} contact${tC > 1 ? "s" : ""}`}</h1><p class="mu">${lieu()}. ${F.zs ? "" : `Alertes reçues de ${al} zones sur 13, contacts de ${C.length} zones sur 6.`}</p></div>
  <div class="rang"><button class="b" data-jr="${i < L.length - 1 ? L[i + 1].date : ""}" ${i < L.length - 1 ? "" : "disabled"} aria-label="Jour précédent">←</button><select class="ch-in" id="j-date" aria-label="Jour" style="width:auto;flex:0 1 220px">${L.map((x, k) => `<option value="${x.date}" ${k === i ? "selected" : ""}>${jl(x.date)}</option>`).join("")}</select><button class="b" data-jr="${i ? L[i - 1].date : ""}" ${i ? "" : "disabled"} aria-label="Jour suivant">→</button><button class="b s" data-complet="surv" data-d="${r.date}">Voir le rapport complet</button></div>
  <div class="g3">${blocJour("Nouveaux cas confirmés", `${esc(c.src)}.`, r, "cas", C2, zs, c.ecarts.length ? `<div class="info">À vérifier : ${c.ecarts.map(e => `${cap(e.z)}, ${signe(e.a)} annoncé${e.a > 1 ? "s" : ""} mais cumul ${e.b >= 0 ? "+" : "−"}${nf(Math.abs(e.b))}`).join(" ; ")}.</div>` : "")}
  ${blocJour("Alertes reçues", al ? (v => `${nf(v)} validée${v > 1 ? "s" : ""} comme cas suspect${v > 1 ? "s" : ""}`)(som(la, x => x.val)) : "Aucune zone n'a rapporté", r, "alertes", C1, zs)}
  ${zc.length ? blocJour("Nouveaux contacts", C.length ? `${S(x => x.suivre, C)} contacts à suivre, ${pct(taux(C))} vus` : "Aucune zone n'a rapporté", r, "ncont", C3, zc) : carte("Nouveaux contacts", "", `<p class="mu">Cette zone n'a pas de suivi de contacts.</p>`)}</div>
  ${carte("Tableau du jour par zone de santé", "Touchez une ligne pour filtrer. ND : la zone n'a pas rapporté. Tiret : pas de suivi de contacts dans cette zone.", tab(["Zone", "Nouveaux cas", "Alertes", "dont décès", "Suspects validés", "Transférés", "Nouveaux contacts", "Contacts à suivre", "Contacts vus", "% vus"], rows, zs.length > 1 ? ["Province", nf(c.tot), S(x => x.total, la), S(x => (x.repD || 0) + (x.newD || 0), la), S(x => x.val, la), S(x => x.transf, la), S(x => x.nouveaux, C), S(x => x.suivre, C), S(x => x.vus, C), pct(taux(C))] : null))}
  ${J.length ? carte("Jour après jour, par zone", `Rapports de la période choisie en haut${J.length === 31 ? " (31 derniers)" : ""}. Touchez une date pour l'ouvrir.`, `<div class="tw"><table class="mat fix"><thead><tr><th>Zone</th>${J.map(x => `<th><button class="lien" data-jr="${x.date}" ${x.date === r.date ? 'aria-current="date"' : ""}>${jd(x.date)}</button></th>`).join("")}${pc || ind === "suivre" ? "" : "<th>Total</th>"}</tr></thead><tbody>${zm.map(z => { const v = J.map(x => f(x, z)), ok = v.filter(x => x != null); return `<tr><td>${cap(z)}</td>${v.map((x, k) => { const n = x == null ? -1 : nivo(x); return `<td data-t="${esc(`${cap(z)}, ${jl(J[k].date)}\n${IND_J[ind][0]} : ${pc ? pct(x) : signe(x)}`)}"><i style="${n < 0 ? "color:var(--mu)" : `background:var(--q${n});color:${n ? `var(--t${n})` : "var(--mu)"}`}">${pc ? (x == null ? "ND" : nf(x)) : signe(x)}</i></td>`; }).join("")}${pc || ind === "suivre" ? "" : `<td><b>${ok.length ? signe(som(ok, x => x)) : "ND"}</b></td>`}</tr>`; }).join("")}${zm.length > 1 ? `<tr class="tot"><td>Province</td>${J.map(x => { const t = totJ(x); return `<td>${pc ? (t == null ? "ND" : nf(t)) : nf(t)}</td>`; }).join("")}${pc || ind === "suivre" ? "" : `<td>${nf(som(J, x => totJ(x)))}</td>`}</tr>` : ""}</tbody></table></div>${ind === "cas" && J.some(x => casDuJour(x).doute || casDuJour(x).ecarts.length) ? `<p class="mu pt-s">Répartition à vérifier pour : ${J.filter(x => casDuJour(x).doute || casDuJour(x).ecarts.length).map(x => jd(x.date)).join(", ")}. Ouvrez la date pour voir l'explication.</p>` : ""}`,
    `<select class="ch-in" id="j-ind" aria-label="Indicateur">${Object.entries(IND_J).map(([k, x]) => `<option value="${k}" ${k === ind ? "selected" : ""}>${x[0]}</option>`).join("")}</select>`) : ""}`;
}
function changeJour(t, v){ if (t.id === "j-date") F.jour = v === der(surv).date ? "" : v; else if (t.id === "j-ind") F.jind = v; else return false; rendre(); return true; }
function clicJour(q){ const x = q("[data-jr]"); if (!x || !x.dataset.jr) return false; F.jour = x.dataset.jr === der(surv).date ? "" : x.dataset.jr; const haut = !!x.closest("table"); rendre(); if (haut) scrollTo(0, 0); return true; }

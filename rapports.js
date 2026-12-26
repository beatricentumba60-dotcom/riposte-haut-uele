/* Rapports complets : tout le contenu de chaque diapositive, dans l'ordre et la disposition d'origine */
const clinOk = () => { try { return localStorage.getItem("riposte-clin") === "1"; } catch { return false; } };
let RP = {type:"", date:"", q:""}, chargeN = 0;
/* ---------- importation des images : réduites pour tenir sur un téléphone ---------- */
async function convertirImage(im){
  const mime = {png:"image/png", jpg:"image/jpeg", jpeg:"image/jpeg", gif:"image/gif", webp:"image/webp", bmp:"image/bmp", svg:"image/svg+xml"}[im.ext]; if (!mime) return null;
  const url = URL.createObjectURL(new Blob([im.u8], {type:mime}));
  try {
    const i = await new Promise((ok, ko) => { const x = new Image(); x.onload = () => ok(x); x.onerror = ko; x.src = url; }), W = i.naturalWidth || 800, H = i.naturalHeight || 600, [l, t, r, b] = im.cr, sw = W * (1 - l - r), sh = H * (1 - t - b), k = Math.min(1, 1400 / Math.max(sw, sh)), c = document.createElement("canvas");
    if (!(sw > 0 && sh > 0)) return null; c.width = Math.max(1, Math.round(sw * k)); c.height = Math.max(1, Math.round(sh * k)); c.getContext("2d").drawImage(i, W * l, H * t, sw, sh, 0, 0, c.width, c.height);
    let d = c.toDataURL("image/webp", .85); if (!d.startsWith("data:image/webp")) d = c.toDataURL("image/png"); return {u:d, w:c.width, h:c.height};
  } catch { return null; } finally { URL.revokeObjectURL(url); }
}
async function docsSuppr(ids){
  const sup = l => l.map(id => ({id, data:null, supprime:true})), pg = ids.map(x => "pg|" + x).filter(Base.existe), reste = new Set();
  const autres = tousRapports().map(r => "pg|" + r.id).filter(x => !pg.includes(x) && Base.existe(x)), a = new Set(); let sur = true;
  for (const x of autres) { const d = await Base.lire(x); if (!d) { sur = false; break; } d.images.forEach(h => reste.add(h)); } // image encore utilisée ailleurs : gardée
  if (sur) for (const x of pg) { const d = await Base.lire(x); if (d) d.images.forEach(h => { if (!reste.has(h) && Base.existe("img|" + h)) a.add("img|" + h); }); }
  return sup([...ids, ...pg, ...a]);
}
const supprimerRapports = async ids => Base.ecrire(await docsSuppr(ids));
async function sauvegarder(){
  msg("Préparation de la sauvegarde…", 60000); const docs = []; let manque = 0;
  for (const d of Base.tous()) { const lourd = /^(pg|img)\|/.test(d.id), data = lourd ? await Base.lire(d.id) : d.data; if (data) docs.push({id:d.id, data}); else manque++; }
  telecharger(`sauvegarde_riposte_${fin() || "vide"}.json`, JSON.stringify({app:"riposte-haut-uele", docs}), "application/json"); msg(manque ? `Sauvegarde faite, sans ${manque} élément(s) non téléchargés sur cet appareil` : "Sauvegarde enregistrée");
}
/* ---------- affichage ---------- */
const surligne = s => { const h = esc(s); if (!RP.q || RP.q.length < 2) return h; const n = x => x.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase(), src = [...s], plat = src.map(c => n(c).slice(0, 1) || " ").join(""), q = n(RP.q); let o = "", i = 0; while (i < src.length) { const j = plat.indexOf(q, i); if (j < 0) break; o += esc(src.slice(i, j).join("")) + "<mark>" + esc(src.slice(j, j + q.length).join("")) + "</mark>"; i = j + q.length; } return o + esc(src.slice(i).join("")); };
const clair = f => { const n = parseInt(f, 16); return (.299 * (n >> 16) + .587 * (n >> 8 & 255) + .114 * (n & 255)) > 150; };
function rTexte(b){
  let o = "", ouvert = false; b.ps.forEach(p => { const br = surligne(p.s.trim()).replace(/\n/g, "<br>"), li = b.ps.length > 1 && !p.g; if (li && !ouvert) { o += `<ul class="l">`; ouvert = true; } if (!li && ouvert) { o += "</ul>"; ouvert = false; } o += li ? `<li style="margin-left:${p.n * 16}px">${br}</li>` : `<p${p.g ? ' class="fort"' : ""}>${br}</p>`; }); return `<div class="rtx">${o}${ouvert ? "</ul>" : ""}</div>`;
}
function rTable(b){
  return `<div class="tw"><table class="rt">${b.l.map(r => { const z = F.zs && r.some(c => c && Lecture.zoneOf(c.s.replace(/^\s*(ZS|CTE)\s+/i, "")) === F.zs); return `<tr class="${z ? "hl" : ""}">${r.map(c => c === 0 ? "" : `<td${c.c ? ` colspan="${c.c}"` : ""}${c.r ? ` rowspan="${c.r}"` : ""}${c.f && /^[0-9A-F]{6}$/i.test(c.f) ? ` style="background:#${c.f};color:${clair(c.f) ? "#14202e" : "#fff"}"` : ""} class="${/^[\d\s.,%ONDA-]+$/i.test(c.s) && c.s.length < 9 ? "n" : c.s.length > 34 ? "w" : ""}">${surligne(c.s).replace(/\n/g, "<br>")}</td>`).join("")}</tr>`; }).join("")}</table></div>`;
}
const dateX = x => /^\d{4}-\d{2}-\d{2}$/.test(x) ? jd(x) : String(x);
function rGraph(b){
  const S = b.series.filter(s => s.v.some(v => v != null)), coul = [C1, C2, C3];
  return `<div class="rgr">${b.titre ? `<p class="fort">${surligne(b.titre)}</p>` : ""}${S.map((s, i) => { const xs = s.v.map((_, k) => dateX(s.x[k] ?? k + 1)), court1 = Math.max(...xs.map(x => x.length)) <= 5 || xs.every(x => /^semaine\s*\d+$/i.test(x)), et = xs.map(x => x.replace(/^semaine\s*/i, "S")), nom = s.nom && s.nom !== b.titre ? `<p class="mu pt-s">${surligne(s.nom)}</p>` : "";
    return nom + (court1 && xs.length > 6 ? graph(el => G.colonnes(el, {xs:et, v:s.v, c:coul[i % 3], tips:xs.map((x, k) => `${x} : ${nf(s.v[k], 1)}`), titre:s.nom || b.titre})) : G.barres(xs.map((x, k) => ({nom:x, segs:[{v:Math.max(0, s.v[k] || 0), c:coul[i % 3]}], txt:nf(s.v[k], 1), tip:`${x} : ${nf(s.v[k], 1)}`})), Math.max(1e-9, ...s.v.map(v => v || 0)))); }).join("")}
  ${S.length ? G.table(["", ...S.map(s => s.nom || b.titre || "Valeur")], S[0].v.map((_, k) => [dateX(S[0].x[k] ?? k + 1), ...S.map(s => nf(s.v[k], 2))])) : ""}</div>`;
}
function rBloc(n){
  if (n.d === "c") return `<div class="rcol">${n.k.map(x => `<div style="flex:${Math.max(1, Math.round((n.k.length > 1 ? x.p / Math.max(...n.k.map(y => y.p)) : 1) * 10))} 1 0">${rBloc(x)}</div>`).join("")}</div>`;
  if (n.d) return n.k.map(rBloc).join("");
  if (n.t === "img") return `<figure data-img="${n.h}" data-ext="${esc(n.ext)}" style="max-width:${n.l < 14 ? "140px" : n.l < 40 ? "420px" : "100%"}"><img alt="${esc(n.nom || "Image du rapport")}"></figure>`;
  return n.t === "txt" ? rTexte(n) : n.t === "tab" ? rTable(n) : rGraph(n);
}
const texteBloc = n => n.d ? n.k.map(texteBloc).join("\n") : n.t === "txt" ? n.ps.map(p => p.s).join("\n") : n.t === "tab" ? n.l.map(r => r.filter(Boolean).map(c => c.s).join(" | ")).join("\n") : n.t === "gr" ? [n.titre, ...n.series.flatMap(s => [s.nom, ...s.x])].join(" ") : "";
const textePage = p => [p.ti, texteBloc(p.a), ...p.cache, ...p.notes].join("\n");
function listeRapports(){ return dans(tousRapports()).filter(r => !RP.type || r.type === RP.type).sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : 0); }
function vRapports(){
  const types = [...new Set(tousRapports().map(r => r.type))]; if (!types.includes(RP.type)) RP.type = types[0] || "";
  const L = listeRapports(); if (!L.some(r => r.date === RP.date)) RP.date = L.length ? L[0].date : "";
  const i = L.findIndex(r => r.date === RP.date);
  return `<div class="tete"><h1>${RP.date ? `${esc(nomType(RP.type))} : rapport du ${jl(RP.date)}` : "Rapports complets"}</h1><p class="mu">Tout le contenu du PowerPoint : textes, tableaux, graphiques, images et notes.${F.zs ? ` Les lignes de ${cap(F.zs)} sont surlignées.` : ""}</p></div>
  <p class="seul-pdf">Riposte MVE Haut-Uélé. Contenu extrait du PowerPoint, exporté le ${new Date().toLocaleDateString("fr-FR", {day:"numeric", month:"long", year:"numeric"})}. La mise en page d'origine n'est pas reproduite.</p>
  <div class="c"><div class="rang"><select class="ch-in" id="rp-type" aria-label="Pilier" style="flex:1 1 170px;width:auto">${types.map(t => `<option value="${t}" ${t === RP.type ? "selected" : ""}>${esc(nomType(t))}</option>`).join("")}</select>
  <button class="b" data-rp="1" aria-label="Rapport précédent" ${i >= 0 && i < L.length - 1 ? "" : "disabled"}>←</button><select class="ch-in" id="rp-date" aria-label="Date du rapport" style="flex:1 1 150px;width:auto">${L.map(r => `<option value="${r.date}" ${r.date === RP.date ? "selected" : ""}>${jl(r.date)}</option>`).join("")}</select><button class="b" data-rp="-1" aria-label="Rapport suivant" ${i > 0 ? "" : "disabled"}>→</button>${Base.peutEcrire() && L.length && !APERCU ? `<button class="b p" id="rp-pdf">Exporter en PDF</button>` : ""}</div>
  <form class="rang" id="rp-f"><input class="ch-in" id="rp-q" type="search" placeholder="Chercher un mot dans tous les rapports de la période" aria-label="Chercher" value="${esc(RP.q)}" style="flex:1 1 220px;width:auto"><button class="b">Chercher</button></form><div id="rp-res"></div></div>
  <div id="rp" class="rp">${L.length ? `<p class="mu">Ouverture du rapport…</p>` : vide("Aucun rapport de ce pilier sur cette période.")}</div>`;
}
async function ouvrirRapport(){
  const n = ++chargeN; if (!RP.date) return; const id = `pg|${RP.type}|${RP.date}`, r = tousRapports().find(x => x.type === RP.type && x.date === RP.date); if (RP.q) chercherRapports(n);
  let d; try { d = await Base.lire(id); } catch { d = undefined; } if (n !== chargeN || !$("#rp")) return;
  if (!d) { $("#rp").innerHTML = vide(d === undefined ? "Ce rapport n'est pas encore sur cet appareil. Connectez-vous à Internet pour l'ouvrir une première fois." : /\.(csv|xlsx)$/i.test(r.fichier || "") ? "Ces chiffres viennent d'un tableau Excel ou CSV : il n'y a pas de PowerPoint à afficher." : `Ce rapport a été importé avec une ancienne version, qui ne gardait que les chiffres. Réimportez son PowerPoint pour voir tout son contenu.${Base.peutEcrire() ? ` <button class="b s" data-import>Choisir le fichier</button>` : ""}`); return; }
  const base = dessins.length;
  $("#rp").innerHTML = `<nav class="rsom" aria-label="Diapositives">${d.pages.map((p, i) => `<button class="b s" data-dia="${i}">${/^\d/.test(p.ti) ? "" : i + 1 + ". "}${esc(court(p.ti || (i ? texteBloc(p.a).split("\n")[0] || "Sans titre" : "Couverture"), 42))}</button>`).join("")}</nav>${d.pages.map((p, i) => `<section class="c dia" id="dia${i}"><header><div><p class="mu pt-s">Diapositive ${i + 1} sur ${d.pages.length}${p.masquee ? " · masquée dans la présentation" : ""}</p>${p.ti ? `<h2>${surligne(p.ti)}</h2>` : ""}</div>${(p.logos || []).map(g => `<figure class="logo" data-img="${g.h}" data-ext="${esc(g.ext)}"><img alt="${esc(g.nom || "Logo")}"></figure>`).join("")}</header>
    ${rBloc(p.a)}${p.prive ? vide(`Contenu clinique individuel masqué pour protéger le malade. Pour le conserver, activez l'option dans <a href="#donnees">Données</a>, puis réimportez le rapport.`) : ""}
    ${p.cache.length ? `<details class="tv"><summary>Texte caché derrière un autre élément dans la présentation</summary><p>${p.cache.map(surligne).join("<br>")}</p></details>` : ""}${p.notes.length ? `<details class="tv" open><summary>Notes de l'orateur</summary><p>${p.notes.map(surligne).join("<br>")}</p></details>` : ""}</section>`).join("")}`;
  $$("#rp [data-g]").forEach(e => { if (+e.dataset.g >= base) dessins[+e.dataset.g](e); });
  const meme = h => { const l = tousRapports().filter(x => x.type === RP.type && (x.data.images || []).some(y => y.h === h)).map(x => x.date).sort(); return l.length > 1 ? `Même image dans ${l.length} rapports, du ${jd(l[0])} au ${jd(l[l.length - 1])} : elle n'a pas été mise à jour.` : ""; };
  const cache = {}; for (const f of $$("#rp [data-img]")) { const h = f.dataset.img; let u = cache[h]; if (!u) { try { u = cache[h] = (await Base.lire("img|" + h)) || {}; } catch { u = {}; } } if (n !== chargeN) return; if (u.u) { const im = f.querySelector("img"); im.src = u.u; im.width = u.w; im.height = u.h; const t = meme(h); if (t) f.insertAdjacentHTML("beforeend", `<figcaption class="et wa">${t}</figcaption>`); } else f.innerHTML = `<p class="mu pt-s">Image non affichable (${/^(emf|wmf)$/.test(f.dataset.ext) ? "format Windows " + f.dataset.ext.toUpperCase() : "pas encore téléchargée"}).</p>`; }
}
async function chercherRapports(n){
  const plat = s => Lecture.up(s).replace(/[^A-Z0-9]+/g, " "), q = plat(RP.q).trim(), o = []; if (q.length < 2) return;
  for (const r of dans(tousRapports()).sort((a, b) => a.date < b.date ? 1 : -1)) { let d; try { d = await Base.lire(`pg|${r.id}`); } catch {} if (n !== chargeN) return; if (d) d.pages.forEach((p, i) => { const l = textePage(p).split("\n").filter(x => plat(x).includes(q)); if (l.length) o.push({r, i, ti:p.ti, l:l[0], k:l.length}); }); }
  const e = $("#rp-res"); if (!e) return; e.innerHTML = `<p class="mu pt-s">« ${esc(RP.q)} » : ${o.length ? `${o.length} diapositive${o.length > 1 ? "s" : ""}` : "aucun résultat sur cette période"}. <button class="b s" data-raz-q>Effacer</button></p>${o.length ? `<div style="max-height:300px;overflow:auto"><ul class="l rres">${o.slice(0, 100).map(x => `<li><button data-rr="${x.r.type}|${x.r.date}|${x.i}"><b>${jd(x.r.date)} · ${esc(nomType(x.r.type))}</b>, ${esc(court(x.ti || "diapositive " + (x.i + 1), 50))}</button><br><span class="mu pt-s">${surligne(court(x.l, 150))}</span></li>`).join("")}</ul></div>` : ""}`;
}
/* ---------- export PDF (administrateur) : le navigateur imprime le rapport affiché, en A4 paysage ---------- */
async function exporterPdf(bt){
  if (!Base.peutEcrire() || !RP.date) return;
  const n = chargeN, nom = `Rapport ${nomType(RP.type)} ${RP.date}`.replace(/[^\p{L}\p{N} _-]/gu, "").replace(/\s+/g, "_"), fini = () => $$("#rp .dia").length && !$$("#rp [data-img] img:not([src])").length;
  bt.disabled = true; msg("Préparation du PDF…", 60000);
  for (let k = 0; k < 300 && !fini() && n === chargeN && !$("#rp > .info"); k++) await new Promise(ok => setTimeout(ok, 100)); // images encore en cours de lecture
  if (n !== chargeN) return msg("Le rapport affiché a changé : recommencez l'export");
  if (!fini()) { bt.disabled = false; return msg($$("#rp .dia").length ? "Les images ne sont pas toutes chargées : réessayez dans un instant" : "Ce rapport n'a pas de contenu complet à exporter", 5000); }
  await Promise.all($$("#rp [data-img] img").map(i => i.decode().catch(() => {}))); if (document.fonts) await document.fonts.ready;
  if (n !== chargeN) return msg("Le rapport affiché a changé : recommencez l'export");
  const style = document.head.appendChild(Object.assign(document.createElement("style"), {textContent:"@page{size:A4 landscape;margin:10mm}"})), titre = document.title, det = [];
  document.body.classList.add("mesure"); dessiner(); // graphiques et tableaux ajustés à la largeur de la page
  $$("#rp details").forEach(d => { if (d.parentElement.classList.contains("dia") || (d.closest(".rgr") && d.closest(".rgr").querySelector("svg"))) { det.push([d, d.open]); d.open = true; d.classList.add("pdfv"); } });
  $$("#rp .tw").forEach(w => { const tb = w.querySelector("table"); if (!tb) return; tb.style.removeProperty("--z"); const l = tb.offsetWidth; if (l > w.clientWidth + 1) tb.style.setProperty("--z", Math.floor(w.clientWidth / l * 100) / 100); });
  $$("#rp .dia").forEach(s => { s.style.removeProperty("--d"); for (let z = 96; z >= 60 && s.getBoundingClientRect().height > 690; z -= 4) s.style.setProperty("--d", z / 100); }); // une diapositive par page si possible : un tableau coupé perdrait ses en-têtes
  document.body.classList.remove("mesure"); document.title = nom; $(".msg") && ($(".msg").hidden = true);
  const fin = () => { removeEventListener("afterprint", apres); removeEventListener("pointerdown", fin, true); style.remove(); document.title = titre; det.forEach(([d, o]) => { d.open = o; d.classList.remove("pdfv"); }); dessiner(); bt.disabled = false; };
  const apres = () => { if (matchMedia("(pointer:fine)").matches) fin(); }; // sur téléphone, l'aperçu peut s'ouvrir après cet événement : on attend le prochain appui
  addEventListener("afterprint", apres); bt.disabled = false; setTimeout(() => addEventListener("pointerdown", fin, true), 0);
  print();
}
async function clicRapports(t, q){
  let x;
  if ((x = q("#rp-pdf"))) { await exporterPdf(x); return true; }
  if ((x = q("[data-rp]"))) { const L = listeRapports(), i = L.findIndex(r => r.date === RP.date) + +x.dataset.rp; if (L[i]) { RP.date = L[i].date; rendre(); } return true; }
  if ((x = q("[data-dia]"))) { aller(x.dataset.dia); return true; }
  if ((x = q("[data-rr]"))) { const [ty, d, i] = x.dataset.rr.split("|"); RP.type = ty; RP.date = d; rendre(); const att = k => $("#dia" + i) ? aller(i) : k && setTimeout(() => att(k - 1), 100); att(30); return true; }
  if (q("[data-raz-q]")) { RP.q = ""; rendre(); return true; }
  if ((x = q("[data-complet]"))) { RP.type = x.dataset.complet; RP.date = x.dataset.d; location.hash = "rapports"; return true; }
  return false;
}
function aller(i){ const e = $("#dia" + i); if (e) scrollTo({top:e.getBoundingClientRect().top + scrollY - $(".top").offsetHeight - 10}); }
function changeRapports(t, v){
  if (t.id === "rp-type") { RP.type = v; rendre(); return true; } if (t.id === "rp-date") { RP.date = v; rendre(); return true; }
  if (t.id === "c-clin") { try { localStorage.setItem("riposte-clin", t.checked ? "1" : "0"); } catch {} msg(t.checked ? "Les fiches cliniques seront conservées dans les prochaines importations" : "Les fiches cliniques seront masquées dans les prochaines importations", 4500); return true; }
  return false;
}
function soumetRapports(e){ if (e.target.id !== "rp-f") return false; e.preventDefault(); RP.q = $("#rp-q").value.trim(); rendre(); return true; }
const btComplet = (t, d) => `<div><button class="b s" data-complet="${esc(t)}" data-d="${d}">Voir le rapport complet du ${jd(d)}</button></div>`;

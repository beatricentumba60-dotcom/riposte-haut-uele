/* Lecture des rapports quotidiens (.pptx) du Haut-Uélé : pilier Surveillance et pilier Prise en charge.
   Les tableaux sont reconnus par leurs en-têtes, pas par leur numéro de diapositive. */
const ZONES = ["ABA","BOMA MANGBETU","DORUMA","DUNGU","FARADJE","GOMBARI","ISIRO","MAKORO","NIANGARA","PAWA","RUNGU","WAMBA","WATSA"];
const CTES = ["ISIRO","PAWA","BOMA MANGBETU","WAMBA","BOLEBOLE","RUNGU","GOMBARI","DUNGU","WATSA","WATSA COMM"];
const CTE_ZS = {BOLEBOLE:"WAMBA", "WATSA COMM":"WATSA"};
const Lecture = (() => {
  const up = s => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/['’]/g, " ").toUpperCase().replace(/[^A-Z0-9<≥:/%().,-]+/g, " ").trim();
  const zoneOf = s => { const u = up(s).replace(/[^A-Z]/g, ""); return ZONES.find(z => u === z.replace(" ", "")) || (/^BOMAM/.test(u) ? "BOMA MANGBETU" : null); };
  const num = s => {
    let t = String(s ?? "").replace(/[\s\u00a0\u202f%]/g, "").replace(",", ".");
    if (/^o+$/i.test(t)) t = "0";
    return /^-?\d+(\.\d+)?$/.test(t) ? +t : null;
  };
  const isoDate = (d, m, y) => { d = +d; m = +m; y = +y; if (y < 100) y += 2000; const x = new Date(Date.UTC(y, m - 1, d)); return x.getUTCDate() === d && x.getUTCMonth() === m - 1 ? x.toISOString().slice(0, 10) : null; };
  const serial = n => new Date(Math.round((+n - 25569) * 864e5)).toISOString().slice(0, 10);
  const MOIS = {JAN:1, FEV:2, MAR:3, AVR:4, MAI:5, JUIN:6, JUI:7, JUL:7, AOU:8, SEP:9, OCT:10, NOV:11, DEC:12};
  function dateOf(s){
    let m = String(s).match(/(\d{1,2})\s*[/.\-_]\s*(\d{1,2})\s*[/.\-_]\s*(\d{4}|\d{2})(?!\d)/); if (m) return isoDate(m[1], m[2], m[3]);
    m = up(s).match(/(\d{1,2})[ .-]+(JAN|FEV|MAR|AVR|MAI|JUIN|JUI|JUL|AOU|SEP|OCT|NOV|DEC)[A-Z]*[ .-]+(\d{4}|\d{2})(?!\d)/); return m ? isoDate(m[1], MOIS[m[2]], m[3]) : null;
  }
  // ----- ouverture du fichier
  const xml = u8 => new DOMParser().parseFromString(fflate.strFromU8(u8), "application/xml");
  const els = (n, tag) => [...n.getElementsByTagName(tag)].filter(e => !e.closest("Fallback"));
  const paras = n => els(n, "a:p").map(p => [...p.getElementsByTagName("*")].map(e => e.tagName === "a:t" ? e.textContent : e.tagName === "a:br" ? "\n" : "").join("")).join("\n");
  const rels = (files, path) => { const f = files[path]; const o = {}; if (f) els(xml(f), "Relationship").forEach(r => o[r.getAttribute("Id")] = r.getAttribute("Target")); return o; };
  function slides(u8){
    const files = fflate.unzipSync(u8, {filter: f => /^ppt\/(presentation\.xml|_rels\/presentation\.xml\.rels|slides\/(_rels\/)?slide\d+\.xml(\.rels)?|slideLayouts\/(_rels\/)?slideLayout\d+\.xml(\.rels)?|slideMasters\/slideMaster\d+\.xml|notesSlides\/notesSlide\d+\.xml|charts\/chart\w*\.xml|diagrams\/data\d+\.xml|media\/[^/]+)$/.test(f.name)});
    if (!files["ppt/presentation.xml"]) throw new Error("Ce fichier n'est pas une présentation PowerPoint (.pptx).");
    const pr = rels(files, "ppt/_rels/presentation.xml.rels");
    const pres = xml(files["ppt/presentation.xml"]), sz = els(pres, "p:sldSz")[0], T = {w:+sz.getAttribute("cx"), h:+sz.getAttribute("cy")}, dispo = {};
    return els(pres, "p:sldId").map(s => {
      const path = "ppt/" + pr[s.getAttribute("r:id")].replace(/^\/?ppt\//, ""), doc = xml(files[path]), r = rels(files, path.replace("slides/", "slides/_rels/") + ".rels");
      const texts = els(doc, "p:sp").map(sp => {
        const body = els(sp, "p:txBody")[0], ph = els(sp, "p:ph")[0], off = els(sp, "a:off")[0], type = ph ? ph.getAttribute("type") : "";
        return {t: body ? paras(body).trim() : "", title: /title/i.test(type || "") || /^(title|titre)\b/i.test((els(sp, "p:cNvPr")[0] || {getAttribute: () => ""}).getAttribute("name")), skip: /dt|sldNum|ftr/.test(type || ""), x: off ? +off.getAttribute("x") : null};
      }).filter(t => t.t && !t.skip);
      const tables = els(doc, "a:tbl").map(t => { const lig = [...t.children].filter(e => e.tagName === "a:tr").map(tr => [...tr.children].filter(e => e.tagName === "a:tc")), o = lig.map(r => r.map(c => paras(c).trim())); o.fus = lig.map(r => r.map(c => c.getAttribute("hMerge") ? "h" : c.getAttribute("vMerge") ? "v" : "")); return o; });
      const charts = els(doc, "c:chart").map(c => { const f = files["ppt/" + String(r[c.getAttribute("r:id")] || "").replace(/^\.\.\/|^\/?ppt\//, "")]; return f ? chart(xml(f)) : null; }).filter(Boolean);
      const page = (vis = true) => pageComplete(doc, r, files, T, dispo);
      return {page, texts, tables, charts, titre: texts.filter(t => t.title).map(t => t.t).join(" ").replace(/\s+/g, " ").replace(/^\d+[. )]*/, ""), title: up(texts.filter(t => t.title).map(t => t.t).join(" ")) };
    });
  }
  // ----- contenu intégral d'une diapositive, dans l'ordre de lecture
  const enfants = n => n ? [...n.children] : [], fils = (n, t) => enfants(n).find(e => e.tagName === t);
  const chemin = t => "ppt/" + String(t || "").replace(/^(\.\.\/)+|^\/?ppt\//, "");
  const empreinte = (u, sup) => { let a = 2166136261, b = 5381; for (let i = 0; i < u.length; i++) { a = Math.imul(a ^ u[i], 16777619); b = (Math.imul(b, 33) + u[i]) | 0; } for (const c of sup) a = Math.imul(a ^ c.charCodeAt(0), 16777619); return (a >>> 0).toString(36) + (b >>> 0).toString(36) + u.length.toString(36); };
  function boite(x){ const o = x && fils(x, "a:off"), e = x && fils(x, "a:ext"); return o && e ? {x:+o.getAttribute("x"), y:+o.getAttribute("y"), w:+e.getAttribute("cx"), h:+e.getAttribute("cy")} : null; }
  // Position héritée du modèle de diapositive
  function posModele(ph, r, files, cache){
    const lay = Object.values(r).find(t => /slideLayouts\//.test(t)); if (!lay) return null; const k = chemin(lay);
    if (!cache[k]) { const rl = rels(files, k.replace("slideLayouts/", "slideLayouts/_rels/") + ".rels"), mas = Object.values(rl).find(t => /slideMasters\//.test(t)); cache[k] = [k, mas && chemin(mas)].filter(x => x && files[x]).map(x => els(xml(files[x]), "p:sp").map(sp => { const p = els(sp, "p:ph")[0]; return p ? {type:p.getAttribute("type") || "body", idx:p.getAttribute("idx"), b:boite(els(sp, "a:xfrm")[0])} : null; }).filter(x => x && x.b)); }
    const type = (ph.getAttribute("type") || "body").replace("ctrTitle", "title"), idx = ph.getAttribute("idx");
    for (const l of cache[k]) { const f = (idx && l.find(x => x.idx === idx)) || l.find(x => x.type.replace("ctrTitle", "title") === type); if (f) return f.b; } return null;
  }
  const alinea = p => ({s:[...p.getElementsByTagName("*")].map(e => e.tagName === "a:t" || e.tagName === "m:t" ? e.textContent : e.tagName === "a:br" ? "\n" : "").join(""), n:+((fils(p, "a:pPr") || {getAttribute:() => 0}).getAttribute("lvl") || 0), g:els(p, "a:rPr").length && els(p, "a:rPr").every(x => x.getAttribute("b") === "1") ? 1 : 0});
  const alineas = body => els(body, "a:p").map(alinea).filter(p => p.s.trim());
  function graphique(doc){
    const cellules = n => { const o = []; if (n) els(n, "c:pt").forEach(p => o[+p.getAttribute("idx")] = (p.getElementsByTagName("c:v")[0] || {}).textContent); return Array.from(o, x => x ?? ""); }, un = (n, t) => n.getElementsByTagName(t)[0];
    const ti = un(doc, "c:title"), titre = ti && ti.closest("ser") ? "" : ti ? els(ti, "a:t").map(e => e.textContent).join("") : "";
    const series = els(doc, "c:ser").map(s => { const cat = un(s, "c:cat") || un(s, "c:xVal"), f = cat && un(cat, "c:formatCode"), dates = f && /[dmyj]/i.test(f.textContent) && !/general/i.test(f.textContent); return {nom:cellules(un(s, "c:tx"))[0] || "", x:cellules(cat).map(v => dates && /^\d{5}(\.\d+)?$/.test(v) ? serial(v) : v), v:cellules(un(s, "c:val") || un(s, "c:yVal")).map(num), type:s.parentNode.tagName.replace("c:", "")}; });
    return {titre, series};
  }
  function pageComplete(doc, r, files, T, cache){
    const B = [];
    const image = (blip, bf, b, nom) => { const id = blip && (blip.getAttribute("r:embed") || blip.getAttribute("r:link")), p = chemin(r[id]), u8 = files[p]; if (!u8) return; const c = bf && els(bf, "a:srcRect")[0], cr = c ? ["l", "t", "r", "b"].map(k => Math.max(0, +(c.getAttribute(k) || 0) / 1e5)) : [0, 0, 0, 0], ext = p.split(".").pop().toLowerCase(); B.push({t:"img", emp:empreinte(u8, cr.join()), ext, cr, u8, nom:nom || "", ...b}); };
    const ID = b => b, lieuDans = (g, M) => { const x = els(g, "a:xfrm")[0], o = boite(x), co = x && fils(x, "a:chOff"), ce = x && fils(x, "a:chExt"); if (!o || !co || !ce) return M; const cx = +co.getAttribute("x"), cy = +co.getAttribute("y"), sx = o.w / (+ce.getAttribute("cx") || o.w || 1), sy = o.h / (+ce.getAttribute("cy") || o.h || 1); return b => M({x:o.x + (b.x - cx) * sx, y:o.y + (b.y - cy) * sy, w:b.w * sx, h:b.h * sy}); };
    const voir = (n, M) => enfants(n).forEach(e => {
      const mis = b => b && M(b);
      const nv = (els(e, "p:cNvPr")[0] || {getAttribute:() => ""}), nom = nv.getAttribute("descr") || nv.getAttribute("title") || "";
      if (e.tagName === "mc:AlternateContent") { const av = B.length, ch = fils(e, "mc:Choice"), fb = fils(e, "mc:Fallback"); if (ch) voir(ch, M); if (B.length === av && fb) voir(fb, M); return; }
      if (e.tagName === "p:grpSp") { voir(e, lieuDans(e, M)); return; }
      if (e.tagName === "p:sp" || e.tagName === "p:cxnSp") {
        const ph = els(e, "p:ph")[0], type = ph ? ph.getAttribute("type") || "body" : "", pr = fils(e, "p:spPr"), b = mis(boite(pr && fils(pr, "a:xfrm"))) || (ph && posModele(ph, r, files, cache)) || {x:0, y:/title/i.test(type) ? 0 : T.h * .2, w:T.w, h:T.h * .2};
        if (type === "sldNum") return; const bf = pr && fils(pr, "a:blipFill"); if (bf) image(els(bf, "a:blip")[0], bf, b, nom);
        const body = fils(e, "p:txBody"), l = body ? alineas(body) : []; if (l.length) B.push({t:"txt", ps:l, ti:/title/i.test(type) || /^(title|titre)\b/i.test(nv.getAttribute("name") || "") ? 1 : 0, ...b}); return;
      }
      if (e.tagName === "p:pic") { const bf = fils(e, "p:blipFill"), pr = fils(e, "p:spPr"), ph = els(e, "p:ph")[0]; image(bf && els(bf, "a:blip")[0], bf, mis(boite(pr && fils(pr, "a:xfrm"))) || (ph && posModele(ph, r, files, cache)) || {x:0, y:0, w:T.w, h:T.h}, nom); return; }
      if (e.tagName === "p:graphicFrame") {
        const b = mis(boite(fils(e, "p:xfrm"))) || {x:0, y:0, w:T.w, h:T.h}, tb = els(e, "a:tbl")[0], ch = els(e, "c:chart")[0], dg = els(e, "dgm:relIds")[0], pic = els(e, "p:pic")[0];
        if (tb) B.push({t:"tab", l:enfants(tb).filter(x => x.tagName === "a:tr").map(tr => enfants(tr).filter(x => x.tagName === "a:tc").map(c => { if (c.getAttribute("hMerge") === "1" || c.getAttribute("vMerge") === "1") return 0; const o = {s:els(c, "a:p").map(p => alinea(p).s).join("\n").trim()}, pr = fils(c, "a:tcPr"), f = pr && fils(pr, "a:solidFill"), k = f && fils(f, "a:srgbClr"), cs = +c.getAttribute("gridSpan") || 1, rs = +c.getAttribute("rowSpan") || 1; if (k) o.f = k.getAttribute("val"); if (cs > 1) o.c = cs; if (rs > 1) o.r = rs; return o; })), ...b});
        else if (ch) { const f = files[chemin(r[ch.getAttribute("r:id")])]; if (f) B.push({t:"gr", ...graphique(xml(f)), ...b}); }
        else if (dg) { const f = files[chemin(r[dg.getAttribute("r:dm")])]; if (f) B.push({t:"txt", ps:els(xml(f), "dgm:pt").flatMap(p => els(p, "a:p").map(alinea)).filter(p => p.s.trim()), ...b}); }
        else if (pic) image(els(pic, "a:blip")[0], fils(pic, "p:blipFill"), b, nom);
        else B.push({t:"txt", ps:[{s:"[Objet incorporé non lisible dans l'application]", n:0, g:0}], ...b});
      }
    });
    voir(els(doc, "p:spTree")[0], ID);
    // Texte entièrement recouvert par une image, un tableau ou un graphique placé devant lui : invisible dans la présentation
    B.forEach((b, i) => { if (b.t === "txt" && !b.ti && b.w && B.slice(i + 1).some(o => o.t !== "txt" && o.x <= b.x + b.w * .05 && o.y <= b.y + b.h * .05 && o.x + o.w >= b.x + b.w * .95 && o.y + o.h >= b.y + b.h * .95)) b.cache = 1; });
    const notes = Object.values(r).filter(t => /notesSlides\//.test(t)).flatMap(t => { const f = files[chemin(t)]; return f ? els(xml(f), "p:sp").filter(sp => { const p = els(sp, "p:ph")[0]; return p && p.getAttribute("type") === "body"; }).flatMap(sp => { const x = fils(sp, "p:txBody"); return x ? alineas(x) : []; }) : []; }).map(p => p.s);
    return {blocs:B, notes, masquee:doc.documentElement.getAttribute("show") === "0", T};
  }
  // Disposition : on découpe la page en colonnes et en lignes, comme sur la diapositive
  function disposer(B, T){
    const lire = l => [...l].sort((a, b) => Math.round(a.y / (T.h * .05)) - Math.round(b.y / (T.h * .05)) || a.x - b.x);
    const couper = (l, p, t) => { const s = [...l].sort((a, b) => a[p] - b[p]), g = []; let fin = -1e12; s.forEach(b => { const m = b[t] * .06; if (b[p] + m >= fin) g.push([]); g[g.length - 1].push(b); fin = Math.max(fin, b[p] + b[t] - m); }); return g; };
    const rec = (l, n) => { if (l.length < 2 || n > 8) return l.length === 1 ? l[0] : {d:"l", k:lire(l)}; const c = couper(l, "x", "w"); if (c.length > 1) return {d:"c", k:c.map(g => ({...en(rec(g, n + 1)), p:Math.max(...g.map(b => b.x + b.w)) - Math.min(...g.map(b => b.x))}))}; const r = couper(l, "y", "h"); if (r.length > 1) return {d:"l", k:r.map(g => rec(g, n + 1))}; return {d:"l", k:lire(l)}; };
    const en = x => x.d ? x : {d:"l", k:[x]}; return B.length ? en(rec(B, 0)) : {d:"l", k:[]};
  }
  // Toutes les diapositives ; clin = conserver aussi les fiches cliniques individuelles
  function pagesDe(sl, clin){
    const images = {}; let ecartes = 0;
    const lues = sl.map(s => s.page()), vues = {}; lues.forEach(p => new Set(p.blocs.map(b => b.emp).filter(Boolean)).forEach(e => vues[e] = (vues[e] || 0) + 1)); // image présente sur 3 diapositives ou plus : logo
    const pages = sl.map((s, i) => {
      const p = lues[i]; let B = p.blocs, prive = 0;
      if (!clin) { if (/ETAT CRITIQUE/.test(s.title)) { prive = B.filter(b => !b.ti).length; B = B.filter(b => b.ti); } else { B = B.map(b => { if (b.t === "txt") { const l = b.ps.filter(x => !clinique(x.s)); prive += b.ps.length - l.length; return {...b, ps:l}; } if (b.t === "tab") return {...b, l:b.l.map(r => r.map(c => c && clinique(c.s) ? (prive++, {...c, s:"[masqué]"}) : c))}; return b; }).filter(b => b.t !== "txt" || b.ps.length); } const n = p.notes.filter(x => !clinique(x)); prive += p.notes.length - n.length; p.notes = n; }
      ecartes += prive;
      const ti = B.filter(b => b.ti), logo = b => b.t === "img" && vues[b.emp] >= 3, logos = B.filter(logo), corps = B.filter(b => !b.ti && !b.cache && !logo(b)), cache = B.filter(b => b.cache);
      const net1 = b => { const {x, y, w, h: _h, u8, cr, ti:_t, cache:_c, ...o} = b; if (b.t === "img") { const im = images[b.emp] = images[b.emp] || {h:b.emp, ext:b.ext, cr:b.cr, u8:b.u8, sl:[]}; im.sl.push(i); return {t:"img", h:b.emp, ext:b.ext, nom:b.nom, l:Math.min(100, Math.round(b.w / p.T.w * 100))}; } return o; };
      const net2 = n => n.d ? {...n, k:n.k.map(net2)} : net1(n);
      return {ti:ti.map(b => b.ps.map(x => x.s).join(" ")).join(" "), a:net2(disposer(corps, p.T)), ...(logos.length ? {logos:logos.map(net1)} : {}), cache:cache.flatMap(b => b.ps.map(x => x.s)), notes:p.notes, ...(p.masquee ? {masquee:1} : {}), ...(prive ? {prive} : {})};
    });
    return {pages, images:Object.values(images), ecartes};
  }
  function chart(doc){
    const pts = n => { const o = []; if (n) els(n, "c:pt").forEach(p => o[+p.getAttribute("idx")] = p.getElementsByTagName("c:v")[0].textContent); return o; };
    return els(doc, "c:ser").map(s => { const g = t => els(s, t)[0]; return {name: up(pts(g("c:tx"))[0] || (g("c:tx") || {}).textContent), cats: pts(g("c:cat")), vals: pts(g("c:val")).map(num)}; });
  }
  // ----- outils de tableau
  const AL = ["repV","repD","newV","newD","total","verV","verD","ver","valV","valD","val","invV","invD","inv","iqV","iqD","iq","transf","prop","nonInv"];
  const CO = ["report","nouveaux","suivre","vus","sorties","suspects","taux","nonVus","absence","perdus","jamais","refus","deplaces","confirmes","reste"];
  function zoneTable(t, keys, warn, what, probe){
    if (t[0].length !== keys.length + 1) { warn.push(`Le tableau « ${what} » a ${t[0].length} colonnes au lieu de ${keys.length + 1} : il n'a pas été importé.`); return null; }
    const zs = {}; let tot = null;
    t.forEach(r => {
      const z = zoneOf(r[0]), o = Object.fromEntries(keys.map((k, i) => [k, num(r[i + 1])]));
      if (z) zs[z] = probe.some(k => o[k] !== null) ? o : null; else if (/^TOTAL/.test(up(r[0]))) tot = o;
    });
    return {zs, tot};
  }
  const lines = s => s.split("\n").map(x => x.replace(/^[\s❑•\-–]+/, "").replace(/\s+/g, " ").trim()).filter(Boolean);
  // Descriptions cliniques d'un malade précis : jamais importées
  const clinique = s => /\bsujet de \d+|\b\d+ ans\s*\(\s*[FMH]\s*\)|\bSPO2\b|\bglasgow\b|mmhg|\bATCD\b|d[’']hosp/i.test(s);

  function surveillance(sl, warn){
    const d = {points:[], activites:[], defis:[], solutions:[]};
    sl.forEach((s, i) => {
      s.tables.forEach(t => {
        const all = up(t.slice(0, 2).flat().join(" ")), first = up(t.map(r => r[0]).join(" "));
        if (/CUMUL DES CONFIRMES/.test(all)){
          const a = up(t.flat().join(" | ").replace(/\n/g, " ")), n = (re, k = 0) => { const m = [...a.matchAll(re)][k]; return m ? +m[1] : null; };
          d.apercu = {...d.apercu, nouveaux:n(/(?:^| )CAS CONFIRMES ?: ?(\d+)/g), cumul:n(/CUMUL DES CONFIRMES ?: ?(\d+)/g), vivJ:n(/VIVANTS ?: ?(\d+)/g), decJ:n(/DECES ?: ?(\d+)/g), vivants:n(/VIVANTS ?: ?(\d+)/g, 1), deces:n(/DECES ?: ?(\d+)/g, 1), probables:n(/(\d+) PROBABLE/g)};
        } else if (/CUMUL DES ZS AFFECTEES/.test(first)){
          const g = re => { const r = t.find(x => re.test(up(x[0]))); return r ? r[1] : ""; }, f = s => { const m = s.match(/(\d+)\s*\/\s*(\d+)/); return m ? [+m[1], +m[2]] : null; };
          const ag = {}; g(/AGENT/).split("\n").forEach(l => { const m = l.match(/^\s*(?:ZS\s+)?([A-Za-zÀ-ÿ -]+?)\s*:\s*(\d+)(?:\s*\((\d+)\s*DC\))?/i), z = m && zoneOf(m[1]); if (z) ag[z] = {cas:+m[2], deces:+(m[3] || 0)}; });
          d.apercu = {...d.apercu, zsAff:f(g(/ZS AFFECTEES/)), asAff:f(g(/AS AFFECTEES/)), u5:num(g(/5 ANS/)), agentsTotal:num((g(/AGENT/).match(/^\s*(\d+)/) || [])[1]), agents:ag};
        } else if (/LETALITE/.test(all) && /GUERIS/.test(all)){
          d.cas = {}; t.forEach(r => { const z = zoneOf(r[0]), o = {cas:num(r[1]), gueris:num(r[2]), deces:num(r[4])}; if (z) d.cas[z] = o; else if (/^TOTAL/.test(up(r[0]))) d.casTot = o; });
        } else if (/TOTAL ALERTES/.test(all) && /INVALIDEES/.test(all)){
          const r = zoneTable(t, AL, warn, "Situation des alertes", ["repV","repD","newV","newD"]); if (r) { d.alertes = r.zs; d.alertesTot = r.tot; }
        } else if (/SUIVI JOURNALIER DES CONTACTS/.test(all)){
          const r = zoneTable(t, CO, warn, "Gestion des contacts", ["report","nouveaux"]); if (r) { d.contacts = r.zs; d.contactsTot = r.tot; }
        } else if (/STRUCTURES SANITAIRES VISITEES/.test(first)){
          const o = {}; let com = false;
          t.forEach(r => { const l = up(r[0]), v = num(r[1]); if (/^DANS LA COMMUNAUTE/.test(l)) com = true;
            const k = /STRUCTURES SANITAIRES/.test(l) ? "visitees" : /PATIENTS/.test(l) ? "dossiers" : /RECHERCHE ACTIVE/.test(l) ? "detectees" : /EN COURS/.test(l) ? "enCours" : /ALERTES VALIDEES/.test(l) ? (com ? "comValidees" : "validees") : /COMMUNAUTAIRES DETECTEES/.test(l) ? "comDetectees" : /COMMUNAUTAIRES VERIF/.test(l) ? "comVerifiees" : /DECES COMMUNAUTAIRES/.test(l) ? "comDeces" : null; if (k) o[k] = v; });
          d.recherche = o;
        } else if (/TYPE DE SITE/.test(all)){
          d.sites = t.map(r => ({type:r[0].replace(/\s+/g, " "), plan:num(r[1]), vis:num(r[2])})).filter(r => r.type && r.plan !== null);
          d.sitesTot = d.sites.find(r => /^TOTAL/i.test(r.type)); d.sites = d.sites.filter(r => !/^TOTAL/i.test(r.type));
        } else if (/^SOURCES/.test(all)){
          d.sources = {}; t.forEach(r => { const l = up(r[0]), k = /^ESS/.test(l) ? "ESS / recherche passive" : /^RECHERCHE/.test(l) ? "Recherche active" : /^COMMUN/.test(l) ? "Communauté" : /^POE|^POC/.test(l) ? "PoE / PoC" : /^TOTAL/.test(l) ? "total" : null; if (k) d.sources[k] = {viv:num(r[1]), dec:num(r[2]), total:num(r[3])}; });
        } else if (/NARRATIFS ATTENDUS/.test(all)){
          d.narratifs = {}; t.forEach(r => { const z = zoneOf(r[0]); if (z) d.narratifs[z] = {cas:num(r[1]), attendus:num(r[2]), elabores:num(r[3])}; });
        } else if (/RECOMMANDATION|RECOMMENDATION/.test(s.title) && t.length > 1) d.recos = t.map(r => r.map(c => c.replace(/\s+/g, " ")));
      });
      s.charts.flat().forEach(c => {
        if (/JOUR SANS/.test(c.name)) { d.joursSans = {}; c.cats.forEach((k, j) => { const z = zoneOf(k); if (z) d.joursSans[z] = c.vals[j]; }); }
        else if (/ALERTES DU JOUR|CAS CONFIRMES DU JOUR/.test(c.name)) { d.serie = d.serie || {}; const k = /ALERTES/.test(c.name) ? "alertes" : "cas"; c.cats.forEach((x, j) => { const dt = /^\d{5}(\.0+)?$/.test(x) ? serial(x) : dateOf(x); if (dt && c.vals[j] != null) (d.serie[dt] = d.serie[dt] || {})[k] = c.vals[j]; }); }
        else if (c.cats.length && c.cats.every(x => /semaine|^S\s*\d/i.test(x || ""))) { d.semaines = {}; c.cats.forEach((x, j) => d.semaines[+x.replace(/\D/g, "")] = c.vals[j]); }
      });
      const txt = s.texts.filter(t => !t.title && !/^\d{1,2}([/.]\d{1,2}[/.]\d{4})?$/.test(t.t) && !/^(d[ée]fis|pistes de solution)$/i.test(t.t));
      if (/POINTS? SAILLANT/.test(s.title)) d.points = txt.flatMap(t => lines(t.t));
      else if (/ACTIVITES REALISEES/.test(s.title)) d.activites = txt.flatMap(t => lines(t.t));
      else if (/DEFIS/.test(s.title)) { const known = txt.every(t => t.x !== null), mid = known ? (Math.min(...txt.map(t => t.x)) + Math.max(...txt.map(t => t.x))) / 2 : 0; txt.forEach((t, j) => (known && txt.length > 1 ? t.x < mid : j % 2 === 0) ? d.defis.push(...lines(t.t)) : d.solutions.push(...lines(t.t))); }
    });
    [["alertes", "Situation des alertes"], ["contacts", "Gestion des contacts"], ["cas", "Cas par zone de santé"], ["apercu", "Aperçu général"], ["serie", "Évolution des alertes"], ["semaines", "Courbe épidémique"]].forEach(([k, l]) => { if (!d[k]) warn.push(`Élément introuvable dans ce rapport : « ${l} ».`); });
    return d;
  }

  const cteOf = s => { const u = up(s); return /BOLE/.test(u) ? "BOLEBOLE" : /WATSA/.test(u) && /COMM/.test(u) ? "WATSA COMM" : /BOMA/.test(u) ? "BOMA MANGBETU" : CTES.find(c => new RegExp("\\b" + c + "\\b").test(u)) || (/^TOT/.test(u) ? "TOT" : null); };
  function pechKey(p){
    const C = /CONFIRME/.test(p.split("|").pop()) || (/CONFIRME/.test(p) && !/SUSPECT/.test(p)), cs = b => b + (C ? "C" : "S");
    if (/LITS MONTES/.test(p)) return cs("lits");
    if (/^REPORTS/.test(p)) return /PPL|AUTRES/.test(p) ? null : cs("rep");
    if (/^NOUVELLES/.test(p)) return /PRELEV/.test(p) ? "prel" : /PPL|AUTRES/.test(p) ? null : cs("adm");
    if (/^SORTIES/.test(p)) return /GUERI/.test(p) ? "gueris" : /NON CAS/.test(p) ? "nonCas" : /DECEDEE/.test(p) ? cs("dec") + (/24/.test(p) ? "24" : "") : /EVADEE/.test(p) ? cs("ev") : /TRANSFERE/.test(p) ? "transf" : null;
    if (/^MALADES HOSPITALISES/.test(p)) return /FEMMES ENCEINTES/.test(p) ? cs("fe") : /ALLAITANTES/.test(p) ? cs("fa") : /5 ANS/.test(p) ? cs("u5") : cs("hosp");
    if (/^CATEGORISATION/.test(p)) { const x = /\(CONFIRMES\)/.test(p) ? "C" : "S"; return (/LEGER/.test(p) ? "leger" : /MODERE/.test(p) ? "modere" : "severe") + x; }
    if (/^CUMULS/.test(p)) return /CONFIRMES/.test(p) ? "cumC" : /SUSPECTS/.test(p) ? "cumS" : /GUERIS/.test(p) ? "cumG" : /DECES/.test(p) ? "cumD" : null;
    return null;
  }
  function priseEnCharge(sl, warn){
    const d = {points:[], activites:[], defis:[], solutions:[], cte:Object.fromEntries(CTES.map(c => [c, {}])), tot:{}};
    let clin = 0;
    sl.forEach(s => {
      if (/ETAT CRITIQUE/.test(s.title)) { if (s.texts.some(t => !t.title)) clin++; return; } // fiche individuelle de malade : ignorée
      s.tables.forEach(t => {
        const w = t[0].length, head = t[0].map((_, j) => t[0][j] + " " + ((t[1] || [])[j] && num(t[1][j]) === null ? t[1][j] : ""));
        const cols = head.map(cteOf), L = cols.indexOf("ISIRO");
        if (L >= 2 && cols.includes("PAWA")){
          CTES.concat("TOT").forEach(c => { if (!cols.includes(c)) warn.push(`Colonne « ${c} » introuvable dans un tableau des CTE.`); });
          let path = [];
          t.slice(1).forEach(r => {
            if (r.slice(L).every(x => num(x) === null)) return;
            const own = r.slice(0, L).map(x => up(x)); let hit = own.findIndex(Boolean); if (hit < 0) return;
            path = own.map((x, j) => j < hit ? path[j] || "" : x);
            const k = pechKey(path.filter(Boolean).join("|")); if (!k) return;
            cols.forEach((c, j) => { if (!c || j < L) return; const v = num(r[j]); if (c === "TOT") d.tot[k] = v; else d.cte[c][k] = v; });
          });
        } else if (/REPASCHAUD/.test(up(t.slice(0, 3).flat().join(" ")).replace(/ /g, ""))){
          d.repas = {}; t.slice(2).forEach(r => { const c = cteOf(r[0]); if (c && c !== "TOT") d.repas[c] = {patients:(num(r[1]) || 0) + (num(r[2]) || 0), accomp:num(r[4]) || 0, ppl:num(r[5]) || 0}; });
        } else if (/NOMBRE DES COURSES/.test(up(t[0].join(" ")))){
          d.ambulance = {}; t.slice(1).forEach(r => { const z = zoneOf(r[0].replace(/^\s*ZS\s*/i, "")); if (z) d.ambulance[z] = {courses:num(r[1]), patients:num(r[2])}; });
        } else if (/DEFIS/.test(up(t[0].join(" ")))) t.slice(1).forEach(r => { if (r[0]) d.defis.push(r[0].replace(/\s+/g, " ")); if (r[1]) d.solutions.push(r[1].replace(/\s+/g, " ")); });
      });
      const txt = s.texts.filter(t => !t.title).flatMap(t => lines(t.t)).filter(l => { if (clinique(l)) { clin++; return false; } return true; });
      if (/POINT SAILLANT/.test(s.title)) d.points = txt; else if (/ACTIVITES REALISEES/.test(s.title)) d.activites = txt;
    });
    if (clin) d.cliniqueIgnoree = true;
    if (d.cte.ISIRO.hospC === undefined) warn.push("Tableau « Malades hospitalisés » introuvable.");
    if (d.cte.ISIRO.litsC === undefined) warn.push("Tableau « Lits montés » introuvable.");
    if (d.cte.ISIRO.cumC === undefined) warn.push("Tableau « Cumuls » introuvable.");
    return d;
  }

  // ----- lecture générale, pour tout pilier ajouté par l'utilisateur
  const zoneCell = s => zoneOf(String(s || "").replace(/^\s*(ZS|CTE|CT|ZONE)\s+(DE\s+)?/i, ""));
  const net = s => String(s || "").replace(/\s+/g, " ").trim();
  function collecteur(){
    const d = {zones:{}, prov:{}, tot:{}, pct:[], aires:[], ordre:[]};
    return {d, poser(nom, vals, pc, titre){
      if (!Object.values(vals).some(v => v != null)) return null;
      let n = net(nom).slice(0, 90) || "Valeur", i = 2; if (d.ordre.includes(n)) n = `${n} (${titre || "autre tableau"})`; const b = n; while (d.ordre.includes(n)) n = `${b} ${i++}`;
      d.ordre.push(n); if (pc || /TAUX|%|PROPORTION/.test(up(n))) d.pct.push(n);
      Object.entries(vals).forEach(([z, v]) => { if (v == null) return; if (z === "_") d.prov[n] = v; else if (z === "T") d.tot[n] = v; else (d.zones[z] = d.zones[z] || {})[n] = v; }); return n;
    }};
  }
  function generique(sl, warn){
    const C = collecteur(), d = Object.assign(C.d, {points:[], activites:[], defis:[], solutions:[]});
    sl.forEach((s, i) => {
      if (/ETAT CRITIQUE/.test(s.title)) return;
      s.tables.forEach(t => {
        const nc = Math.max(...t.map(r => r.length)), plein = (r, c) => { while (c > 0 && t.fus[r][c] === "h") c--; while (r > 0 && t.fus[r][c] === "v") r--; return net(t[r][c]); };
        const parCol = Array.from({length:nc}, (_, c) => t.filter(r => zoneCell(r[c])).length), cz = parCol.indexOf(Math.max(...parCol)), parLig = t.map(r => r.filter(zoneCell).length), lz = parLig.indexOf(Math.max(...parLig));
        const pc = l => l.some(x => /%/.test(x || ""));
        if (parCol[cz] >= 2 && parCol[cz] >= parLig[lz]){
          const deb = t.findIndex(r => zoneCell(r[cz])), noms = Array.from({length:nc}, (_, c) => { const o = []; for (let r = 0; r < deb; r++) { const v = plein(r, c); if (v && !(nc > 2 && Array.from({length:nc}, (_, k) => plein(r, k)).every(x => x === v)) && !o.includes(v)) o.push(v); } return o.join(" · "); });
          const ca = noms.findIndex(n => /^(AIRES?( DE SANTE)?|AS)$/.test(up(n))); let z0 = null;
          const lig = t.slice(deb).map((r, k) => { const z = zoneCell(r[cz]), tot = r.some(x => /^TOTAL/.test(up(x))); if (z) z0 = z; return {r, z: tot ? "T" : z || (ca >= 0 && net(r[ca]) ? z0 : null)}; }).filter(l => l.z), as = lig.filter(l => ca >= 0 && l.z !== "T" && net(l.r[ca])).map(l => ({zs:l.z, as:net(l.r[ca])}));
          for (let c = 0; c < nc; c++) { if (c === cz || c === ca || /^(N|NO|N°|#)$/.test(noms[c].toUpperCase())) continue; const v = {}; lig.forEach(l => { const x = num(l.r[c]); if (x != null) v[l.z] = l.z !== "T" && v[l.z] != null ? v[l.z] + x : x; }); const n = C.poser(noms[c] || `Colonne ${c + 1}`, v, pc(lig.map(l => l.r[c])), s.titre); if (n && as.length) lig.filter(l => l.z !== "T" && net(l.r[ca])).forEach((l, k) => { const x = num(l.r[c]); if (x != null) as[k][n] = x; }); }
          d.aires.push(...as.filter(a => Object.keys(a).length > 2));
        } else if (parLig[lz] >= 2){
          const c1 = t[lz].findIndex(zoneCell); t.forEach((r, k) => { if (k <= lz) return; const nom = [...new Set(Array.from({length:c1}, (_, c) => plein(k, c)).filter(Boolean))].join(" · "), v = {}; r.forEach((x, c) => { const z = zoneCell(t[lz][c]); if (z) { const y = num(x); if (y != null) v[z] = (v[z] || 0) + y; } else if (c > c1 && /^TOT/.test(up(t[lz][c]))) v.T = num(x); }); C.poser(nom, v, pc(r), s.titre); });
        } else {
          const h = t.length > 1 && t[0].slice(1).every(x => num(x) === null), cols = Array.from({length:nc}, (_, c) => c).slice(1).filter(c => t.some((r, k) => (!h || k) && num(r[c]) !== null));
          t.slice(h ? 1 : 0).forEach(r => { const l = net(r[0]); if (!l || num(l) !== null || d.ordre.length > 150) return; cols.forEach(c => C.poser(l + (cols.length > 1 ? " · " + (h && net(t[0][c]) || c) : ""), {_:num(r[c])}, /%/.test(r[c]), s.titre)); });
        }
      });
      s.charts.flat().forEach(c => { const v = {}; c.cats.forEach((k, j) => { const z = zoneCell(k); if (z) v[z] = c.vals[j]; }); if (Object.keys(v).length >= 2) C.poser(c.name || s.titre, v, false, s.titre); });
      if (!i) return;
      const txt = s.texts.filter(t => !t.title && !/^\d{1,2}([/.]\d{1,2}[/.]\d{4})?$/.test(t.t)).flatMap(t => lines(t.t)).filter(l => !clinique(l) && !/^(d[ée]fis|pistes? de solutions?)$/i.test(l));
      if (/SAILLANT|FAITS MARQUANTS/.test(s.title)) d.points.push(...txt); else if (/ACTIVITE/.test(s.title)) d.activites.push(...txt); else if (/SOLUTION|PERSPECTIVE|RECOMMANDATION/.test(s.title) && !/DEFI/.test(s.title)) d.solutions.push(...txt); else if (/DEFI|DIFFICULTE|PROBLEME/.test(s.title)) d.defis.push(...txt);
    });
    if (!d.ordre.length) warn.push("Aucun tableau chiffré reconnu : seuls les textes ont été importés.");
    return d;
  }
  // Fichier Excel ou CSV d'un pilier : date, zone de santé, aire (facultative), puis un indicateur par colonne
  function lireTableau(u8, nom){
    const t = feuille(u8, nom), brut = (t[0] || []).map(net), h = brut.map(up), ix = re => h.findIndex(x => re.test(x)), iD = ix(/^DATE/), iZ = ix(/^ZONE|^ZS/), iA = ix(/^AIRE|^AS$/), rejets = [], par = {};
    if (iD < 0 || iZ < 0) throw new Error("Colonnes « date » et « zone de santé » introuvables sur la première ligne.");
    const ind = brut.map((n, i) => [n, i]).filter(([n, i]) => n && ![iD, iZ, iA].includes(i));
    t.slice(1).forEach((r, k) => { const raw = r[iD] || "", date = /^\d{5}(\.\d+)?$/.test(raw) ? serial(Math.floor(+raw)) : /^\d{4}-\d{2}-\d{2}/.test(raw) ? raw.slice(0, 10) : dateOf(raw), prov = /^(PROVINCE|TOTAL)/.test(up(r[iZ])), z = zoneCell(r[iZ]);
      if (!date || (!z && !prov)) { rejets.push(k + 2); return; }
      const d = par[date] = par[date] || {zones:{}, prov:{}, tot:{}, pct:ind.filter(([n]) => /TAUX|%|PROPORTION/.test(up(n))).map(x => x[0]), aires:[], ordre:ind.map(x => x[0]), points:[], activites:[], defis:[], solutions:[]}, a = {zs:z, as:iA >= 0 ? net(r[iA]) : ""};
      ind.forEach(([n, i]) => { const v = num(r[i]); if (v == null) return; if (prov) { d.prov[n] = v; return; } const o = d.zones[z] = d.zones[z] || {}; if (d.pct.includes(n) && a.as) { a[n] = v; return; } o[n] = (o[n] || 0) + v; a[n] = v; }); if (z && a.as) d.aires.push(a); });
    return {jours:Object.entries(par).map(([date, data]) => ({date, data})), rejets};
  }
  function nomPilier(cover){
    const l = cover.split("\n").map(net).filter(x => x && !dateOf(x)), p = l.find(x => /PILIER/.test(up(x))); let n = p ? p.replace(/^.*pilier\s*:?\s*/i, "") : "";
    if (!n && p) n = l[l.indexOf(p) + 1] || ""; return n.replace(/\b(du|le|au)?\s*\d{1,2}\s*[/.-].*$/i, "").trim().slice(0, 50);
  }

  function lire(u8, nom, piliers = [], clin = false){
    const sl = slides(u8), warn = [], cover = sl[0].texts.map(t => t.t).join("\n"), u = up(cover);
    const plat = u.replace(/[^A-Z0-9]+/g, " "), perso = piliers.filter(p => plat.includes(up(p.mot).replace(/[^A-Z0-9]+/g, " ").trim())).sort((a, b) => b.mot.length - a.mot.length)[0];
    const type = perso ? perso.id : /SURVEILLANCE/.test(u) ? "surv" : /PRISE EN CHARGE/.test(u) ? "pech" : null;
    if (!type) { const e = new Error("Pilier inconnu. Créez-le ci-dessous : ce fichier sera ensuite importé automatiquement."); e.pilier = nomPilier(cover) || net(sl[0].titre) || " "; throw e; }
    const dc = dateOf(cover), df = dateOf(nom), date = dc || df;
    if (!date) throw new Error("Aucune date trouvée sur la première diapositive ni dans le nom du fichier.");
    if (dc && df && dc !== df) warn.push(`La date de la première diapositive (${dc.split("-").reverse().join("/")}) diffère de celle du nom de fichier (${df.split("-").reverse().join("/")}).`);
    const data = perso ? generique(sl, warn) : type === "surv" ? surveillance(sl, warn) : priseEnCharge(sl, warn);
    const complet = pagesDe(sl, clin), sujet = /REPARTITION|CARTE|PYRAMIDE|COURBE|EVOLUTION|SEXE|AGE/;
    data.images = complet.images.filter(im => im.sl.length === 1 && sujet.test(up(sl[im.sl[0]].title))).map(im => ({h:im.h, d:im.sl[0] + 1, ti:complet.pages[im.sl[0]].ti}));
    return {r:{id:`${type}|${date}`, type, date, fichier:nom, data, avis:warn}, complet};
  }

  // ----- données par aire de santé (.csv ou .xlsx)
  function feuille(u8, nom){
    if (/\.csv$|\.txt$/i.test(nom)) {
      let s = fflate.strFromU8(u8); if (s.includes("\ufffd")) s = new TextDecoder("windows-1252").decode(u8);
      s = s.replace(/^\ufeff/, ""); const sep = (s.split("\n")[0].match(/;/g) || []).length >= (s.split("\n")[0].match(/,/g) || []).length ? ";" : ",";
      return s.split(/\r?\n/).filter(l => l.trim()).map(l => l.split(sep).map(c => c.replace(/^"|"$/g, "").trim()));
    }
    const f = fflate.unzipSync(u8, {filter: x => /^xl\/(sharedStrings\.xml|worksheets\/sheet1\.xml)$/.test(x.name)});
    if (!f["xl/worksheets/sheet1.xml"]) throw new Error("Feuille de calcul illisible. Enregistrez-la en .xlsx ou en .csv.");
    const tx = n => [...n.getElementsByTagName("t")].map(e => e.textContent).join(""), ss = f["xl/sharedStrings.xml"] ? els(xml(f["xl/sharedStrings.xml"]), "si").map(tx) : [];
    return els(xml(f["xl/worksheets/sheet1.xml"]), "row").map(r => { const o = []; els(r, "c").forEach(c => { const col = c.getAttribute("r").replace(/\d/g, "").split("").reduce((a, x) => a * 26 + x.charCodeAt(0) - 64, 0) - 1, v = c.getElementsByTagName("v")[0]; o[col] = c.getAttribute("t") === "s" ? ss[+v.textContent] : c.getAttribute("t") === "inlineStr" ? tx(c) : v ? v.textContent : ""; }); return Array.from(o, x => (x || "").trim()); }).filter(r => r.some(Boolean));
  }
  const COLS_AS = {alertes:/^ALERTES?( RECUES)?$/, suspects:/SUSPECT/, confirmes:/CONFIRME/, deces:/DECES/, suivre:/CONTACTS? A SUIVRE/, vus:/CONTACTS? VUS/};
  function lireAires(u8, nom){
    const t = feuille(u8, nom), h = (t[0] || []).map(up), ix = re => h.findIndex(x => re.test(x)), iD = ix(/^DATE/), iZ = ix(/^ZONE|^ZS/), iA = ix(/^AIRE|^AS$/), k = Object.entries(COLS_AS).map(([n, re]) => [n, ix(re)]).filter(x => x[1] >= 0);
    if (iZ < 0 || iA < 0) throw new Error("Colonnes « zone de santé » et « aire de santé » introuvables. Utilisez le modèle fourni.");
    const lignes = [], rejets = [];
    t.slice(1).forEach((r, i) => { const zs = zoneOf(String(r[iZ] || "").replace(/^\s*ZS\s*/i, "")), as = (r[iA] || "").trim(), raw = iD >= 0 ? r[iD] || "" : "", date = /^\d{5}(\.\d+)?$/.test(raw) ? serial(Math.floor(+raw)) : /^\d{4}-\d{2}-\d{2}/.test(raw) ? raw.slice(0, 10) : dateOf(raw);
      const v = Object.fromEntries(k.map(([n, j]) => [n, num(r[j])])), chiffres = Object.values(v).some(x => x !== null);
      if (!zs || !as || (chiffres && !date)) rejets.push(i + 2); else lignes.push({zs, as, date, ...(chiffres ? v : {}), chiffres}); });
    return {lignes, rejets};
  }
  return {lire, lireAires, lireTableau, up, zoneOf};
})();

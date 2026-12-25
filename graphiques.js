/* Graphiques SVG/HTML sans dépendance. Chaque marque porte data-t (infobulle). */
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;"}[c]));
const nf = (v, d = 0) => v == null || isNaN(v) ? "ND" : v.toLocaleString("fr-FR", {minimumFractionDigits:0, maximumFractionDigits:d});
const pct = v => v == null || !isFinite(v) ? "ND" : nf(v, 1) + " %";
const jd = d => d ? d.slice(8) + "/" + d.slice(5, 7) : "";
const jl = d => new Date(d + "T12:00").toLocaleDateString("fr-FR", {day:"numeric", month:"long", year:"numeric"});
const G = (() => {
  const nice = m => { const q = m / 4; if (q <= 1) return 4; const p = 10 ** Math.floor(Math.log10(q)); return 4 * [1, 2, 3, 4, 5, 10].map(x => x * p).find(x => x >= q); };
  const cadre = (w, h, L, R, T, B, max, f) => [0, .25, .5, .75, 1].map(k => { const v = max * k; const y = T + (h - T - B) * (1 - k); return `<line x1="${L}" x2="${w - R}" y1="${y}" y2="${y}" class="gr"/><text x="${L - 6}" y="${y + 4}" text-anchor="end">${f(v)}</text>`; }).join("");
  function lignes(el, o){
    const w = el.clientWidth, h = o.h || 220, L = 40, R = 16, T = 14, B = 26, n = o.xs.length, f = o.f || nf;
    const max = o.max || nice(Math.max(1, ...o.series.flatMap(s => s.v.filter(x => x != null)))), X = i => n < 2 ? (L + w - R) / 2 : L + (w - L - R) * i / (n - 1), Y = v => T + (h - T - B) * (1 - v / max);
    const pas = Math.max(1, Math.ceil(n / Math.floor((w - L - R) / 46)));
    let s = cadre(w, h, L, R, T, B, max, f) + o.xs.map((x, i) => (n - 1 - i) % pas === 0 ? `<text x="${X(i)}" y="${h - 6}" text-anchor="middle">${jd(x)}</text>` : "").join("");
    if (o.ref) s += `<line x1="${L}" x2="${w - R}" y1="${Y(o.ref.v)}" y2="${Y(o.ref.v)}" class="ref"/><text x="${w - R}" y="${Y(o.ref.v) - 5}" text-anchor="end" class="reft">${o.ref.t}</text>`;
    o.series.forEach(r => {
      let d = "", pen = false; r.v.forEach((v, i) => { if (v == null) { pen = false; return; } d += (pen ? "L" : "M") + X(i) + " " + Y(v); pen = true; });
      s += `<path d="${d}" fill="none" stroke="${r.c}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`;
      r.v.forEach((v, i) => { if (v != null && ((r.v[i - 1] == null && r.v[i + 1] == null) || i === n - 1 || n <= 10)) s += `<circle cx="${X(i)}" cy="${Y(v)}" r="4" fill="${r.c}" class="pt"/>`; });
      const k = r.v.reduce((a, v, i) => v != null ? i : a, -1); if (k >= 0 && !o.sansBout) s += `<text x="${Math.min(X(k), w - R)}" y="${Math.max(11, Y(r.v[k]) - 9)}" text-anchor="${k > n / 2 ? "end" : "start"}" class="val">${f(r.v[k])}</text>`;
    });
    const bw = n < 2 ? w - L - R : (w - L - R) / (n - 1);
    s += o.xs.map((x, i) => `<rect x="${X(i) - bw / 2}" y="${T}" width="${bw}" height="${h - T - B}" fill="transparent" data-t="${esc(`${jl(x)}\n` + o.series.map(r => `${r.nom} : ${r.v[i] == null ? "pas de donnée" : f(r.v[i])}`).join("\n") + (o.note && o.note[i] ? "\n" + o.note[i] : ""))}"/>`).join("");
    el.innerHTML = `<svg width="${w}" height="${h}" role="img" aria-label="${esc(o.titre || "")}">${s}</svg>`;
  }
  function colonnes(el, o){
    const w = el.clientWidth, h = o.h || 220, L = 34, R = 6, T = 18, B = 26, n = o.xs.length, max = nice(Math.max(1, ...o.v.map(x => x || 0))), slot = (w - L - R) / n, bw = Math.min(24, slot - 2), pas = Math.ceil((Math.max(...o.xs.map(x => String(x).length)) > 4 ? 38 : 26) / slot), Y = v => T + (h - T - B) * (1 - v / max), mx = Math.max(...o.v.map(x => x || 0));
    let s = cadre(w, h, L, R, T, B, max, nf);
    o.v.forEach((v, i) => { const x = L + slot * i + (slot - bw) / 2, y = Y(v || 0), hh = h - B - y, r = Math.min(4, hh, bw / 2);
      if (v) s += `<path d="M${x} ${h - B}V${y + r}Q${x} ${y} ${x + r} ${y}H${x + bw - r}Q${x + bw} ${y} ${x + bw} ${y + r}V${h - B}Z" fill="${o.c}"/>`;
      if (v != null && (slot > 24 || v === mx || i === n - 1)) s += `<text x="${x + bw / 2}" y="${y - 5}" text-anchor="middle" class="val">${nf(v)}</text>`;
      if ((n - 1 - i) % pas === 0) s += `<text x="${x + bw / 2}" y="${h - 6}" text-anchor="middle">${esc(o.xs[i])}</text>`;
      s += `<rect x="${L + slot * i}" y="${T}" width="${slot}" height="${h - T - B}" fill="transparent" data-t="${esc(o.tips[i])}"/>`; });
    el.innerHTML = `<svg width="${w}" height="${h}" role="img" aria-label="${esc(o.titre || "")}">${s}</svg>`;
  }
  // lignes : [{nom, segs:[{v,c}], txt, tip, id}]
  const barres = (rows, max) => `<div class="bars">${rows.map(r => `<div class="bar" ${r.tip ? `data-t="${esc(r.tip)}"` : ""}><span>${esc(r.nom)}</span><div class="tr">${r.segs.map(s => s.v ? `<i style="width:${s.v / max * 100}%;background:${s.c}"></i>` : "").join("")}</div><b>${r.txt}</b></div>`).join("")}</div>`;
  const legende = l => `<div class="leg">${l.map(([n, c]) => `<span><i style="background:${c}"></i>${esc(n)}</span>`).join("")}</div>`;
  const table = (h, rows) => `<details class="tv"><summary>Voir les chiffres</summary><div class="tw"><table><thead><tr>${h.map((x, i) => `<th${i ? ' class="n"' : ""}>${esc(x)}</th>`).join("")}</tr></thead><tbody>${rows.map(r => `<tr>${r.map((x, i) => `<td${i ? ' class="n"' : ""}>${esc(x)}</td>`).join("")}</tr>`).join("")}</tbody></table></div></details>`;
  // infobulle
  let tip; const show = (t, x, y) => { tip = tip || document.body.appendChild(Object.assign(document.createElement("div"), {className:"tip"})); if (!t) { tip.hidden = true; return; } tip.hidden = false; tip.textContent = t; const r = tip.getBoundingClientRect(); tip.style.left = Math.max(6, Math.min(innerWidth - r.width - 6, x + 12)) + "px"; tip.style.top = (y - r.height - 12 < 4 ? y + 16 : y - r.height - 12) + "px"; };
  const h = e => { const t = e.target.closest && e.target.closest("[data-t]"); show(t && t.dataset.t, e.clientX, e.clientY); };
  addEventListener("pointermove", h); addEventListener("pointerdown", h); addEventListener("scroll", () => show(null), true);
  return {lignes, colonnes, barres, legende, table};
})();

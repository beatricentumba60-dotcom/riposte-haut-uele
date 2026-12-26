/* Code d'accès et état de la synchronisation */
let minuteur = null;
const heure = d => d ? d.toLocaleTimeString("fr-FR", {hour:"2-digit", minute:"2-digit"}) : "";
function etatHaut(){
  const vd = !tousRapports().length, a = Base.attente(), p = Base.partage;
  $("#etat").textContent = (vd ? "Aucun rapport" : `Dernier rapport : ${jl(fin())}`) + (!p ? "" : !navigator.onLine ? " · hors connexion" : a && Base.peutEcrire() ? " · envoi en attente" : Base.etat.erreur ? " · serveur injoignable" : Base.etat.heure ? ` · à jour à ${heure(Base.etat.heure)}` : " · synchronisation…");
}
async function synchro(premiere){
  if (!Base.partage || !Base.role()) return false; let ok = false;
  try { ok = await Base.synchroniser(); } catch (e) { console.warn("Synchronisation :", e.message); }
  if (Base.role()) { if (premiere && !tousRapports().length) rendre(); else etatHaut(); } return ok;
}
function ecranCode(info = ""){
  clearInterval(minuteur); porte(`<form class="porte" id="f-code"><h1>Code d'accès</h1><p class="mu">Saisissez le code reçu de l'administrateur. Il est demandé une seule fois sur cet appareil.</p>
    <label for="ac-code" class="fort">Code</label><input class="ch-in" id="ac-code" type="password" autocomplete="current-password" autocapitalize="none" spellcheck="false" required>
    <label class="rang pt-s"><input type="checkbox" id="ac-voir" style="width:18px;height:18px"> Afficher le code</label><p id="ac-m" role="alert" class="ac-m">${esc(info)}</p><button class="b p" id="ac-ok">Entrer</button></form>`);
  $("#ac-voir").onchange = e => $("#ac-code").type = e.target.checked ? "text" : "password"; $("#ac-code").focus();
}
function carteAcces(){
  if (!Base.partage) return APERCU ? "" : carte("Synchronisation et codes d'accès", "", vide(`Le serveur n'est pas encore configuré : les données restent sur cet appareil et aucun code n'est demandé. Suivez la partie 2 du <a href="GUIDE.html" target="_blank">guide</a>.`));
  const ad = Base.peutEcrire(), n = Base.attente();
  return carte("Synchronisation et codes d'accès", ad ? "Accès administrateur : consultation et importation" : "Accès utilisateur : consultation seulement", `<p>${Base.etat.heure ? `Dernière synchronisation à ${heure(Base.etat.heure)}.` : "Pas encore synchronisé depuis l'ouverture."} ${n ? ad ? `${n} élément${n > 1 ? "s" : ""} en attente d'envoi.` : `Cet appareil garde ${n} élément${n > 1 ? "s" : ""} importé${n > 1 ? "s" : ""} avant la mise en place du serveur. Entrez avec le code administrateur pour les envoyer.` : ""}</p>
  <div class="rang"><button class="b" id="x-sync">Synchroniser maintenant</button><button class="b" id="x-out">Quitter et redemander le code</button></div>
  ${ad ? `<form class="code" id="f-nc"><h3>Changer un code</h3><select class="ch-in" id="nc-c" aria-label="Code à changer"><option value="lecteur">Code utilisateur (lecture)</option><option value="admin">Code administrateur</option></select><input class="ch-in" id="nc-1" type="text" autocomplete="off" autocapitalize="none" spellcheck="false" minlength="10" maxlength="64" placeholder="Nouveau code (10 caractères au moins)" aria-label="Nouveau code" required><button class="b">Changer</button><p class="mu pt-s">Les autres appareils qui utilisent ce code devront saisir le nouveau, dans un délai d'une heure au plus.</p></form>` : ""}`);
}
function soumetAcces(e){
  if (e.target.id === "f-code") { e.preventDefault(); const b = $("#ac-ok"), m = $("#ac-m"), code = $("#ac-code").value.trim(); if (!code) return true; b.disabled = true; m.textContent = "Vérification…";
    Base.entrer(code).then(demarrer).catch(er => { if (!$("#ac-ok")) return; $("#ac-ok").disabled = false; $("#ac-m").textContent = er.message; $("#ac-code").select(); }); return true; }
  if (e.target.id === "f-nc") { e.preventDefault(); const c = $("#nc-c").value, v = $("#nc-1").value.trim(), b = e.target.querySelector("button");
    if (v.length < 10) { msg("Le code doit avoir au moins 10 caractères."); return true; }
    if (!b.dataset.ok) { b.dataset.ok = 1; b.textContent = "Confirmer le changement"; return true; } b.disabled = true;
    Base.changerCode(c, v).then(() => { rendre(); msg(`Code ${c === "admin" ? "administrateur" : "utilisateur"} changé. Notez-le dans un endroit sûr.`, 7000); }).catch(er => { b.disabled = false; msg(er.message, 6000); }); return true; }
  return false;
}

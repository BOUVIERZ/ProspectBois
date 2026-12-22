// ================================================================
// PROSPECTBOIS v5 - application cartographique de prospection
// ================================================================
"use strict";
const CFG = window.PB_CONFIG;
const APICARTO = "https://apicarto.ign.fr/api";
const GEOPF = "https://data.geopf.fr";

// ---- Contenu de la saisie -------------------------------------
const THEMES = [
  { titre: "Nature et données du peuplement", bois: 1, champs: [
    { k: "nature", l: "Nature", o: ["Résineux", "Feuillus", "Mixte"] },
    { k: "essence", l: "Essences", o: ["Épicéa", "Sapin", "Hêtre", "Érable", "Douglas", "Mélèze", "Chêne", "Frêne"], multi: 1, autre: 1 },
    { k: "traitement", l: "Traitement", o: ["Futaie régulière", "Futaie irrégulière", "Futaie jardinée", "Taillis sous futaie", "Taillis simple"], autre: 1 },
    { k: "diametre", l: "Classes de diamètre", o: ["PB", "BM", "GB"], multi: 1, autre: 1 },
    { k: "sanitaire", l: "État sanitaire", o: ["Bon", "Moyen", "Mauvais"], autre: 1 },
    { k: "qualite", l: "Qualité", o: ["Menuiserie", "Déroulage", "Ébénisterie", "Charpente +", "Charpente", "Standard", "Caisserie", "Palette"], multi: 1, autre: 1 },
    { k: "couvert", l: "Couvert", o: ["Ouvert", "Fermé", "Clairiéré"], autre: 1 }
  ], photos: 1 },
  { titre: "Topographie et infrastructures", champs: [
    { k: "pente", l: "Pente", o: ["Très forte", "Forte", "Modérée", "Faible", "Aucune"], autre: 1 },
    { k: "topo", l: "Éléments présents", o: ["Bloc de roche", "Rupture de pente", "Ruisseau", "Bâtiments", "Réseaux", "Clôture", "Route", "Captage"], multi: 1, autre: 1 }
  ] },
  { titre: "Exploitation", champs: [
    { k: "exploitation", l: "Type d'exploitation", o: ["Manuel", "Mécanisé", "Mixte"], autre: 1 },
    { k: "saison", l: "Saison d'exploitabilité", o: ["Printemps", "Été", "Automne", "Hiver", "Toute l'année"], multi: 1 },
    { k: "desserte", l: "Desserte", o: ["Route forestière", "Piste forestière", "Aucune"], multi: 1, autre: 1 }
  ] }
];
const REGLES = [
  { k: "tonnage", l: "Limitation de tonnage", q: "Combien ?" },
  { k: "periode", l: "Période d'exploitation", q: "Quand ?" },
  { k: "degel", l: "Barrière de dégel", q: "Quand ?" }
];
// Types de parcelles : le type decide du dossier Drive et du contour ; droit de passage reste bleu.
const TYPES = {
  BOIS: { l: "Bois", c: "#27ae60", dossier: "Bois" },
  PASSAGE: { l: "Droit de passage", c: "#2980b9", dossier: "Droit de passage" },
  MIXTE: { l: "Passage + bois", c: "#e67e22", dossier: "Droit de passage + bois" },
  SOL_NU: { l: "Sol nu", c: "#a9794c", dossier: "Sol nu" }
};
// Parcelles sans bois : ni peuplement ni partie forestiere (droit de passage pur, sol nu).
const sansBois = t => t === "PASSAGE" || t === "SOL_NU";
// Peuplement : couleur et logo des parcelles avec bois. Le logo est colore dans la teinte du type.
const PEUPL_CLES = ["nature", "essence", "traitement", "diametre", "sanitaire", "qualite", "couvert"];
const SVG_SAPIN = '<path d="M8 1.4 L11 6 H9.3 L12 10.2 H4 L6.7 6 H5 Z" fill="C"/><rect x="7.3" y="10" width="1.4" height="3.3" fill="#6b4a2b"/>';
const SVG_FEUILLU = '<circle cx="8" cy="5.8" r="4.6" fill="C"/><rect x="7.3" y="9.4" width="1.4" height="4" fill="#6b4a2b"/>';
const SVG_MIXTE = '<path d="M5 2 L7 5.4 H5.8 L7.7 8.6 H2.3 L4.2 5.4 H3 Z" fill="#1b7a46"/><rect x="4.4" y="8.5" width="1.2" height="2.7" fill="#6b4a2b"/><circle cx="11.2" cy="6" r="3.1" fill="#c08a1c"/><rect x="10.6" y="8.3" width="1.2" height="3" fill="#6b4a2b"/>';
const PEUPL = {
  "Résineux": { c: "#1b7a46", o: "#0f4f2d", svg: SVG_SAPIN },
  "Feuillus": { c: "#c08a1c", o: "#8a6212", svg: SVG_FEUILLU },
  "Mixte": { c: "#6f9a3a", o: "#4e7026", svg: SVG_MIXTE }
};
const PEUPL_DEFAUT = { c: "#8a9a9a", o: "#5f6b6b" };
// Objet ou lire le peuplement d'une parcelle : son propre peuplement s'il a ete modifie, sinon la base du dossier.
const peuplObj = (d, p) => (p && p.peuplement) || d.donnees;
const natureDe = (d, p) => ([].concat(peuplObj(d, p).nature || [])[0]) || "";
const natureBase = d => ([].concat(d.donnees.nature || [])[0]) || "";
// Couleur de fond d'une parcelle : bleu pour le droit de passage pur, sinon la teinte du peuplement.
function couleurParcelle(d, p) {
  if (typeDe(p) === "PASSAGE") return { c: TYPES.PASSAGE.c, o: "#1c5a85" };
  if (typeDe(p) === "SOL_NU") return { c: TYPES.SOL_NU.c, o: "#6e4c2c" };
  const n = PEUPL[natureDe(d, p)]; return n ? { c: n.c, o: n.o } : { c: PEUPL_DEFAUT.c, o: PEUPL_DEFAUT.o };
}
// Logo affiche seulement sur la 1re parcelle et sur celles dont le peuplement differe de la base.
function aLogoPeupl(d, p, i) {
  if (sansBois(typeDe(p)) || !PEUPL[natureDe(d, p)]) return false;
  return i === 0 || natureDe(d, p) !== natureBase(d);
}
function svgPeupl(nature) {
  const pe = PEUPL[nature]; if (!pe) return "";
  return `<svg viewBox="0 0 16 16" width="17" height="17" aria-hidden="true">${pe.svg.replace(/C/g, pe.c)}</svg>`;
}
// Etapes du suivi, dans l'ordre du chantier (comme le tableau de suivi).
// choix : valeurs possibles · mode : propose Téléphone/Rencontre · pos : seulement apres une offre acceptee.
const ETAPES = [
  { k: "contact", l: "Propriétaire contacté", choix: ["Contacté", "Refus"], mode: 1 },
  { k: "courrier", l: "Courrier envoyé au propriétaire" },
  { k: "offre", l: "Faire offre", choix: ["Oui", "Non", "En attente"] },
  { k: "cubage", l: "Cubage réalisé", t: ["BOIS", "MIXTE"] },
  { k: "om_envoye", l: "Ordre de mission envoyé", t: ["BOIS", "MIXTE"], pos: 1 },
  { k: "conv_envoyee", l: "Convention de passage envoyée", t: ["PASSAGE", "MIXTE"], pos: 1 },
  { k: "om_signe", l: "Ordre de mission signé reçu", t: ["BOIS", "MIXTE"], pos: 1 },
  { k: "conv_signee", l: "Convention de passage signée reçue", t: ["PASSAGE", "MIXTE"], pos: 1 },
  { k: "fiche_lot", l: "Fiche de lot envoyée au propriétaire", t: ["BOIS", "MIXTE"], pos: 1 }
];
// Une etape est "faite" : contact=Contacté, offre=Oui, sinon une date renseignee.
function etapeFaite(f, e) {
  const v = f[e.k]; if (!v) return false;
  if (e.k === "contact") return v.r === "Contacté";
  if (e.k === "offre") return v.r === "Oui";
  return !!v.v;
}
const offreOui = f => f.offre && f.offre.r === "Oui";
const estRefus = f => (f.contact && f.contact.r === "Refus") || (f.offre && f.offre.r === "Non");

// ---- Utilitaires ----------------------------------------------
const $ = id => document.getElementById(id);
const esc = v => String(v === undefined || v === null ? "" : v).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : "u" + Date.now().toString(36) + Math.random().toString(36).slice(2));
let toastT;
function toast(m, e) { const t = $("toast"); t.textContent = m; t.className = "toast on" + (e ? " e" : ""); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove("on"), 3200); }
function ls(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } }
function lss(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
function codeDossier() { const a = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; const r = crypto.getRandomValues(new Uint8Array(6)); return Array.from(r, x => a[x % a.length]).join(""); }
function slug(s) { return String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "").toUpperCase(); }
function ha(m2) { return m2 ? (m2 / 10000).toLocaleString("fr-FR", { maximumFractionDigits: 4 }) + " ha" : "—"; }

// ---- Stockage local (IndexedDB) -------------------------------
let dbp;
function db() {
  return dbp = dbp || new Promise((ok, ko) => {
    const r = indexedDB.open("prospectbois", 5);
    r.onupgradeneeded = () => {
      const d = r.result;
      if (!d.objectStoreNames.contains("dossiers")) ["dossiers", "annots", "photos", "courriers"].forEach(s => d.createObjectStore(s, { keyPath: "id" }));
      if (!d.objectStoreNames.contains("queue")) d.createObjectStore("queue", { keyPath: "n", autoIncrement: true });
      if (!d.objectStoreNames.contains("exclues")) d.createObjectStore("exclues", { keyPath: "id" });
      if (!d.objectStoreNames.contains("taches")) d.createObjectStore("taches", { keyPath: "id" });
      if (!d.objectStoreNames.contains("documents")) d.createObjectStore("documents", { keyPath: "id" });
      // v5 — modules de suivi (sanitaire, reboisement) : dossiers de parcelles + relevés terrain
      if (!d.objectStoreNames.contains("zones")) d.createObjectStore("zones", { keyPath: "id" });
      if (!d.objectStoreNames.contains("observations")) d.createObjectStore("observations", { keyPath: "id" });
    };
    r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error);
  });
}
async function tx(store, mode, fn) {
  const d = await db();
  return new Promise((ok, ko) => {
    const t = d.transaction(store, mode), s = t.objectStore(store), r = fn(s);
    t.oncomplete = () => ok(r && r.result); t.onerror = () => ko(t.error); t.onabort = () => ko(t.error);
  });
}
const dbAll = s => tx(s, "readonly", x => x.getAll());
const dbGet = (s, k) => tx(s, "readonly", x => x.get(k));
const dbPut = (s, v) => tx(s, "readwrite", x => x.put(v));
const dbDel = (s, k) => tx(s, "readwrite", x => x.delete(k));

// ---- Etat -----------------------------------------------------
let user = null, apiUrl = CFG.apiUrl || ls("pb5_api", "");
let dossiers = [], annots = [], exclues = [], taches = [], icsCle = "", outil = null, dossierCourant = null, enAjout = false;
// Modules de suivi (sanitaire / reboisement) — bibliothèque de dossiers de parcelles « façon Iphigénie »
let zones = [], zoneCourante = null, cibleImportZone = null, observations = [], releveEnCours = null;
let map, gpsPos = null, gpsWatch = null, gpsSuit = false;

// ---- API ------------------------------------------------------
async function apiPost(b) {
  try {
    const r = await fetch(apiUrl, { method: "POST", body: JSON.stringify(Object.assign({ token: user ? user.token : "" }, b)), headers: { "Content-Type": "text/plain" }, redirect: "follow" });
    return JSON.parse(await r.text());
  } catch (e) { return null; }
}
async function apiGet(q) {
  try {
    const r = await fetch(apiUrl + "?" + new URLSearchParams(Object.assign({ token: user ? user.token : "" }, q)), { redirect: "follow" });
    return JSON.parse(await r.text());
  } catch (e) { return null; }
}
function pastille(c) { $("pastille").className = "pastille " + c; if (typeof majBanniere === "function") majBanniere(); }

// ---- File d'envoi : rien n'en sort sans confirmation du serveur
let envoiEnCours = false;
async function enfiler(op) { await dbPut("queue", op); return vider(); }
async function nbAttente() { return (await dbAll("queue")).length; }
function b64(blob) { return new Promise((ok, ko) => { const f = new FileReader(); f.onload = () => ok(String(f.result).split(",")[1]); f.onerror = ko; f.readAsDataURL(blob); }); }
async function preparer(op) {
  if (op.action === "archiver_dossier") {
    const f = op.ref && await dbGet("courriers", op.ref);
    return Object.assign({ action: op.action, id: op.id, resultat: op.resultat }, f ? { nom: f.nom, mime: f.blob.type || MIME_DOCX, base64: await b64(f.blob) } : {});
  }
  if (op.action !== "save_file" && op.action !== "envoyer_mail") return op;
  const src = await dbGet(op.source, op.ref);
  if (!src) return null;
  return { action: op.action, dossierId: op.dossierId, dossierNom: op.dossierNom, sousDossier: op.sousDossier || "", sousDossiers: op.sousDossiers || null, sujet: op.sujet || "", nom: src.nom, mime: src.blob.type || MIME_DOCX, base64: await b64(src.blob) };
}
async function vider() {
  if (envoiEnCours) return false;
  if (!apiUrl || !user) return false;
  envoiEnCours = true;
  try {
    for (;;) {
      const ops = await dbAll("queue");
      if (!ops.length) { pastille("ok"); return true; }
      pastille("");
      const op = ops[0], corps = await preparer(op);
      if (corps) {
        const res = await apiPost(corps);
        if (!res) { pastille("err"); return false; }
        if (res.error === "non_autorise") { pastille("err"); toast("Session expirée : reconnectez-vous", 1); return false; }
        if (res.error === "non_autorise_dossier") toast("Modification refusée : ce dossier ne vous est pas ouvert", 1);
        else if (res.error) toast("Refusé par le serveur : " + res.error, 1);
        if (op.action === "save_dossier" && (res.driveUrl || res.sheetUrl)) {
          const d = dossiers.find(x => x.id === op.data.id);
          if (d) { if (res.driveUrl) d.driveUrl = res.driveUrl; if (res.sheetUrl) d.sheetUrl = res.sheetUrl; await dbPut("dossiers", d); }
        }
      }
      await dbDel("queue", op.n);
      if (op.action === "archiver_dossier" && op.ref) await dbDel("courriers", op.ref);
    }
  } finally { envoiEnCours = false; }
}
// ---- Protection des donnees : banniere, sauvegarde fichier, garde-fous ----
let attenteCache = 0;
// Nombre de dossiers distincts encore en attente d'envoi (plus parlant que le nombre d'operations).
async function dossiersEnAttente() {
  const q = await dbAll("queue").catch(() => []);
  const ids = new Set();
  q.forEach(o => { const id = (o.data && o.data.id) || o.dossierId || o.id; if (id && /dossier|file|suivi|archiver/.test(o.action || "")) ids.add(id); });
  return { dossiers: ids.size, ops: q.length };
}
async function majBanniere() {
  const { dossiers: nd, ops } = await dossiersEnAttente();
  attenteCache = ops;
  const b = $("banAttente"); if (!b) return;
  if (ops > 0 && user) {
    const n = nd || ops;
    $("banNb").textContent = n;
    $("banLib").textContent = (nd ? "dossier" : "envoi") + (n > 1 ? "s" : "");
    b.hidden = false;
  } else b.hidden = true;
}
// Copie locale de toutes les donnees dans un fichier, pour ne jamais rien perdre.
async function exporterSauvegarde() {
  const ds = await dbAll("dossiers"), an = await dbAll("annots"), q = await dbAll("queue");
  const data = { app: "ProspectBois", version: "pb8", exporte: new Date().toISOString(), utilisateur: user ? user.nom : "", dossiers: ds, annots: an, en_attente: q.length };
  const blob = new Blob([JSON.stringify(data)], { type: "application/json" });
  const nom = "ProspectBois_sauvegarde_" + new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-") + ".json";
  telecharger({ blob, nom });
  toast(ds.length + " dossier(s) sauvegardé(s) dans " + nom);
}
// Avertit avant de quitter s'il reste des donnees non envoyees.
window.addEventListener("beforeunload", e => { if (attenteCache > 0) { e.preventDefault(); e.returnValue = ""; return ""; } });
// Renvoi automatique regulier tant qu'il reste des donnees en attente.
setInterval(() => { if (navigator.onLine && user) nbAttente().then(n => { if (n) vider().then(majBanniere); else majBanniere(); }); }, 25000);
let synchroEnCours = null;
function synchroniser() {
  if (!synchroEnCours) synchroEnCours = faireSynchro().finally(() => { synchroEnCours = null; });
  return synchroEnCours;
}
async function faireSynchro() {
  if (!user || !apiUrl) return;
  await resoudreEnAttente();
  await vider();
  const res = await apiGet({ action: "get_all" });
  if (!res || !res.dossiers) { pastille("err"); return; }
  const attente = await dbAll("queue");
  const bloques = new Set(attente.filter(o => o.action === "save_dossier").map(o => o.data.id));
  const supprimes = new Set(attente.filter(o => o.action === "delete_dossier" || o.action === "archiver_dossier").map(o => o.id));
  if (res.archivees) lss("pb5_archivees", res.archivees);
  const locaux = dossiers.filter(d => bloques.has(d.id) || d.brouillon);
  const fusion = res.dossiers.filter(d => !bloques.has(d.id) && !supprimes.has(d.id) && !locaux.find(l => l.id === d.id)).concat(locaux);
  // Securite : si le serveur renvoie une parcelle sans peuplement alors qu'on l'a en local, on garde le local.
  fusion.forEach(d => {
    const loc = dossiers.find(l => l.id === d.id);
    if (!loc || loc === d) return;
    (d.parcelles || []).forEach(p => {
      if (p.peuplement) return;
      const lp = (loc.parcelles || []).find(x => x.idu === p.idu);
      if (lp && lp.peuplement) p.peuplement = lp.peuplement;
    });
  });
  for (const d of dossiers) if (!fusion.find(x => x.id === d.id)) await dbDel("dossiers", d.id);
  for (const d of fusion) await dbPut("dossiers", d);
  // Suivi pas encore envoye : rejoue sur la version du serveur.
  attente.filter(o => o.action === "save_suivi").forEach(o => {
    const d = fusion.find(x => x.id === o.dossierId), p = d && d.parcelles.find(x => x.idu === o.idu);
    if (p) p.suivi = fusionSuivi(p.suivi, o.suivi);
  });
  if (res.reglages) lss("pb5_reglages", res.reglages);
  dossiers = fusion;
  for (const d of fusion) await dbPut("dossiers", d);
  if (dossierCourant) { const d = fusion.find(x => x.id === dossierCourant.id); if (d && d !== dossierCourant && !document.activeElement.closest("#sheet")) { dossierCourant = d; afficherDossier(); } }
  const anAtt = attente.filter(o => o.action === "save_annot").map(o => o.data);
  const anSup = new Set(attente.filter(o => o.action === "delete_annot").map(o => o.id));
  const nouv = (res.annots || []).filter(a => !anSup.has(a.id) && !anAtt.find(x => x.id === a.id)).concat(anAtt);
  for (const a of annots) if (!nouv.find(x => x.id === a.id)) await dbDel("annots", a.id);
  for (const a of nouv) await dbPut("annots", a);
  annots = nouv;
  // Parcelles exclues : meme logique de fusion que les annotations.
  const exAtt = attente.filter(o => o.action === "save_exclue").map(o => o.data);
  const exSup = new Set(attente.filter(o => o.action === "delete_exclue").map(o => o.id));
  const nex = (res.exclues || []).filter(x => !exSup.has(x.id) && !exAtt.find(y => y.id === x.id)).concat(exAtt);
  for (const x of exclues) if (!nex.find(y => y.id === x.id)) await dbDel("exclues", x.id);
  for (const x of nex) await dbPut("exclues", x);
  exclues = nex;
  // Taches partagees : meme fusion.
  const tAtt = attente.filter(o => o.action === "save_tache").map(o => o.data);
  const tSup = new Set(attente.filter(o => o.action === "delete_tache").map(o => o.id));
  const nt = (res.taches || []).filter(x => !tSup.has(x.id) && !tAtt.find(y => y.id === x.id)).concat(tAtt);
  for (const x of taches) if (!nt.find(y => y.id === x.id)) await dbDel("taches", x.id);
  for (const x of nt) await dbPut("taches", x);
  taches = nt;
  if (res.icsCle !== undefined) icsCle = res.icsCle;
  dessinerProspections(); dessinerAnnots(); dessinerExclues(); majPastilleAgenda();
  pastille(attente.length ? "err" : "ok");
}
window.addEventListener("online", () => synchroniser());

// ---- Connexion ------------------------------------------------
let inscription = false;
function modeInscription(on) {
  inscription = on;
  $("lNomWrap").hidden = !on; $("lPlus").hidden = !on; $("lContact").hidden = !on;
  $("lOk").textContent = on ? "Créer mon compte" : "Connexion";
  $("lSwitch").textContent = on ? "J'ai déjà un compte" : "Créer un compte";
  $("lMdp").autocomplete = on ? "new-password" : "current-password";
  $("lErr").textContent = "";
}
$("lSwitch").onclick = () => modeInscription(!inscription);
$("lApiWrap").hidden = !!apiUrl;
$("lOk").onclick = async function () {
  const id = $("lId").value.trim(), mdp = $("lMdp").value, err = $("lErr");
  err.textContent = "";
  if (!id || !mdp) { err.textContent = "Remplissez tous les champs"; return; }
  const u = $("lApi").value.trim();
  if (u) { apiUrl = u; lss("pb5_api", u); }
  if (!apiUrl) { $("lApiWrap").hidden = false; err.textContent = "URL de l'API manquante"; return; }
  let corps = { action: "login", id, mdp };
  if (inscription) {
    const nom = $("lNom").value.trim(), invitation = $("lInvit").value.trim();
    const email = $("lEmail").value.trim(), tel = $("lTel").value.trim();
    if (!nom || !invitation || !email || !tel) { err.textContent = "Remplissez tous les champs"; return; }
    if (mdp !== $("lMdp2").value) { err.textContent = "Les mots de passe ne correspondent pas"; return; }
    corps = { action: "creer_compte", id, mdp, nom, invitation, email, tel };
  }
  const t = this.textContent; this.disabled = true; this.textContent = "Patientez...";
  const res = await apiPost(corps);
  this.disabled = false; this.textContent = t;
  if (!res) { err.textContent = "Serveur injoignable. La connexion demande du réseau."; return; }
  if (res.error === "bloque") { err.textContent = "Trop d'essais. Réessayez dans 15 minutes."; return; }
  if (res.error === "identifiants") { err.textContent = "Identifiant ou mot de passe incorrect"; return; }
  if (!res.success) { err.textContent = res.error || "Erreur du serveur"; return; }
  user = { id: res.id, nom: res.nom, token: res.token, sheetUrl: res.sheetUrl || "", email: res.email || "", tel: res.tel || "", emailPerso: (ls("pb5_user", {}) || {}).emailPerso || "" };
  lss("pb5_user", user);
  ["lMdp", "lMdp2", "lInvit", "lNom", "lEmail", "lTel"].forEach(i => $(i).value = "");
  modeInscription(false);
  demarrer();
  toast("Bonjour " + user.nom);
};
["lMdp", "lMdp2", "lInvit"].forEach(i => $(i).addEventListener("keydown", e => { if (e.key === "Enter") $("lOk").click(); }));

async function deconnexion() {
  const n = await nbAttente();
  if (n) {
    if (confirm(n + " enregistrement(s) ne sont PAS encore envoyés au serveur et seront perdus si vous vous déconnectez.\n\nVoulez-vous d'abord en télécharger une copie de sauvegarde ?")) { await exporterSauvegarde(); return; }
    if (!confirm("Se déconnecter quand même et perdre ces " + n + " enregistrement(s) ?")) return;
  } else if (!confirm("Se déconnecter ?")) return;
  for (const s of ["dossiers", "annots", "photos", "courriers", "queue", "exclues", "taches", "documents"]) await tx(s, "readwrite", x => x.clear());
  lss("pb5_user", null); user = null; dossiers = []; annots = []; exclues = []; taches = [];
  dessinerProspections(); dessinerAnnots(); dessinerExclues(); verrouiller(); fermerSheet();
  $("login").hidden = false; $("lId").value = ""; $("lMdp").value = "";
}

async function demarrer() {
  $("login").hidden = true;
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  dossiers = await dbAll("dossiers"); annots = await dbAll("annots"); exclues = await dbAll("exclues"); taches = await dbAll("taches");
  zones = await dbAll("zones"); observations = await dbAll("observations");
  initCarte(); dessinerProspections(); dessinerAnnots(); dessinerExclues(); majPastilleAgenda();
  majBanniere();
  synchroniser();
  ouvrirModules();
}
// ---- Modules de l'application ----------------------------------
let moduleCourant = "bois";
const NOM_MODULE = { bois: "Prospection bois", reboisement_prosp: "Prospection reboisement", import: "Importation", sanitaire: "Suivi sanitaire", reboisement_suivi: "Suivi reboisement / travaux" };
function ouvrirModules() { const m = $("modules"); if (m) m.hidden = false; }
function ouvrirImport() {
  ouvrirSheet("Importation", `<p class="note">Importez vos parcelles ou traces depuis QGIS, Iphigénie ou un GPS.</p><button class="btn btn2" id="iPoly">📥 Parcelles (KML, GeoJSON, Shapefile, GPX)</button><button class="btn btn2" id="iGpx" style="margin-top:8px">📥 Points et traces (GPX)</button>`);
  $("iPoly").onclick = () => { fermerSheet(); demanderImportPoly(); };
  $("iGpx").onclick = () => { fermerSheet(); $("fichierGpx").click(); };
}
function choisirModule(m) {
  if (m === "bois") { quitterSuivi(); moduleCourant = "bois"; $("modules").hidden = true; return; }
  if (m === "import") { quitterSuivi(); moduleCourant = "bois"; $("modules").hidden = true; ouvrirImport(); return; }
  if (m === "sanitaire") { moduleCourant = "sanitaire"; $("modules").hidden = true; ouvrirSuivi("sanitaire"); return; }
  toast("Module « " + (NOM_MODULE[m] || m) + " » en préparation — bientôt disponible");
}
[...document.querySelectorAll("#modules [data-mod]")].forEach(b => b.onclick = () => choisirModule(b.dataset.mod));

// =================================================================
//  MODULES DE SUIVI (sanitaire, reboisement) — « façon Iphigénie »
//  Dossiers de parcelles importées → visibilité par parcelle → relevés
// =================================================================
const COUL_MODULE = { sanitaire: { o: "#c0661f", c: "#e08b3a" }, reboisement_suivi: { o: "#2e7d32", c: "#5cb85c" } };
function quitterSuivi() { zoneCourante = null; if (gZones) gZones.clearLayers(); if (gObs) gObs.clearLayers(); }
function zonesModule(m) { return zones.filter(z => z.module === m); }
function nbParcelles(z) { return (z.parcelles || []).length; }
function ringVersLatLng(ring) { return ring.map(c => [c[1], c[0]]); }
function centreZone(z) {
  const vis = (z.parcelles || []).filter(p => p.visible !== false && p.ring && p.ring.length);
  const src = vis.length ? vis : (z.parcelles || []).filter(p => p.ring && p.ring.length);
  if (!src.length) return null;
  const pts = []; src.forEach(p => p.ring.forEach(c => pts.push([c[1], c[0]])));
  return L.latLngBounds(pts);
}

// ---- Rendu des parcelles d'un dossier de suivi sur la carte -----
function dessinerZone(z) {
  if (!gZones) return;
  gZones.clearLayers();
  if (!z) return;
  const col = COUL_MODULE[z.module] || COUL_MODULE.sanitaire;
  (z.parcelles || []).forEach(p => {
    if (p.visible === false || !p.ring || p.ring.length < 3) return;
    L.polygon(ringVersLatLng(p.ring), { color: col.o, weight: 2, fillColor: col.c, fillOpacity: .18 })
      .bindTooltip(p.nom || "", { sticky: true })
      .addTo(gZones);
  });
}
function recentrerZone(z) {
  const b = centreZone(z);
  if (b && b.isValid()) { try { map.fitBounds(b, { maxZoom: 17, padding: [40, 40] }); } catch (e) {} }
  else toast("Aucune parcelle visible à afficher", 1);
}

// ---- Écran 1 : liste des dossiers du module (≈ « Traces / 18 dossiers ») ----
function ouvrirSuivi(m) {
  moduleCourant = m;
  const liste = zonesModule(m);
  const items = liste.length
    ? liste.sort((a, b) => (b.maj || 0) - (a.maj || 0)).map(z => `
      <button type="button" class="zone-item" data-zone="${z.id}">
        <div class="zone-i-txt"><b>${esc(z.nom || "Sans nom")}</b>
          <small>${esc([z.proprietaire, z.commune].filter(Boolean).join(" · ") || "—")}</small></div>
        <span class="zone-i-nb">${nbParcelles(z)} parcelle${nbParcelles(z) > 1 ? "s" : ""}</span>
        <span class="zone-i-chev">›</span>
      </button>`).join("")
    : `<p class="note" style="text-align:center;padding:24px 8px">Aucun dossier pour l'instant.<br>Créez-en un et importez vos parcelles (GPX, KML, Shapefile…).</p>`;
  ouvrirSheet(NOM_MODULE[m], `
    <button type="button" class="lien zone-retour" id="zModules">‹ Changer de module</button>
    <button class="btn btn1" id="zNouv">＋ Nouveau dossier</button>
    <div class="zone-liste">${items}</div>`, true);
  $("zModules").onclick = () => { fermerSheet(); ouvrirModules(); };
  $("zNouv").onclick = () => formNouvelleZone(m);
  $("sheetCorps").querySelectorAll("[data-zone]").forEach(b => b.onclick = () => {
    const z = zones.find(x => x.id === b.dataset.zone); if (z) ouvrirZone(z);
  });
}

// ---- Formulaire : créer un dossier (nom libre + propriétaire/commune facultatifs) ----
function formNouvelleZone(m) {
  ouvrirSheet("Nouveau dossier", `
    <label class="champ">Nom du dossier
      <input id="zNom" type="text" placeholder="ex. Salève, ASLGF Mont Forchat…" autocomplete="off"></label>
    <label class="champ">Propriétaire <small>(facultatif)</small>
      <input id="zProp" type="text" placeholder="ex. M. GIROD" autocomplete="off"></label>
    <label class="champ">Commune <small>(facultatif)</small>
      <input id="zComm" type="text" placeholder="ex. Beaumont (74)" autocomplete="off"></label>
    <button class="btn btn1" id="zCreer" style="margin-top:14px">Créer le dossier</button>`);
  setTimeout(() => { const n = $("zNom"); if (n) n.focus(); }, 60);
  $("zCreer").onclick = async () => {
    const nom = ($("zNom").value || "").trim();
    if (!nom) { toast("Donnez un nom au dossier", 1); return; }
    const z = {
      id: uuid(), module: m, nom, proprietaire: ($("zProp").value || "").trim(),
      commune: ($("zComm").value || "").trim(), parcelles: [],
      auteur: user ? user.nom : "", cree: isoJour(), maj: Date.now()
    };
    zones.push(z); await dbPut("zones", z);
    ouvrirZone(z);
    toast("Dossier « " + nom + " » créé");
  };
}

// ---- Écran 2 : un dossier ouvert (≈ « Salève / 9 traces ») -------
function ouvrirZone(z) {
  zoneCourante = z;
  moduleCourant = z.module;
  dessinerZone(z);
  dessinerObs(z);
  recentrerZone(z);
  rendreZone(z);
}
// Relevés d'un dossier
function obsDeZone(z) { return observations.filter(o => o.zoneId === z.id).sort((a, b) => (b.cree || 0) - (a.cree || 0)); }
// Parcelle du dossier qui contient un point GPS (point-dans-polygone, anneaux en [lng,lat]).
function detecterParcelle(z, lat, lng) {
  for (const p of (z.parcelles || [])) if (p.ring && p.ring.length >= 3 && dansPolygone(lng, lat, p.ring)) return p;
  return null;
}
// Icône « sapin sec » pour marquer un relevé de dépérissement sur la carte.
const SVG_SAPIN_SEC = '<svg viewBox="0 0 24 24" width="26" height="26"><polygon points="12,2 8.5,8 10.5,8 7.5,13 9.5,13 6,19 18,19 14.5,13 16.5,13 13.5,8 15.5,8" fill="#9c5a24" stroke="#5a3a1a" stroke-width="0.6"/><rect x="11.2" y="19" width="1.6" height="3" fill="#5a3a1a"/></svg>';
function dessinerObs(z) {
  if (!gObs) return;
  gObs.clearLayers();
  if (!z) return;
  obsDeZone(z).forEach(o => {
    if (!isFinite(o.lat) || !isFinite(o.lng)) return;
    const m = L.marker([o.lat, o.lng], { icon: L.divIcon({ className: "marq-obs", html: `<span class="mo-pin">${SVG_SAPIN_SEC}</span>`, iconSize: [30, 30], iconAnchor: [15, 28] }) });
    m.bindTooltip((o.parcelleNom || "Hors parcelle") + " · " + frDate(o.date), { direction: "top" });
    m.on("click", ev => { L.DomEvent.stopPropagation(ev); formReleve(z, o); });
    m.addTo(gObs);
  });
}
function rendreZone(z) {
  const ps = z.parcelles || [];
  const tousVis = ps.length && ps.every(p => p.visible !== false);
  const lignes = ps.length
    ? ps.map(p => `
      <div class="parc-item ${p.visible === false ? "off" : ""}" data-pid="${p.id}">
        <button type="button" class="parc-oeil" data-vis="${p.id}" title="Afficher / masquer">${p.visible === false ? "🚫" : "👁"}</button>
        <button type="button" class="parc-nom" data-zoom="${p.id}"><b>${esc(p.nom || "Parcelle")}</b>
          <small>${p.surface ? ha(p.surface) : "tracé importé"}</small></button>
        <button type="button" class="parc-sup" data-sup="${p.id}" title="Supprimer">🗑</button>
      </div>`).join("")
    : `<p class="note" style="text-align:center;padding:18px 8px">Dossier vide — importez vos parcelles.</p>`;
  ouvrirSheet(z.nom || "Dossier", `
    <button type="button" class="lien zone-retour" id="zRetour">‹ ${esc(NOM_MODULE[z.module] || "Dossiers")}</button>
    <div class="zone-tete">
      <div><small>${esc([z.proprietaire, z.commune].filter(Boolean).join(" · ") || "Dossier de suivi")}</small>
        <b>${ps.length} parcelle${ps.length > 1 ? "s" : ""}</b></div>
      <button type="button" class="lien" id="zTous">${tousVis ? "Tout masquer" : "Tout afficher"}</button>
    </div>
    <button class="btn btn1" id="zReleve">📝 Nouveau relevé de dépérissement</button>
    <div class="releve-liste">${listeRelevesHtml(z)}</div>
    ${obsDeZone(z).length ? `<button class="btn btn2" id="zCR" style="margin-top:10px">📄 Générer le compte rendu (IA)</button>` : ""}
    ${z.compteRenduUrl ? `<a class="btn btn2" style="text-align:center;text-decoration:none;margin-top:8px" href="${esc(z.compteRenduUrl)}" target="_blank" rel="noopener">📁 Ouvrir le dernier compte rendu</a>` : ""}
    <details class="zone-parc"><summary>Parcelles du dossier (${ps.length})</summary>
      <button class="btn btn2" id="zImp" style="margin-top:10px">＋ Importer des parcelles</button>
      <button class="btn btn2" id="zRecentre" style="margin-top:8px">🔍 Recentrer la carte</button>
      <div class="parc-liste">${lignes}</div>
    </details>`, true);
  $("zRetour").onclick = () => ouvrirSuivi(z.module);
  $("zReleve").onclick = () => nouveauReleve(z);
  $("sheetCorps").querySelectorAll("[data-obs]").forEach(b => b.onclick = () => {
    const o = observations.find(x => x.id === b.dataset.obs); if (o) formReleve(z, o);
  });
  if ($("zCR")) $("zCR").onclick = () => genererCompteRendu(z);
  $("zImp").onclick = () => { cibleImportZone = z.id; $("fichierZone").click(); };
  $("zRecentre").onclick = () => recentrerZone(z);
  $("zTous").onclick = async () => {
    const nv = !tousVis; ps.forEach(p => p.visible = nv); z.maj = Date.now();
    await dbPut("zones", z); dessinerZone(z); rendreZone(z);
  };
  $("sheetCorps").querySelectorAll("[data-vis]").forEach(b => b.onclick = async () => {
    const p = ps.find(x => x.id === b.dataset.vis); if (!p) return;
    p.visible = p.visible === false ? true : false; z.maj = Date.now();
    await dbPut("zones", z); dessinerZone(z); rendreZone(z);
  });
  $("sheetCorps").querySelectorAll("[data-zoom]").forEach(b => b.onclick = () => {
    const p = ps.find(x => x.id === b.dataset.zoom); if (!p || !p.ring) return;
    try { map.fitBounds(L.latLngBounds(ringVersLatLng(p.ring)), { maxZoom: 18, padding: [40, 40] }); } catch (e) {}
    fermerSheet();
  });
  $("sheetCorps").querySelectorAll("[data-sup]").forEach(b => b.onclick = async () => {
    const i = ps.findIndex(x => x.id === b.dataset.sup); if (i < 0) return;
    if (!confirm("Supprimer cette parcelle du dossier ?")) return;
    ps.splice(i, 1); z.maj = Date.now();
    await dbPut("zones", z); dessinerZone(z); rendreZone(z);
  });
}

// ---- Import RAPIDE dans un dossier (instantané, sans cadastre) ----
async function importerDansZone(file) {
  const z = zones.find(x => x.id === cibleImportZone);
  if (!z) { toast("Dossier introuvable", 1); return; }
  let polys;
  try { polys = await lirePolygones(file); }
  catch (e) { toast("Fichier illisible : " + (e.message || e), 1); return; }
  if (!polys.length) { toast("Aucun tracé trouvé dans ce fichier", 1); return; }
  let n = 0;
  polys.forEach(poly => {
    if (!poly.ring || poly.ring.length < 3) return;
    const c = centreAnneau(poly.ring);
    z.parcelles.push({
      id: uuid(), nom: (poly.nom || "").trim() || "Parcelle " + (nbParcelles(z) + 1),
      ring: poly.ring, lat: +c.lat.toFixed(6), lng: +c.lng.toFixed(6),
      surface: aireRing(poly.ring), visible: true, source: file.name
    });
    n++;
  });
  z.maj = Date.now();
  await dbPut("zones", z);
  dessinerZone(z); recentrerZone(z); rendreZone(z);
  toast(n + " parcelle" + (n > 1 ? "s" : "") + " importée" + (n > 1 ? "s" : "") + " dans « " + z.nom + " »");
}
// Surface approchée d'un anneau [lng,lat] en m² (projection équirectangulaire locale)
function aireRing(ring) {
  if (!ring || ring.length < 3) return 0;
  const lat0 = ring.reduce((s, c) => s + c[1], 0) / ring.length;
  const mx = 111320 * Math.cos(lat0 * Math.PI / 180), my = 110540;
  let a = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0] * mx, yi = ring[i][1] * my, xj = ring[j][0] * mx, yj = ring[j][1] * my;
    a += xj * yi - xi * yj;
  }
  return Math.abs(a / 2);
}
$("fichierZone").onchange = async e => { const f = e.target.files[0]; e.target.value = ""; if (f && cibleImportZone) await importerDansZone(f); };

// ---- Relevé de dépérissement (photo + description + GPS + parcelle auto) ----
const ESSENCES_SUIVI = ["Épicéa", "Sapin", "Douglas", "Mélèze", "Pin", "Hêtre", "Chêne", "Frêne", "Châtaignier", "Érable", "Autre"];
const TYPES_DEPER = ["Scolytes", "Sécheresse / stress hydrique", "Chalarose (frêne)", "Gui", "Chablis / volis", "Pourriture / Fomes", "Défoliation", "Autre"];
const SEVERITES = ["Léger", "Modéré", "Fort", "Généralisé"];
const COUL_SEV = { "Léger": "#4a9d4a", "Modéré": "#c8821a", "Fort": "#d35400", "Généralisé": "#c0392b" };
function listeRelevesHtml(z) {
  const os = obsDeZone(z);
  if (!os.length) return `<p class="note" style="padding:8px 2px">Aucun relevé. Sur une parcelle qui dépérit, touchez « Nouveau relevé » : prenez une photo et décrivez — la position GPS et la parcelle sont ajoutées automatiquement.</p>`;
  return `<div class="rel-tete"><b>${os.length} relevé${os.length > 1 ? "s" : ""}</b></div>` + os.map(o => {
    const sev = o.severite ? `<span class="rel-sev" style="--c:${COUL_SEV[o.severite] || "#888"}">${esc(o.severite)}</span>` : "";
    const sous = [o.parcelleNom || "Hors parcelle", frDate(o.date)].filter(Boolean).join(" · ");
    const resume = ((o.type && o.type.length ? o.type.join(", ") + ". " : "") + (o.note || "")).trim();
    return `<button type="button" class="rel-item" data-obs="${o.id}"><div class="rel-txt"><div class="rel-l1"><b>${esc(o.parcelleNom || "Hors parcelle")}</b> ${sev}</div><small>${esc(sous)}</small>${resume ? `<p class="rel-note">${esc(resume.slice(0, 120))}${resume.length > 120 ? "…" : ""}</p>` : ""}</div>${o.nbPhotos ? `<span class="rel-ph">📷 ${o.nbPhotos}</span>` : ""}<span class="zone-i-chev">›</span></button>`;
  }).join("");
}
// Démarre un nouveau relevé : capture la position et la parcelle, puis ouvre le formulaire.
function nouveauReleve(z) {
  demarrerGps(false);
  const lat = gpsPos ? +gpsPos.lat.toFixed(6) : null, lng = gpsPos ? +gpsPos.lng.toFixed(6) : null;
  const p = (lat != null) ? detecterParcelle(z, lat, lng) : null;
  const r = { id: uuid(), zoneId: z.id, module: z.module, lat, lng, parcelleId: p ? p.id : "", parcelleNom: p ? p.nom : "", horsParcelle: (lat != null && !p), essence: [], type: [], severite: "", note: "", date: isoJour(), auteur: user ? user.nom : "", cree: Date.now(), photos: [] };
  releveEnCours = r;
  // Si le GPS n'a pas encore de position, on la remplit automatiquement dès le premier point.
  if (lat == null) {
    const once = pos => { if (!releveEnCours || releveEnCours.id !== r.id) { retire(); return; } r.lat = +pos.lat.toFixed(6); r.lng = +pos.lng.toFixed(6); const pp = detecterParcelle(z, r.lat, r.lng); if (!r.parcelleId) { r.parcelleId = pp ? pp.id : ""; r.parcelleNom = pp ? pp.nom : ""; r.horsParcelle = !pp; } majPositionReleve(z, r); retire(); };
    const retire = () => { ecouteursGps = ecouteursGps.filter(f => f !== once); };
    ecouteursGps.push(once);
  }
  formReleve(z, null);
}
// Ouvre le formulaire d'un relevé (nouveau si obs absent, sinon édition).
async function formReleve(z, obs) {
  const isNew = !obs;
  let r;
  if (isNew) { r = releveEnCours; }
  else {
    const phs = (await dbAll("photos")).filter(x => x.obsId === obs.id);
    r = Object.assign({}, obs, { essence: [...(obs.essence || [])], type: [...(obs.type || [])], photos: phs.map(x => ({ id: x.id, blob: x.blob, url: URL.createObjectURL(x.blob), saved: true })) });
    releveEnCours = r;
  }
  rendreFormReleve(z, r, isNew);
}
function chipsSel(name, options, selected, multi) {
  return `<div class="chips-sel" data-chips="${name}" ${multi ? 'data-multi="1"' : ""}>${options.map(o => `<button type="button" class="chip-sel ${(multi ? selected.includes(o) : selected === o) ? "on" : ""}" data-v="${esc(o)}">${esc(o)}</button>`).join("")}</div>`;
}
function blocPositionHtml(z, r) {
  const pos = (r.lat != null) ? `📍 ${r.lat}, ${r.lng}` : "Position GPS en attente…";
  const opts = `<option value="">— Hors parcelle —</option>` + (z.parcelles || []).map(p => `<option value="${p.id}" ${p.id === r.parcelleId ? "selected" : ""}>${esc(p.nom || "Parcelle")}</option>`).join("");
  return `<div class="rel-pos-tete"><div><small>Parcelle détectée</small><select id="relParc">${opts}</select></div><button type="button" class="lien" id="relGps">📍 Reprendre la position</button></div><div class="rel-coord">${esc(pos)}</div>`;
}
function majPositionReleve(z, r) { const el = $("relPos"); if (el) el.innerHTML = blocPositionHtml(z, r); brancherPosition(z, r); }
function brancherPosition(z, r) {
  const sel = $("relParc");
  if (sel) sel.onchange = () => { const p = (z.parcelles || []).find(x => x.id === sel.value); r.parcelleId = p ? p.id : ""; r.parcelleNom = p ? p.nom : ""; r.horsParcelle = !p; };
  const g = $("relGps");
  if (g) g.onclick = () => {
    demarrerGps(false);
    if (!gpsPos) { toast("Position GPS pas encore connue, patientez quelques secondes", 1); return; }
    r.lat = +gpsPos.lat.toFixed(6); r.lng = +gpsPos.lng.toFixed(6);
    const p = detecterParcelle(z, r.lat, r.lng); r.parcelleId = p ? p.id : ""; r.parcelleNom = p ? p.nom : ""; r.horsParcelle = !p;
    majPositionReleve(z, r); toast(p ? "Parcelle : " + p.nom : "Position prise (hors parcelle)");
  };
}
function majPhotosReleve() {
  const el = $("relPhotos"); if (!el || !releveEnCours) return;
  const ph = releveEnCours.photos;
  el.innerHTML = ph.length ? ph.map((p, i) => `<div class="rel-vign"><img src="${p.url}" alt=""><button type="button" class="rel-vsup" data-vsup="${i}" aria-label="Supprimer">✕</button></div>`).join("") : `<p class="note">Aucune photo pour l'instant.</p>`;
  el.querySelectorAll("[data-vsup]").forEach(b => b.onclick = async () => {
    const i = +b.dataset.vsup, p = ph[i]; if (!p) return;
    if (p.saved) await dbDel("photos", p.id);
    ph.splice(i, 1); majPhotosReleve();
  });
}
function rendreFormReleve(z, r, isNew) {
  const h = `
    <button type="button" class="lien zone-retour" id="relRetour">‹ ${esc(z.nom || "Dossier")}</button>
    <div id="relPos" class="rel-pos">${blocPositionHtml(z, r)}</div>
    <h3>Photos</h3>
    <button class="btn btn1" id="relCam">📷 Prendre une photo</button>
    <div class="rel-photos" id="relPhotos"></div>
    <h3>Essence concernée</h3>${chipsSel("essence", ESSENCES_SUIVI, r.essence, true)}
    <h3>Type de dépérissement</h3>${chipsSel("type", TYPES_DEPER, r.type, true)}
    <h3>Sévérité</h3>${chipsSel("severite", SEVERITES, r.severite, false)}
    <h3>Description</h3>
    <textarea id="relNote" rows="4" placeholder="Observations : symptômes, proportion de tiges touchées, essences, accès, urgence d'intervention…">${esc(r.note || "")}</textarea>
    <label class="champ" style="margin-top:12px">Date du relevé<input id="relDate" type="date" value="${esc(r.date || isoJour())}"></label>
    <button class="btn btn1" id="relSave" style="margin-top:14px">💾 Enregistrer le relevé</button>
    ${isNew ? "" : `<button class="btn danger" id="relSup">Supprimer ce relevé</button>`}`;
  ouvrirSheet(isNew ? "Nouveau relevé" : "Relevé · " + (r.parcelleNom || ""), h, true);
  brancherPosition(z, r);
  majPhotosReleve();
  $("relRetour").onclick = () => { releveEnCours = null; ouvrirZone(z); };
  $("relCam").onclick = () => $("fichierObs").click();
  $("relDate").onchange = e => r.date = e.target.value;
  // Chips (essence, type, sévérité)
  $("sheetCorps").querySelectorAll(".chips-sel").forEach(g => g.querySelectorAll("[data-v]").forEach(b => b.onclick = () => {
    const name = g.dataset.chips, multi = g.dataset.multi, v = b.dataset.v;
    if (multi) { const arr = r[name]; const i = arr.indexOf(v); if (i >= 0) arr.splice(i, 1); else arr.push(v); b.classList.toggle("on"); }
    else { r[name] = r[name] === v ? "" : v; g.querySelectorAll("[data-v]").forEach(x => x.classList.toggle("on", x === b && r[name] === v)); }
  }));
  $("relSave").onclick = () => enregistrerReleve(z, r, isNew);
  if (!isNew) $("relSup").onclick = () => supprimerReleve(z, r);
}
async function enregistrerReleve(z, r, isNew) {
  r.note = ($("relNote").value || "").trim();
  r.date = $("relDate").value || r.date;
  if (!r.photos.length && !r.note && !r.type.length) { toast("Ajoutez au moins une photo ou une description", 1); return; }
  for (const ph of r.photos) if (!ph.saved) { await dbPut("photos", { id: ph.id, obsId: r.id, zoneId: z.id, module: z.module, nom: `${z.module}_${r.id.slice(0, 6)}_${ph.id.slice(0, 4)}.jpg`, blob: ph.blob, envoye: false }); ph.saved = true; }
  const obs = { id: r.id, module: z.module, zoneId: z.id, parcelleId: r.parcelleId, parcelleNom: r.parcelleNom, horsParcelle: !!r.horsParcelle, lat: r.lat, lng: r.lng, essence: r.essence, type: r.type, severite: r.severite, note: r.note, date: r.date, auteur: r.auteur, cree: r.cree || Date.now(), maj: Date.now(), nbPhotos: r.photos.length };
  await dbPut("observations", obs);
  const i = observations.findIndex(x => x.id === obs.id);
  if (i >= 0) observations[i] = obs; else observations.push(obs);
  releveEnCours = null;
  dessinerObs(z); ouvrirZone(z);
  toast("Relevé enregistré" + (isNew ? "" : " (modifié)"));
}
async function supprimerReleve(z, r) {
  if (!confirm("Supprimer ce relevé et ses photos ?")) return;
  for (const x of (await dbAll("photos")).filter(p => p.obsId === r.id)) await dbDel("photos", x.id);
  await dbDel("observations", r.id);
  observations = observations.filter(x => x.id !== r.id);
  releveEnCours = null;
  dessinerObs(z); ouvrirZone(z);
  toast("Relevé supprimé");
}
$("fichierObs").onchange = async e => {
  const files = [...e.target.files]; e.target.value = "";
  if (!releveEnCours) return;
  for (const f of files) { try { const blob = await reduirePhoto(f); releveEnCours.photos.push({ id: uuid(), blob, url: URL.createObjectURL(blob), saved: false }); } catch (_) { toast("Photo illisible", 1); } }
  majPhotosReleve();
};

// ---- Compte rendu IA (un par dossier) : relevés + photos → serveur Claude → document dans le Drive ----
const MAX_PHOTOS_IA = 2;       // photos par relevé envoyées à l'IA
const MAX_PHOTOS_TOTAL = 14;   // plafond global (coût + taille de l'envoi)
async function genererCompteRendu(z) {
  const os = obsDeZone(z);
  if (!os.length) { toast("Aucun relevé à synthétiser", 1); return; }
  if (!apiUrl || !user) { toast("Connexion requise pour générer le compte rendu", 1); return; }
  if (!confirm(`Générer le compte rendu IA pour « ${z.nom} » (${os.length} relevé(s)) ?\n\nL'IA analyse les photos et vos notes. Comptez 30 à 60 secondes.`)) return;
  const btn = $("zCR"); if (btn) { btn.disabled = true; btn.textContent = "⏳ Génération en cours… (30–60 s)"; }
  try {
    const toutesPhotos = (await dbAll("photos")).filter(p => p.module === z.module);
    let total = 0; const releves = [];
    for (const o of os.slice().reverse()) { // du plus ancien au plus récent
      const images = [];
      for (const ph of toutesPhotos.filter(p => p.obsId === o.id).slice(0, MAX_PHOTOS_IA)) {
        if (total >= MAX_PHOTOS_TOTAL) break;
        images.push(await b64(ph.blob)); total++;
      }
      releves.push({ parcelle: o.parcelleNom || "Hors parcelle", essence: o.essence || [], type: o.type || [], severite: o.severite || "", note: o.note || "", date: o.date || "", lat: o.lat, lng: o.lng, photos: images });
    }
    // Carte du compte rendu : fond ortho IGN + contours des parcelles + marqueurs des relevés
    const col = COUL_MODULE[z.module] || COUL_MODULE.sanitaire;
    const aContour = (z.parcelles || []).some(p => p.ring && p.ring.length >= 3);
    const aPoint = os.some(o => isFinite(o.lat) && isFinite(o.lng));
    const carte = (aContour || aPoint) ? await imageCarteCR(grp => {
      (z.parcelles || []).forEach(p => {
        if (!p.ring || p.ring.length < 3 || p.visible === false) return;
        const lay = L.polygon(ringVersLatLng(p.ring), { color: col.o, weight: 1.6, fillColor: col.c, fillOpacity: .2 }).addTo(grp);
        if (p.nom) lay.bindTooltip(esc(p.nom), { permanent: true, direction: "center", className: "cp-lbl", opacity: 1 });
      });
      os.forEach(o => {
        if (!isFinite(o.lat) || !isFinite(o.lng)) return;
        L.marker([o.lat, o.lng], { icon: L.divIcon({ className: "marq-obs", html: `<span class="mo-pin">${SVG_SAPIN_SEC}</span>`, iconSize: [28, 28], iconAnchor: [14, 26] }) }).addTo(grp);
      });
    }, [{ nom: "Parcelles suivies", c: col.c }, { nom: "Relevé de terrain", c: "#9c5a24" }]) : null;
    const r = await apiPost({
      action: "compte_rendu_ia", module: z.module, zoneId: z.id, carte,
      dossier: { nom: z.nom || "", proprietaire: z.proprietaire || "", commune: z.commune || "", auteur: z.auteur || (user ? user.nom : "") },
      releves
    });
    if (!r) { toast("Serveur injoignable — réessayez avec du réseau", 1); return; }
    if (r.error) {
      const msg = r.error === "cle_ia_absente" ? "Clé API non configurée sur le serveur (réglages Apps Script)"
        : /inconnue/i.test(r.error) ? "Fonction IA absente du serveur : redéployez le web app (nouvelle version)"
        : r.error === "ia_echec" ? "L'IA n'a pas répondu, réessayez dans un instant"
        : r.error === "doc_echec" ? "Document impossible à créer (voir journal Apps Script)"
        : "Erreur : " + r.error;
      toast(msg, 1); return;
    }
    if (r.url) { z.compteRenduUrl = r.url; z.maj = Date.now(); await dbPut("zones", z); toast("Compte rendu généré ✓"); }
    else toast("Compte rendu généré, mais lien non renvoyé", 1);
  } finally { if (zoneCourante === z) rendreZone(z); }
}

// ---- Compte rendu IA de PROSPECTION (module bois) : données du dossier + photos → serveur ----
async function compteRenduProspection(d) {
  if (!apiUrl || !user) { toast("Connexion requise pour générer le compte rendu", 1); return; }
  if (!d.enregistre) { toast("Enregistre d'abord le dossier", 1); return; }
  if (!confirm(`Générer le compte rendu IA de prospection pour « ${d.nom} » ?\n\nL'IA analyse les données et les photos. Comptez 30 à 60 secondes.`)) return;
  const btn = $("fCRIA"); if (btn) { btn.disabled = true; btn.textContent = "⏳ Génération en cours… (30–60 s)"; }
  try {
    const phs = (await dbAll("photos")).filter(x => x.dossierId === d.id).slice(0, MAX_PHOTOS_TOTAL);
    const photos = []; for (const x of phs) photos.push(await b64(x.blob));
    const parcelles = d.parcelles.map(p => {
      const src = peuplObj(d, p);
      return {
        nom: titreParcelle(p), contenance: p.contenance ? ha(p.contenance) : "", type: TYPES[typeDe(p)].l,
        nature: natureDe(d, p), essences: valeurLisibleDe(src, "essence"), traitement: valeurLisibleDe(src, "traitement"),
        diametre: valeurLisibleDe(src, "diametre"), qualite: valeurLisibleDe(src, "qualite"),
        sanitaire: valeurLisibleDe(src, "sanitaire"), couvert: valeurLisibleDe(src, "couvert"),
        zonage: (p.zonage || []).map(z => z.type).join(", ")
      };
    });
    const lis = lisibleDossier(d), surf = d.parcelles.reduce((s, p) => s + (p.contenance || 0), 0);
    // Carte du compte rendu : fond ortho IGN + contours des parcelles (façon QGIS)
    const carte = d.parcelles.some(p => p.geom) ? await imageCarteCR(grp => {
      d.parcelles.filter(p => p.geom).forEach(p => {
        const col = couleurParcelle(d, p);
        const lay = L.geoJSON(p.geom, { style: { color: col.o, weight: 1.4, fillColor: col.c, fillOpacity: .5 } }).addTo(grp);
        const lab = (sansZero(p.section) + " " + sansZero(p.numero)).trim();
        if (lab) lay.bindTooltip(lab, { permanent: true, direction: "center", className: "cp-lbl", opacity: 1 });
      });
    }, legendeProspection(d)) : null;
    const r = await apiPost({
      action: "compte_rendu_ia", module: "prospection", dossierId: d.id, dossierNom: d.nom, carte,
      dossierPros: {
        nom: d.nom, commune: [...new Set(d.parcelles.map(p => p.commune).filter(Boolean))].join(", "),
        proprietaires: proprietairesDe(d).join(", "), surface: ha(surf), lieu_dit: d.donnees.lieu_dit || "", auteur: d.auteur,
        exploitation: { pente: lis.pente, topo: lis.topo, exploitation: lis.exploitation, saison: lis.saison, desserte: lis.desserte },
        reglementation: { tonnage: lis.tonnage, periode: lis.periode, degel: lis.degel, autre: lis.regle_autre }
      },
      parcelles, photos
    });
    if (!r) { toast("Serveur injoignable — réessayez avec du réseau", 1); return; }
    if (r.error) {
      const msg = r.error === "cle_ia_absente" ? "Clé API non configurée sur le serveur"
        : /inconnue/i.test(r.error) ? "Fonction IA absente du serveur : redéployez le web app"
        : r.error === "ia_echec" ? "L'IA n'a pas répondu, réessayez dans un instant"
        : r.error === "doc_echec" ? "Document impossible à créer (voir journal Apps Script)"
        : "Erreur : " + r.error;
      toast(msg, 1); return;
    }
    if (r.url) { d.crIaUrl = r.url; await dbPut("dossiers", d); toast("Compte rendu généré ✓"); if (dossierCourant && dossierCourant.id === d.id) afficherDossier(); }
    else toast("Compte rendu généré, mais lien non renvoyé", 1);
  } finally { const b2 = $("fCRIA"); if (b2) { b2.disabled = false; b2.textContent = "📝 Compte rendu de prospection (IA)"; } }
}

// ---- Carte et couches -----------------------------------------
// Catalogue tire de la configuration publique de cartes.gouv.fr (Geoplateforme IGN).
const PATRINAT = "Données INPN / PatriNat (MNHN), diffusées par la Géoplateforme.";
const THEMES_COUCHES = ["Cadastre", "Forêt", "Urbanisme", "Natura 2000 et espaces protégés", "Relief", "Réseaux et limites"];
const FONDS = [
  { id: "ortho", nom: "Photographies aériennes", w: ["ORTHOIMAGERY.ORTHOPHOTOS", "normal", "image/jpeg", "PM_0_19"] },
  { id: "plan", nom: "Plan IGN", w: ["GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2", "normal", "image/png", "PM_0_19"] },
  { id: "irc", nom: "Infrarouge couleur", w: ["ORTHOIMAGERY.ORTHOPHOTOS.IRC", "normal", "image/jpeg", "PM_6_19"] },
  { id: "aucun", nom: "Aucun fond" }
];
if (CFG.ignScanKey) FONDS.splice(2, 0, { id: "scan", nom: "Carte IGN (SCAN 25)", w: ["GEOGRAPHICALGRIDSYSTEMS.MAPS", "normal", "image/jpeg", "PM_0_18"], base: GEOPF + "/private/wmts?apikey=" + encodeURIComponent(CFG.ignScanKey) + "&" });
const LEG = GEOPF + "/annexes/ressources/legendes/";
const legWms = n => GEOPF + "/wms-v/ows?service=WMS&version=1.3.0&request=GetLegendGraphic&format=image%2Fpng&width=20&height=20&layer=" + n;
const CATALOGUE = [
  // Cadastre
  { id: "cad_pci", t: 0, nom: "Parcelles cadastrales (PCI, à jour)", w: ["CADASTRALPARCELS.PARCELLAIRE_EXPRESS", "PCI vecteur", "image/png", "PM_0_19"], d: "Plan cadastral informatisé mis à jour chaque trimestre (Parcellaire Express). C'est la référence utilisée pour identifier les parcelles." },
  { id: "cad_1318", t: 0, nom: "Parcelles cadastrales 2013-2018", w: ["CADASTRALPARCELS.PARCELS", "bdparcellaire", "image/png", "PM_0_20"], d: "BD Parcellaire 2013-2018, issue des plans scannés et numériques, recalée sur la photo aérienne. C'est la couche « Cadastre » d'Iphigénie : souvent mieux calée en forêt de montagne." },
  { id: "cad_0813", t: 0, nom: "Parcelles cadastrales 2008-2013", w: ["CADASTRALPARCELS.HISTO.2008-2013.PARCELS", "bdparcellaire", "image/png", "PM_0_20"], d: "Ancienne édition de la BD Parcellaire, utile pour retrouver un ancien découpage." },
  { id: "cad_sect", t: 0, nom: "Sections cadastrales", w: ["CADASTRAL.PARCELS.SECTIONS", "normal", "image/png", "PM_13_18"], d: "Limites et lettres des sections (BD Parcellaire)." },
  { id: "cad_decal", t: 0, nom: "Décalage entre les deux cadastres", w: ["CADASTRALPARCELS.HEATMAP", "DECALAGE DE LA REPRESENTATION CADASTRALE", "image/png", "PM_6_18"], d: "Montre où le cadastre à jour (PCI) et la BD Parcellaire 2013-2018 divergent : plus la couleur est chaude, plus l'écart est fort.", leg: LEG + "CADASTRALPARCELS.HEATMAP-legend.png" },
  // Foret
  { id: "foret", t: 1, nom: "Forêts publiques", w: ["FORETS.PUBLIQUES", "FORETS PUBLIQUES ONF", "image/png", "PM_3_16"], d: "Forêts domaniales et non domaniales (communales, sectionales…) gérées par l'ONF.", leg: LEG + "onf_forets_publiques.png" },
  { id: "bdforet", t: 1, nom: "Carte forestière (BD Forêt V2)", w: ["LANDCOVER.FORESTINVENTORY.V2", "normal", "image/png", "PM_6_16"], d: "32 types de formations végétales (essences dominantes, structure).", leg: LEG + "LANDCOVER.FORESTINVENTORY.V2-legend.png" },
  { id: "masque", t: 1, nom: "Masque forêt 2021-2023", w: ["IGNF_MASQUE-FORET.2021-2023", "normal", "image/png", "PM_6_16"], d: "Surfaces boisées récentes, issues de la photo aérienne et du Lidar.", leg: LEG + "IGNF_MASQUE-FORET_2021-2023-legend.png" },
  { id: "anciennes", t: 1, nom: "Forêts anciennes", w: ["IGNF_FORETS-ANCIENNES", "normal", "image/png", "PM_6_16"], d: "Boisées depuis au moins le milieu du XIXe siècle (cartes d'état-major).", leg: LEG + "IGNF_FORETS-ANCIENNES-legend.png" },
  { id: "acc_porteur", t: 1, nom: "Accessibilité des forêts au porteur", w: ["IGNF_ACCESSIBILITE-PHYSIQUE-FORETS-PORTEUR", "normal", "image/png", "PM_6_16"], d: "Accessibilité physique des forêts au porteur forestier (pente, desserte, obstacles).", leg: LEG + "AccessFor.png" },
  { id: "acc_skidder", t: 1, nom: "Accessibilité des forêts au skidder", w: ["IGNF_ACCESSIBILITE-PHYSIQUE-FORETS-SKIDDER", "normal", "image/png", "PM_6_16"], d: "Accessibilité physique des forêts au débardage par skidder.", leg: LEG + "AccessFor.png" },
  { id: "regions_for", t: 1, nom: "Régions forestières nationales", w: ["LANDCOVER.FORESTAREAS", "normal", "image/png", "PM_6_16"], d: "Zones homogènes de types de forêt et de paysage (IGN)." },
  // Urbanisme (Geoportail de l'Urbanisme)
  { id: "du", t: 2, nom: "Documents d'urbanisme (PLU, POS, CC)", g: "du", d: "Emprise des documents d'urbanisme publiés : PLU, PLUi, POS, cartes communales." },
  { id: "urba", t: 2, nom: "Zonages (PLU, carte communale)", g: "zone_secteur", d: "Zones U, AU, A, N des PLU et secteurs des cartes communales." },
  { id: "presc", t: 2, nom: "Prescriptions (toutes)", g: "prescription", d: "Prescriptions des documents d'urbanisme : espaces boisés classés, éléments de paysage, emplacements réservés…" },
  { id: "ebc", t: 2, nom: "Espaces boisés classés (EBC)", g: "prescription", f: "typepsc='01'", d: "Seulement les espaces boisés classés (prescription de type 01). Tout défrichement y est interdit et les coupes peuvent être soumises à déclaration préalable." },
  { id: "infos", t: 2, nom: "Informations d'urbanisme", g: "info", d: "Périmètres d'information : droit de préemption, zones de risques, secteurs particuliers…" },
  { id: "sup", t: 2, nom: "Servitudes d'utilité publique", g: "sup", d: "Toutes catégories : captages d'eau (AS1), monuments historiques (AC1), forêts de protection (A7), lignes électriques (I4)…" },
  { id: "scot", t: 2, nom: "Schémas de cohérence territoriale (SCoT)", g: "scot", d: "Périmètres des SCoT." },
  { id: "psmv", t: 2, nom: "Plans de sauvegarde (PSMV)", g: "psmv", d: "Périmètres des plans de sauvegarde et de mise en valeur." },
  { id: "psmv_z", t: 2, nom: "Zonages des PSMV", g: "zone_secteur_psmv", d: "Zonages des plans de sauvegarde et de mise en valeur." },
  { id: "psmv_p", t: 2, nom: "Prescriptions des PSMV", g: "prescription_psmv", d: "Prescriptions des plans de sauvegarde et de mise en valeur." },
  { id: "psmv_i", t: 2, nom: "Informations des PSMV", g: "info_psmv", d: "Périmètres d'information des plans de sauvegarde." },
  { id: "du_emprise", t: 2, nom: "Emprise des documents (petite échelle)", g: "document", d: "Vue d'ensemble des communes couvertes, visible de loin." },
  // Natura 2000 et espaces proteges
  { id: "n2000_h", t: 3, nom: "Natura 2000 : Directive Habitats (ZSC, SIC)", p: "SIC" },
  { id: "n2000_o", t: 3, nom: "Natura 2000 : Directive Oiseaux (ZPS)", p: "ZPS" },
  { id: "znieff1", t: 3, nom: "ZNIEFF de type 1", p: "ZNIEFF1" },
  { id: "znieff2", t: 3, nom: "ZNIEFF de type 2", p: "ZNIEFF2" },
  { id: "pn", t: 3, nom: "Parcs nationaux", p: "PN" },
  { id: "ripn", t: 3, nom: "Réserves intégrales de parc national", p: "RIPN" },
  { id: "pnr", t: 3, nom: "Parcs naturels régionaux", p: "PNR" },
  { id: "rnn", t: 3, nom: "Réserves naturelles nationales", p: "RNN" },
  { id: "pprnn", t: 3, nom: "Périmètres de protection des réserves naturelles", p: "PPRNN" },
  { id: "rnr", t: 3, nom: "Réserves naturelles régionales", p: "RNR" },
  { id: "rb", t: 3, nom: "Réserves biologiques (ONF)", p: "RB" },
  { id: "rncfs", t: 3, nom: "Réserves nationales de chasse et de faune sauvage", p: "RNCFS" },
  { id: "apb", t: 3, nom: "Arrêtés de protection de biotope", p: "APB" },
  { id: "aphn", t: 3, nom: "Arrêtés de protection d'habitats naturels", p: "APHN" },
  { id: "apg", t: 3, nom: "Arrêtés de protection de géotope", p: "APG" },
  { id: "cen", t: 3, nom: "Sites des conservatoires d'espaces naturels", p: "CEN" },
  { id: "ramsar", t: 3, nom: "Zones humides Ramsar", p: "RAMSAR" },
  { id: "bios", t: 3, nom: "Réserves de biosphère", p: "BIOS" },
  { id: "inpg", t: 3, nom: "Patrimoine géologique (INPG)", p: "INPG" },
  { id: "geoparc", t: 3, nom: "Géoparcs", p: "GEOPARC" },
  { id: "rnc", t: 3, nom: "Réserves naturelles de Corse", p: "RNC" },
  { id: "cdl", t: 3, nom: "Conservatoire du littoral", p: "CDL" },
  // Relief
  { id: "pentes", t: 4, nom: "Carte des pentes (montagne)", w: ["GEOGRAPHICALGRIDSYSTEMS.SLOPES.MOUNTAIN", "normal", "image/png", "PM_0_17"], d: "Zones de pente supérieure à 30°, 35°, 40° et 45° (BD ALTI 5 m). Utile pour juger l'exploitabilité." },
  { id: "courbes", t: 4, nom: "Courbes de niveau", w: ["ELEVATION.CONTOUR.LINE", "normal", "image/png", "PM_6_18"], d: "Courbes de niveau issues du RGE ALTI." },
  { id: "estompage", t: 4, nom: "Estompage du relief", w: ["ELEVATION.ELEVATIONGRIDCOVERAGE.SHADOW", "estompage_grayscale", "image/png", "PM_0_15"], d: "Ombrage du relief, à superposer au plan ou à la photo." },
  { id: "estompage_hr", t: 4, nom: "Estompage haute résolution", w: ["IGNF_ELEVATION.ELEVATIONGRIDCOVERAGE.SHADOW", "normal", "image/png", "PM_6_17"], d: "Ombrage détaillé calculé sur le RGE ALTI : fait ressortir talwegs, pistes et ruptures de pente." },
  // Reseaux et limites
  { id: "hydro", t: 5, nom: "Réseau hydrographique", w: ["HYDROGRAPHY.HYDROGRAPHY", "normal", "image/png", "PM_6_18"], d: "Cours d'eau et plans d'eau (BD TOPO)." },
  { id: "routes", t: 5, nom: "Routes et chemins", w: ["TRANSPORTNETWORKS.ROADS", "normal", "image/png", "PM_6_18"], d: "Réseau routier, dont routes et chemins forestiers (BD TOPO)." },
  { id: "limites", t: 5, nom: "Limites administratives", w: ["LIMITES_ADMINISTRATIVES_EXPRESS.LATEST", "normal", "image/png", "PM_6_16"], d: "Limites des communes, départements et régions.", leg: LEG + "LIMITES_ADMINISTRATIVES_EXPRESS.LATEST-legend.png" }
];
CATALOGUE.forEach(c => {
  if (c.p) { c.w = ["Patrinat_" + c.p, "normal", "image/png", "PM_6_16"]; c.d = c.d || PATRINAT; }
  if (c.g) { c.leg = c.leg || legWms(c.g); c.zmin = c.zmin || (c.g === "document" ? 0 : 12); c.src = "Géoportail de l'Urbanisme"; }
  if (c.w) { const m = /PM_(\d+)_(\d+)/.exec(c.w[3]); c.zmin = c.zmin || +m[1]; c.zmax = +m[2]; }
  c.op = c.t === 0 ? 1 : c.t === 4 && c.id !== "courbes" ? .5 : .7;
  c.src = c.src || (c.p ? "INPN / PatriNat" : "IGN, Géoplateforme");
});
const DEF_COUCHE = id => CATALOGUE.find(c => c.id === id) || FONDS.find(c => c.id === id);

function wmts(layer, style, fmt, set, opts, base) {
  return L.tileLayer((base || GEOPF + "/wmts?") + "SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=" + layer + "&STYLE=" + encodeURIComponent(style) + "&TILEMATRIXSET=" + set + "&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}&FORMAT=" + fmt, Object.assign({ maxZoom: 22, attribution: "IGN-F/Géoplateforme" }, opts));
}
function gpu(layers, filtre) {
  const o = { layers, format: "image/png", transparent: true, version: "1.3.0", maxZoom: 22, maxNativeZoom: 20, attribution: "Géoportail de l'Urbanisme" };
  if (filtre) o.CQL_FILTER = filtre;
  return L.tileLayer.wms(GEOPF + "/wms-v/ows", o);
}
// Couche Leaflet creee a la premiere utilisation.
function coucheLeaflet(c, fond) {
  if (c.l) return c.l;
  if (c.g) {
    c.l = gpu(c.g, c.f);
    if (c.f) {
      // Si le serveur refuse le filtre, on affiche toutes les prescriptions plutot que rien.
      let bascule = false;
      c.l.on("tileerror", () => {
        if (bascule || !navigator.onLine) return; bascule = true;
        const actif = map.hasLayer(c.l); if (actif) map.removeLayer(c.l);
        c.l = gpu(c.g); c.secours = true; appliquerCouches();
        toast("EBC seuls indisponibles : toutes les prescriptions sont affichées (EBC en vert quadrillé)");
      });
    }
  } else {
    const [lay, style, fmt, set] = c.w, m = /PM_(\d+)_(\d+)/.exec(set);
    const o = { maxNativeZoom: +m[2], minNativeZoom: +m[1] };
    if (!fond && +m[1] > 0) o.minZoom = +m[1];
    c.l = wmts(lay, style, fmt, set, o, c.base);
    if (c.id === "cad_pci") {
      // Si le style attendu du cadastre etait refuse, on bascule sur le service WMS.
      let bascule = false;
      c.l.on("tileerror", () => {
        if (bascule || !navigator.onLine) return; bascule = true;
        const actif = map.hasLayer(c.l); if (actif) map.removeLayer(c.l);
        c.l = L.tileLayer.wms(GEOPF + "/wms-r/wms", { layers: "CADASTRALPARCELS.PARCELLAIRE_EXPRESS", format: "image/png", transparent: true, version: "1.3.0", maxZoom: 22, maxNativeZoom: 20 });
        appliquerCouches();
      });
    }
  }
  return c.l;
}
// Preferences : fond, couches affichees (la premiere est au-dessus), prospections de l'equipe.
function prefs() {
  let p = ls("pb6_couches", null);
  if (p) return p;
  const old = ls("pb5_couches", null);
  p = { fond: "ortho", actives: [{ id: "cad_1318", op: 1, vis: false }, { id: "cad_pci", op: 1, vis: true }], equipe: true };
  if (old) {
    const on = (k, d) => old[k] ? old[k].on : d, op = (k, d) => old[k] && old[k].op ? old[k].op : d;
    p.fond = on("sat", true) ? "ortho" : on("ign", false) ? "plan" : on("scan", false) && CFG.ignScanKey ? "scan" : "ortho";
    p.actives = [];
    [["presc", "presc"], ["infos", "infos"], ["urba", "urba"], ["foret", "foret"]].forEach(([a, b]) => { if (on(a, false)) p.actives.push({ id: b, op: op(a, .7), vis: true }); });
    p.actives.unshift({ id: "cad_1318", op: 1, vis: false }, { id: "cad_pci", op: op("cad", 1), vis: on("cad", true) });
    p.equipe = on("equipe", true);
  }
  lss("pb6_couches", p);
  return p;
}
function sauverPrefs(p) { lss("pb6_couches", p); appliquerCouches(); }
let fondActif = null;
function appliquerCouches() {
  if (!map) return;
  const p = prefs();
  const f = FONDS.find(x => x.id === p.fond) || FONDS[0];
  FONDS.forEach(x => { if (x.l && x !== f && map.hasLayer(x.l)) map.removeLayer(x.l); });
  if (f.w) { const l = coucheLeaflet(f, true); l.setZIndex(1); if (!map.hasLayer(l)) l.addTo(map); }
  fondActif = f;
  const vues = new Set();
  p.actives.forEach((a, i) => {
    const c = DEF_COUCHE(a.id); if (!c || !c.t && c.t !== 0) return;
    vues.add(c.id);
    const l = coucheLeaflet(c);
    if (a.vis) { if (!map.hasLayer(l)) l.addTo(map); l.setOpacity(a.op); l.setZIndex(10 + p.actives.length - i); }
    else if (map.hasLayer(l)) map.removeLayer(l);
  });
  CATALOGUE.forEach(c => { if (c.l && !vues.has(c.id) && map.hasLayer(c.l)) map.removeLayer(c.l); });
  if (p.equipe && !map.hasLayer(gProspections)) gProspections.addTo(map);
  if (!p.equipe && map.hasLayer(gProspections)) map.removeLayer(gProspections);
  const voirExc = p.exclues !== false;
  if (gExclues) { if (voirExc && !map.hasLayer(gExclues)) gExclues.addTo(map); if (!voirExc && map.hasLayer(gExclues)) map.removeLayer(gExclues); }
}

let gProspections, gAnnots, gTemp, gSel, gInitiales, gExclues, gZones, gObs, carteOk = false;
function initCarte() {
  if (carteOk) return; carteOk = true;
  const v = ls("pb5_vue", null);
  map = L.map("map", { zoomControl: false, attributionControl: true, doubleClickZoom: true, tap: false, maxZoom: 22 }).setView(v ? v.c : CFG.centre, v ? v.z : CFG.zoom);
  map.attributionControl.setPrefix("");
  gProspections = L.featureGroup(); gInitiales = L.featureGroup().addTo(gProspections);
  gAnnots = L.featureGroup().addTo(map); gTemp = L.featureGroup().addTo(map); gSel = L.featureGroup().addTo(map);
  gExclues = L.featureGroup();
  gZones = L.featureGroup().addTo(map); gObs = L.featureGroup().addTo(map);
  appliquerCouches();
  const zoomCls = () => $("map").classList.toggle("loin", map.getZoom() < 15);
  zoomCls();
  map.on("zoomend", zoomCls);
  map.on("moveend", () => lss("pb5_vue", { c: [map.getCenter().lat, map.getCenter().lng], z: map.getZoom() }));
  map.on("click", e => clicCarte(e.latlng));
  map.on("dragstart", () => { if (gpsSuit) { gpsSuit = false; majGpsBtn(); } });
  demarrerGps(false);
}

// ---- Panneau des couches (presentation inspiree de cartes.gouv.fr) ----
let ongletCouches = "mes", themeCat = -1, rechCat = "";
function vignette(f) {
  if (!f.w) return "";
  const z = 13, c = map.getCenter(), pt = map.project(c, z).divideBy(256).floor();
  return (f.base || GEOPF + "/wmts?") + "SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=" + f.w[0] + "&STYLE=" + encodeURIComponent(f.w[1]) + "&TILEMATRIXSET=" + f.w[3] + "&TILEMATRIX=" + z + "&TILEROW=" + pt.y + "&TILECOL=" + pt.x + "&FORMAT=" + f.w[2];
}
function panneauCouches() {
  const p = prefs();
  const onglets = `<div class="onglets"><button data-ong="mes" class="${ongletCouches === "mes" ? "on" : ""}">Mes couches <span class="nb">${p.actives.length}</span></button><button data-ong="cat" class="${ongletCouches === "cat" ? "on" : ""}">＋ Ajouter des couches</button></div>`;
  ouvrirSheet("Couches", onglets + `<div id="ongCorps"></div>`);
  $("sheetCorps").querySelectorAll("[data-ong]").forEach(b => b.onclick = () => { ongletCouches = b.dataset.ong; panneauCouches(); });
  if (ongletCouches === "mes") rendreMesCouches(); else rendreCatalogue();
}
function rendreMesCouches() {
  const p = prefs(), z = map.getZoom();
  let h = `<h3>Fond de carte</h3><div class="fonds">${FONDS.map(f => `<button data-fond="${f.id}" class="${p.fond === f.id ? "on" : ""}"><span class="vign">${f.w ? `<img src="${esc(vignette(f))}" alt="" loading="lazy" onerror="this.remove()">` : ""}</span>${esc(f.nom)}</button>`).join("")}</div>`;
  h += `<h3>Couches affichées</h3>`;
  h += `<div class="cl"><div class="cl-tete"><button class="oeil ${p.equipe ? "on" : ""}" data-eq aria-label="Afficher ou masquer">${p.equipe ? "👁" : "◌"}</button><div class="cl-nom">Prospections de l'équipe<small>Vos parcelles : contour de la couleur du type · Collègues : contour blanc et initiales (zoom proche)</small></div></div><div class="chips legende">${Object.values(TYPES).map(t => `<span class="chip-type" style="--c:${t.c}">${esc(t.l)}</span>`).join("")}</div></div>`;
  h += `<div class="cl"><div class="cl-tete"><button class="oeil ${p.exclues !== false ? "on" : ""}" data-exc aria-label="Afficher ou masquer">${p.exclues !== false ? "👁" : "◌"}</button><div class="cl-nom">Parcelles exclues<small>À ne pas prospecter (concurrent, sous contrat…) · en rouge ⛔</small></div></div></div>`;
  if (!p.actives.length) h += `<p class="note">Aucune couche. Ajoutez-en depuis l'onglet « Ajouter des couches ».</p>`;
  p.actives.forEach((a, i) => {
    const c = DEF_COUCHE(a.id); if (!c) return;
    const loin = z < c.zmin;
    h += `<div class="cl ${a.vis ? "" : "masquee"}"><div class="cl-tete"><button class="oeil ${a.vis ? "on" : ""}" data-vis="${i}" aria-label="Afficher ou masquer ${esc(c.nom)}">${a.vis ? "👁" : "◌"}</button><div class="cl-nom">${esc(c.nom)}<small>${esc(THEMES_COUCHES[c.t])}${loin && a.vis ? ` · <span class="relance">zoomez pour la voir</span>` : ""}</small></div>
      <button class="ic" data-haut="${i}" ${i ? "" : "disabled"} aria-label="Monter">▲</button><button class="ic" data-bas="${i}" ${i < p.actives.length - 1 ? "" : "disabled"} aria-label="Descendre">▼</button><button class="ic" data-inf="${esc(c.id)}" aria-label="Informations">ⓘ</button><button class="ic" data-sup="${i}" aria-label="Retirer">✕</button></div>
      <div class="cl-op"><span>Opacité</span><input type="range" min="10" max="100" step="5" value="${Math.round(a.op * 100)}" data-op="${i}" aria-label="Opacité ${esc(c.nom)}"><span>${Math.round(a.op * 100)} %</span></div></div>`;
  });
  h += `<button class="plus" id="cAjout">＋ Ajouter des couches</button>`;
  h += `<h3>Hors ligne</h3><button class="btn btn2" id="cHorsLigne">Préparer cette zone pour le hors ligne</button><p class="note" id="cHlInfo">Télécharge la zone affichée pour le fond et les couches visibles, hors urbanisme.</p>`;
  const corps = $("ongCorps"); corps.innerHTML = h;
  const maj = f => { const q = prefs(); f(q); sauverPrefs(q); rendreMesCouches(); };
  corps.querySelectorAll("[data-fond]").forEach(b => b.onclick = () => maj(q => { q.fond = b.dataset.fond; }));
  corps.querySelector("[data-eq]").onclick = () => maj(q => { q.equipe = !q.equipe; });
  corps.querySelector("[data-exc]").onclick = () => maj(q => { q.exclues = q.exclues === false; });
  corps.querySelectorAll("[data-vis]").forEach(b => b.onclick = () => maj(q => { const a = q.actives[+b.dataset.vis]; a.vis = !a.vis; }));
  corps.querySelectorAll("[data-haut]").forEach(b => b.onclick = () => maj(q => { const i = +b.dataset.haut; q.actives.splice(i - 1, 0, q.actives.splice(i, 1)[0]); }));
  corps.querySelectorAll("[data-bas]").forEach(b => b.onclick = () => maj(q => { const i = +b.dataset.bas; q.actives.splice(i + 1, 0, q.actives.splice(i, 1)[0]); }));
  corps.querySelectorAll("[data-sup]").forEach(b => b.onclick = () => maj(q => { q.actives.splice(+b.dataset.sup, 1); }));
  corps.querySelectorAll("[data-inf]").forEach(b => b.onclick = () => infoCouche(b.dataset.inf));
  corps.querySelectorAll("[data-op]").forEach(r => r.oninput = () => {
    const q = prefs(); q.actives[+r.dataset.op].op = r.value / 100; sauverPrefs(q);
    r.nextElementSibling.textContent = r.value + " %";
  });
  $("cAjout").onclick = () => { ongletCouches = "cat"; panneauCouches(); };
  $("cHorsLigne").onclick = prechargerZone;
}
function rendreCatalogue() {
  const corps = $("ongCorps");
  corps.innerHTML = `<input id="catRech" type="search" placeholder="Rechercher une couche (ex. EBC, pente, Natura…)" value="${esc(rechCat)}" autocomplete="off"><div class="filtres" id="catThemes">${["Tous"].concat(THEMES_COUCHES).map((t, i) => `<button data-th="${i - 1}" class="${themeCat === i - 1 ? "on" : ""}">${esc(t)}</button>`).join("")}</div><div id="catListe"></div>`;
  const liste = () => {
    const p = prefs(), ids = new Set(p.actives.map(a => a.id));
    const q = sansAccent(rechCat.trim().toLowerCase());
    let h = "";
    THEMES_COUCHES.forEach((t, ti) => {
      if (themeCat >= 0 && themeCat !== ti) return;
      const cs = CATALOGUE.filter(c => c.t === ti && (!q || sansAccent((c.nom + " " + (c.d || "") + " " + t).toLowerCase()).includes(q) || (q === "ebc" && c.id === "ebc")));
      if (!cs.length) return;
      h += `<h3>${esc(t)}</h3>` + cs.map(c => `<div class="cat"><div class="cl-nom">${esc(c.nom)}<small>${esc(c.p ? "" : c.d || "")}</small></div><button class="ic" data-inf="${c.id}" aria-label="Informations">ⓘ</button><button class="aj ${ids.has(c.id) ? "on" : ""}" data-aj="${c.id}">${ids.has(c.id) ? "✓ Affichée" : "＋ Ajouter"}</button></div>`).join("");
    });
    $("catListe").innerHTML = h || `<p class="note">Aucune couche ne correspond.</p>`;
    $("catListe").querySelectorAll("[data-aj]").forEach(b => b.onclick = () => {
      const q2 = prefs(), i = q2.actives.findIndex(a => a.id === b.dataset.aj);
      if (i >= 0) q2.actives.splice(i, 1);
      else { const c = DEF_COUCHE(b.dataset.aj); q2.actives.unshift({ id: c.id, op: c.op, vis: true }); toast(c.nom + " ajoutée" + (map.getZoom() < c.zmin ? " : zoomez pour la voir" : "")); }
      sauverPrefs(q2); liste();
      const nb = $("sheetCorps").querySelector(".onglets .nb"); if (nb) nb.textContent = q2.actives.length;
    });
    $("catListe").querySelectorAll("[data-inf]").forEach(b => b.onclick = () => infoCouche(b.dataset.inf));
  };
  $("catRech").oninput = e => { rechCat = e.target.value; liste(); };
  $("catThemes").querySelectorAll("[data-th]").forEach(b => b.onclick = () => { themeCat = +b.dataset.th; $("catThemes").querySelectorAll("button").forEach(x => x.classList.toggle("on", x === b)); liste(); });
  liste();
}
function infoCouche(id) {
  const c = DEF_COUCHE(id); if (!c) return;
  const ids = new Set(prefs().actives.map(a => a.id));
  let h = `<p>${esc(c.d || "")}</p>`;
  h += `<div class="ligne"><span>Thème</span><span>${esc(THEMES_COUCHES[c.t])}</span></div><div class="ligne"><span>Source</span><span>${esc(c.src)}</span></div>`;
  h += `<div class="ligne"><span>Visible</span><span>${c.zmin > 0 ? "à partir du zoom " + c.zmin + (map.getZoom() < c.zmin ? " (actuel : " + map.getZoom() + ")" : "") : "à toutes les échelles"}</span></div>`;
  if (c.g) h += `<p class="note">N'apparaît que pour les communes dont le document est publié sur le Géoportail de l'Urbanisme.</p>`;
  if (c.id === "ebc" && c.secours) h += `<div class="alerte">Le filtre EBC n'est pas accepté par le serveur : toutes les prescriptions sont affichées. Les EBC sont la trame verte quadrillée.</div>`;
  if (c.leg) h += `<h3>Légende</h3><img class="legende-img" src="${esc(c.leg)}" alt="Légende" onerror="this.replaceWith(Object.assign(document.createElement('p'),{className:'note',textContent:'Légende indisponible hors ligne.'}))">`;
  h += `<div class="boutons"><button class="btn" id="icAj">${ids.has(c.id) ? "Retirer de la carte" : "Ajouter à la carte"}</button><button class="btn btn2" id="icRet">Retour aux couches</button></div>`;
  ouvrirSheet(c.nom, h);
  $("icAj").onclick = () => {
    const q = prefs(), i = q.actives.findIndex(a => a.id === c.id);
    if (i >= 0) q.actives.splice(i, 1); else q.actives.unshift({ id: c.id, op: c.op, vis: true });
    sauverPrefs(q); ongletCouches = "mes"; panneauCouches();
  };
  $("icRet").onclick = panneauCouches;
}
async function prechargerZone() {
  const p = prefs();
  const couches = [fondActif].concat(p.actives.filter(a => a.vis).map(a => DEF_COUCHE(a.id))).filter(c => c && c.l && c.l._url && /GetTile/i.test(c.l._url));
  const b = map.getBounds(), z0 = map.getZoom(), urls = [];
  for (let z = z0; z <= Math.min(z0 + 3, 17); z++) {
    const nw = map.project(b.getNorthWest(), z).divideBy(256).floor(), se = map.project(b.getSouthEast(), z).divideBy(256).floor();
    for (let x = nw.x; x <= se.x; x++) for (let y = nw.y; y <= se.y; y++) couches.forEach(c => { if (z >= (c.zmin || 0) && z <= (c.zmax || 20)) urls.push(L.Util.template(c.l._url, { x, y, z, s: "" })); });
  }
  const info = $("cHlInfo");
  if (urls.length > 2500) { info.textContent = "Zone trop grande (" + urls.length + " images). Zoomez puis recommencez."; return; }
  let fait = 0, ko = 0;
  for (let i = 0; i < urls.length; i += 8) {
    await Promise.all(urls.slice(i, i + 8).map(u => fetch(u, { mode: "no-cors" }).catch(() => { ko++; })));
    fait = Math.min(i + 8, urls.length);
    if ($("cHlInfo")) $("cHlInfo").textContent = fait + " / " + urls.length;
  }
  if ($("cHlInfo")) $("cHlInfo").textContent = ko ? ko + " images non téléchargées : réessayez avec plus de réseau." : "Zone prête pour le hors ligne.";
}

// ---- Recherche (parcelle, lieu, coordonnees) ------------------
let ongletRech = "parcelle", communeRech = ls("pb6_commune", null);
function panneauRecherche() {
  const o = ongletRech;
  let h = `<div class="onglets"><button data-or="parcelle" class="${o === "parcelle" ? "on" : ""}">Parcelle</button><button data-or="lieu" class="${o === "lieu" ? "on" : ""}">Lieu, adresse</button><button data-or="coord" class="${o === "coord" ? "on" : ""}">Coordonnées</button></div>`;
  if (o === "parcelle") {
    h += `<label for="rCom">Commune (nom, code postal ou INSEE)</label><input id="rCom" autocomplete="off" placeholder="ex. Albertville" value="${communeRech ? esc(communeRech.nom + " (" + communeRech.dep + ")") : ""}"><div id="rComListe" class="propositions"></div>
      <div class="deux"><div><label for="rSec">Section</label><input id="rSec" autocapitalize="characters" maxlength="2" placeholder="ex. B ou AC"></div><div><label for="rNum">Numéro</label><input id="rNum" inputmode="numeric" maxlength="4" placeholder="ex. 123"></div></div>
      <details class="avance"><summary>Commune déléguée ou associée</summary><label for="rPre">Préfixe (3 chiffres, sinon 000)</label><input id="rPre" inputmode="numeric" maxlength="3" placeholder="000"></details>
      <button class="btn" id="rGo">Rechercher la parcelle</button><div id="rRes"></div>`;
  } else if (o === "lieu") {
    h += `<label for="rLieu">Lieu-dit, adresse, sommet, col…</label><input id="rLieu" type="search" autocomplete="off" placeholder="ex. Col de la Madeleine"><div id="rRes" class="propositions"></div>`;
  } else {
    h += `<p class="note">Degrés décimaux (WGS84, comme un GPS) : latitude puis longitude.</p><label for="rLL">Coordonnées</label><input id="rLL" inputmode="decimal" placeholder="ex. 45.6755, 6.3925"><button class="btn" id="rGo">Aller à ce point</button><div id="rRes"></div>`;
  }
  ouvrirSheet("Rechercher", h);
  $("sheetCorps").querySelectorAll("[data-or]").forEach(b => b.onclick = () => { ongletRech = b.dataset.or; panneauRecherche(); });
  if (o === "parcelle") initRechParcelle();
  if (o === "lieu") initRechLieu();
  if (o === "coord") {
    const go = () => {
      const m = /(-?\d+(?:[.,]\d+)?)\s*[,; ]\s*(-?\d+(?:[.,]\d+)?)/.exec($("rLL").value);
      const lat = m && +m[1].replace(",", "."), lng = m && +m[2].replace(",", ".");
      if (!m || Math.abs(lat) > 90 || Math.abs(lng) > 180) { $("rRes").innerHTML = `<p class="err">Format attendu : 45.6755, 6.3925</p>`; return; }
      allerA(L.latLng(lat, lng));
    };
    $("rGo").onclick = go; $("rLL").onkeydown = e => { if (e.key === "Enter") go(); };
    $("rLL").focus();
  }
}
function allerA(ll, zoom) {
  fermerSheet(); map.setView(ll, zoom || 17);
  gSel.clearLayers(); L.circleMarker(ll, { radius: 10, color: "#ffe14d", weight: 3, fillOpacity: .2, interactive: false }).addTo(gSel);
}
let rechT;
function initRechParcelle() {
  const inp = $("rCom"), liste = $("rComListe");
  inp.oninput = () => {
    clearTimeout(rechT); communeRech = null;
    const q = inp.value.trim(); if (q.length < 2) { liste.innerHTML = ""; return; }
    rechT = setTimeout(async () => {
      const f = "fields=nom,code,codeDepartement,codesPostaux&limit=12";
      const url = /^\d{5}$/.test(q) ? [`https://geo.api.gouv.fr/communes?code=${q}&${f}`, `https://geo.api.gouv.fr/communes?codePostal=${q}&${f}`] : [`https://geo.api.gouv.fr/communes?nom=${encodeURIComponent(q)}&boost=population&${f}`];
      let r = [];
      try { for (const u of url) r = r.concat(await getJson(u)); }
      catch (e) {
        // Service de secours : le géocodeur de la Géoplateforme (même service, fiable, que l'onglet Lieu).
        try {
          const num = /^\d{5}$/.test(q);
          const j = await getJson(`${GEOPF}/geocodage/search?q=${encodeURIComponent(q)}&type=municipality&limit=15`, 15000);
          r = (j.features || []).map(x => ({ nom: x.properties.city || x.properties.name, code: x.properties.citycode, codeDepartement: String(x.properties.citycode || "").slice(0, 2), codesPostaux: [x.properties.postcode].filter(Boolean) })).filter(c => c.code && (!num || c.code === q || c.codesPostaux.includes(q)));
        } catch (e2) { liste.innerHTML = `<p class="err">Recherche impossible : vérifiez votre connexion, puis réessayez.</p>`; return; }
      }
      // Doublons éventuels entre les deux sources.
      r = r.filter((c, i) => c.code && r.findIndex(x => x.code === c.code) === i);
      // Savoie et Haute-Savoie en premier.
      r.sort((a, b) => (/^7[34]$/.test(b.codeDepartement) ? 1 : 0) - (/^7[34]$/.test(a.codeDepartement) ? 1 : 0));
      liste.innerHTML = r.slice(0, 8).map((c, i) => `<button data-i="${i}">${esc(c.nom)} <small>${esc(c.codeDepartement)} · INSEE ${esc(c.code)}</small></button>`).join("") || `<p class="note">Aucune commune trouvée.</p>`;
      liste.querySelectorAll("[data-i]").forEach(b => b.onclick = () => {
        const c = r[+b.dataset.i]; communeRech = { nom: c.nom, insee: c.code, dep: c.codeDepartement }; lss("pb6_commune", communeRech);
        inp.value = c.nom + " (" + c.codeDepartement + ")"; liste.innerHTML = ""; $("rSec").focus();
      });
    }, 300);
  };
  const go = () => chercherParcelleCode();
  $("rGo").onclick = go;
  ["rSec", "rNum", "rPre"].forEach(i => $(i).onkeydown = e => { if (e.key === "Enter") go(); });
  if (!communeRech) inp.focus(); else $("rSec").focus();
}
async function chercherParcelleCode() {
  const res = $("rRes");
  if (!communeRech) { res.innerHTML = `<p class="err">Choisissez d'abord la commune dans la liste.</p>`; return; }
  const sec = $("rSec").value.trim().toUpperCase(), num = $("rNum").value.trim(), pre = $("rPre").value.trim();
  if (!/^[0-9A-Z]{1,2}$/.test(sec)) { res.innerHTML = `<p class="err">Section : 1 ou 2 caractères (ex. B, 0B ou AC).</p>`; return; }
  if (!/^\d{1,4}$/.test(num)) { res.innerHTML = `<p class="err">Numéro : 1 à 4 chiffres.</p>`; return; }
  if (pre && !/^\d{1,3}$/.test(pre)) { res.innerHTML = `<p class="err">Préfixe : 3 chiffres.</p>`; return; }
  res.innerHTML = `<p class="note">Recherche…</p>`;
  let q = `${APICARTO}/cadastre/parcelle?source_ign=PCI&code_insee=${communeRech.insee}&section=${sec.padStart(2, "0")}&numero=${num.padStart(4, "0")}`;
  if (pre) q += `&com_abs=${pre.padStart(3, "0")}`;
  let r;
  try { r = await getJson2(q); } catch (e) {
    // API Carto en panne : meme recherche sur le service cadastre de la Geoplateforme.
    let filtre = `code_insee='${communeRech.insee}' AND section='${sec.padStart(2, "0")}' AND numero='${num.padStart(4, "0")}'`;
    if (pre) filtre += ` AND com_abs='${pre.padStart(3, "0")}'`;
    try { r = await getJson(`${GEOPF}/wfs/ows?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature&TYPENAMES=CADASTRALPARCELS.PARCELLAIRE_EXPRESS:parcelle&OUTPUTFORMAT=application/json&COUNT=20&SRSNAME=EPSG:4326&CQL_FILTER=${encodeURIComponent(filtre)}`, 20000); }
    catch (e2) { res.innerHTML = `<p class="err">${esc(msgCadastre(e))}.</p>`; return; }
    const remettre = c => typeof c[0] === "number" ? (c[0] > c[1] ? [c[1], c[0]] : c) : c.map(remettre);
    (r.features || []).forEach(f => { if (f.geometry) f.geometry = { type: f.geometry.type, coordinates: remettre(f.geometry.coordinates) }; });
  }
  const fs = (r.features || []).filter(f => f.geometry);
  if (!fs.length) { res.innerHTML = `<p class="err">Parcelle ${esc(sec)} ${esc(num)} introuvable à ${esc(communeRech.nom)}. Vérifiez la section, ou indiquez le préfixe d'une commune déléguée.</p>`; return; }
  const ouvrir = f => {
    const b = L.geoJSON(f.geometry).getBounds();
    const p = depuisFeature(f, b.getCenter());
    map.fitBounds(b, { maxZoom: 18, padding: [30, 30] });
    montrerParcelle(p);
  };
  if (fs.length === 1) { ouvrir(fs[0]); return; }
  res.innerHTML = `<p class="note">${fs.length} parcelles portent ce numéro (communes déléguées) :</p>` + fs.map((f, i) => `<button class="dossier" data-i="${i}">${esc(f.properties.nom_com || communeRech.nom)} · préfixe ${esc(f.properties.com_abs || "000")} · ${esc(f.properties.section)} ${esc(f.properties.numero)}<small>${f.properties.contenance ? ha(f.properties.contenance) : ""}</small></button>`).join("");
  res.querySelectorAll("[data-i]").forEach(b => b.onclick = () => ouvrir(fs[+b.dataset.i]));
}
function initRechLieu() {
  const inp = $("rLieu"), res = $("rRes");
  inp.focus();
  inp.oninput = () => {
    clearTimeout(rechT);
    const q = inp.value.trim(); if (q.length < 3) { res.innerHTML = ""; return; }
    rechT = setTimeout(async () => {
      let r = [];
      try {
        const c = map.getCenter();
        const j = await getJson(`${GEOPF}/geocodage/completion/?text=${encodeURIComponent(q)}&type=PositionOfInterest,StreetAddress&maximumResponses=10&lonlat=${c.lng.toFixed(4)},${c.lat.toFixed(4)}`);
        r = (j.results || []).map(x => ({ nom: x.fulltext, type: x.kind || (x.poiType || [])[0] || "", ll: L.latLng(x.y, x.x) }));
      } catch (e) {
        try {
          const j = await getJson(`${GEOPF}/geocodage/search?q=${encodeURIComponent(q)}&limit=10`);
          r = (j.features || []).map(f => ({ nom: f.properties.label || f.properties.name, type: f.properties.type || "", ll: L.latLng(f.geometry.coordinates[1], f.geometry.coordinates[0]) }));
        } catch (e2) { res.innerHTML = `<p class="note">Recherche impossible sans réseau.</p>`; return; }
      }
      res.innerHTML = r.map((x, i) => `<button data-i="${i}">${esc(x.nom)}${x.type ? ` <small>${esc(x.type)}</small>` : ""}</button>`).join("") || `<p class="note">Aucun résultat.</p>`;
      res.querySelectorAll("[data-i]").forEach(b => b.onclick = () => allerA(r[+b.dataset.i].ll, 16));
    }, 350);
  };
}

// ---- GPS ------------------------------------------------------
let gpsPoint, gpsCercle, gpsPrec = null, ecouteursGps = [], collecteMoyen = null;
const classePrec = m => m == null ? "" : m <= 5 ? "ok" : m <= 12 ? "moy" : "bof";
function majGpsPrec() {
  const el = $("gpsPrec"); if (!el) return;
  // Le badge de précision ne s'affiche que quand l'outil Précision est actif (pour la délimitation).
  if (gpsPrec == null || gpsWatch === null || typeof outil === "undefined" || outil !== "precision") { el.hidden = true; return; }
  el.hidden = false;
  el.textContent = "📍 ±" + (gpsPrec < 10 ? gpsPrec.toFixed(1) : Math.round(gpsPrec)) + " m";
  el.className = "gpsprec " + classePrec(gpsPrec);
}
function demarrerGps(centrer) {
  if (!navigator.geolocation) { toast("GPS indisponible sur cet appareil", 1); return; }
  if (gpsWatch !== null) { if (centrer && gpsPos) map.setView(gpsPos, Math.max(map.getZoom(), 16)); return; }
  let premier = centrer;
  gpsWatch = navigator.geolocation.watchPosition(p => {
    gpsPos = L.latLng(p.coords.latitude, p.coords.longitude); gpsPrec = p.coords.accuracy;
    if (!gpsPoint) {
      gpsCercle = L.circle(gpsPos, { radius: gpsPrec, color: "#2f8cff", weight: 1, fillOpacity: .12, interactive: false }).addTo(map);
      gpsPoint = L.circleMarker(gpsPos, { radius: 8, color: "#fff", weight: 3, fillColor: "#2f8cff", fillOpacity: 1, interactive: false }).addTo(map);
    } else { gpsPoint.setLatLng(gpsPos); gpsCercle.setLatLng(gpsPos).setRadius(gpsPrec); }
    majGpsPrec();
    if (premier || gpsSuit) { map.setView(gpsPos, premier ? Math.max(map.getZoom(), 16) : map.getZoom()); premier = false; }
    ecouteursGps.forEach(f => f(gpsPos, gpsPrec));
  }, e => {
    // Un signal perdu en foret ne coupe pas le suivi : seul un refus l'arrete.
    if (e.code === 1) {
      toast("Autorisez la localisation pour voir votre position", 1);
      navigator.geolocation.clearWatch(gpsWatch); gpsWatch = null; majGpsPrec();
    }
  }, { enableHighAccuracy: true, maximumAge: 0, timeout: 30000 });
}
// Point moyen : moyenne pondered de plusieurs mesures GPS en restant immobile (pour viser une borne).
function moyennePts(pts) {
  let sw = 0, la = 0, ln = 0, sa = 0;
  pts.forEach(p => { sw += p.w; la += p.lat * p.w; ln += p.lng * p.w; sa += p.acc; });
  const lat = la / sw, lng = ln / sw;
  let d2 = 0; pts.forEach(p => { const dx = (p.lng - lng) * 111320 * Math.cos(lat * Math.PI / 180), dy = (p.lat - lat) * 111320; d2 += dx * dx + dy * dy; });
  const ec = pts.length > 1 ? Math.sqrt(d2 / pts.length) : sa / pts.length;
  const prec = Math.max(0.3, Math.min(ec, (sa / pts.length) / Math.sqrt(pts.length)));
  return { lat, lng, prec, n: pts.length };
}
function majPointMoyen() {
  const c = collecteMoyen; if (!c) return;
  const m = c.cur;
  bandeau(m ? `Point moyen : <b>${m.n} mesure(s)</b> · précision ≈ <b>±${m.prec.toFixed(1)} m</b>. Restez immobile.` : "Acquisition… restez immobile, bras tendu vers le ciel dégagé.", [["Enregistrer le point", finirPointMoyen], ["Annuler", annulerPointMoyen]]);
}
function demarrerPointMoyen() {
  if (collecteMoyen) return;
  demarrerGps(false);
  collecteMoyen = { pts: [], halo: L.circleMarker(gpsPos || map.getCenter(), { radius: 6, color: "#111", weight: 2, fillColor: "#ffe14d", fillOpacity: 1, interactive: false }).addTo(gTemp) };
  collecteMoyen.ecoute = (p, prec) => {
    const c = collecteMoyen; if (!c || prec > 30) return;
    c.pts.push({ lat: p.lat, lng: p.lng, w: 1 / (prec * prec), acc: prec });
    c.cur = moyennePts(c.pts); c.halo.setLatLng([c.cur.lat, c.cur.lng]); majPointMoyen();
  };
  ecouteursGps.push(collecteMoyen.ecoute);
  majPointMoyen();
}
async function finirPointMoyen() {
  const c = collecteMoyen; if (!c || !c.cur) { toast("Pas encore assez de mesures, patientez quelques secondes", 1); return; }
  const m = c.cur; annulerPointMoyen();
  const nom = prompt("Nom du repère (point moyen)", "Borne " + new Date().toLocaleDateString("fr-FR"));
  if (nom === null) return;
  await ajouterAnnot("repere", nom, [[+m.lat.toFixed(7), +m.lng.toFixed(7)]], `moyenne de ${m.n} mesures · ±${m.prec.toFixed(1)} m`);
}
function annulerPointMoyen() {
  const c = collecteMoyen; if (!c) return;
  ecouteursGps = ecouteursGps.filter(f => f !== c.ecoute);
  if (c.halo) gTemp.removeLayer(c.halo);
  collecteMoyen = null;
}
function majGpsBtn() { $("btnGps").classList.toggle("on", gpsSuit); }
$("btnGps").onclick = () => { gpsSuit = !gpsSuit; majGpsBtn(); demarrerGps(true); if (gpsSuit && gpsPos) map.setView(gpsPos, Math.max(map.getZoom(), 16)); };

// ---- Guidage vers une borne (distance + direction en direct) ----
let guideActif = null, attenteCible = false, capAppareil = null, orientListener = null;
function cap(a, b) {
  const r = Math.PI / 180, φ1 = a.lat * r, φ2 = b.lat * r, Δλ = (b.lng - a.lng) * r;
  const y = Math.sin(Δλ) * Math.cos(φ2), x = Math.cos(φ1) * Math.sin(φ2) - Math.sin(φ1) * Math.cos(φ2) * Math.cos(Δλ);
  return (Math.atan2(y, x) * 180 / Math.PI + 360) % 360;
}
const CARDINAUX = ["N", "NE", "E", "SE", "S", "SO", "O", "NO"];
const cardinal = d => CARDINAUX[Math.round(d / 45) % 8];
function demarrerBoussole() {
  if (orientListener) return;
  const h = e => { let c = (typeof e.webkitCompassHeading === "number") ? e.webkitCompassHeading : (e.absolute && typeof e.alpha === "number") ? (360 - e.alpha) : null; if (c != null) { capAppareil = c; majGuidage(); } };
  try {
    if (typeof DeviceOrientationEvent !== "undefined" && typeof DeviceOrientationEvent.requestPermission === "function") {
      DeviceOrientationEvent.requestPermission().then(res => { if (res === "granted") { orientListener = h; addEventListener("deviceorientation", h, true); } }).catch(() => {});
    } else if (typeof DeviceOrientationEvent !== "undefined") {
      orientListener = h; addEventListener("deviceorientationabsolute", h, true); addEventListener("deviceorientation", h, true);
    }
  } catch (e) {}
}
function arreterBoussole() {
  if (orientListener) { removeEventListener("deviceorientation", orientListener, true); removeEventListener("deviceorientationabsolute", orientListener, true); orientListener = null; }
  capAppareil = null;
}
function choisirCibleGuidage() {
  demarrerGps(false); demarrerBoussole();
  const reps = annots.filter(a => a.type === "repere");
  const liste = (gpsPos ? reps.map(a => ({ a, d: gpsPos.distanceTo(L.latLng(a.pts[0][0], a.pts[0][1])) })).sort((x, y) => x.d - y.d) : reps.map(a => ({ a, d: null })));
  const corps = `<p class="note">Choisissez la borne à rejoindre, ou touchez la carte pour viser un point libre.</p>`
    + (reps.length ? liste.map(({ a, d }) => `<button class="btn btn2" data-cible="${esc(a.id)}" style="text-align:left;margin-bottom:6px">📌 ${esc(a.nom)}${d != null ? ` · <b>${fmtLong(d)}</b>` : ""}</button>`).join("")
      : `<p class="note">Aucune borne enregistrée pour l'instant. Touchez la carte pour viser un point, ou marquez d'abord une borne avec le point moyen.</p>`);
  ouvrirSheet("Me guider vers une borne", corps);
  $("sheetCorps").querySelectorAll("[data-cible]").forEach(b => b.onclick = () => { const a = annots.find(x => x.id === b.dataset.cible); lancerGuidage(L.latLng(a.pts[0][0], a.pts[0][1]), a.nom); });
  attenteCible = true;
  bandeau("Touchez une borne dans la liste, ou touchez la carte pour viser un point.");
}
function definirCibleGuidage(ll) { lancerGuidage(ll, "Point visé"); }
function lancerGuidage(cible, nom) {
  arreterGuidage(true); fermerSheet(); bandeau(null); attenteCible = false;
  const marq = L.marker(cible, { icon: L.divIcon({ className: "cible-borne", html: "🎯", iconSize: [30, 30], iconAnchor: [15, 15] }), interactive: false }).addTo(gTemp);
  const ligne = L.polyline([gpsPos || cible, cible], { color: "#ffe14d", weight: 3, dashArray: "8 6", interactive: false }).addTo(gTemp);
  guideActif = { cible, nom, marq, ligne, ecoute: () => majGuidage() };
  ecouteursGps.push(guideActif.ecoute);
  $("guidage").hidden = false;
  $("gFin").onclick = () => { arreterGuidage(); choisirOutil("info"); };
  majGuidage();
}
function majGuidage() {
  const g = guideActif; if (!g) return;
  if (gpsPos) g.ligne.setLatLngs([gpsPos, g.cible]);
  const d = gpsPos ? gpsPos.distanceTo(g.cible) : null, brg = gpsPos ? cap(gpsPos, g.cible) : 0;
  $("gNom").textContent = g.nom;
  $("gDist").textContent = d == null ? "—" : (d < 1000 ? (d < 10 ? d.toFixed(1) : Math.round(d)) + " m" : fmtLong(d));
  $("gCap").textContent = gpsPos ? `cap ${cardinal(brg)} (${Math.round(brg)}°)${gpsPrec != null ? ` · GPS ±${Math.round(gpsPrec)} m` : ""}` : "position en attente…";
  $("gFleche").style.transform = `rotate(${brg - (capAppareil != null ? capAppareil : 0)}deg)`;
  const proche = d != null && d <= 3;
  $("guidage").classList.toggle("proche", proche);
  if (proche && !g.vibre) { g.vibre = true; if (navigator.vibrate) navigator.vibrate([120, 60, 120]); }
  if (d != null && d > 6) g.vibre = false;
}
function arreterGuidage(silencieux) {
  const g = guideActif;
  if (g) { ecouteursGps = ecouteursGps.filter(f => f !== g.ecoute); if (g.marq) gTemp.removeLayer(g.marq); if (g.ligne) gTemp.removeLayer(g.ligne); }
  guideActif = null; attenteCible = false;
  const el = $("guidage"); if (el) el.hidden = true;
  if (!silencieux) arreterBoussole();
}

// ---- Cadenas et outils ----------------------------------------
function verrouiller() {
  if (outil === "trace" && traceActive) arreterTrace();
  choisirOutil(null); enAjout = false;
  document.body.classList.add("locked"); $("outils").hidden = true; $("cadIcone").textContent = "🔒";
  $("cadenas").setAttribute("aria-label", "Déverrouiller la saisie");
  bandeau(null);
  if (dossierCourant) { dossierCourant = null; fermerSheet(); }
}
$("cadenas").onclick = () => {
  if (document.body.classList.contains("locked")) {
    document.body.classList.remove("locked"); $("outils").hidden = false; $("cadIcone").textContent = "🔓";
    $("cadenas").setAttribute("aria-label", "Verrouiller la saisie");
    choisirOutil("info");
  } else verrouiller();
};
document.querySelectorAll("[data-outil]").forEach(b => b.onclick = () => choisirOutil(b.dataset.outil));
function bandeau(txt, boutons) {
  const b = $("bandeau");
  if (!txt) { b.hidden = true; b.innerHTML = ""; return; }
  b.hidden = false; b.innerHTML = `<div class="txt">${txt}</div>`;
  (boutons || []).forEach(([l, f]) => { const x = document.createElement("button"); x.textContent = l; x.onclick = f; b.appendChild(x); });
}
function choisirOutil(o) {
  if (outil === "trace" && traceActive && o !== "trace") { toast("Arrêtez d'abord la trace en cours", 1); return; }
  annulerPointMoyen(); arreterGuidage();
  outil = o; gTemp.clearLayers(); ptsDessin = []; enAjout = false; bandeau(null); majGpsPrec();
  document.querySelectorAll("[data-outil]").forEach(b => b.classList.toggle("on", b.dataset.outil === o));
  if (o !== "info" && o !== "saisie") gSel.clearLayers();
  if (!map) return;
  map.doubleClickZoom[o === "mesure" || o === "polygone" ? "disable" : "enable"]();
  if (o === "mesure") { fermerSheet(); majMesure(); }
  if (o === "polygone") { fermerSheet(); majPolygone(); }
  if (o === "repere") { fermerSheet(); outilRepere(); }
  if (o === "precision") { outilPrecision(); }
  if (o === "trace") { fermerSheet(); majTrace(); }
  if (o === "info") bandeau("Touchez une parcelle pour voir ses informations.");
  if (o === "exclure") { fermerSheet(); bandeau("Touchez une parcelle à exclure (à ne pas prospecter)."); }
  if (o === "saisie") demarrerSaisie();
}
function clicCarte(ll) {
  if (document.body.classList.contains("locked")) return;
  if (outil === "info") infosParcelle(ll);
  else if (outil === "mesure") { ptsDessin.push(ll); majMesure(); }
  else if (outil === "polygone") { ptsDessin.push(ll); majPolygone(); }
  else if (outil === "exclure") exclureParcelle(ll);
  else if (outil === "precision" && attenteCible) definirCibleGuidage(ll);
  else if (outil === "saisie") choixParcelleSaisie(ll);
}

// ---- Geometrie ------------------------------------------------
let ptsDessin = [];
function longueur(p) { let t = 0; for (let i = 1; i < p.length; i++) t += L.latLng(p[i - 1]).distanceTo(p[i]); return t; }
function surface(p) {
  if (p.length < 3) return 0;
  const R = 6378137, r = Math.PI / 180; let s = 0;
  for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += (b.lng - a.lng) * r * (2 + Math.sin(a.lat * r) + Math.sin(b.lat * r)); }
  return Math.abs(s * R * R / 2);
}
const fmtLong = m => m >= 1000 ? (m / 1000).toLocaleString("fr-FR", { maximumFractionDigits: 2 }) + " km" : Math.round(m) + " m";
const fmtSurf = m => m >= 10000 ? (m / 10000).toLocaleString("fr-FR", { maximumFractionDigits: 2 }) + " ha" : Math.round(m) + " m²";
function dessinTemp(ferme) {
  gTemp.clearLayers();
  ptsDessin.forEach(p => L.circleMarker(p, { radius: 5, color: "#fff", weight: 2, fillColor: "#e67e22", fillOpacity: 1, interactive: false }).addTo(gTemp));
  if (ptsDessin.length > 1) (ferme && ptsDessin.length > 2 ? L.polygon : L.polyline)(ptsDessin, { color: "#e67e22", weight: 3, interactive: false }).addTo(gTemp);
}
function majMesure() {
  dessinTemp(true);
  const l = longueur(ptsDessin), s = surface(ptsDessin);
  bandeau(ptsDessin.length ? `<b>${fmtLong(l)}</b>${s ? " · surface <b>" + fmtSurf(s) + "</b>" : ""}` : "Touchez la carte pour mesurer.", [["Annuler le point", () => { ptsDessin.pop(); majMesure(); }], ["Effacer", () => { ptsDessin = []; majMesure(); }]]);
}
function majPolygone() {
  dessinTemp(true);
  const s = surface(ptsDessin);
  bandeau(ptsDessin.length ? `${ptsDessin.length} point(s)${s ? " · <b>" + fmtSurf(s) + "</b>" : ""}` : "Touchez la carte pour tracer le polygone.", [["Annuler le point", () => { ptsDessin.pop(); majPolygone(); }], ["Terminer", finirPolygone]]);
}
async function finirPolygone() {
  if (ptsDessin.length < 3) { toast("Il faut au moins 3 points", 1); return; }
  const nom = prompt("Nom du polygone", "Polygone " + new Date().toLocaleDateString("fr-FR"));
  if (nom === null) return;
  await ajouterAnnot("polygone", nom, ptsDessin.map(p => [+p.lat.toFixed(6), +p.lng.toFixed(6)]), fmtSurf(surface(ptsDessin)));
  ptsDessin = []; majPolygone();
}
async function outilRepere() {
  const finir = async () => {
    if (!gpsPos) { toast("Position GPS pas encore connue", 1); return; }
    const nom = prompt("Nom du repère", "Repère " + new Date().toLocaleDateString("fr-FR"));
    if (nom === null) return;
    await ajouterAnnot("repere", nom, [[+gpsPos.lat.toFixed(6), +gpsPos.lng.toFixed(6)]], gpsPrec != null ? "±" + Math.round(gpsPrec) + " m" : "");
  };
  demarrerGps(false);
  bandeau("Repère rapide à votre position. Pour une borne précise, utilisez l'outil <b>🎯 Précision</b>.", [["Poser ici", finir]]);
}
// ---- Outil Précision : point moyen (marquer une borne) + guidage (retrouver une borne) ----
function outilPrecision() {
  demarrerGps(false);
  ouvrirSheet("Précision & bornes", `<p class="note">Votre position reste toujours affichée sur la carte. Ici, les outils précis pour la délimitation.</p>`
    + `<button class="btn btn2" id="pMoyen" style="text-align:left">📍 Marquer une borne — <b>point moyen</b><br><small>Restez immobile : l'appli moyenne plusieurs mesures pour un point plus sûr.</small></button>`
    + `<button class="btn btn2" id="pGuide" style="text-align:left;margin-top:8px">🧭 Me guider vers une borne<br><small>Choisissez une borne enregistrée : distance et direction en direct.</small></button>`);
  $("pMoyen").onclick = () => { fermerSheet(); demarrerPointMoyen(); };
  $("pGuide").onclick = () => choisirCibleGuidage();
}
let traceActive = null, verrouEcran = null;
function majTrace() {
  if (traceActive) bandeau(`Enregistrement : <b>${fmtLong(longueur(traceActive.pts))}</b>. Gardez l'appli ouverte et l'écran allumé.`, [["Arrêter", arreterTrace]]);
  else bandeau("Enregistrez votre parcours GPS.", [["Démarrer la trace", demarrerTrace]]);
}
async function demarrerTrace() {
  demarrerGps(false);
  traceActive = { pts: gpsPos ? [gpsPos] : [], ligne: L.polyline([], { color: "#e74c3c", weight: 4, interactive: false }).addTo(gTemp) };
  traceActive.ecoute = (p, prec) => {
    const t = traceActive; if (!t || prec > 50) return;
    const d = t.pts[t.pts.length - 1];
    if (!d || d.distanceTo(p) >= 5) { t.pts.push(p); t.ligne.setLatLngs(t.pts); majTrace(); }
  };
  ecouteursGps.push(traceActive.ecoute);
  try { if (navigator.wakeLock) verrouEcran = await navigator.wakeLock.request("screen"); } catch (e) {}
  majTrace();
}
async function arreterTrace() {
  const t = traceActive; traceActive = null;
  ecouteursGps = ecouteursGps.filter(f => f !== t.ecoute);
  try { if (verrouEcran) await verrouEcran.release(); } catch (e) {} verrouEcran = null;
  gTemp.clearLayers();
  if (t.pts.length > 1) {
    const nom = prompt("Nom de la trace", "Trace " + new Date().toLocaleDateString("fr-FR"));
    if (nom !== null) await ajouterAnnot("trace", nom, t.pts.map(p => [+p.lat.toFixed(6), +p.lng.toFixed(6)]), fmtLong(longueur(t.pts)));
  } else toast("Trace trop courte, non enregistrée", 1);
  if (outil === "trace") majTrace();
}
async function creerAnnot(type, nom, pts, mesure) {
  const a = { id: uuid(), type, nom, pts, mesure, auteur: user.nom, date: new Date().toLocaleDateString("fr-FR") };
  annots.push(a); await dbPut("annots", a); enfiler({ action: "save_annot", data: a });
  return a;
}
async function ajouterAnnot(type, nom, pts, mesure) {
  await creerAnnot(type, nom, pts, mesure); dessinerAnnots();
  toast("Enregistré : " + nom);
}
function dessinerAnnots() {
  if (!gAnnots) return;
  gAnnots.clearLayers();
  annots.forEach(a => {
    const lat = a.pts.map(p => L.latLng(p[0], p[1]));
    const couche = a.type === "repere" ? L.marker(lat[0], { icon: L.divIcon({ html: "📌", className: "", iconSize: [24, 24], iconAnchor: [6, 22] }) })
      : a.type === "trace" ? L.polyline(lat, { color: "#e74c3c", weight: 3 })
      : L.polygon(lat, { color: "#ff9f1c", weight: 2, fillOpacity: .15 });
    couche.on("click", e => {
      L.DomEvent.stopPropagation(e);
      const verrou = document.body.classList.contains("locked");
      ouvrirSheet(a.nom, `<div class="ligne"><span>Type</span><span>${esc(a.type)}</span></div>${a.mesure ? `<div class="ligne"><span>Mesure</span><span>${esc(a.mesure)}</span></div>` : ""}<div class="ligne"><span>Par</span><span>${esc(a.auteur)} · ${esc(a.date)}</span></div>${a.type === "repere" ? `<div class="ligne"><span>Coordonnées</span><span>${a.pts[0][0]}, ${a.pts[0][1]}</span></div>` : ""}${verrou ? "" : `<button class="btn danger" id="aSup">Supprimer</button>`}`);
      if (!verrou) $("aSup").onclick = async () => {
        if (!confirm("Supprimer « " + a.nom + " » ?")) return;
        annots = annots.filter(x => x.id !== a.id); await dbDel("annots", a.id); dessinerAnnots(); fermerSheet();
        enfiler({ action: "delete_annot", id: a.id });
      };
    });
    couche.addTo(gAnnots);
  });
}

// ---- Parcelles exclues (couche partagee entretenue par l'equipe) ----
// Parcelles a ne pas prospecter (concurrent, deja sous contrat, proprietaire oppose...).
const MOTIFS_EXCL = ["Gérée par un concurrent", "Déjà sous contrat / mandat", "Propriétaire opposé", "Déjà prospectée", "Autre"];
const COUL_EXCL = { c: "#e3342f", o: "#8f1511" };
function exclueDe(idu) { return exclues.find(x => x.idu === idu) || null; }
function titreExclue(x) { return (x.commune ? x.commune + " · " : "") + (x.section || x.numero ? sansZero(x.section) + " " + sansZero(x.numero) : "parcelle"); }
function dessinerExclues() {
  if (!gExclues) return;
  gExclues.clearLayers();
  exclues.forEach(x => {
    const centre = x.geom ? L.geoJSON(x.geom).getBounds().getCenter() : L.latLng(x.lat, x.lng);
    if (x.geom) L.geoJSON(x.geom, { style: { color: COUL_EXCL.o, weight: 2.5, dashArray: "6 4", fillColor: COUL_EXCL.c, fillOpacity: .35 }, interactive: false }).addTo(gExclues);
    else L.circleMarker([x.lat, x.lng], { radius: 9, color: COUL_EXCL.o, weight: 2.5, dashArray: "6 4", fillColor: COUL_EXCL.c, fillOpacity: .5, interactive: false }).addTo(gExclues);
    L.marker(centre, { interactive: false, keyboard: false, icon: L.divIcon({ className: "marq-exclue", html: "⛔", iconSize: [0, 0] }) }).addTo(gExclues);
  });
}
// Formulaire d'exclusion : choix du motif et precision libre.
function ouvrirExclusion(p, exist) {
  const ex = exist || exclueDe(p.idu);
  let motif = ex ? ex.motif : MOTIFS_EXCL[0];
  const chips = MOTIFS_EXCL.map(m => `<button type="button" class="chip-motif ${m === motif ? "on" : ""}" data-motif="${esc(m)}">${esc(m)}</button>`).join("");
  ouvrirSheet(ex ? "Modifier la parcelle exclue" : "Exclure une parcelle",
    `<div class="ligne"><span>Parcelle</span><span>${esc(titreExclue(ex || p))}</span></div>`
    + `<p class="note">Elle apparaîtra en rouge ⛔ et sera signalée avant toute saisie, pour toute l'équipe.</p>`
    + `<h3>Motif</h3><div class="chips motifs" id="exMotifs">${chips}</div>`
    + `<label for="exNote" style="display:block;margin-top:10px">Précision (facultatif)</label><textarea id="exNote" rows="2" placeholder="Ex. nom du concurrent, détail…">${esc(ex ? ex.note : "")}</textarea>`
    + `<button class="btn danger" id="exOk">${ex ? "Enregistrer" : "⛔ Exclure cette parcelle"}</button>`
    + (ex ? `<button class="btn btn2" id="exDel">Retirer des parcelles exclues</button>` : ""));
  $("exMotifs").querySelectorAll("[data-motif]").forEach(b => b.onclick = () => {
    motif = b.dataset.motif; $("exMotifs").querySelectorAll("[data-motif]").forEach(x => x.classList.toggle("on", x === b));
  });
  $("exOk").onclick = () => enregistrerExclusion(ex, p, motif, $("exNote").value.trim());
  if (ex) $("exDel").onclick = () => retirerExclusion(ex);
}
async function enregistrerExclusion(ex, p, motif, note) {
  if (ex) {
    ex.motif = motif; ex.note = note; ex.auteur = user.nom; ex.date = new Date().toLocaleDateString("fr-FR");
    await dbPut("exclues", ex); enfiler({ action: "save_exclue", data: ex });
    toast("Parcelle exclue mise à jour");
  } else {
    const x = { id: uuid(), idu: p.idu, insee: p.insee || "", commune: p.commune || "", prefixe: p.prefixe || "", section: p.section || "", numero: p.numero || "", contenance: p.contenance || 0, lat: p.lat, lng: p.lng, geom: p.geom || null, motif, note, auteur: user.nom, date: new Date().toLocaleDateString("fr-FR") };
    exclues.push(x); await dbPut("exclues", x); enfiler({ action: "save_exclue", data: x });
    toast("Parcelle exclue : " + titreExclue(x));
  }
  dessinerExclues(); fermerSheet();
  if (outil === "exclure") bandeau("Touchez une autre parcelle à exclure, ou changez d'outil.");
}
async function retirerExclusion(ex) {
  if (!confirm("Retirer « " + titreExclue(ex) + " » des parcelles exclues ?")) return;
  exclues = exclues.filter(y => y.id !== ex.id);
  await dbDel("exclues", ex.id); enfiler({ action: "delete_exclue", id: ex.id });
  dessinerExclues(); fermerSheet(); toast("Parcelle retirée des exclues");
}
// Outil « Exclure » : identifie la parcelle touchee puis ouvre le motif.
async function exclureParcelle(ll) {
  bandeau("Recherche de la parcelle…");
  let p;
  try { p = await chercherParcelle(ll); } catch (e) { bandeau(null); toast(msgCadastre(e), 1); return; }
  if (outil !== "exclure") return;
  bandeau("Touchez une parcelle à exclure.");
  if (!p) { toast("Aucune parcelle à cet endroit", 1); return; }
  ouvrirExclusion(p);
}

// ---- Interrogation des services publics -----------------------
async function getJson(url, delai) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), delai || 15000);
  try { const r = await fetch(url, { signal: c.signal }); if (!r.ok) throw Object.assign(new Error("http " + r.status), { status: r.status }); return await r.json(); } finally { clearTimeout(t); }
}
// Message d'erreur selon la cause : pas de reseau, ou service IGN en panne.
function msgCadastre(e) {
  if (!navigator.onLine) return "Pas de réseau : cadastre inaccessible";
  if (e && e.status) return "Service cadastre de l'IGN en panne (erreur " + e.status + "). Réessayez dans quelques minutes";
  if (e && e.name === "AbortError") return "Le service cadastre de l'IGN ne répond pas. Réessayez dans un instant";
  return "Service cadastre de l'IGN inaccessible. Réessayez dans un instant";
}
const geomParam = g => encodeURIComponent(JSON.stringify(g));
// Retourne la parcelle, null si aucune, et leve une erreur si le service est injoignable.
async function chercherParcelle(ll) {
  const pt = { type: "Point", coordinates: [+ll.lng.toFixed(7), +ll.lat.toFixed(7)] };
  let f;
  try {
    const r = await getJson2(`${APICARTO}/cadastre/parcelle?source_ign=PCI&geom=${geomParam(pt)}`);
    f = (r.features || [])[0];
  } catch (e) {
    // API Carto en panne : on interroge directement le service cadastre de la Geoplateforme.
    try { f = await parcelleWfs(ll); } catch (e2) { throw e; }
  }
  return f ? depuisFeature(f, ll) : null;
}
function dansPolygone(x, y, anneau) {
  let d = false;
  for (let i = 0, j = anneau.length - 1; i < anneau.length; j = i++) {
    const [xi, yi] = anneau[i], [xj, yj] = anneau[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) d = !d;
  }
  return d;
}
async function parcelleWfs(ll) {
  const e = .0004, b = [ll.lat - e, ll.lng - e, ll.lat + e, ll.lng + e].map(v => v.toFixed(6)).join(",");
  const r = await getJson(`${GEOPF}/wfs/ows?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature&TYPENAMES=CADASTRALPARCELS.PARCELLAIRE_EXPRESS:parcelle&OUTPUTFORMAT=application/json&COUNT=50&BBOX=${b},urn:ogc:def:crs:EPSG::4326`, 20000);
  const fs = (r.features || []).filter(f => f.geometry);
  // En France metropolitaine la latitude est toujours superieure a la longitude : on remet les coordonnees dans l'ordre GeoJSON si besoin.
  const remettre = c => typeof c[0] === "number" ? (c[0] > c[1] ? [c[1], c[0]] : c) : c.map(remettre);
  fs.forEach(f => { f.geometry = { type: f.geometry.type, coordinates: remettre(f.geometry.coordinates) }; });
  const polys = g => g.type === "Polygon" ? [g.coordinates] : g.type === "MultiPolygon" ? g.coordinates : [];
  return fs.find(f => polys(f.geometry).some(pl => dansPolygone(ll.lng, ll.lat, pl[0]))) || null;
}
function depuisFeature(f, ll) {
  const p = f.properties || {};
  const insee = p.code_insee || ((p.code_dep || "") + (p.code_com || ""));
  const prefixe = String(p.com_abs || "000").padStart(3, "0"), section = String(p.section || "").padStart(2, "0"), numero = String(p.numero || "").padStart(4, "0");
  return {
    idu: p.idu || insee + prefixe + section + numero, insee, commune: p.nom_com || "", prefixe, section, numero,
    feuille: p.feuille || "", echelle: p.echelle || "", arrondissement: p.code_arr || "", contenance: Number(p.contenance) || 0,
    lat: +ll.lat.toFixed(6), lng: +ll.lng.toFixed(6), geom: simplifier(f.geometry), proprietaires: [], proprioEtat: "attente", zonage: [], zonageManquants: null, etat: "ok"
  };
}
// Une cellule de Sheet est limitee a 50 000 caracteres.
function simplifier(g) {
  if (!g) return null;
  const arr = c => typeof c[0] === "number" ? [+c[0].toFixed(6), +c[1].toFixed(6)] : c.map(arr);
  const out = { type: g.type, coordinates: arr(g.coordinates) };
  return JSON.stringify(out).length > 45000 ? null : out;
}
// Geometrie allegee pour tenir dans une URL de requete.
function geomRequete(p) {
  if (!p.geom) return { type: "Point", coordinates: [p.lng, p.lat] };
  const anneau = p.geom.type === "MultiPolygon" ? p.geom.coordinates[0][0] : p.geom.coordinates[0];
  if (anneau.length <= 60 && p.geom.type === "Polygon") return p.geom;
  const pas = Math.ceil(anneau.length / 50), r = anneau.filter((_, i) => i % pas === 0);
  if (r.length < 3) return p.geom;
  r.push(r[0]);
  return { type: "Polygon", coordinates: [r] };
}
const SOURCES_NATURE = [
  ["natura-habitat", "Natura 2000 (Directive Habitats)"], ["natura-oiseaux", "Natura 2000 (Directive Oiseaux)"],
  ["znieff1", "ZNIEFF type 1"], ["znieff2", "ZNIEFF type 2"], ["pn", "Parc national"], ["pnr", "Parc naturel régional"],
  ["rnn", "Réserve naturelle nationale"], ["rnc", "Réserve naturelle de Corse"], ["rncf", "Réserve de chasse et de faune sauvage"]
];
const dedoublonner = l => { const s = new Set(); return l.filter(z => { const k = z.type + "|" + z.nom; if (s.has(k)) return false; s.add(k); return true; }); };
// Liens INPN reconstruits a partir de l'identifiant : les liens fournis par le service sont parfois perimes.
function liensFiche(res, x) {
  const id = String(x.id_mnhn || x.sitecode || "").trim();
  if (/^znieff/.test(res) && /^\d+$/.test(id)) return { url: "https://inpn.mnhn.fr/zone/znieff/" + id, pdf: "https://inpn.mnhn.fr/docs/ZNIEFF/znieffpdf/" + id + ".pdf" };
  if (/^natura/.test(res) && /^FR\d+$/.test(id)) return { url: "https://inpn.mnhn.fr/site/natura2000/" + id, pdf: "https://inpn.mnhn.fr/docs/natura2000/fsdpdf/" + id + ".pdf" };
  const u = x.url || x.url_fiche || "";
  return { url: /^https?:/.test(u) ? u.replace(/^http:/, "https:") : "", pdf: "" };
}
// Un service qui ne repond pas est retente une fois avant d'etre signale.
async function getJson2(url) { try { return await getJson(url); } catch (e) { await new Promise(r => setTimeout(r, 800)); return getJson(url); } }
// Couches de zonage. Chaque source a son repli direct sur le WFS de la Geoplateforme
// (memes noms de couches et de champs que le service API Carto de l'IGN), utilise
// quand API Carto est en panne. tn = couche WFS, gf = champ geometrie.
const GPU_SURF = [
  ["zone-urba", "Zonage PLU", "wfs_du:zone_urba", x => [x.libelle, x.libelong].filter(Boolean).join(" : ")],
  ["secteur-cc", "Carte communale", "wfs_du:secteur_cc", x => x.libelle || ""],
  ["prescription-surf", "Prescription", "wfs_du:prescription_surf", x => x.libelle || x.txt || ""],
  ["info-surf", "Information d'urbanisme", "wfs_du:info_surf", x => x.libelle || x.txt || ""],
  ["assiette-sup-s", "Servitude d'utilité publique", "wfs_sup:assiette_sup_s", x => [x.suptype, x.nomsuplitt].filter(Boolean).join(" : ")]
];
const NAT_TN = {
  "natura-habitat": "patrinat_sic:sic", "natura-oiseaux": "patrinat_zps:zps",
  znieff1: "patrinat_znieff1:znieff1", znieff2: "patrinat_znieff2:znieff2",
  pn: "patrinat_pn2:pn", pnr: "patrinat_pnr:pnr", rnn: "patrinat_rnn:rnn",
  rnc: "patrinat_rnc:pnm", rncf: "patrinat_rncfs:rncfs"
};
const nomNature = x => x.sitename || x.nom || x.nom_site || "";
// Le serveur renvoie les coordonnees en lat,lon : on les remet dans l'ordre GeoJSON (lon,lat).
const remettreCoords = c => typeof c[0] === "number" ? (c[0] > c[1] ? [c[1], c[0]] : c) : c.map(remettreCoords);
const anneaux = g => g.type === "Polygon" ? [g.coordinates] : g.type === "MultiPolygon" ? g.coordinates : [];
// Repli WFS par filtre geometrique (zones protegees) : features intersectant le centre de la parcelle.
async function wfsZone(tn, champGeom, p) {
  const pt = `POINT(${p.lat.toFixed(6)} ${p.lng.toFixed(6)})`; // lat lon : le serveur attend cet ordre en CRS:84
  const f = `INTERSECTS(${champGeom},${pt})`;
  const r = await getJson(`${GEOPF}/wfs/ows?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature&TYPENAMES=${tn}&OUTPUTFORMAT=application/json&SRSNAME=CRS:84&COUNT=50&CQL_FILTER=${encodeURIComponent(f)}`, 20000);
  return r.features || [];
}
// Repli WFS par emprise (urbanisme) : on recupere les zones autour de la parcelle puis on garde
// celles qui contiennent son centre. N'a pas besoin du nom du champ geometrie.
async function wfsZoneBbox(tn, p) {
  const e = .0003, b = [p.lat - e, p.lng - e, p.lat + e, p.lng + e].map(v => v.toFixed(6)).join(",");
  const r = await getJson(`${GEOPF}/wfs/ows?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature&TYPENAMES=${tn}&OUTPUTFORMAT=application/json&SRSNAME=CRS:84&COUNT=50&BBOX=${b},urn:ogc:def:crs:EPSG::4326`, 20000);
  return (r.features || []).filter(f => f.geometry && anneaux({ type: f.geometry.type, coordinates: remettreCoords(f.geometry.coordinates) }).some(pl => dansPolygone(p.lng, p.lat, pl[0])));
}
async function chargerZonage(p) {
  const g = geomParam(geomRequete(p)), manquants = [], zones = [];
  let aPlu = false;
  const nature = SOURCES_NATURE.map(async ([res, lib]) => {
    let feats;
    try { feats = (await getJson2(`${APICARTO}/nature/${res}?geom=${g}`)).features || []; }
    catch (e) { try { feats = await wfsZone(NAT_TN[res], "geom", p); } catch (e2) { manquants.push(lib); return; } }
    feats.forEach(f => { const x = f.properties || {}; zones.push(Object.assign({ type: lib, nom: nomNature(x), reglementaire: true }, liensFiche(res, x))); });
  });
  const gpus = GPU_SURF.map(async ([res, lib, tn, nomf]) => {
    let feats;
    try { feats = (await getJson2(`${APICARTO}/gpu/${res}?geom=${g}`)).features || []; }
    catch (e) { try { feats = await wfsZoneBbox(tn, p); } catch (e2) { manquants.push(lib); return; } }
    if (res === "zone-urba" && feats.length) aPlu = true;
    feats.forEach(f => {
      const x = f.properties || {};
      const ebc = res === "prescription-surf" && (String(x.typepsc) === "01" || /espaces?\s+bois/i.test(String(x.libelle || "") + String(x.txt || "")));
      zones.push({ type: ebc ? "Espace boisé classé (EBC)" : lib, nom: nomf(x), reglementaire: ebc || res === "assiette-sup-s" });
    });
  });
  await Promise.all(nature.concat(gpus));
  // Une commune couverte par un PLU n'a pas de carte communale : ce service n'est alors pas utile.
  p.zonage = dedoublonner(zones); p.zonageManquants = manquants.filter(m => !(aPlu && m === "Carte communale"));
  return p;
}
async function chargerProprietaire(p) {
  if (!apiUrl || !user) return p;
  const r = await apiPost({ action: "get_proprietaire", idu: p.idu, insee: p.insee });
  if (!r) { p.proprioEtat = "attente"; return p; }
  if (r.proprietaires && r.proprietaires.length) { p.proprietaires = r.proprietaires; p.proprioEtat = "ok"; }
  else p.proprioEtat = r.etat || "non_trouve";
  return p;
}
function htmlZonage(p) {
  if (p.etat !== "ok") return `<p class="note">Sera identifié au retour du réseau.</p>`;
  if (p.zonageManquants === null) return `<p class="note">Recherche en cours…</p>`;
  let h = p.zonage.length ? p.zonage.map(z => `<div class="zone"><b>${esc(z.type)}</b>${z.nom ? "<br>" + esc(z.nom) : ""}${/^https?:/.test(z.url || "") ? `<br><a href="${esc(z.url)}" target="_blank" rel="noopener">Voir la fiche</a>` : ""}${z.pdf ? ` · <a href="${esc(z.pdf)}" target="_blank" rel="noopener">Fiche PDF</a>` : ""}</div>`).join("") : `<p class="note">Aucun zonage trouvé dans les bases interrogées.</p>`;
  if (p.zonageManquants.length) h += `<div class="alerte">Non vérifié, service injoignable : ${esc(p.zonageManquants.join(", "))}.</div>`;
  h += `<p class="note">Résultat automatique à confirmer. Les arrêtés de protection de biotope ne sont pas interrogés directement : ils n'apparaissent que s'ils figurent dans les servitudes du Géoportail de l'Urbanisme.</p>`;
  return h;
}
function surligner(p) {
  gSel.clearLayers();
  if (p && p.geom) L.geoJSON(p.geom, { style: { color: "#ffe14d", weight: 3, fillOpacity: .15 }, interactive: false }).addTo(gSel);
  else if (p) L.circleMarker([p.lat, p.lng], { radius: 9, color: "#ffe14d", weight: 3, fillOpacity: .2, interactive: false }).addTo(gSel);
}
function cherchePar(idu) {
  for (const d of dossiers) { const p = d.parcelles.find(x => x.idu === idu); if (p) return d; }
  return null;
}
function htmlCadastre(p) {
  const l = (a, b) => b ? `<div class="ligne"><span>${a}</span><span>${esc(b)}</span></div>` : "";
  return l("Commune", p.commune) + l("Code INSEE", p.insee) + l("Préfixe", p.prefixe) + l("Section", p.section) + l("Numéro", p.numero) + l("Identifiant", p.idu) + l("Contenance", p.contenance ? p.contenance.toLocaleString("fr-FR") + " m² (" + ha(p.contenance) + ")" : "") + l("Feuille", p.feuille) + l("Échelle d'origine", p.echelle ? "1/" + p.echelle : "") + l("Arrondissement", p.arrondissement) + l("Coordonnées", p.lat + ", " + p.lng);
}
let parcelleInfo = null;
async function infosParcelle(ll) {
  bandeau("Recherche de la parcelle…");
  let p;
  try { p = await chercherParcelle(ll); } catch (e) { bandeau(null); toast(msgCadastre(e), 1); return; }
  bandeau(null);
  if (outil !== "info") return;
  if (!p) { toast("Aucune parcelle à cet endroit", 1); return; }
  montrerParcelle(p);
}
// Fiche d'une parcelle touchee sur la carte ou trouvee par la recherche.
async function montrerParcelle(p) {
  parcelleInfo = p; surligner(p);
  const rendre = () => {
    if (parcelleInfo !== p) return;
    const d = cherchePar(p.idu), ex = exclueDe(p.idu), libre = !document.body.classList.contains("locked");
    const saisir = libre && !dossierCourant && !d;
    const bannEx = ex ? `<div class="alerte rouge">⛔ <b>Parcelle exclue</b> — ${esc(ex.motif)}${ex.note ? " · " + esc(ex.note) : ""}<br><small>à ne pas prospecter · par ${esc(ex.auteur)} le ${esc(ex.date)}</small></div>` : "";
    const actEx = libre ? (ex ? `<div class="boutons"><button class="btn btn2" id="pExclMod">Modifier le motif</button><button class="btn btn2" id="pExclDel">Retirer des exclues</button></div>` : `<button class="btn btn2" id="pExcl">⛔ Exclure cette parcelle</button>`) : "";
    ouvrirSheet(`${p.commune} · ${p.section} ${p.numero}`, htmlCadastre(p) + bannEx + (d ? `<div class="alerte">Déjà dans le dossier ${esc(d.nom)}, par ${esc(d.auteur)}.</div>` : "") + (saisir ? `<button class="btn" id="pSaisir">📝 Saisir cette parcelle</button>` : "") + actEx + `<h3>Zonage réglementaire</h3>` + htmlZonage(p));
    if (saisir) $("pSaisir").onclick = () => choisirOutil("saisie");
    if (libre && ex) { $("pExclMod").onclick = () => ouvrirExclusion(p, ex); $("pExclDel").onclick = () => retirerExclusion(ex); }
    if (libre && !ex) $("pExcl").onclick = () => ouvrirExclusion(p);
  };
  rendre();
  await chargerZonage(p); rendre();
}

// ---- Dossiers -------------------------------------------------
function monContact() { return { nom: user.nom, email: user.email || "", tel: user.tel || "" }; }
const typeDe = p => TYPES[p.type] ? p.type : "BOIS";
const aDuBois = d => d.parcelles.some(p => !sansBois(typeDe(p)));
function nomDossier(d) {
  if (estImport(d)) return "IMPORT-" + (d.commune ? slug(d.commune) : "PARCELLES") + "-" + d.code;
  const base = (d.commune ? slug(d.commune) : "A-IDENTIFIER") + "-" + d.code, ld = slug(d.donnees.lieu_dit || "");
  return ld ? base + "-" + ld : base;
}
// Un dossier issu d'un import de polygones (le drapeau survit a la synchro via donnees._import).
const estImport = d => !!(d && (d.importe || (d.donnees && d.donnees._import)));
let typeCourant = ls("pb5_type", "BOIS"), peuplementCourant = ls("pb5_peupl", "");
function nouveauDossier(p) {
  const d = {
    id: uuid(), code: codeDossier(), nom: "", commune: p.etat === "ok" ? p.commune : "", insee: p.insee,
    auteur: user.nom, auteurId: user.id, cree: new Date().toLocaleDateString("fr-FR"), statut: "",
    donnees: { _contact: monContact() }, parcelles: [p], enregistre: false, brouillon: true, driveUrl: ""
  };
  d.nom = nomDossier(d);
  return d;
}
function preparerParcelle(p) {
  p.type = typeCourant; p.ajoute = isoJour();
  // Peuplement choisi dans le bandeau : applique a la parcelle (sauf passage et sol nu).
  if (!sansBois(typeCourant) && peuplementCourant) p.peuplement = Object.assign(p.peuplement || {}, { nature: [peuplementCourant] });
  return p;
}
function htmlTypes() {
  return `<div class="types">${Object.keys(TYPES).map(k => `<button type="button" data-type="${k}" class="${k === typeCourant ? "on" : ""}" style="--c:${TYPES[k].c}">${esc(TYPES[k].l)}</button>`).join("")}</div>`;
}
// Choix rapide du peuplement, masque pour le droit de passage et le sol nu.
function htmlPeuplChoix() {
  if (sansBois(typeCourant)) return "";
  const b = k => `<button type="button" data-peu="${esc(k)}" class="${k === peuplementCourant ? "on" : ""}" style="--c:${k ? PEUPL[k].c : "#8a9a9a"}">${k ? svgPeupl(k) + esc(k) : "Non précisé"}</button>`;
  return `<div class="peupl-choix">${Object.keys(PEUPL).map(b).join("")}${b("")}</div>`;
}
// Bandeau de saisie : choix du type et du peuplement, puis toucher la parcelle.
function bandeauSaisie(texte, boutons) {
  bandeau(`${texte}${htmlTypes()}<div id="peuChoix">${htmlPeuplChoix()}</div>`, boutons);
  const bd = $("bandeau");
  const wirePeu = () => bd.querySelectorAll("[data-peu]").forEach(b => b.onclick = () => {
    peuplementCourant = b.dataset.peu; lss("pb5_peupl", peuplementCourant);
    bd.querySelectorAll("[data-peu]").forEach(x => x.classList.toggle("on", x === b));
  });
  bd.querySelectorAll("[data-type]").forEach(b => b.onclick = () => {
    typeCourant = b.dataset.type; lss("pb5_type", typeCourant);
    bd.querySelectorAll("[data-type]").forEach(x => x.classList.toggle("on", x === b));
    $("peuChoix").innerHTML = htmlPeuplChoix(); wirePeu();
  });
  wirePeu();
}
const texteDebut = () => "Type de la parcelle, puis touchez-la sur la carte.";
async function demarrerSaisie() {
  if (parcelleInfo && !$("sheet").hidden) {
    const p = parcelleInfo; parcelleInfo = null;
    fermerSheet(); bandeauSaisie("Type de cette parcelle :", [["Créer le dossier", () => creerDossierAvec(preparerParcelle(p))]]);
  } else {
    fermerSheet(); gSel.clearLayers();
    bandeauSaisie(texteDebut());
  }
}
async function identifierOuProvisoire(ll) {
  let p;
  try { p = await chercherParcelle(ll); if (!p) { toast("Aucune parcelle à cet endroit", 1); return null; } }
  catch (e) {
    const id = "NON-IDENTIFIEE-" + codeDossier();
    p = { idu: id, insee: "", commune: "", prefixe: "", section: "", numero: "", contenance: 0, lat: +ll.lat.toFixed(6), lng: +ll.lng.toFixed(6), geom: null, proprietaires: [], proprioEtat: "attente", zonage: [], zonageManquants: null, etat: "a_identifier" };
    toast((navigator.onLine ? "Service cadastre de l'IGN indisponible" : "Pas de réseau") + " : point conservé, parcelle identifiée plus tard");
  }
  return p;
}
function avertirDoublon(p, sauf) {
  if (p.etat !== "ok") return true;
  const d = dossiers.find(x => x !== sauf && x.parcelles.some(y => y.idu === p.idu));
  if (d) return confirm(`Parcelle déjà prospectée par ${d.auteur} le ${d.cree} (dossier ${d.nom}). Continuer ?`);
  const a = ls("pb5_archivees", []).filter(x => x.idu === p.idu).pop();
  return !a || confirm(`Parcelle déjà prospectée par ${a.auteur} le ${frDate(versIso(a.date))} (dossier archivé ${a.dossier} : ${a.resultat}). Continuer ?`);
}
async function choixParcelleSaisie(ll) {
  if (dossierCourant && !enAjout) return;
  const reprendre = () => enAjout ? bandeauSaisie(ajoutTexte(), ajoutBoutons()) : bandeauSaisie(texteDebut());
  bandeau("Recherche de la parcelle…");
  const p = await identifierOuProvisoire(ll);
  if (!p) { reprendre(); return; }
  const ex = exclueDe(p.idu);
  if (ex && !confirm("⛔ Parcelle exclue — " + ex.motif + (ex.note ? " (" + ex.note + ")" : "") + ".\nElle est marquée « à ne pas prospecter ». La saisir quand même ?")) { reprendre(); return; }
  preparerParcelle(p);
  if (enAjout) await ajouterParcelle(p); else await creerDossierAvec(p);
}
async function creerDossierAvec(p) {
  if (!avertirDoublon(p)) { bandeauSaisie(texteDebut()); return; }
  const d = nouveauDossier(p);
  dossiers.push(d); dossierCourant = d; vueDossier = "saisie";
  await dbPut("dossiers", d);
  bandeau(null); surligner(p); afficherDossier();
  await completerParcelle(d, p);
}
async function completerParcelle(d, p) {
  if (p.etat !== "ok") return;
  await Promise.all([chargerZonage(p), chargerProprietaire(p)]);
  await dbPut("dossiers", d);
  if (dossierCourant === d) rafraichirDossierPartiel();
}
const ajoutTexte = () => `Ajout à <b>${esc(dossierCourant.nom)}</b> (${dossierCourant.parcelles.length}) : type, puis touchez la parcelle.`;
const ajoutBoutons = () => [["Terminer", finirAjout]];
function modeAjout() {
  enAjout = true; fermerSheet(); dessinerParcellesCourantes();
  bandeauSaisie(ajoutTexte(), ajoutBoutons());
}
function finirAjout() { enAjout = false; bandeau(null); afficherDossier(); }
function dessinerParcellesCourantes() {
  gSel.clearLayers();
  const d = dossierCourant;
  (d ? d.parcelles : []).forEach((p, i) => {
    const col = couleurParcelle(d, p);
    const centre = p.geom ? L.geoJSON(p.geom).getBounds().getCenter() : L.latLng(p.lat, p.lng);
    if (p.geom) L.geoJSON(p.geom, { style: { color: "#ffe14d", weight: 4, fillColor: col.c, fillOpacity: .35 }, interactive: false }).addTo(gSel);
    else L.circleMarker([p.lat, p.lng], { radius: 9, color: "#ffe14d", weight: 3, fillColor: col.c, fillOpacity: .6, interactive: false }).addTo(gSel);
    if (aLogoPeupl(d, p, i)) L.marker(centre, { interactive: false, keyboard: false, icon: L.divIcon({ className: "peupl-logo", html: svgPeupl(natureDe(d, p)), iconSize: [0, 0] }) }).addTo(gSel);
  });
}
async function ajouterParcelle(p) {
  const d = dossierCourant;
  if (d.parcelles.some(x => x.idu === p.idu)) { toast("Déjà dans ce dossier"); bandeauSaisie(ajoutTexte(), ajoutBoutons()); return; }
  if (!avertirDoublon(p, d)) { bandeauSaisie(ajoutTexte(), ajoutBoutons()); return; }
  d.parcelles.push(p); d.brouillon = true;
  await dbPut("dossiers", d);
  dessinerParcellesCourantes(); bandeauSaisie(ajoutTexte(), ajoutBoutons());
  toast(p.etat === "ok" ? `${TYPES[p.type].l} : ${sansZero(p.section)} ${sansZero(p.numero)} ajoutée` : "Point ajouté");
  await completerParcelle(d, p);
}
async function supprimerParcelle(idu) {
  const d = dossierCourant, p = d.parcelles.find(x => x.idu === idu);
  if (d.parcelles.length === 1) { supprimerDossier(); return; }
  if (!confirm(`Retirer la parcelle ${p.section} ${p.numero} du dossier ?`)) return;
  d.parcelles = d.parcelles.filter(x => x.idu !== idu); d.brouillon = true;
  await dbPut("dossiers", d); dessinerParcellesCourantes(); afficherDossier();
}
async function supprimerDossier() {
  const d = dossierCourant;
  if (!confirm(`Supprimer le dossier ${d.nom} et tout son contenu ?`)) return;
  dossiers = dossiers.filter(x => x !== d);
  await dbDel("dossiers", d.id);
  for (const x of await dbAll("photos")) if (x.dossierId === d.id) await dbDel("photos", x.id);
  for (const x of await dbAll("courriers")) if (x.dossierId === d.id) await dbDel("courriers", x.id);
  for (const o of await dbAll("queue")) if (o.dossierId === d.id || (o.data && o.data.id === d.id)) await dbDel("queue", o.n);
  dossierCourant = null; gSel.clearLayers(); fermerSheet(); dessinerProspections();
  if (outil === "saisie") choisirOutil("info");
  enfiler({ action: "delete_dossier", id: d.id });
  toast("Dossier supprimé");
}

// ---- Suivi des parcelles --------------------------------------
const isoJour = (x) => { const d = x || new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
function versIso(s) {
  s = String(s || "");
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  return m ? m[3] + "-" + m[2].padStart(2, "0") + "-" + m[1].padStart(2, "0") : "";
}
const frDate = iso => iso ? iso.slice(8, 10) + "/" + iso.slice(5, 7) + "/" + iso.slice(0, 4) : "";
const joursDepuis = iso => iso ? Math.floor((Date.now() - new Date(iso + "T12:00:00").getTime()) / 864e5) : 0;
const suiviDe = p => (p.suivi = p.suivi && p.suivi.f ? p.suivi : { f: {}, notes: [] });
const etapesDe = p => ETAPES.filter(e => !e.t || e.t.includes(typeDe(p)));
function datePros(p, d) { const f = suiviDe(p).f; return (f.prospection && f.prospection.v) || versIso(p.ajoute) || versIso(d.cree); }
// Etat lisible d'une parcelle : prochaine etape, avancement, relance.
function etatSuivi(p, d) {
  const f = suiviDe(p).f, et = etapesDe(p);
  const dates = [datePros(p, d)].concat(Object.keys(f).filter(k => k !== "prospection").map(k => f[k].v).filter(v => /^\d{4}-/.test(v || "")), suiviDe(p).notes.filter(n => !n.del).map(n => n.date));
  const derniere = dates.filter(Boolean).sort().pop() || "";
  const faites = et.filter(e => etapeFaite(f, e)).length;
  let r;
  if (f.cloture && f.cloture.v) r = { lib: f.cloture.r || "Clôturé", fini: true, cls: "fin" };
  else if (estRefus(f)) r = { lib: f.offre && f.offre.r === "Non" ? "Pas d'offre" : "Refus du propriétaire", fini: true, cls: "refus" };
  else {
    const proch = et.find(e => !etapeFaite(f, e) && !(e.pos && !offreOui(f)));
    r = proch ? { lib: proch.l, fini: false, cls: "encours", prochaine: proch.k } : { lib: "Suivi terminé", fini: true, cls: "fin" };
  }
  r.faites = faites; r.total = et.length; r.derniere = derniere;
  // Relance : par date de relance saisie, ou faute de quoi par le delai sans action.
  const dRelance = f.relance && f.relance.v;
  r.relance = !r.fini && d.enregistre && (dRelance ? dRelance <= isoJour() : joursDepuis(derniere) > delaiRappel());
  return r;
}
// Statut synthetique d'une parcelle (pour les compteurs et la couleur d'avancement).
function statutParcelle(p) {
  const f = suiviDe(p).f;
  if (f.cloture && f.cloture.v) return f.cloture.r === "Abandonné" ? "refus" : "termine";
  if (estRefus(f)) return "refus";
  if (f.fiche_lot && f.fiche_lot.v) return "fiche";
  if ((f.om_signe && f.om_signe.v) || (f.conv_signee && f.conv_signee.v)) return "signe";
  if (offreOui(f)) return "offre";
  if (f.contact && f.contact.r === "Contacté") return "contacte";
  return "acontacter";
}
const STATUTS = { acontacter: { l: "À contacter", c: "#8a9a9a" }, contacte: { l: "Contacté", c: "#2980b9" }, offre: { l: "Offre faite", c: "#8e44ad" }, signe: { l: "OM / convention signé", c: "#27ae60" }, fiche: { l: "Fiche de lot envoyée", c: "#16794a" }, termine: { l: "Terminé", c: "#145a37" }, refus: { l: "Refus / sans suite", c: "#c0392b" } };
// Synthese d'avancement d'un dossier : pourcentage global + compteurs par palier.
function syntheseDossier(d) {
  let faites = 0, total = 0;
  const c = { acontacter: 0, contacte: 0, offre: 0, signe: 0, fiche: 0, termine: 0, refus: 0, relance: 0 };
  d.parcelles.forEach(p => {
    const f = suiviDe(p).f, et = etapesDe(p), e = etatSuivi(p, d);
    total += et.length; faites += et.filter(x => etapeFaite(f, x)).length;
    c[statutParcelle(p)]++;
    if (e.relance) c.relance++;
  });
  c.pc = total ? Math.round(faites / total * 100) : 0;
  c.nb = d.parcelles.length;
  return c;
}
// Bloc de synthese affiche en en-tete du dossier.
function syntheseHtml(d) {
  if (!d.enregistre) return "";
  const c = syntheseDossier(d);
  const items = [["contacte", "contactés"], ["offre", "offres faites"], ["signe", "OM/conv. signés"], ["fiche", "fiches de lot"], ["termine", "terminés"], ["refus", "refus / sans suite"], ["acontacter", "à contacter"]];
  const puces = items.filter(([k]) => c[k]).map(([k, l]) => `<span class="syn-puce" style="--c:${STATUTS[k].c}"><b>${c[k]}</b> ${l}</span>`).join("");
  return `<div class="synthese"><div class="syn-tete"><b>Avancement du lot</b><span class="syn-pc">${c.pc} %</span></div><div class="prog gros"><i style="width:${c.pc}%"></i></div><div class="syn-puces">${puces || `<span class="note">Aucune parcelle encore avancée.</span>`}</div>${c.relance ? `<div class="syn-relance">🔔 ${c.relance} parcelle(s) à relancer</div>` : ""}</div>`;
}
const delaiRappel = () => Number(ls("pb5_reglages", {}).delai_rappel_jours) || 30;
function fusionSuivi(a, b) {
  a = a && a.f ? a : { f: {}, notes: [] }; b = b && b.f ? b : { f: {}, notes: [] };
  const f = Object.assign({}, a.f);
  Object.keys(b.f).forEach(k => { if (!f[k] || (b.f[k].t || 0) >= (f[k].t || 0)) f[k] = b.f[k]; });
  const n = new Map(); (a.notes || []).concat(b.notes || []).forEach(x => { const o = n.get(x.id); if (!o || (x.t || 0) >= (o.t || 0)) n.set(x.id, x); });
  return { f, notes: [...n.values()].sort((x, y) => (x.t || 0) - (y.t || 0)) };
}
async function majSuivi(d, p, k, val) {
  suiviDe(p).f[k] = Object.assign({}, val, { t: Date.now(), par: user.nom });
  await dbPut("dossiers", d);
  await dbPut("queue", { action: "save_suivi", dossierId: d.id, idu: p.idu, suivi: p.suivi });
  majCarteParcelle(d, p);
  if (d.enregistre && !d.archive && d.parcelles.every(x => etatSuivi(x, d).fini)) await archiverDossier(d, resultatDossier(d), true);
  else vider();
}

// ---- Archives -------------------------------------------------
// Abouti si au moins une parcelle est allee au bout ; sinon non abouti (refus, abandon).
function resultatDossier(d) {
  return d.parcelles.some(p => { const f = suiviDe(p).f, e = etatSuivi(p, d); return (f.cloture && f.cloture.v && f.cloture.r === "Terminé") || (e.fini && e.lib === "Suivi terminé"); }) ? "Abouti" : "Non abouti";
}
async function archiverDossier(d, resultat, auto) {
  const fiche = await ficheDossier(d);
  await dbPut("courriers", fiche);
  await dbPut("queue", { action: "archiver_dossier", id: d.id, resultat, source: "courriers", ref: fiche.id, dossierId: d.id });
  dossiers = dossiers.filter(x => x.id !== d.id);
  await dbDel("dossiers", d.id);
  for (const x of await dbAll("photos")) if (x.dossierId === d.id) await dbDel("photos", x.id);
  for (const x of await dbAll("courriers")) if (x.dossierId === d.id && x.id !== fiche.id) await dbDel("courriers", x.id);
  dossierCourant = null; gSel.clearLayers(); fermerSheet(); dessinerProspections();
  const ok = await vider();
  toast((auto ? "Toutes les parcelles sont closes : dossier archivé (" : "Dossier archivé (") + resultat.toLowerCase() + ")" + (ok ? "" : ", envoi dès que possible"));
}
function choisirArchivage(d) {
  const r = resultatDossier(d), ouvertes = d.parcelles.filter(p => !etatSuivi(p, d).fini).length;
  ouvrirSheet("Archiver " + d.nom, `<p class="note">Le dossier quitte l'appli et part dans les archives : feuilles « Archives » du Google Sheets et dossier Drive « ProspectBois_Archives ». Il reste consultable et restaurable depuis Dossiers prospection > Archives.</p>${ouvertes ? `<div class="alerte">${ouvertes} parcelle(s) ont encore un suivi en cours.</div>` : ""}<label>Résultat du dossier</label><div class="boutons"><button class="btn" data-res="Abouti" type="button">Abouti</button><button class="btn btn2" data-res="Non abouti" type="button">Non abouti</button></div><p class="note">Proposé d'après le suivi : ${r}.</p><button class="btn btn2" id="aAnnuler" type="button">Annuler</button>`);
  $("sheetCorps").querySelectorAll("[data-res]").forEach(b => b.onclick = () => archiverDossier(d, b.dataset.res));
  $("aAnnuler").onclick = () => ouvrirDossier(d, "fiche");
}
async function listeArchives() {
  const el = $("dListe"); el.innerHTML = `<p class="note">Chargement des archives…</p>`;
  const r = await apiGet({ action: "get_archives" });
  if (!r || !r.archives) { el.innerHTML = `<p class="note">Archives consultables avec du réseau uniquement.</p>`; return; }
  const q = sansAccent(rechercheDossiers).trim().split(/\s+/).filter(Boolean);
  const l = r.archives.filter(a => { const t = sansAccent([a.nom, a.commune, a.auteur, a.proprietaires, a.lieu_dit, a.resultat].join(" ")); return q.every(m => t.includes(m)); });
  el.innerHTML = l.length ? l.map(a => `<button class="dossier" data-arch="${esc(a.id)}"><b>${esc(a.nom)}</b> <span class="${a.resultat === "Abouti" ? "abouti" : "nonabouti"}">${esc(a.resultat)}</span><small>${esc(a.auteur)} · ${esc(a.nb)} parcelle(s) · archivé le ${esc(frDate(a.archive_le))}</small></button>`).join("") : `<p class="note">Aucune archive${q.length ? " ne correspond" : ""}.</p>`;
  el.querySelectorAll("[data-arch]").forEach(b => b.onclick = async () => {
    b.disabled = true;
    const x = await apiGet({ action: "get_archive", id: b.dataset.arch });
    b.disabled = false;
    if (!x || !x.dossier) { toast("Archive inaccessible", 1); return; }
    dossierCourant = x.dossier; vueDossier = "fiche";
    const p = x.dossier.parcelles[0]; if (p && map) map.setView([p.lat, p.lng], Math.max(map.getZoom(), 15));
    afficherFiche(x.dossier);
  });
}
async function restaurer(d) {
  if (!confirm(`Remettre le dossier ${d.nom} dans l'appli ?`)) return;
  const r = await apiPost({ action: "restaurer_dossier", id: d.id });
  if (!r || !r.success) { toast(r && r.error ? r.error : "Réseau nécessaire", 1); return; }
  dossierCourant = null; fermerSheet(); await synchroniser(); toast("Dossier remis dans l'appli");
}

// ---- Affichage d'un dossier -----------------------------------
let vueDossier = "fiche";
function peutEditer() { return !document.body.classList.contains("locked"); }
// Partage : le proprietaire du dossier peut ouvrir la gestion et le suivi a ses collegues.
function estProprioDossier(d) { return !user || !d.auteurId || d.auteurId === user.id; }
function peutGererDossier(d) { return !d.archive && (estProprioDossier(d) || !!d.partage); }
// Modifier la saisie : cadenas ouvert + droit sur le dossier. Suivi : dossier enregistre + droit.
function peutModifier(d) { return peutEditer() && peutGererDossier(d); }
function peutSuivre(d) { return d.enregistre && peutGererDossier(d); }
async function basculerPartage(d) {
  d.partage = !d.partage; await dbPut("dossiers", d);
  await enfiler({ action: "set_partage", dossierId: d.id, partage: !!d.partage });
  toast(d.partage ? "Gestion et suivi ouverts à l'équipe" : "Gestion et suivi réservés à vous");
  afficherDossier();
}
// src = objet source (base d.donnees ou peuplement d'une parcelle) ; pidu = parcelle ciblee pour la saisie par parcelle.
function htmlChamp(c, src, pidu) {
  const v = [].concat(src[c.k] || []), autre = src[c.k + "_autre"] || "", pp = pidu ? ` data-parcelle="${esc(pidu)}"` : "";
  return `<div class="groupe"><label>${esc(c.l)}</label><div class="choix" data-champ="${c.k}"${pp} ${c.multi ? 'data-multi="1"' : ""}>${c.o.map(o => `<button type="button" class="${v.includes(o) ? "on" : ""}" data-v="${esc(o)}">${esc(o)}</button>`).join("")}</div>${c.autre ? `<input class="autre" data-autre="${c.k}"${pp} placeholder="Autre" aria-label="${esc(c.l)} : autre" value="${esc(autre)}">` : ""}</div>`;
}
function texteProprio(p) {
  if (p.etat !== "ok") return "au retour du réseau";
  if (p.proprietaires.length) return p.proprietaires.map(x => x.nom).join(", ");
  return ({ attente: "recherche…", non_trouve: "non trouvé", non_configure: "fichier non installé" })[p.proprioEtat] || "non trouvé";
}
const titreParcelle = p => p.etat === "ok" ? `${p.commune} · ${sansZero(p.section)} ${sansZero(p.numero)}` : `Point à identifier (${p.lat}, ${p.lng})`;
const chipType = k => `<span class="chip-type" style="--c:${TYPES[k].c}">${esc(TYPES[k].l)}</span>`;
function htmlParcelleSaisie(p, d) {
  const k = typeDe(p), i = d.parcelles.indexOf(p), col = couleurParcelle(d, p);
  let peu = "";
  if (!sansBois(k)) {
    const n = natureDe(d, p), modif = !!p.peuplement, dif = modif && n !== natureBase(d);
    peu = `<div class="peupl-ligne">${n ? `<span class="peupl-pastille" style="--c:${col.c}">${svgPeupl(n) || ""}${esc(n)}</span>` : `<span class="peupl-pastille vide">peuplement non précisé</span>`}${dif ? `<span class="badge">différent de la base</span>` : modif ? `<span class="badge gris">modifié</span>` : i === 0 ? `<span class="badge gris">base</span>` : ""}<button type="button" class="lien" data-peupl="${esc(p.idu)}">${modif ? "Modifier" : "Peuplement différent ?"}</button></div>`;
  }
  return `<div class="parcelle" style="border-left:4px solid ${col.c}"><div class="t"><b>${esc(titreParcelle(p))}</b><small>${p.contenance ? ha(p.contenance) : ""} · Propriétaire : ${esc(texteProprio(p))}</small><div class="types petit">${Object.keys(TYPES).map(t => `<button type="button" data-ptype="${esc(p.idu)}" data-v="${t}" class="${t === k ? "on" : ""}" style="--c:${TYPES[t].c}">${esc(TYPES[t].l)}</button>`).join("")}</div>${peu}</div><button data-sup="${esc(p.idu)}" aria-label="Retirer la parcelle">🗑</button></div>`;
}
// Editeur du peuplement d'une seule parcelle : les autres donnees du dossier restent communes.
function editerPeuplement(idu) {
  const d = dossierCourant, p = d.parcelles.find(x => x.idu === idu); if (!p) return;
  if (!p.peuplement) { p.peuplement = {}; PEUPL_CLES.forEach(k => { if (d.donnees[k] != null) p.peuplement[k] = Array.isArray(d.donnees[k]) ? d.donnees[k].slice() : d.donnees[k]; if (d.donnees[k + "_autre"]) p.peuplement[k + "_autre"] = d.donnees[k + "_autre"]; }); }
  let h = `<p class="note">Parcelle ${esc(sansZero(p.section))} ${esc(sansZero(p.numero))}. Modifiez ici le peuplement ; le reste du dossier (topographie, exploitation, réglementation) reste commun à toutes les parcelles.</p>`;
  h += THEMES[0].champs.map(c => htmlChamp(c, p.peuplement, p.idu)).join("");
  h += `<div class="boutons"><button class="btn" id="ppOk">Valider</button><button class="btn btn2" id="ppBase">Revenir au peuplement de base</button></div>`;
  ouvrirSheet("Peuplement · " + sansZero(p.section) + " " + sansZero(p.numero), h);
  const c = $("sheetCorps");
  const maj = () => { d.brouillon = true; dbPut("dossiers", d); dessinerParcellesCourantes(); };
  c.addEventListener("click", e => {
    const b = e.target.closest(".choix button"); if (!b) return;
    const g = b.parentElement, k = g.dataset.champ;
    if (!g.dataset.multi) g.querySelectorAll("button").forEach(x => { if (x !== b) x.classList.remove("on"); });
    b.classList.toggle("on");
    p.peuplement[k] = [...g.querySelectorAll("button.on")].map(x => x.dataset.v);
    maj();
  });
  c.addEventListener("input", e => { const t = e.target; if (t.dataset.autre) { p.peuplement[t.dataset.autre + "_autre"] = t.value; maj(); } });
  $("ppOk").onclick = () => { maj(); vueDossier = "saisie"; afficherSaisie(d); };
  $("ppBase").onclick = () => { delete p.peuplement; d.brouillon = true; dbPut("dossiers", d); dessinerParcellesCourantes(); vueDossier = "saisie"; afficherSaisie(d); };
}
// Signature du zonage d'une parcelle : deux parcelles de meme signature ont le meme zonage.
function sigZonage(p) {
  if (p.etat !== "ok") return "etat:" + p.etat;
  if (p.zonageManquants === null) return "attente";
  return JSON.stringify((p.zonage || []).map(z => z.type + "|" + (z.nom || "")).sort()) + "#" + JSON.stringify((p.zonageManquants || []).slice().sort());
}
// Zonage du dossier : on ne repete pas l'info quand plusieurs parcelles ont le meme zonage.
function htmlZoneDossier(d) {
  if (d.parcelles.length === 1) return htmlZonage(d.parcelles[0]);
  const groupes = new Map();
  d.parcelles.forEach(p => { const s = sigZonage(p); if (!groupes.has(s)) groupes.set(s, []); groupes.get(s).push(p); });
  if (groupes.size === 1) return `<p class="note">Zonage identique pour les ${d.parcelles.length} parcelles.</p>` + htmlZonage(d.parcelles[0]);
  let h = `<p class="note">Zonage regroupé : une parcelle n'est détaillée que si son zonage diffère des autres.</p>`;
  [...groupes.values()].forEach(ps => {
    const lib = ps.map(p => sansZero(p.section) + " " + sansZero(p.numero)).join(", ");
    h += `<div class="zone-groupe"><div class="zg-tete">${ps.length > 1 ? ps.length + " parcelles : " : "Parcelle "}${esc(lib)}</div>${htmlZonage(ps[0])}</div>`;
  });
  return h;
}
function themesUtiles(d) { return THEMES.filter(t => !t.bois || aDuBois(d)); }
function afficherDossier() {
  const d = dossierCourant; if (!d) return;
  if (vueDossier === "saisie" && peutModifier(d)) afficherSaisie(d); else afficherFiche(d);
}
function ouvrirDossier(d, vue) {
  dossierCourant = d; vueDossier = vue || (d.brouillon && peutModifier(d) ? "saisie" : "fiche");
  const p = d.parcelles[0];
  if (p && map) map.setView([p.lat, p.lng], Math.max(map.getZoom(), 15));
  afficherDossier();
}

function afficherSaisie(d) {
  const P = d.parcelles[0];
  let h = "";
  if (d.auteurId !== user.id) h += `<div class="alerte">Dossier de ${esc(d.auteur)}.</div>`;
  h += `<h3>Parcelles (${d.parcelles.length})</h3><div id="dParcelles">${d.parcelles.map(p => htmlParcelleSaisie(p, d)).join("")}</div>`;
  h += `<button class="plus" id="dPlus">+ Ajouter une parcelle</button>`;
  h += `<h3>Dossier</h3><div class="ligne"><span>N° de prospection</span><span>${esc(d.code)}</span></div>${htmlCadastre(P)}`;
  h += `<div class="groupe" style="margin-top:10px"><label for="dLieuDit">Lieu-dit (ajouté au nom du dossier et repris dans le courrier)</label><input id="dLieuDit" value="${esc(d.donnees.lieu_dit || "")}"></div>`;
  themesUtiles(d).forEach(t => {
    const base = t.bois ? ` <small class="sous">(par défaut : s'applique aux parcelles non modifiées)</small>` : "";
    h += `<h3>${esc(t.titre)}${base}</h3>` + t.champs.map(c => htmlChamp(c, d.donnees)).join("");
    if (t.photos) h += `<button class="btn btn2" id="dPhoto" type="button">📷 Prendre des photos</button><div class="photos" id="dPhotos"></div>`;
  });
  if (!aDuBois(d)) h += `<p class="note">Dossier de droit de passage uniquement : la partie peuplement n'est pas demandée.</p><div class="photos" id="dPhotos"></div><button class="btn btn2" id="dPhoto" type="button">📷 Prendre des photos</button>`;
  h += `<h3>Zonage réglementaire</h3><div id="dZonage">${htmlZoneDossier(d)}</div>`;
  h += `<h3>Réglementation communale</h3>`;
  REGLES.forEach(r => {
    const v = d.donnees[r.k] || "";
    h += `<div class="groupe"><label>${esc(r.l)}</label><div class="choix" data-regle="${r.k}"><button type="button" class="${v === "OUI" ? "on" : ""}" data-v="OUI">Oui</button><button type="button" class="${v === "NON" ? "on" : ""}" data-v="NON">Non</button></div><input class="autre" data-detail="${r.k}" placeholder="${esc(r.q)}" aria-label="${esc(r.l)} : ${esc(r.q)}" value="${esc(d.donnees[r.k + "_detail"] || "")}" ${v === "OUI" ? "" : "hidden"}></div>`;
  });
  h += `<div class="groupe"><label for="dRegAutre">Autre</label><input id="dRegAutre" value="${esc(d.donnees.regle_autre || "")}"></div>`;
  h += `<button class="btn" id="dSave">💾 Enregistrer</button>`;
  if (d.enregistre) h += `<button class="btn btn2" id="dVoirFiche">Voir la fiche et le suivi</button>`;
  h += `<button class="btn danger" id="dSup">Supprimer le dossier</button>`;
  ouvrirSheet(d.nom, h, true);
  brancherSaisie(d);
  dessinerParcellesCourantes();
  afficherPhotos(d, true);
}
function rafraichirDossierPartiel() {
  const d = dossierCourant; if (!d) return;
  const el = $("dZonage"), pl = $("dParcelles");
  if (el) el.innerHTML = htmlZoneDossier(d);
  if (pl && vueDossier === "saisie") pl.innerHTML = d.parcelles.map(p => htmlParcelleSaisie(p, d)).join("");
}
function brancherSaisie(d) {
  const c = $("sheetCorps");
  const maj = () => { d.brouillon = true; dbPut("dossiers", d); };
  $("dPlus").onclick = modeAjout;
  $("dSup").onclick = supprimerDossier;
  $("dSave").onclick = () => enregistrerDossier(d);
  if ($("dVoirFiche")) $("dVoirFiche").onclick = () => { vueDossier = "fiche"; afficherDossier(); };
  c.querySelectorAll("#dPhoto").forEach(b => b.onclick = () => $("fichierPhoto").click());
  c.addEventListener("click", e => {
    const s = e.target.closest("[data-sup]"); if (s) { supprimerParcelle(s.dataset.sup); return; }
    const pe = e.target.closest("[data-peupl]"); if (pe) { editerPeuplement(pe.dataset.peupl); return; }
    const pt = e.target.closest("[data-ptype]");
    if (pt) {
      const p = d.parcelles.find(x => x.idu === pt.dataset.ptype), avant = aDuBois(d);
      p.type = pt.dataset.v; maj(); dessinerParcellesCourantes();
      if (avant !== aDuBois(d)) afficherSaisie(d); else rafraichirDossierPartiel();
      return;
    }
    const b = e.target.closest(".choix button"); if (!b) return;
    const g = b.parentElement;
    if (g.dataset.regle) {
      const k = g.dataset.regle, deja = b.classList.contains("on");
      g.querySelectorAll("button").forEach(x => x.classList.remove("on"));
      if (!deja) b.classList.add("on");
      d.donnees[k] = deja ? "" : b.dataset.v;
      c.querySelector(`[data-detail="${k}"]`).hidden = d.donnees[k] !== "OUI";
    } else {
      if (!g.dataset.multi) g.querySelectorAll("button").forEach(x => { if (x !== b) x.classList.remove("on"); });
      b.classList.toggle("on");
      d.donnees[g.dataset.champ] = [...g.querySelectorAll("button.on")].map(x => x.dataset.v);
    }
    maj();
  });
  c.addEventListener("input", e => {
    const t = e.target;
    if (t.dataset.autre) d.donnees[t.dataset.autre + "_autre"] = t.value;
    else if (t.dataset.detail) d.donnees[t.dataset.detail + "_detail"] = t.value;
    else if (t.id === "dRegAutre") d.donnees.regle_autre = t.value;
    else if (t.id === "dLieuDit") { d.donnees.lieu_dit = t.value; d.nom = nomDossier(d); $("sheetTitre").textContent = d.nom; }
    else return;
    maj();
  });
}
function valeurLisibleDe(src, k) {
  const v = [].concat(src[k] || []), a = src[k + "_autre"];
  if (a) v.push(a);
  return v.join(" + ");
}
function valeurLisible(d, k) { return valeurLisibleDe(d.donnees, k); }
function reglesLisibles(d) {
  const out = [];
  REGLES.forEach(r => { const v = d.donnees[r.k]; if (v) out.push([r.l, v + (v === "OUI" && d.donnees[r.k + "_detail"] ? " : " + d.donnees[r.k + "_detail"] : "")]); });
  if (d.donnees.regle_autre) out.push(["Autre", d.donnees.regle_autre]);
  return out;
}
function comptesTypes(d) { const n = {}; d.parcelles.forEach(p => { const k = typeDe(p); n[k] = (n[k] || 0) + 1; }); return n; }
function proprietairesDe(d) { return [...new Set(d.parcelles.flatMap(p => p.proprietaires.map(x => x.nom)))]; }
function zonagesDe(d) { const s = new Map(); d.parcelles.forEach(p => (p.zonage || []).forEach(z => s.set(z.type + "|" + z.nom, z))); return [...s.values()]; }

// Fiche lisible du dossier, puis suivi de chaque parcelle.
function afficherFiche(d) {
  const ligne = (a, b) => b ? `<div class="ligne"><span>${esc(a)}</span><span>${esc(b)}</span></div>` : "";
  const n = comptesTypes(d), surf = d.parcelles.reduce((s, p) => s + (p.contenance || 0), 0);
  let h = "";
  const arch = d.archive;
  if (arch) h += `<div class="alerte">Dossier archivé le ${esc(frDate(arch.le))} par ${esc(arch.par)} : <b>${esc(arch.resultat)}</b>. Consultation seule.</div>`;
  if (d.brouillon) h += `<div class="alerte">Brouillon non enregistré${peutEditer() ? "" : " : déverrouillez le cadenas pour le terminer"}.</div>`;
  h += `<div class="chips">${Object.keys(n).map(k => chipType(k) + `<b class="nb">${n[k]}</b>`).join("")}</div>`;
  h += ligne("N° de prospection", d.code) + ligne("Commune", [...new Set(d.parcelles.map(p => p.commune).filter(Boolean))].join(", ")) + ligne("Lieu-dit", d.donnees.lieu_dit) +
    ligne("Gestionnaire", d.auteur) + ligne("Créé le", d.cree) + ligne("Parcelles", d.parcelles.length + " · " + ha(surf)) + ligne("Propriétaires", proprietairesDe(d).join(", ") || "—");
  if (d.parcelles.some(p => p.geom)) h += `<button class="btn" id="fCarte" type="button">🗺️ Carte de présentation (PDF)</button>`;
  if (d.parcelles.some(p => p.geom)) h += `<button class="btn btn2" id="fGpx" type="button">📤 Exporter ce dossier en GPX</button>`;
  h += `<h3>Récapitulatif complet</h3><p class="note">Peuplement, zonage et réglementation réunis sur une fiche : aperçu à l'écran, téléchargement Word ou envoi par e-mail. La fiche est aussi classée automatiquement dans le dossier Drive.</p>`;
  h += `<div class="boutons"><button class="btn" id="fApercu" type="button">👁 Aperçu de la fiche</button></div><div class="boutons"><button class="btn btn2" id="fWord" type="button">📄 Télécharger (Word)</button><button class="btn btn2" id="fMail" type="button">✉️ Par e-mail</button></div><div class="boutons"><button class="btn btn2" id="fDrive" type="button">💾 Enregistrer la fiche dans le Drive</button></div>`;
  if (d.enregistre) h += `<button class="btn" id="fCRIA" type="button" style="margin-top:6px">📝 Compte rendu de prospection (IA)</button>`;
  if (d.crIaUrl) h += `<a class="btn btn2" style="text-align:center;text-decoration:none" href="${esc(d.crIaUrl)}" target="_blank" rel="noopener">📁 Ouvrir le dernier compte rendu IA</a>`;
  if (arch) h += `<button class="btn btn2" id="fRestaurer" type="button">↩️ Remettre dans l'appli</button>`;
  else if (peutGererDossier(d)) h += peutEditer() ? `<button class="btn btn2" id="fModif" type="button">✏️ Modifier la saisie</button>` : `<p class="note">Déverrouillez le cadenas 🔓 pour modifier la saisie. Le suivi se renseigne à tout moment.</p>`;
  else h += `<p class="note">Dossier de ${esc(d.auteur)} : suivi en lecture seule. ${esc(d.auteur)} peut vous ouvrir la gestion depuis « Partage ».</p>`;
  if (d.driveUrl) h += `<a class="btn btn2" style="text-align:center;text-decoration:none" href="${esc(d.driveUrl)}" target="_blank" rel="noopener">📁 Ouvrir le dossier dans Drive</a>`;
  // Partage : seul le proprietaire ouvre/ferme la gestion et le suivi aux collegues.
  if (!arch && estProprioDossier(d) && d.auteurId) h += `<div class="partage"><div class="pg-txt">${d.partage ? "🔓 Gestion et suivi <b>ouverts à l'équipe</b> : tes collègues peuvent modifier." : "🔒 Gestion et suivi <b>réservés à toi</b>."}</div><button class="btn btn2" id="fPartage" type="button">${d.partage ? "Réserver à moi" : "Ouvrir à l'équipe"}</button></div>`;
  else if (!arch && !estProprioDossier(d) && d.partage) h += `<p class="note">🔓 ${esc(d.auteur)} t'a ouvert la gestion et le suivi de ce dossier.</p>`;
  if (d.driveUrl) h += `<a class="btn btn2" style="text-align:center;text-decoration:none" href="${esc(d.sheetUrl || d.driveUrl)}" target="_blank" rel="noopener">📊 Tableau de suivi du dossier</a>`;
  // Synthese d'avancement du lot
  h += syntheseHtml(d);
  h += `<h3>Photos</h3><div class="photos" id="dPhotos"></div>`;
  h += `<h3>Suivi des parcelles</h3>`;
  if (!d.enregistre) h += `<p class="note">Le suivi démarre une fois le dossier enregistré.</p>`;
  Object.keys(TYPES).forEach(k => {
    const ps = d.parcelles.filter(p => typeDe(p) === k);
    if (!ps.length) return;
    h += `<div class="sous-dossier" style="--c:${TYPES[k].c}"><div class="sd-tete">📁 ${esc(TYPES[k].dossier)} (${ps.length})</div>${ps.map(p => htmlCarteSuivi(p, d)).join("")}</div>`;
  });
  if (d.enregistre && !arch) h += `<h3>Archiver</h3><p class="note">Le dossier est archivé automatiquement quand toutes ses parcelles sont closes. Vous pouvez aussi l'archiver vous-même.</p><button class="btn btn2" id="fArchiver" type="button">🗄 Archiver ce dossier</button>`;
  ouvrirSheet(d.nom, h, true);
  brancherFiche(d);
  dessinerParcellesCourantes();
  afficherPhotos(d, false);
}
function htmlEnteteSuivi(p, d) {
  const e = etatSuivi(p, d), pc = e.total ? Math.round(e.faites / e.total * 100) : 0, st = STATUTS[statutParcelle(p)];
  return `<div class="t"><b>${esc(titreParcelle(p))}</b> <span class="statut-pill" style="--c:${st.c}">${esc(st.l)}</span><small>${p.contenance ? ha(p.contenance) + " · " : ""}${esc(texteProprio(p))}</small></div>
    <div class="etat ${e.cls}">${e.fini ? "" : "Prochaine étape : "}<b>${esc(e.lib)}</b>${e.relance ? `<span class="relance">À relancer · ${joursDepuis(e.derniere)} j</span>` : ""}</div>
    <div class="prog"><i style="width:${pc}%"></i></div><small class="note">${e.faites}/${e.total} étapes · dernière action ${frDate(e.derniere) || "—"}</small>`;
}
function htmlCarteSuivi(p, d) {
  const id = esc(p.idu);
  return `<div class="carte-suivi" data-carte="${id}"><div class="entete" id="ent-${id}">${htmlEnteteSuivi(p, d)}</div>
    <div class="boutons"><button type="button" class="btn2 mini" data-ouvrir="${id}">Suivi ▾</button>${d.archive ? "" : `<button type="button" class="btn2 mini" data-mail="${id}">✉️ Courrier par e-mail</button><button type="button" class="btn2 mini" data-dl="${id}">📄 Courrier</button>`}</div>
    <div class="detail" id="det-${id}" hidden></div></div>`;
}
function htmlDetailSuivi(p, d) {
  const s = suiviDe(p), f = s.f, ok = peutSuivre(d), dis = ok ? "" : "disabled";
  let h = `<div class="groupe"><label>Date de prospection</label><input type="date" data-sv="prospection" value="${esc(datePros(p, d))}" ${dis}></div>`;
  h += `<div class="groupe"><label>Contact du propriétaire</label><input type="email" data-sv="email_proprio" placeholder="E-mail" value="${esc((f.email_proprio || {}).v || "")}" ${dis}><input class="autre" type="tel" data-sv="tel_proprio" placeholder="Téléphone" value="${esc((f.tel_proprio || {}).v || "")}" ${dis}><input class="autre" type="text" data-sv="indivisaire" placeholder="Indivisaire / autre contact" value="${esc((f.indivisaire || {}).v || "")}" ${dis}>`;
  const em = (f.email_proprio || {}).v, te = (f.tel_proprio || {}).v;
  if (em || te) h += `<div class="liens">${em ? `<a href="mailto:${esc(em)}">✉️ Écrire</a>` : ""}${te ? `<a href="tel:${esc(String(te).replace(/\s/g, ""))}">📞 Appeler</a>` : ""}</div>`;
  h += `</div><div class="etapes">`;
  etapesDe(p).forEach(e => {
    const v = f[e.k] || {}, fait = etapeFaite(f, e), bloque = e.pos && !offreOui(f);
    h += `<div class="etape ${fait ? "fait" : ""} ${bloque ? "bloque" : ""}"><span class="ico">${fait ? "✓" : ""}</span><div class="lib">${esc(e.l)}${bloque ? `<small>Après une offre acceptée</small>` : ""}${v.par ? `<small>par ${esc(v.par)}</small>` : ""}</div>`;
    if (e.choix) h += `<div class="choix petit">${e.choix.map(c => `<button type="button" data-rep="${esc(e.k)}" data-v="${esc(c)}" class="${v.r === c ? "on" : ""}" ${dis}>${esc(c)}</button>`).join("")}</div>`;
    if (e.mode) h += `<div class="choix petit mode">${["Téléphone", "Rencontre"].map(c => `<button type="button" data-mode="${esc(e.k)}" data-v="${esc(c)}" class="${v.mode === c ? "on" : ""}" ${dis}>${c}</button>`).join("")}</div>`;
    h += `<input type="date" data-sv="${esc(e.k)}" value="${esc(v.v || "")}" aria-label="${esc(e.l)} : date" ${dis || (bloque ? "disabled" : "")}>`;
    if (!fait && !bloque && !e.choix) h += `<button type="button" class="mini" data-auj="${esc(e.k)}" ${dis}>Aujourd'hui</button>`;
    h += `<button type="button" class="mini-doc" data-doc="${esc(e.k)}" data-pidu="${esc(p.idu)}" ${dis} title="Scanner / photographier un document pour cette étape">📷</button>`;
    h += `</div>`;
    h += `<div class="vignettes" id="vg-${esc(p.idu)}-${esc(e.k)}"></div>`;
    if (e.k === "contact") {
      h += `<div class="groupe"><label>Réponse / suite donnée</label><textarea rows="2" data-sv="reponse" placeholder="Ex. OK pour couper · à rappeler · ne souhaite pas…" ${dis}>${esc((f.reponse || {}).v || "")}</textarea></div>`;
      h += `<div class="groupe"><label>Date de relance</label><input type="date" data-sv="relance" value="${esc((f.relance || {}).v || "")}" ${dis}></div>`;
    }
    if (e.k === "offre") {
      h += `<div class="groupe deux"><div><label>Volume estimé (m³)</label><input type="number" inputmode="decimal" step="any" data-sv="volume" value="${esc((f.volume || {}).v || "")}" ${dis}></div><div><label>Prix / offre (€)</label><input type="number" inputmode="decimal" step="any" data-sv="prix" value="${esc((f.prix || {}).v || "")}" ${dis}></div></div>`;
    }
  });
  h += `</div>`;
  // Documents de la parcelle : scans/photos rangés dans le sous-dossier Drive, + ceux déposés dans le Drive.
  h += `<div class="groupe"><label>Documents de la parcelle</label><button type="button" class="btn btn2" data-docadd="${esc(p.idu)}" ${dis}>📷 Scanner / photographier un document</button><a class="btn btn2" id="driveparc-${esc(p.idu)}" href="#" target="_blank" rel="noopener" hidden style="text-align:center;text-decoration:none">📁 Ouvrir le dossier Drive de la parcelle</a><div class="docs-parc" id="docs-${esc(p.idu)}"><p class="note">Chargement…</p></div></div>`;
  const cl = f.cloture || {};
  h += `<div class="groupe"><label>Clôturer le suivi</label><div class="choix petit">${["Terminé", "Abandonné"].map(c => `<button type="button" data-clot="${c}" class="${cl.v && cl.r === c ? "on" : ""}" ${dis}>${c}</button>`).join("")}</div></div>`;
  h += `<div class="groupe"><label>Notes</label>${s.notes.filter(n => !n.del).map(n => `<div class="note-suivi"><small>${frDate(n.date)} · ${esc(n.par || "")}</small>${esc(n.txt)}</div>`).join("") || `<p class="note">Aucune note.</p>`}<textarea rows="2" data-note placeholder="Appel, échange, remarque…" ${dis}></textarea><button type="button" class="btn btn2" data-ajnote ${dis}>Ajouter la note</button></div>`;
  return h;
}
function majCarteParcelle(d, p) {
  const e = document.getElementById("ent-" + p.idu); if (e) e.innerHTML = htmlEnteteSuivi(p, d);
  const det = document.getElementById("det-" + p.idu); if (det && !det.hidden) det.innerHTML = htmlDetailSuivi(p, d);
}
// Reclasse la fiche recap a jour dans le dossier Drive (si le dossier est enregistre).
async function classerFicheDrive(d) {
  if (!d.enregistre) return;
  const fiche = await ficheDossier(d);
  await dbPut("courriers", fiche);
  await enfiler({ action: "save_file", source: "courriers", ref: fiche.id, dossierId: d.id, dossierNom: d.nom });
}
// Version lisible a l'ecran de la fiche recapitulative (meme contenu que le Word).
function htmlRecapLisible(d) {
  const ligne = (a, b) => b ? `<div class="ligne"><span>${esc(a)}</span><span>${esc(b)}</span></div>` : "";
  const n = comptesTypes(d), surf = d.parcelles.reduce((s, p) => s + (p.contenance || 0), 0);
  let h = `<div class="recap-tete"><h1>Fiche récapitulative de prospection</h1><div class="recap-sous">${esc(d.nom)}</div></div>`;
  h += `<div class="chips">${Object.keys(n).map(k => chipType(k) + `<b class="nb">${n[k]}</b>`).join("")}</div>`;
  h += ligne("N° de prospection", d.code) + ligne("Commune(s)", [...new Set(d.parcelles.map(p => p.commune).filter(Boolean))].join(", ")) + ligne("Lieu-dit", d.donnees.lieu_dit) +
    ligne("Gestionnaire", d.auteur) + ligne("Créé le", d.cree) + ligne("Parcelles", d.parcelles.length + " · " + ha(surf)) + ligne("Propriétaires", proprietairesDe(d).join(", ") || "—");
  h += tableauParcelles(d);
  themesUtiles(d).forEach(t => {
    if (t.bois) {
      const bois = d.parcelles.filter(p => !sansBois(typeDe(p)));
      if (!bois.length) return;
      h += `<h2>${esc(t.titre)}</h2>`;
      // Regroupe les parcelles qui ont le même peuplement : on ne répète pas l'info.
      const sig = p => JSON.stringify([natureDe(d, p)].concat(t.champs.map(c => valeurLisibleDe(peuplObj(d, p), c.k))));
      const groupes = new Map();
      bois.forEach(p => { const s = sig(p); if (!groupes.has(s)) groupes.set(s, []); groupes.get(s).push(p); });
      [...groupes.values()].forEach(ps => {
        const p = ps[0], src = peuplObj(d, p), nn = natureDe(d, p);
        const champs = t.champs.map(c => { const v = valeurLisibleDe(src, c.k); return v ? `<span><b>${esc(c.l)}</b> ${esc(v)}</span>` : ""; }).filter(Boolean).join(`<span class="sep">·</span>`);
        const lib = ps.length === bois.length ? `Commun aux ${bois.length} parcelles` : (ps.length > 1 ? ps.length + " parcelles : " : "Parcelle ") + ps.map(x => sansZero(x.section) + " " + sansZero(x.numero)).join(", ");
        h += `<div class="pg"><div class="pg-tete">${esc(lib)}${nn ? `<span class="pg-nat" style="--c:${couleurParcelle(d, p).c}">${esc(nn)}</span>` : ""}</div><div class="pg-champs">${champs || "Rien de précisé."}</div></div>`;
      });
    } else {
      const l = t.champs.map(c => ligne(c.l, valeurLisible(d, c.k))).join("");
      h += `<h2>${esc(t.titre)}</h2>${l || `<p class="note">Rien de saisi.</p>`}`;
    }
  });
  h += `<h2>Réglementation communale</h2>` + (reglesLisibles(d).map(x => ligne(x[0], x[1])).join("") || `<p class="note">Rien de saisi.</p>`);
  h += `<h2>Zonage réglementaire</h2>` + htmlZoneDossier(d);
  return h;
}
// Apercu plein ecran de la fiche, avec telechargement, e-mail et impression PDF.
function apercuRecap(d) {
  fermerApercuRecap();
  const o = document.createElement("div"); o.id = "recapP";
  o.innerHTML = `<div class="cp-barre">
      <button class="btn" id="rpPrint" type="button">🖨️ Imprimer / PDF</button>
      <button class="btn btn2" id="rpWord" type="button">📄 Word</button>
      <button class="btn btn2" id="rpMail" type="button">✉️ E-mail</button>
      <button class="btn btn2" id="rpClose" type="button">Fermer</button>
    </div><div class="recap-feuille">${htmlRecapLisible(d)}</div>`;
  document.body.appendChild(o);
  $("rpClose").onclick = fermerApercuRecap;
  $("rpPrint").onclick = () => window.print();
  $("rpWord").onclick = async () => { telecharger(await ficheDossier(d)); classerFicheDrive(d); };
  $("rpMail").onclick = async () => { await envoyerParMail(await ficheDossier(d), `Fiche récapitulative ${d.nom}`); classerFicheDrive(d); };
}
function fermerApercuRecap() { const o = $("recapP"); if (o) o.remove(); }
function brancherFiche(d) {
  const c = $("sheetCorps"), parc = idu => d.parcelles.find(x => x.idu === idu);
  if ($("fApercu")) $("fApercu").onclick = () => apercuRecap(d);
  $("fWord").onclick = async () => { telecharger(await ficheDossier(d)); classerFicheDrive(d); };
  $("fMail").onclick = async () => { await envoyerParMail(await ficheDossier(d), `Fiche récapitulative ${d.nom}`); classerFicheDrive(d); };
  if ($("fDrive")) $("fDrive").onclick = async () => { if (!d.enregistre) { toast("Enregistre d'abord le dossier", 1); return; } await classerFicheDrive(d); toast("Fiche récapitulative classée dans le Drive"); };
  if ($("fCarte")) $("fCarte").onclick = () => cartePresentation(d);
  if ($("fCRIA")) $("fCRIA").onclick = () => compteRenduProspection(d);
  if ($("fGpx")) $("fGpx").onclick = () => exporterGpx(d);
  if ($("fRestaurer")) $("fRestaurer").onclick = () => restaurer(d);
  if ($("fArchiver")) $("fArchiver").onclick = () => choisirArchivage(d);
  if ($("fModif")) $("fModif").onclick = () => { vueDossier = "saisie"; outil = "saisie"; document.querySelectorAll("[data-outil]").forEach(x => x.classList.toggle("on", x.dataset.outil === "saisie")); bandeau(null); afficherDossier(); };
  if ($("fPartage")) $("fPartage").onclick = () => basculerPartage(d);
  c.addEventListener("click", async e => {
    const t = e.target;
    const o = t.closest("[data-ouvrir]");
    if (o) { const det = document.getElementById("det-" + o.dataset.ouvrir); det.hidden = !det.hidden; if (!det.hidden) { det.innerHTML = htmlDetailSuivi(parc(o.dataset.ouvrir), d); chargerDocuments(parc(o.dataset.ouvrir), d); } o.textContent = det.hidden ? "Suivi ▾" : "Suivi ▴"; return; }
    const m = t.closest("[data-mail]"); if (m) { const l = await courrierDe(d, parc(m.dataset.mail)); if (l) envoyerParMail(l, `Courrier ${d.nom} : ${l.destinataire || "propriétaire à compléter"}`); return; }
    const dl = t.closest("[data-dl]"); if (dl) { const l = await courrierDe(d, parc(dl.dataset.dl)); if (l) telecharger(l); return; }
    // Documents : capture (scan/photo), ouverture, signature, e-mail.
    const bdoc = t.closest("[data-doc]"); if (bdoc) { if (peutSuivre(d)) demanderDocument(d, parc(bdoc.dataset.pidu), bdoc.dataset.doc); return; }
    const badd = t.closest("[data-docadd]"); if (badd) { if (peutSuivre(d)) demanderDocument(d, parc(badd.dataset.docadd), ""); return; }
    const vg = t.closest("[data-vdoc]");
    if (vg) { const items = _docsP[vg.dataset.pidu] || [], it = items[+vg.dataset.vdoc], pp = parc(vg.dataset.pidu); if (it && pp) ouvrirDocument(it, pp, d); return; }
    const carte = t.closest("[data-carte]"); if (!carte || !peutSuivre(d)) return;
    const p = parc(carte.dataset.carte);
    if (t.dataset.auj) { await majSuivi(d, p, t.dataset.auj, { v: isoJour() }); return; }
    if (t.dataset.mode) { const cur = suiviDe(p).f[t.dataset.mode] || {}; await majSuivi(d, p, t.dataset.mode, Object.assign({}, cur, { mode: t.dataset.v })); return; }
    if (t.dataset.rep) { const cur = suiviDe(p).f[t.dataset.rep] || {}; const off = cur.r === t.dataset.v; await majSuivi(d, p, t.dataset.rep, Object.assign({}, cur, { v: cur.v || isoJour(), r: off ? "" : t.dataset.v })); return; }
    if (t.dataset.clot) { const cur = suiviDe(p).f.cloture || {}; const off = cur.v && cur.r === t.dataset.clot; await majSuivi(d, p, "cloture", off ? { v: "" } : { v: isoJour(), r: t.dataset.clot }); return; }
    if (t.dataset.ajnote !== undefined) {
      const ta = carte.querySelector("[data-note]"), txt = ta.value.trim(); if (!txt) return;
      suiviDe(p).notes.push({ id: uuid(), txt, date: isoJour(), par: user.nom, t: Date.now() });
      await dbPut("dossiers", d); enfiler({ action: "save_suivi", dossierId: d.id, idu: p.idu, suivi: p.suivi });
      majCarteParcelle(d, p); toast("Note ajoutée");
    }
  });
  c.addEventListener("change", async e => {
    const t = e.target, carte = t.closest("[data-carte]"); if (!carte || !t.dataset.sv || !peutSuivre(d)) return;
    const p = parc(carte.dataset.carte), k = t.dataset.sv, cur = suiviDe(p).f[k] || {};
    await majSuivi(d, p, k, Object.assign({}, cur, { v: t.value }));
  });
}
function telecharger(doc) { const a = document.createElement("a"); a.href = URL.createObjectURL(doc.blob); a.download = doc.nom; document.body.appendChild(a); a.click(); a.remove(); }

// ---- Import / export GPX (Iphigénie, QGIS, GPS…) ---------------
function xmlEsc(s) { return String(s == null ? "" : s).replace(/[<>&'"]/g, c => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;" }[c])); }
// Anneaux [lat,lng] d'une géométrie GeoJSON (Polygon / MultiPolygon).
function anneauxGeom(g) {
  const rings = []; if (!g) return rings;
  const poly = co => co.forEach(r => rings.push(r.map(c => [c[1], c[0]])));
  if (g.type === "Polygon") poly(g.coordinates); else if (g.type === "MultiPolygon") g.coordinates.forEach(poly);
  return rings;
}
function centroideGeom(g) { const rs = anneauxGeom(g); if (!rs.length) return null; const r = rs[0]; let x = 0, y = 0; r.forEach(p => { x += p[0]; y += p[1]; }); return [x / r.length, y / r.length]; }
function exporterGpx(dossierCible) {
  const src = dossierCible ? [dossierCible] : dossiers;
  let wpt = "", trk = "";
  src.forEach(d => d.parcelles.forEach(p => {
    anneauxGeom(p.geom).forEach(r => { trk += `<trk><name>${xmlEsc(d.nom + " · " + titreParcelle(p))}</name><trkseg>` + r.map(pt => `<trkpt lat="${pt[0]}" lon="${pt[1]}"></trkpt>`).join("") + `</trkseg></trk>`; });
    const c = centroideGeom(p.geom); if (c) wpt += `<wpt lat="${c[0]}" lon="${c[1]}"><name>${xmlEsc(titreParcelle(p))}</name><desc>${xmlEsc(d.nom)}</desc></wpt>`;
  }));
  if (!dossierCible) annots.forEach(a => {
    if (a.type === "repere") wpt += `<wpt lat="${a.pts[0][0]}" lon="${a.pts[0][1]}"><name>${xmlEsc(a.nom)}</name></wpt>`;
    else if (a.pts.length > 1) trk += `<trk><name>${xmlEsc(a.nom)}</name><trkseg>` + a.pts.map(pt => `<trkpt lat="${pt[0]}" lon="${pt[1]}"></trkpt>`).join("") + `</trkseg></trk>`;
  });
  if (!wpt && !trk) { toast("Rien à exporter", 1); return; }
  const gpx = `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="ProspectBois" xmlns="http://www.topografix.com/GPX/1/1">\n${wpt}\n${trk}\n</gpx>`;
  telecharger({ nom: (dossierCible ? dossierCible.nom : "ProspectBois") + ".gpx", blob: new Blob([gpx], { type: "application/gpx+xml" }) });
  toast("Export GPX prêt");
}
async function importerGpx(file) {
  let txt; try { txt = await file.text(); } catch (e) { toast("Lecture du fichier impossible", 1); return; }
  const doc = new DOMParser().parseFromString(txt, "application/xml");
  if (doc.querySelector("parsererror") || doc.documentElement.nodeName.toLowerCase() !== "gpx") { toast("Fichier GPX illisible", 1); return; }
  const nb = x => +(+x).toFixed(6); let n = 0; const lot = [];
  const localAnnot = (type, nom, pts, mesure) => { const a = { id: uuid(), type, nom, pts, mesure, auteur: user.nom, date: new Date().toLocaleDateString("fr-FR") }; annots.push(a); lot.push(a); return a; };
  for (const w of doc.getElementsByTagName("wpt")) {
    const la = nb(w.getAttribute("lat")), lo = nb(w.getAttribute("lon"));
    if (!isFinite(la) || !isFinite(lo)) continue;
    const nom = (w.getElementsByTagName("name")[0] || {}).textContent || "Point importé";
    localAnnot("repere", nom, [[la, lo]], ""); n++;
  }
  const lignes = [...doc.getElementsByTagName("trk"), ...doc.getElementsByTagName("rte")];
  for (const t of lignes) {
    const nom = (t.getElementsByTagName("name")[0] || {}).textContent || "Trace importée";
    const pts = [...t.getElementsByTagName("trkpt"), ...t.getElementsByTagName("rtept")].map(p => [nb(p.getAttribute("lat")), nb(p.getAttribute("lon"))]).filter(p => isFinite(p[0]) && isFinite(p[1]));
    if (pts.length > 1) { localAnnot("trace", nom, pts, fmtLong(longueur(pts.map(x => L.latLng(x[0], x[1]))))); n++; }
  }
  // Écriture locale en un lot, puis un seul envoi au serveur en arrière-plan (fini l'aller-retour réseau par point).
  for (const a of lot) { await dbPut("annots", a); await dbPut("queue", { action: "save_annot", data: a }); }
  dessinerAnnots();
  toast(n ? `${n} élément(s) GPX importé(s)` : "Aucun point ou trace dans ce GPX", n ? 0 : 1);
  if (lot.length) vider().then(majBanniere).catch(() => {});
}

// ---- Import de polygones (KML/KMZ, GeoJSON, Shapefile .zip, GPX) → dossier « IMPORT » ----
// Chaque polygone est rattache au cadastre pour recuperer section / numero / zonage.
const fermerAnneau = r => (r.length && (r[0][0] !== r[r.length - 1][0] || r[0][1] !== r[r.length - 1][1])) ? r.concat([r[0]]) : r;
function polysDeGeom(g, nom, out) {
  if (!g) return;
  const push = coords => { const r = fermerAnneau(coords.map(c => [+c[0], +c[1]]).filter(p => isFinite(p[0]) && isFinite(p[1]))); if (r.length >= 4) out.push({ nom, ring: r }); };
  if (g.type === "Polygon") push(g.coordinates[0] || []);
  else if (g.type === "MultiPolygon") (g.coordinates || []).forEach(pl => push(pl[0] || []));
  else if (g.type === "GeometryCollection") (g.geometries || []).forEach(x => polysDeGeom(x, nom, out));
}
function polysDeGeoJSON(gj) {
  const out = [];
  const feats = gj.type === "FeatureCollection" ? (gj.features || []) : gj.type === "Feature" ? [gj] : gj.type ? [{ geometry: gj, properties: {} }] : [];
  feats.forEach(f => { const pr = f.properties || {}; const nom = pr.nom || pr.name || pr.NOM || pr.libelle || pr.Name || ""; polysDeGeom(f.geometry, nom, out); });
  return out;
}
function polysDeKml(txt) {
  const doc = new DOMParser().parseFromString(txt, "application/xml"), out = [];
  [...doc.getElementsByTagName("Placemark")].forEach(pm => {
    const nom = ((pm.getElementsByTagName("name")[0] || {}).textContent || "").trim();
    [...pm.getElementsByTagName("Polygon")].forEach(pg => {
      const ob = pg.getElementsByTagName("outerBoundaryIs")[0] || pg;
      const co = (ob.getElementsByTagName("coordinates")[0] || {}).textContent || "";
      const ring = co.trim().split(/\s+/).map(s => s.split(",").map(Number)).filter(c => isFinite(c[0]) && isFinite(c[1])).map(c => [c[0], c[1]]);
      if (ring.length >= 3) out.push({ nom, ring: fermerAnneau(ring) });
    });
  });
  return out;
}
function polysDeGpx(txt) {
  const doc = new DOMParser().parseFromString(txt, "application/xml"), out = [];
  [...doc.getElementsByTagName("trk"), ...doc.getElementsByTagName("rte")].forEach(t => {
    const nom = ((t.getElementsByTagName("name")[0] || {}).textContent || "").trim();
    const pts = [...t.getElementsByTagName("trkpt"), ...t.getElementsByTagName("rtept")].map(p => [+p.getAttribute("lon"), +p.getAttribute("lat")]).filter(c => isFinite(c[0]) && isFinite(c[1]));
    if (pts.length >= 3) out.push({ nom, ring: fermerAnneau(pts) }); // trace fermee = zone
  });
  return out;
}
async function lirePolygones(file) {
  const nom = file.name.toLowerCase();
  if (nom.endsWith(".geojson") || nom.endsWith(".json")) return polysDeGeoJSON(JSON.parse(await file.text()));
  if (nom.endsWith(".kml")) return polysDeKml(await file.text());
  if (nom.endsWith(".gpx")) return polysDeGpx(await file.text());
  if (nom.endsWith(".kmz")) {
    const z = await JSZip.loadAsync(await file.arrayBuffer());
    const k = Object.keys(z.files).find(n => n.toLowerCase().endsWith(".kml"));
    return k ? polysDeKml(await z.files[k].async("string")) : [];
  }
  if (nom.endsWith(".zip")) {
    if (typeof shp !== "function") throw new Error("Shapefile non supporté ici");
    const gj = await shp(await file.arrayBuffer()), cols = Array.isArray(gj) ? gj : [gj], out = [];
    cols.forEach(c => polysDeGeoJSON(c).forEach(x => out.push(x)));
    return out;
  }
  throw new Error("Format non reconnu");
}
const centreAnneau = ring => { let x = 0, y = 0; ring.forEach(c => { x += c[0]; y += c[1]; }); return { lng: x / ring.length, lat: y / ring.length }; };
const reduireAnneau = (ring, max) => { if (ring.length <= max) return ring; const pas = Math.ceil(ring.length / (max - 1)), r = ring.filter((_, i) => i % pas === 0); if (r[r.length - 1] !== ring[ring.length - 1]) r.push(ring[ring.length - 1]); return r; };
// Parcelles cadastrales sous un polygone importe. Si le cadastre est injoignable, on garde le polygone tel quel.
async function parcellesDePolygone(poly) {
  const geom = { type: "Polygon", coordinates: [reduireAnneau(poly.ring, 50)] };
  let feats = [];
  try { feats = (await getJson2(`${APICARTO}/cadastre/parcelle?source_ign=PCI&geom=${geomParam(geom)}`)).features || []; } catch (e) { feats = []; }
  if (feats.length) return feats.map(f => { const outer = (anneaux(f.geometry)[0] || [])[0] || poly.ring; return depuisFeature(f, centreAnneau(outer)); });
  const c = centreAnneau(poly.ring);
  return [{ idu: "IMPORT-" + uuid().slice(0, 8), insee: "", commune: poly.nom || "", prefixe: "000", section: "", numero: "", feuille: "", echelle: "", arrondissement: "", contenance: 0, lat: +c.lat.toFixed(6), lng: +c.lng.toFixed(6), geom: simplifier(geom), proprietaires: [], proprioEtat: "attente", zonage: [], zonageManquants: null, etat: "ok", importLibre: true }];
}
function demanderImportPoly() { $("fichierPoly").click(); }
async function importerPolygones(file) {
  let polys;
  try { polys = await lirePolygones(file); }
  catch (e) { toast("Fichier illisible : " + (e.message || e), 1); return; }
  if (!polys.length) { toast("Aucun polygone trouvé dans ce fichier", 1); return; }
  if (!navigator.onLine) { toast("Pas de réseau : connexion requise pour le rattachement cadastre", 1); return; }
  toast(`Import : ${polys.length} polygone(s), rattachement au cadastre…`);
  const parcelles = [], vus = new Set();
  for (let i = 0; i < polys.length; i++) {
    let lot = [];
    try { lot = await parcellesDePolygone(polys[i]); } catch (e) { lot = []; }
    lot.forEach(p => { if (!vus.has(p.idu)) { vus.add(p.idu); p.type = "BOIS"; p.ajoute = isoJour(); parcelles.push(p); } });
    toast(`Import : ${i + 1}/${polys.length} · ${parcelles.length} parcelle(s)`);
  }
  if (!parcelles.length) { toast("Aucune parcelle rattachée (cadastre introuvable)", 1); return; }
  const d = {
    id: uuid(), code: codeDossier(), nom: "", commune: parcelles[0].commune || "", insee: parcelles[0].insee || "",
    auteur: user.nom, auteurId: user.id, cree: new Date().toLocaleDateString("fr-FR"), statut: "",
    donnees: { _contact: monContact(), _import: true }, parcelles, enregistre: false, brouillon: true, driveUrl: "", importe: true
  };
  d.nom = nomDossier(d);
  dossiers.push(d); await dbPut("dossiers", d); dessinerProspections();
  toast(`Dossier « ${d.nom} » : ${parcelles.length} parcelle(s). Zonage en cours…`);
  // Zonage par parcelle, en arriere-plan, sans bloquer l'affichage.
  for (const p of parcelles) if (p.etat === "ok" && !p.importLibre) { try { await chargerZonage(p); await dbPut("dossiers", d); } catch (e) {} }
  dossierCourant = d; vueDossier = "fiche";
  await enregistrerDossier(d);
  dessinerProspections();
  toast(`Import « ${d.nom} » terminé : ${parcelles.length} parcelle(s).`);
}

// ---- Documents des parcelles (scan/photo → Drive, signature, e-mail) ----
let ctxDoc = null; // contexte de capture en cours
function labelEtape(k) { const e = ETAPES.find(x => x.k === k); return e ? e.l : (k || ""); }
function demanderDocument(d, p, etape) { if (!p) return; ctxDoc = { d, p, etape }; $("fichierDoc").click(); }
async function creerDocument(ctx, file) {
  let blob = file, mime = file.type || "application/octet-stream", ext = mime.includes("pdf") ? "pdf" : "jpg";
  if (mime.startsWith("image/")) { try { blob = await reduirePhoto(file); mime = "image/jpeg"; ext = "jpg"; } catch (e) {} }
  const d = ctx.d, p = ctx.p;
  const base = `${d.code}_${sansZero(p.section)}${sansZero(p.numero)}${ctx.etape ? "_" + ctx.etape : ""}`.replace(/\s+/g, "");
  const nom = `${base}_${Date.now().toString().slice(-6)}.${ext}`;
  const doc = { id: uuid(), dossierId: d.id, dossierNom: d.nom, idu: p.idu, parcelle: labelParcelleDrive(p), etape: ctx.etape || "", nom, mime, blob, date: new Date().toLocaleDateString("fr-FR"), auteur: user.nom };
  await dbPut("documents", doc);
  await enfiler({ action: "save_file", source: "documents", ref: doc.id, dossierId: d.id, dossierNom: d.nom, sousDossiers: [doc.parcelle] });
  toast("Document ajouté : " + nom);
  return doc;
}
async function docsLocaux(idu) { return (await dbAll("documents")).filter(x => x.idu === idu); }
let _docsP = {}; // items de documents par idu de parcelle (pour l'ouverture au clic sur une vignette)
function vignetteHtml(it, i, pidu) {
  const img = (it.mime || "").startsWith("image/");
  const src = (it.local && img) ? URL.createObjectURL(it.local.blob) : "";
  const media = src ? `<img src="${src}" alt="" loading="lazy">` : `<span class="v-ico">${img ? "🖼️" : "📄"}</span>`;
  return `<button type="button" class="vign" data-vdoc="${i}" data-pidu="${esc(pidu)}" title="${esc(it.nom)}">${media}${it.surDrive ? "" : `<span class="v-wait" title="Envoi en cours…">⏳</span>`}</button>`;
}
// Documents d'une parcelle (local + Drive), affichés en miniatures sous l'étape concernée.
async function chargerDocuments(d, p) {
  const loc = await docsLocaux(p.idu);
  let drive = [], folderUrl = "";
  try { const r = await apiGet({ action: "get_documents", dossierId: d.id, dossierNom: d.nom, parcelle: labelParcelleDrive(p) }); if (r && r.documents) drive = r.documents; if (r && r.folderUrl) folderUrl = r.folderUrl; } catch (e) {}
  const lk = $("driveparc-" + p.idu); if (lk) { if (folderUrl) { lk.href = folderUrl; lk.hidden = false; } else lk.hidden = true; }
  const noms = new Set(loc.map(x => x.nom));
  const items = loc.map(x => ({ local: x, nom: x.nom, etape: x.etape || "", date: x.date, mime: x.mime, surDrive: drive.some(y => y.nom === x.nom) }))
    .concat(drive.filter(y => !noms.has(y.nom)).map(y => ({ drive: y, nom: y.nom, etape: y.etape || "", date: (y.date || "").slice(0, 10), mime: y.mime, surDrive: true })));
  _docsP[p.idu] = items;
  const prefixe = "vg-" + p.idu + "-";
  const conteneurs = [].slice.call(document.querySelectorAll(`[id^="${prefixe}"]`));
  const clesEtapes = new Set(conteneurs.map(c => c.id.slice(prefixe.length)));
  conteneurs.forEach(c => {
    const k = c.id.slice(prefixe.length);
    const lot = items.map((it, i) => [it, i]).filter(([it]) => it.etape === k);
    c.innerHTML = lot.map(([it, i]) => vignetteHtml(it, i, p.idu)).join("");
    c.hidden = !lot.length;
  });
  const cont = $("docs-" + p.idu);
  if (cont) {
    cont._items = items;
    const autres = items.map((it, i) => [it, i]).filter(([it]) => !clesEtapes.has(it.etape));
    cont.innerHTML = autres.length ? `<div class="vignettes">${autres.map(([it, i]) => vignetteHtml(it, i, p.idu)).join("")}</div>`
      : `<p class="note">Aucun autre document. Un scan/photo pris sous une étape apparaît en miniature juste sous cette étape ; touchez-la pour l'ouvrir, la modifier ou l'envoyer.</p>`;
  }
}
// Visualiseur d'un document : voir en grand, modifier/signer, enregistrer, envoyer par e-mail.
function ouvrirDocument(it, p, d) {
  const img = (it.mime || "").startsWith("image/");
  const o = document.createElement("div"); o.id = "docView"; o.className = "doc-plein";
  const media = (it.local && img) ? `<img src="${URL.createObjectURL(it.local.blob)}" alt="${esc(it.nom)}">`
    : it.drive ? `<div class="doc-pdf"><span>📄</span><b>${esc(it.nom)}</b><a class="btn btn2" href="${esc(it.drive.url)}" target="_blank" rel="noopener">Ouvrir dans Drive</a></div>`
    : `<div class="doc-pdf"><span>📄</span><b>${esc(it.nom)}</b></div>`;
  o.innerHTML = `<div class="cp-barre"><b class="dv-nom">${esc(it.nom)}</b><span class="dv-sp"></span>`
    + `${(img && it.local && peutSuivre(d)) ? `<button class="btn btn2" id="dvEdit">✍️ Modifier</button>` : ""}`
    + `${it.local ? `<button class="btn btn2" id="dvSave">💾 Enregistrer</button>` : ""}`
    + `<button class="btn btn2" id="dvMail">✉️ Envoyer</button><button class="btn" id="dvClose">Fermer</button></div>`
    + `<div class="doc-zone">${media}</div>`;
  document.body.appendChild(o);
  $("dvClose").onclick = () => o.remove();
  if ($("dvEdit")) $("dvEdit").onclick = () => { o.remove(); signerDocument(it, p, d); };
  if ($("dvSave")) $("dvSave").onclick = () => { const a = document.createElement("a"); a.href = URL.createObjectURL(it.local.blob); a.download = it.nom; document.body.appendChild(a); a.click(); a.remove(); };
  $("dvMail").onclick = () => { o.remove(); envoyerDocumentMail(it, p); };
}
// Envoi d'un document par e-mail (proprietaire, soi, ou autre adresse).
function envoyerDocumentMail(it, p) {
  const emailProp = (suiviDe(p).f.email_proprio || {}).v || "";
  ouvrirSheet("Envoyer le document", `<div class="ligne"><span>Document</span><span>${esc(it.nom)}</span></div><h3>Destinataire</h3>`
    + `<label class="radio"><input type="radio" name="dest" value="prop" ${emailProp ? "checked" : "disabled"}> Propriétaire ${emailProp ? "(" + esc(emailProp) + ")" : "— e-mail non renseigné"}</label>`
    + `<label class="radio"><input type="radio" name="dest" value="moi" ${emailProp ? "" : "checked"}> Moi (${esc(user.email || "e-mail non renseigné")})</label>`
    + `<label class="radio"><input type="radio" name="dest" value="perso" ${user.emailPerso ? "" : "disabled"}> Ma boîte perso ${user.emailPerso ? "(" + esc(user.emailPerso) + ")" : "— à renseigner dans Compte 👤"}</label>`
    + `<label class="radio"><input type="radio" name="dest" value="autre"> Autre adresse</label><input id="mdAutre" type="email" placeholder="adresse@exemple.fr">`
    + `<label style="margin-top:10px">Message</label><textarea id="mdMsg" rows="3">Bonjour,\n\nVeuillez trouver ci-joint le document concernant votre parcelle.\n\nCordialement,\n${esc(user.nom)}</textarea>`
    + `<button class="btn" id="mdOk">✉️ Envoyer</button>`);
  $("mdOk").onclick = async () => {
    const dest = ([...document.querySelectorAll("[name=dest]")].find(x => x.checked) || {}).value;
    const to = dest === "prop" ? emailProp : dest === "moi" ? user.email : dest === "perso" ? user.emailPerso : $("mdAutre").value.trim();
    if (!to) { toast("Adresse e-mail manquante", 1); return; }
    const payload = { action: "envoyer_document", to, sujet: "Document — " + it.nom, message: $("mdMsg").value, nom: it.nom, mime: it.mime };
    if (it.local) payload.base64 = await b64(it.local.blob); else payload.fileId = it.drive.id;
    toast("Envoi en cours…");
    const r = await apiPost(payload);
    if (r && r.success) { toast("Document envoyé à " + to); fermerSheet(); } else toast(r && r.error ? r.error : "Envoi impossible (réseau ?)", 1);
  };
}
// Éditeur de signature / annotation sur une image (scan, photo).
function signerDocument(it, p, d) {
  const o = document.createElement("div"); o.id = "signP"; o.className = "sign-plein";
  o.innerHTML = `<div class="cp-barre"><button class="btn" id="sgOk">✓ Terminer</button><button class="btn btn2" id="sgUndo">Annuler le trait</button><button class="btn btn2" id="sgClear">Tout effacer</button><label class="cp-case">Stylo <input type="range" id="sgSize" min="1" max="9" value="3"></label><button class="btn btn2" id="sgClose">Fermer</button></div><p class="cp-aide">Signe ou annote directement sur le document avec le doigt / la souris, puis Terminer.</p><div class="sign-zone"><canvas id="sgCanvas"></canvas></div>`;
  document.body.appendChild(o);
  const cv = $("sgCanvas"), g = cv.getContext("2d");
  let taille = 3, dessin = false, stack = [], base = null;
  const img = new Image();
  img.onload = () => {
    const sc = Math.min(1, 1100 / img.width);
    cv.width = Math.round(img.width * sc); cv.height = Math.round(img.height * sc);
    g.drawImage(img, 0, 0, cv.width, cv.height); base = g.getImageData(0, 0, cv.width, cv.height);
  };
  img.src = URL.createObjectURL(it.local.blob);
  $("sgSize").oninput = e => taille = +e.target.value;
  const pos = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * cv.width / r.width, (e.clientY - r.top) * cv.height / r.height]; };
  cv.addEventListener("pointerdown", e => { dessin = true; if (stack.length > 20) stack.shift(); stack.push(g.getImageData(0, 0, cv.width, cv.height)); const [x, y] = pos(e); g.beginPath(); g.moveTo(x, y); g.lineWidth = taille; g.lineCap = "round"; g.lineJoin = "round"; g.strokeStyle = "#0a2a6b"; try { cv.setPointerCapture(e.pointerId); } catch (_) {} e.preventDefault(); });
  cv.addEventListener("pointermove", e => { if (!dessin) return; const [x, y] = pos(e); g.lineTo(x, y); g.stroke(); });
  cv.addEventListener("pointerup", () => dessin = false);
  $("sgUndo").onclick = () => { if (stack.length) g.putImageData(stack.pop(), 0, 0); };
  $("sgClear").onclick = () => { if (base) g.putImageData(base, 0, 0); stack = []; };
  $("sgClose").onclick = () => o.remove();
  $("sgOk").onclick = () => cv.toBlob(async blob => {
    const nom = it.nom.replace(/\.(jpe?g|png)$/i, "") + "_signe.jpg";
    const doc = { id: uuid(), dossierId: d.id, dossierNom: d.nom, idu: p.idu, parcelle: labelParcelleDrive(p), etape: it.local.etape || "", nom, mime: "image/jpeg", blob, date: new Date().toLocaleDateString("fr-FR"), auteur: user.nom };
    await dbPut("documents", doc); await enfiler({ action: "save_file", source: "documents", ref: doc.id, dossierId: d.id, dossierNom: d.nom, sousDossiers: [doc.parcelle] });
    o.remove(); toast("Document signé enregistré"); chargerDocuments(d, p);
    if (confirm("Envoyer le document signé par e-mail ?")) envoyerDocumentMail({ local: doc, nom, mime: "image/jpeg" }, p);
  }, "image/jpeg", .9);
}

async function envoyerParMail(doc, sujet) {
  if (!user.email) { toast("Renseignez votre e-mail dans Compte 👤", 1); return; }
  await dbPut("courriers", doc);
  const ok = await enfiler({ action: "envoyer_mail", source: "courriers", ref: doc.id, sujet, dossierId: doc.dossierId });
  toast(ok ? "Envoyé sur " + user.email : "Sera envoyé sur " + user.email + " au retour du réseau");
}

// ---- Photos ---------------------------------------------------
$("fichierPhoto").onchange = async e => {
  const fichiers = [...e.target.files]; e.target.value = "";
  const d = dossierCourant; if (!d) return;
  for (const f of fichiers) {
    try {
      const blob = await reduirePhoto(f), n = (await dbAll("photos")).filter(x => x.dossierId === d.id).length + 1;
      const id = uuid();
      await dbPut("photos", { id, dossierId: d.id, nom: `${d.code}_photo_${String(n).padStart(2, "0")}_${id.slice(0, 4)}.jpg`, blob, envoye: false });
    } catch (err) { toast("Photo illisible", 1); }
  }
  d.brouillon = true; dbPut("dossiers", d);
  afficherPhotos(d, true);
};
$("fichierGpx").onchange = async e => { const f = e.target.files[0]; e.target.value = ""; if (f) await importerGpx(f); };
$("fichierPoly").onchange = async e => { const f = e.target.files[0]; e.target.value = ""; if (f) await importerPolygones(f); };
$("fichierDoc").onchange = async e => { const files = [...e.target.files]; e.target.value = ""; if (!ctxDoc || !files.length) return; const ctx = ctxDoc; ctxDoc = null; for (const f of files) await creerDocument(ctx, f); chargerDocuments(ctx.d, ctx.p); };
function reduirePhoto(f) {
  return new Promise((ok, ko) => {
    const u = URL.createObjectURL(f), i = new Image();
    i.onload = () => {
      const m = 1600, r = Math.min(1, m / Math.max(i.width, i.height)), c = document.createElement("canvas");
      c.width = Math.round(i.width * r); c.height = Math.round(i.height * r);
      c.getContext("2d").drawImage(i, 0, 0, c.width, c.height);
      URL.revokeObjectURL(u);
      c.toBlob(b => b ? ok(b) : ko(new Error("photo")), "image/jpeg", .8);
    };
    i.onerror = () => { URL.revokeObjectURL(u); ko(new Error("photo")); };
    i.src = u;
  });
}
async function afficherPhotos(d, edit) {
  const el = $("dPhotos"); if (!el) return;
  const ph = (await dbAll("photos")).filter(x => x.dossierId === d.id);
  el.innerHTML = "";
  ph.forEach(x => {
    const div = document.createElement("div"), img = document.createElement("img");
    img.src = URL.createObjectURL(x.blob); img.alt = "Photo du peuplement"; div.appendChild(img);
    if (edit) {
      const b = document.createElement("button"); b.textContent = "✕"; b.type = "button"; b.setAttribute("aria-label", "Supprimer la photo");
      b.onclick = async () => {
        if (!confirm("Supprimer cette photo ?")) return;
        await dbDel("photos", x.id);
        for (const o of await dbAll("queue")) if (o.ref === x.id) await dbDel("queue", o.n);
        if (x.envoye) enfiler({ action: "delete_file", dossierId: d.id, dossierNom: d.nom, nom: x.nom, sousDossier: "Photos" });
        afficherPhotos(d, true);
      };
      div.appendChild(b);
    }
    el.appendChild(div);
  });
}

// ---- Enregistrement -------------------------------------------
function pourServeur(d) {
  const { brouillon, enregistre, ...reste } = d;
  const copie = JSON.parse(JSON.stringify(Object.assign(reste, { lisible: lisibleDossier(d) })));
  // Peuplement lisible par parcelle : le sien s'il est modifie, sinon la base du dossier.
  copie.parcelles.forEach((p, i) => {
    const src = d.parcelles[i].peuplement;
    const lp = {};
    PEUPL_CLES.forEach(k => { const o = src || d.donnees; const v = [].concat(o[k] || []), a = o[k + "_autre"]; if (a) v.push(a); lp[k] = v.join(" + "); });
    p.peupl_nature = lp.nature; p.lisiblePeupl = lp;
  });
  return copie;
}
function lisibleDossier(d) {
  const o = {};
  THEMES.forEach(t => t.champs.forEach(c => { o[c.k] = valeurLisible(d, c.k); }));
  REGLES.forEach(r => { const v = d.donnees[r.k]; o[r.k] = v ? v + (v === "OUI" && d.donnees[r.k + "_detail"] ? " : " + d.donnees[r.k + "_detail"] : "") : ""; });
  o.regle_autre = d.donnees.regle_autre || "";
  o.lieu_dit = d.donnees.lieu_dit || "";
  return o;
}
// Courriers par type et par proprietaire, et fiche, envoyes dans Drive.
// Nom du sous-dossier Drive d'une parcelle.
function labelParcelleDrive(p) {
  const s = sansZero(p.section || ""), n = sansZero(p.numero || "");
  return "Parcelle " + ((s || n) ? (s ? s + " " : "") + n : (p.idu || "")).trim();
}
async function fileDocuments(d) {
  const lettres = await genererCourriers(d), fiche = await ficheDossier(d);
  await dbPut("courriers", fiche);
  await dbPut("queue", { action: "vider_courriers", dossierId: d.id, dossierNom: d.nom });
  // Chaque courrier est classe dans le sous-dossier de chaque parcelle qu'il concerne.
  for (const l of lettres) {
    const sousDossiers = (l.idus || []).map(idu => { const p = d.parcelles.find(x => x.idu === idu); return p ? labelParcelleDrive(p) : null; }).filter(Boolean);
    await dbPut("queue", { action: "save_file", source: "courriers", ref: l.id, dossierId: d.id, dossierNom: d.nom, sousDossiers: sousDossiers.length ? sousDossiers : [""] });
  }
  // La fiche recap reste a la racine du dossier.
  await dbPut("queue", { action: "save_file", source: "courriers", ref: fiche.id, dossierId: d.id, dossierNom: d.nom });
}
async function enregistrerDossier(d) {
  d.nom = nomDossier(d);
  d.brouillon = false; d.enregistre = true; d.modifie = new Date().toISOString();
  if (d.auteurId === user.id) d.donnees._contact = monContact();
  await dbPut("dossiers", d);
  // Les données du dossier sont mises en file tout de suite : l'enregistrement est instantané et sans perte.
  await dbPut("queue", { action: "save_dossier", data: pourServeur(d), dossierId: d.id });
  for (const x of await dbAll("photos")) if (x.dossierId === d.id && !x.envoye) {
    await dbPut("queue", { action: "save_file", source: "photos", ref: x.id, dossierId: d.id, dossierNom: d.nom, sousDossier: "Photos" });
    x.envoye = true; await dbPut("photos", x);
  }
  dessinerProspections();
  enAjout = false; vueDossier = "fiche"; afficherDossier();
  toast("Dossier enregistré");
  // Génération des courriers / fiche récap puis envoi au serveur en arrière-plan : ça ne bloque plus l'enregistrement.
  (async () => { try { await fileDocuments(d); await vider(); } catch (e) {} majBanniere(); })();
}

// ---- Documents Word -------------------------------------------
const NS_W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
function runsDe(p) { return [...p.childNodes].filter(n => n.namespaceURI === NS_W && n.localName === "r"); }
function texteRun(r, t) { const x = r.getElementsByTagNameNS(NS_W, "t")[0]; x.textContent = t; x.setAttributeNS("http://www.w3.org/XML/1998/namespace", "xml:space", "preserve"); }
function retirer(r, nom) { [...r.getElementsByTagNameNS(NS_W, nom)].forEach(n => n.remove()); }
// Une valeur absente garde le texte du modele, surligne pour ne pas partir ainsi.
function remplir(r, valeur, attente) {
  if (valeur) { texteRun(r, valeur); retirer(r, "i"); retirer(r, "iCs"); return; }
  texteRun(r, attente);
  surlignerRun(r);
}
function surlignerRun(r) {
  let pr = r.getElementsByTagNameNS(NS_W, "rPr")[0];
  if (!pr) { pr = r.ownerDocument.createElementNS(NS_W, "w:rPr"); r.insertBefore(pr, r.firstChild); }
  const h = r.ownerDocument.createElementNS(NS_W, "w:highlight"); h.setAttributeNS(NS_W, "w:val", "yellow"); pr.appendChild(h);
}
function liste(l) { return l.length < 2 ? (l[0] || "") : l.slice(0, -1).join(", ") + " et " + l[l.length - 1]; }
const sansZero = v => String(v || "").replace(/^0+(?=.)/, "");
const MIME_DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const modeles = {};
async function chargerModele(f) {
  if (!modeles[f]) { const r = await fetch(f); if (!r.ok) throw new Error("modele " + f); modeles[f] = await r.arrayBuffer(); }
  return modeles[f];
}
async function ouvrirDocx(f) {
  const z = await JSZip.loadAsync(await chargerModele(f));
  const xml = new DOMParser().parseFromString(await z.file("word/document.xml").async("string"), "application/xml");
  return { z, xml };
}
async function fermerDocx(z, xml) {
  z.file("word/document.xml", '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' + new XMLSerializer().serializeToString(xml.documentElement));
  return z.generateAsync({ type: "blob", mimeType: MIME_DOCX, compression: "DEFLATE" });
}
function numerosParcelles(parcelles) {
  const parSection = new Map();
  parcelles.forEach(p => { const s = sansZero(p.section); if (!parSection.has(s)) parSection.set(s, []); parSection.get(s).push(sansZero(p.numero)); });
  const g = [...parSection.entries()], dernier = g[g.length - 1];
  return { debut: g.slice(0, -1).map(([s, n]) => liste(n) + " de la section " + s).concat(liste(dernier[1])).join(" et "), section: dernier[0], complet: g.map(([s, n]) => liste(n) + " de la section " + s).join(" et ") };
}
// Entete commun : destinataire, date, coordonnees et signature du gestionnaire.
function remplirEntete(xml, d, proprio) {
  const ps = [...xml.getElementsByTagNameNS(NS_W, "p")];
  const trouve = debut => { const p = ps.find(x => x.textContent.trim().startsWith(debut)); if (!p) throw new Error("Modèle de courrier modifié : " + debut); return runsDe(p); };
  const contact = (d.donnees && d.donnees._contact) || {};
  remplir(trouve("Prénom et NOM")[0], proprio && proprio.nom, "Prénom et NOM");
  remplir(trouve("Adresse")[0], proprio && proprio.adresse, "Adresse");
  remplir(trouve("Code postale")[0], proprio && [proprio.cp, proprio.ville].filter(Boolean).join(" "), "Code postal et ville");
  const fait = trouve("Fait à");
  texteRun(fait[1], new Date().toLocaleDateString("fr-FR")); fait.slice(2).forEach(r => texteRun(r, ""));
  remplir(trouve("E-mail")[1], contact.email, "[e-mail du gestionnaire]");
  remplir(trouve("Téléphone")[1], contact.tel, "[téléphone du gestionnaire]");
  remplir(trouve("[Nom du gestionnaire]")[0], contact.nom, "[Nom du gestionnaire]");
  return trouve;
}
async function courrierBois(d, proprio, parcelles) {
  const { z, xml } = await ouvrirDocx("modele_courrier.docx");
  const trouve = remplirEntete(xml, d, proprio);
  const commune = liste([...new Set(parcelles.map(p => p.commune).filter(Boolean))]);
  remplir(trouve("Gestionnaire forestier au sein")[1], commune, "[commune]");
  const n = numerosParcelles(parcelles), plusieurs = parcelles.length > 1;
  const r = trouve("Notre société accompagne");
  if (plusieurs) { texteRun(r[1], "s"); texteRun(r[2], " parcelles"); }
  remplir(r[4], n.debut, "[parcelle]");
  remplir(r[8], n.section, "[section]");
  texteRun(r[9], " ");
  remplir(r[12], d.donnees.lieu_dit, "[lieu-dit]");
  remplir(r[15], commune ? " " + commune : "", " [commune]");
  const fin = r[16].getElementsByTagNameNS(NS_W, "t")[0];
  fin.textContent = fin.textContent.replace("situées", plusieurs ? "situées" : "située");
  return fermerDocx(z, xml);
}
// Remplace le texte d'un paragraphe par des segments [texte, gras, manquant].
function reecrire(p, segments) {
  const rs = runsDe(p), modele = rs[0];
  rs.slice(1).forEach(r => r.remove());
  segments.forEach((s, i) => {
    const r = i === 0 ? modele : modele.cloneNode(true);
    if (i > 0) p.appendChild(r);
    retirer(r, "b"); retirer(r, "bCs"); retirer(r, "highlight");
    texteRun(r, s[0]);
    if (s[1]) { let pr = r.getElementsByTagNameNS(NS_W, "rPr")[0]; if (!pr) { pr = r.ownerDocument.createElementNS(NS_W, "w:rPr"); r.insertBefore(pr, r.firstChild); } pr.insertBefore(r.ownerDocument.createElementNS(NS_W, "w:b"), pr.firstChild); }
    if (s[2]) surlignerRun(r);
  });
}
// Courriers droit de passage et passage + bois : modeles de la societe.
async function courrierPassage(d, proprio, parcelles, avecBois) {
  const { z, xml } = await ouvrirDocx(avecBois ? "modele_passage_bois.docx" : "modele_passage.docx");
  const ps = [...xml.getElementsByTagNameNS(NS_W, "p")];
  const para = debut => { const p = ps.find(x => x.textContent.trim().startsWith(debut)); if (!p) throw new Error("Modèle de courrier modifié : " + debut); return p; };
  const runs = debut => runsDe(para(debut));
  const contact = (d.donnees && d.donnees._contact) || {};
  const commune = liste([...new Set(parcelles.map(p => p.commune).filter(Boolean))]);
  const n = numerosParcelles(parcelles), pl = parcelles.length > 1;
  remplir(runs("Prénom NOM")[0], proprio && proprio.nom, "Prénom et NOM");
  remplir(runs("ADRESSE")[0], proprio && proprio.adresse, "Adresse");
  remplir(runs("CODE POSTALE")[0], proprio && [proprio.cp, proprio.ville].filter(Boolean).join(" "), "Code postal et ville");
  texteRun(runs("Fait à")[1], new Date().toLocaleDateString("fr-FR"));
  const r1 = runs("Gestionnaire forestier au sein");
  if (pl) { texteRun(r1[1], "s"); texteRun(r1[2], " parcelles"); }
  remplir(r1[4], n.complet, "[parcelle]");
  remplir(r1[8], commune, "[commune]");
  const r2 = runs("Notre société intervient");
  if (pl) {
    // Reperes par le texte, pas par la position : resiste aux retouches du modele.
    const i = r2.findIndex(r => /^v[oô]tre$/.test(r.textContent)), j = r2.findIndex(r => /traverse vo$/.test(r.textContent));
    if (i > 0) { texteRun(r2[i - 1], r2[i - 1].textContent.replace(/à la $/, "aux ")); texteRun(r2[i], "vôtres"); }
    if (j >= 0 && r2[j + 2]) { texteRun(r2[j + 1], "s"); texteRun(r2[j + 2], r2[j + 2].textContent.replace(" parcelle.", " parcelles.")); }
    if (avecBois) runs("Cette intervention pourrait").forEach(r => { const t = r.getElementsByTagNameNS(NS_W, "t")[0]; if (t) t.textContent = t.textContent.replace("sur votre parcelle", "sur vos parcelles"); });
  }
  const lien = (debut, lib, val, attente) => reecrire(para(debut), val ? [[lib], [val, 1]] : [[lib], [attente, 1, 1]]);
  lien("[Mail", "E-mail : ", contact.email, "[e-mail du gestionnaire]");
  lien("[Téléphone", "Téléphone : ", contact.tel, "[téléphone du gestionnaire]");
  remplir(runs("[nom du gestionnaire]")[0], contact.nom, "[Nom du gestionnaire]");
  return fermerDocx(z, xml);
}
async function docxCourrier(d, proprio, parcelles, type) {
  if (type === "PASSAGE") return courrierPassage(d, proprio, parcelles, false);
  if (type === "MIXTE") return courrierPassage(d, proprio, parcelles, true);
  return courrierBois(d, proprio, parcelles);
}
// Un courrier par type de parcelle et par proprietaire, avec toutes ses parcelles.
async function genererCourriers(d) {
  const groupes = new Map();
  // Le sol nu ne genere pas de courrier (ni ordre de mission bois, ni convention de passage).
  d.parcelles.filter(p => p.etat === "ok" && typeDe(p) !== "SOL_NU").forEach(p => {
    const ps = p.proprietaires.length ? p.proprietaires : [null], t = typeDe(p);
    ps.forEach(o => { const k = t + "|" + (o ? o.nom : ""); if (!groupes.has(k)) groupes.set(k, { o, t, parcelles: [] }); groupes.get(k).parcelles.push(p); });
  });
  for (const x of await dbAll("courriers")) if (x.dossierId === d.id && x.kind === "courrier") await dbDel("courriers", x.id);
  const out = [];
  for (const g of groupes.values()) {
    const qui = g.o ? g.o.nom : "";
    const nom = `Courrier_${slug(TYPES[g.t].l)}_${d.code}_${slug(qui) || "PROPRIETAIRE-A-COMPLETER"}${qui ? "" : "_" + sansZero(g.parcelles[0].section) + sansZero(g.parcelles[0].numero)}.docx`;
    const c = { id: d.id + ":" + nom, kind: "courrier", dossierId: d.id, nom, type: g.t, idus: g.parcelles.map(p => p.idu), blob: await docxCourrier(d, g.o, g.parcelles, g.t), destinataire: qui };
    await dbPut("courriers", c); out.push(c);
  }
  return out;
}
async function courrierDe(d, p) {
  if (p.etat !== "ok") { toast("Parcelle pas encore identifiée", 1); return null; }
  let l = (await dbAll("courriers")).find(x => x.dossierId === d.id && x.kind === "courrier" && (x.idus || []).includes(p.idu) && x.type === typeDe(p));
  if (!l) { await genererCourriers(d); l = (await dbAll("courriers")).find(x => x.dossierId === d.id && x.kind === "courrier" && (x.idus || []).includes(p.idu)); }
  return l || null;
}

// Fiche recapitulative : contenu genere dans le modele (logo et pied de page).
function wRun(t, o) { o = o || {}; return `<w:r><w:rPr>${o.b ? "<w:b/>" : ""}${o.c ? `<w:color w:val="${o.c}"/>` : ""}${o.sz ? `<w:sz w:val="${o.sz}"/><w:szCs w:val="${o.sz}"/>` : ""}</w:rPr><w:t xml:space="preserve">${xe(t)}</w:t></w:r>`; }
function wPar(runs, o) { o = o || {}; return `<w:p><w:pPr>${o.keep ? "<w:keepNext/>" : ""}<w:spacing w:before="${o.avant || 0}" w:after="${o.apres === undefined ? 80 : o.apres}"/>${o.centre ? '<w:jc w:val="center"/>' : ""}</w:pPr>${runs}</w:p>`; }
function xe(s) { return String(s === undefined || s === null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])); }
function wCell(t, w, o) { o = o || {}; return `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/>${o.fond ? `<w:shd w:val="clear" w:color="auto" w:fill="${o.fond}"/>` : ""}</w:tcPr>${String(t).split("\n").map(l => wPar(wRun(l, { b: o.b, sz: 18 }), { apres: 0 })).join("")}</w:tc>`; }
function wTable(lignes, largeurs, entete) {
  const bord = ["top", "left", "bottom", "right", "insideH", "insideV"].map(b => `<w:${b} w:val="single" w:sz="4" w:space="0" w:color="B7C4AE"/>`).join("");
  return `<w:tbl><w:tblPr><w:tblW w:w="${largeurs.reduce((a, b) => a + b, 0)}" w:type="dxa"/><w:tblBorders>${bord}</w:tblBorders><w:tblLayout w:type="fixed"/><w:tblCellMar><w:top w:w="40" w:type="dxa"/><w:left w:w="80" w:type="dxa"/><w:bottom w:w="40" w:type="dxa"/><w:right w:w="80" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${largeurs.map(w => `<w:gridCol w:w="${w}"/>`).join("")}</w:tblGrid>` +
    lignes.map((l, i) => `<w:tr>${i === 0 && entete ? '<w:trPr><w:tblHeader/></w:trPr>' : ""}${l.map((t, j) => wCell(t, largeurs[j], i === 0 && entete ? { b: 1, fond: "E3EBDD" } : (!entete && j === 0 ? { fond: "F2F5EF" } : {}))).join("")}</w:tr>`).join("") + `</w:tbl>`;
}
const wTitre = t => wPar(wRun(t, { b: 1, sz: 24, c: "2F5A28" }), { avant: 200, apres: 80, keep: 1 });
async function ficheDossier(d) {
  const { z } = await ouvrirDocx("modele_courrier.docx");
  let doc = await z.file("word/document.xml").async("string");
  const n = comptesTypes(d), surf = d.parcelles.reduce((s, p) => s + (p.contenance || 0), 0), L2 = [2700, 6372];
  let b = wPar(wRun("Fiche récapitulative de prospection", { b: 1, sz: 32, c: "2F5A28" }), { centre: 1, apres: 40 }) + wPar(wRun(d.nom, { b: 1, sz: 22 }), { centre: 1, apres: 200 });
  b += wTable([["N° de prospection", d.code], ["Commune(s)", [...new Set(d.parcelles.map(p => p.commune).filter(Boolean))].join(", ") || "—"], ["Lieu-dit", d.donnees.lieu_dit || "—"], ["Gestionnaire", d.auteur], ["Créé le", d.cree],
    ["Parcelles", d.parcelles.length + " (" + Object.keys(n).map(k => n[k] + " " + TYPES[k].l.toLowerCase()).join(", ") + ")"], ["Surface totale", ha(surf)], ["Propriétaires", proprietairesDe(d).join(", ") || "Non renseignés"]], L2);
  b += wTitre("Parcelles");
  b += wTable([["Type", "Parcelle", "Contenance", "Propriétaire(s)", "Suivi"]].concat(d.parcelles.map(p => { const e = etatSuivi(p, d); return [TYPES[typeDe(p)].l, p.etat === "ok" ? `${p.commune}\n${sansZero(p.section)} ${sansZero(p.numero)}` : "À identifier", p.contenance ? ha(p.contenance) : "—", texteProprio(p), e.lib + (e.relance ? " (à relancer)" : "")]; })), [1500, 1900, 1300, 2200, 2172], true);
  themesUtiles(d).forEach(t => {
    b += wTitre(t.titre);
    if (t.bois && d.parcelles.some(p => p.peuplement)) {
      // Une colonne par parcelle avec bois quand le peuplement varie.
      const bois = d.parcelles.filter(p => !sansBois(typeDe(p)));
      const entete = ["Donnée"].concat(bois.map(p => sansZero(p.section) + " " + sansZero(p.numero)));
      const lignes = t.champs.map(c => [c.l].concat(bois.map(p => valeurLisibleDe(peuplObj(d, p), c.k) || "—")));
      const l1 = 2400, rest = Math.round((9072 - l1) / bois.length);
      b += wTable([entete].concat(lignes), [l1].concat(bois.map(() => rest)), true);
    } else {
      b += wTable(t.champs.map(c => [c.l, valeurLisible(d, c.k) || "—"]), L2);
    }
  });
  const ph = (await dbAll("photos")).filter(x => x.dossierId === d.id).length;
  if (ph) b += wPar(wRun(ph + " photo(s) dans le dossier Drive.", { sz: 18 }), { avant: 60 });
  b += wTitre("Réglementation communale");
  b += wTable(REGLES.map(r => [r.l, d.donnees[r.k] ? d.donnees[r.k] + (d.donnees[r.k] === "OUI" && d.donnees[r.k + "_detail"] ? " : " + d.donnees[r.k + "_detail"] : "") : "Non renseigné"]).concat([["Autre", d.donnees.regle_autre || "—"]]), L2);
  b += wTitre("Zonage réglementaire");
  const zs = zonagesDe(d);
  b += zs.length ? wTable(zs.map(z => [z.type, z.nom || "—"]), L2) : wPar(wRun("Aucun zonage trouvé dans les bases interrogées.", { sz: 18 }));
  b += wPar(wRun("Résultat automatique à confirmer auprès des services compétents.", { sz: 16, c: "6B6B6B" }), { avant: 40 });
  b += wTitre("Suivi détaillé");
  d.parcelles.forEach(p => {
    const f = suiviDe(p).f, rows = [["Date de prospection", frDate(datePros(p, d)) || "—"]];
    if ((f.email_proprio || {}).v || (f.tel_proprio || {}).v) rows.push(["Contact propriétaire", [(f.email_proprio || {}).v, (f.tel_proprio || {}).v].filter(Boolean).join(" · ")]);
    etapesDe(p).forEach(e => { const v = f[e.k] || {}; rows.push([e.l, v.v ? frDate(v.v) + (v.r ? " : " + v.r : "") : "—"]); });
    if (f.cloture && f.cloture.v) rows.push(["Clôture", f.cloture.r + " le " + frDate(f.cloture.v)]);
    suiviDe(p).notes.filter(x => !x.del).forEach(x => rows.push(["Note du " + frDate(x.date), x.txt]));
    b += wPar(wRun(`${TYPES[typeDe(p)].l} · ${titreParcelle(p)}`, { b: 1, sz: 20 }), { avant: 120, apres: 40, keep: 1 });
    b += wTable(rows, L2);
  });
  b += wPar(wRun("Fiche éditée le " + new Date().toLocaleDateString("fr-FR") + " depuis ProspectBois.", { sz: 16, c: "6B6B6B" }), { avant: 200 });
  const i = doc.indexOf("<w:body>") + 8, j = doc.lastIndexOf("<w:sectPr");
  doc = doc.slice(0, i) + b + doc.slice(j);
  z.file("word/document.xml", doc);
  const nom = `Fiche_recapitulative_${d.code}.docx`;
  return { id: d.id + ":" + nom, kind: "fiche", dossierId: d.id, nom, blob: await z.generateAsync({ type: "blob", mimeType: MIME_DOCX, compression: "DEFLATE" }) };
}

// ---- Identification differee (saisie sans reseau) -------------
async function resoudreEnAttente() {
  for (const d of dossiers) {
    let change = false;
    for (let i = 0; i < d.parcelles.length; i++) {
      const p = d.parcelles[i];
      try {
        if (p.etat !== "ok") {
          const r = await chercherParcelle(L.latLng(p.lat, p.lng));
          if (!r) continue;
          if (d.parcelles.some(x => x.idu === r.idu)) { d.parcelles.splice(i--, 1); change = true; continue; }
          Object.assign(r, { type: p.type, ajoute: p.ajoute, suivi: p.suivi });
          d.parcelles[i] = r; await chargerZonage(r); await chargerProprietaire(r); change = true;
          if (!d.commune) { d.commune = r.commune; d.insee = r.insee; d.nom = nomDossier(d); }
        } else if (p.proprioEtat === "attente" && d.auteurId === user.id) {
          await chargerProprietaire(p); change = change || p.proprioEtat !== "attente";
        }
      } catch (e) { /* toujours pas de reseau : nouvel essai plus tard */ }
    }
    if (change) {
      await dbPut("dossiers", d);
      if (d.enregistre) await fileDocuments(d);
      if (dossierCourant === d) afficherDossier();
    }
  }
}

// ---- Carte de presentation (PDF a imprimer pour la mairie) ----
let cpMap = null, cpFond = "plan", cpTable = true, cpTaille = 1, cpLabels = true;
// ---- Image carto pour les comptes rendus (fond ortho IGN + parcelles), façon carte de présentation ----
// `ajouter(grp)` ajoute les polygones/marqueurs au featureGroup ; `legende` = [{nom, c}]. Renvoie un JPEG base64 (sans préfixe) ou null.
function attendreTuiles(tl, max) {
  return new Promise(res => {
    let fini = false; const ok = () => { if (fini) return; fini = true; res(); };
    try { tl.on("load", ok); } catch (e) {}
    setTimeout(ok, max);
  });
}
async function imageCarteCR(ajouter, legende) {
  if (typeof html2canvas === "undefined" || typeof L === "undefined") return null;
  const wrap = document.createElement("div");
  wrap.id = "crCarteWrap";
  wrap.style.cssText = "position:fixed;inset:0;z-index:9000;background:rgba(255,255,255,.97);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px";
  wrap.innerHTML = `<div style="font-weight:600;color:#2f5a28">🗺️ Préparation de la carte du compte rendu…</div>
    <div id="crCarte" style="position:relative;width:1000px;max-width:94vw;height:620px;max-height:66vh;border:1px solid #bbb;overflow:hidden;border-radius:6px"></div>`;
  document.body.appendChild(wrap);
  let b64 = null, m = null;
  try {
    m = L.map("crCarte", { zoomControl: false, attributionControl: true, preferCanvas: true });
    m.attributionControl.setPrefix("");
    const tl = wmts("ORTHOIMAGERY.ORTHOPHOTOS", "normal", "image/jpeg", "PM_0_19", { maxNativeZoom: 19, crossOrigin: true });
    tl.addTo(m);
    const grp = L.featureGroup();
    ajouter(grp);
    grp.addTo(m);
    L.control.scale({ metric: true, imperial: false, position: "bottomleft", maxWidth: 170 }).addTo(m);
    // Flèche nord
    const nord = L.DomUtil.create("div", "", m.getContainer());
    nord.style.cssText = "position:absolute;top:8px;right:8px;z-index:500;background:rgba(255,255,255,.85);border-radius:6px;padding:2px 3px";
    nord.innerHTML = '<svg viewBox="0 0 24 44" width="20" height="36"><polygon points="12,2 19,22 12,16 5,22" fill="#17240f"/><polygon points="12,2 12,16 5,22" fill="#4a6a3a"/><text x="12" y="38" text-anchor="middle" font-family="Arial" font-size="12" font-weight="700" fill="#17240f">N</text></svg>';
    // Légende
    if (legende && legende.length) {
      const lg = L.DomUtil.create("div", "", m.getContainer());
      lg.style.cssText = "position:absolute;bottom:8px;right:8px;z-index:500;background:rgba(255,255,255,.9);border-radius:6px;padding:6px 8px;font:13px/1.35 Arial,sans-serif;max-width:46%";
      lg.innerHTML = legende.map(x => `<div style="display:flex;align-items:center;gap:6px;margin:1px 0"><span style="width:12px;height:12px;border-radius:2px;flex:0 0 auto;background:${x.c};border:1px solid rgba(0,0,0,.35)"></span>${esc(x.nom)}</div>`).join("");
    }
    try { m.fitBounds(grp.getBounds().pad(.12), { maxZoom: 18 }); } catch (e) {}
    m.invalidateSize();
    await attendreTuiles(tl, 5500);
    await new Promise(r => setTimeout(r, 450));
    const canvas = await html2canvas($("crCarte"), { useCORS: true, scale: 1.6, backgroundColor: "#ffffff", logging: false });
    b64 = canvas.toDataURL("image/jpeg", 0.82).split(",")[1];
  } catch (e) { b64 = null; }
  finally { if (m) { try { m.remove(); } catch (e) {} } wrap.remove(); }
  return b64;
}

// Légende (peuplements / types présents) pour la carte d'un dossier de prospection.
function legendeProspection(d) {
  const ps = d.parcelles.filter(p => p.geom || p.ring), L2 = [];
  Object.keys(PEUPL).forEach(n => { if (ps.some(p => !sansBois(typeDe(p)) && natureDe(d, p) === n)) L2.push({ nom: n, c: PEUPL[n].c }); });
  if (ps.some(p => !sansBois(typeDe(p)) && !PEUPL[natureDe(d, p)])) L2.push({ nom: "Bois (peuplement non précisé)", c: PEUPL_DEFAUT.c });
  if (ps.some(p => typeDe(p) === "PASSAGE")) L2.push({ nom: "Droit de passage", c: TYPES.PASSAGE.c });
  if (ps.some(p => typeDe(p) === "SOL_NU")) L2.push({ nom: "Sol nu", c: TYPES.SOL_NU.c });
  return L2;
}

function cartePresentation(d) {
  const parcelles = d.parcelles.filter(p => p.geom);
  if (!parcelles.length) { toast("Aucune parcelle avec contour à cartographier", 1); return; }
  const communes = [...new Set(d.parcelles.map(p => p.commune).filter(Boolean))];
  const surf = d.parcelles.reduce((s, p) => s + (p.contenance || 0), 0);
  // Peuplements et types presents, pour la legende.
  const presents = []; Object.keys(PEUPL).forEach(n => { if (parcelles.some(p => !sansBois(typeDe(p)) && natureDe(d, p) === n)) presents.push({ nom: n, c: PEUPL[n].c }); });
  if (parcelles.some(p => !sansBois(typeDe(p)) && !PEUPL[natureDe(d, p)])) presents.push({ nom: "Bois, peuplement non précisé", c: PEUPL_DEFAUT.c });
  if (parcelles.some(p => typeDe(p) === "PASSAGE")) presents.push({ nom: "Droit de passage", c: TYPES.PASSAGE.c });
  if (parcelles.some(p => typeDe(p) === "SOL_NU")) presents.push({ nom: "Sol nu", c: TYPES.SOL_NU.c });
  const petit = parcelles.length <= 30; // sur peu de parcelles, on detaille l'etiquette
  const o = document.createElement("div"); o.id = "carteP"; o.className = "fond-" + cpFond;
  o.innerHTML = `
    <div class="cp-barre">
      <button class="btn" id="cpPrint" type="button">🖨️ Imprimer</button>
      <button class="btn" id="cpSave" type="button">💾 Enregistrer (image)</button>
      <span class="cp-sep"></span>
      <button class="btn btn2" id="cpMoins" type="button" title="Texte plus petit">A−</button>
      <button class="btn btn2" id="cpPlus" type="button" title="Texte plus grand">A+</button>
      <label class="cp-case"><input type="checkbox" id="cpLbl" ${cpLabels ? "checked" : ""}> Étiquettes</label>
      <button class="btn btn2" id="cpFond" type="button">${cpFond === "plan" ? "Fond photo" : "Fond plan"}</button>
      <label class="cp-case"><input type="checkbox" id="cpTab" ${cpTable ? "checked" : ""}> Tableau</label>
      <button class="btn btn2" id="cpClose" type="button">Fermer</button>
    </div>
    <p class="cp-aide">Zoome librement (molette / pincement). Glisse la légende, la flèche nord et l'échelle où tu veux. Règle la taille du texte avec A− / A+.</p>
    <div class="cp-feuille" id="cpFeuille" style="--cp-txt:${cpTaille}">
      <div class="cp-titre"><h1>Prospection forestière</h1><div class="cp-sous">${esc(communes.join(", ") || "Commune")}${d.donnees.lieu_dit ? " · " + esc(d.donnees.lieu_dit) : ""}</div><div class="cp-meta">N° ${esc(d.code)} · ${esc(d.auteur || "")} · ${esc(frDate(d.cree) || "")}</div></div>
      <div class="cp-corps"><div id="cpMap"></div>
        <div class="cp-nord" data-drag aria-hidden="true"><svg viewBox="0 0 24 44" width="26" height="46"><polygon points="12,2 19,22 12,16 5,22" fill="#17240f"/><polygon points="12,2 12,16 5,22" fill="#4a6a3a"/><text x="12" y="38" text-anchor="middle" font-family="Arial" font-size="13" font-weight="700" fill="#17240f">N</text></svg></div>
        <div class="cp-legende" data-drag><h2>Légende</h2>${presents.map(x => `<div class="cp-l"><span class="cp-sw" style="background:${x.c}"></span>${esc(x.nom)}</div>`).join("")}<div class="cp-tot"><div><b>${d.parcelles.length}</b> parcelles</div><div><b>${esc(ha(surf))}</b> au total</div></div></div>
      </div>
    </div>
    ${cpTable ? tableauParcelles(d) : ""}`;
  document.body.appendChild(o);
  if (!cpLabels) $("cpFeuille").classList.add("sans-lbl");
  const recharger = () => { fermerCartePresentation(); cartePresentation(d); };
  $("cpClose").onclick = fermerCartePresentation;
  $("cpPrint").onclick = () => { if (cpMap) cpMap.invalidateSize(); setTimeout(() => window.print(), 300); };
  $("cpSave").onclick = () => enregistrerCarteImage(d);
  $("cpFond").onclick = () => { cpFond = cpFond === "plan" ? "photo" : "plan"; recharger(); };
  $("cpTab").onchange = e => { cpTable = e.target.checked; recharger(); };
  $("cpLbl").onchange = e => { cpLabels = e.target.checked; $("cpFeuille").classList.toggle("sans-lbl", !cpLabels); };
  const majTaille = dz => { cpTaille = Math.max(.6, Math.min(2, +(cpTaille + dz).toFixed(2))); $("cpFeuille").style.setProperty("--cp-txt", cpTaille); };
  $("cpMoins").onclick = () => majTaille(-.1);
  $("cpPlus").onclick = () => majTaille(.1);
  // Carte : zoom libre (zoomSnap 0) pour un reglage fin de l'echelle.
  const f = cpFond === "photo" ? ["ORTHOIMAGERY.ORTHOPHOTOS", "normal", "image/jpeg", "PM_0_19"] : ["GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2", "normal", "image/png", "PM_0_19"];
  cpMap = L.map("cpMap", { zoomControl: true, attributionControl: true, preferCanvas: true, zoomSnap: 0, zoomDelta: .25, wheelPxPerZoomLevel: 90 });
  cpMap.attributionControl.setPrefix("");
  wmts(f[0], f[1], f[2], f[3], { maxNativeZoom: 19, crossOrigin: true }).addTo(cpMap);
  const grp = L.featureGroup();
  parcelles.forEach(p => {
    const col = couleurParcelle(d, p);
    const lay = L.geoJSON(p.geom, { style: { color: col.o, weight: 1.3, fillColor: col.c, fillOpacity: .55 } }).addTo(grp);
    const n = natureDe(d, p);
    const lab = `${esc(sansZero(p.section))} ${esc(sansZero(p.numero))}` + (petit ? `<br>${esc(ha(p.contenance || 0))}${n ? "<br>" + esc(n) : ""}` : "");
    lay.bindTooltip(lab, { permanent: true, direction: "center", className: "cp-lbl", opacity: 1 });
  });
  grp.addTo(cpMap);
  const scaleCtl = L.control.scale({ metric: true, imperial: false, position: "bottomleft", maxWidth: 180 }).addTo(cpMap);
  try { cpMap.fitBounds(grp.getBounds().pad(.08)); } catch (e) { cpMap.setView([p0(d).lat, p0(d).lng], 15); }
  setTimeout(() => {
    if (!cpMap) return;
    cpMap.invalidateSize();
    rendreDeplacable($("cpFeuille").querySelector(".cp-nord"));
    rendreDeplacable($("cpFeuille").querySelector(".cp-legende"));
    if (scaleCtl._container) { L.DomEvent.disableClickPropagation(scaleCtl._container); rendreDeplacable(scaleCtl._container); }
  }, 250);
}
// Rend un element librement deplacable a la souris ou au doigt, dans son conteneur.
function rendreDeplacable(el) {
  if (!el || el.dataset.drag === "on") return;
  el.dataset.drag = "on"; el.classList.add("cp-mobile");
  let ox = 0, oy = 0, sx = 0, sy = 0, drag = false;
  el.addEventListener("pointerdown", e => {
    const par = el.offsetParent || el.parentElement, r = el.getBoundingClientRect(), pr = par.getBoundingClientRect();
    ox = r.left - pr.left; oy = r.top - pr.top; sx = e.clientX; sy = e.clientY; drag = true;
    el.style.left = ox + "px"; el.style.top = oy + "px"; el.style.right = "auto"; el.style.bottom = "auto";
    try { el.setPointerCapture(e.pointerId); } catch (_) {} e.preventDefault(); e.stopPropagation();
  });
  el.addEventListener("pointermove", e => { if (!drag) return; el.style.left = (ox + e.clientX - sx) + "px"; el.style.top = (oy + e.clientY - sy) + "px"; });
  const fin = e => { drag = false; try { el.releasePointerCapture(e.pointerId); } catch (_) {} };
  el.addEventListener("pointerup", fin); el.addEventListener("pointercancel", fin);
}
// Enregistre la carte de presentation en image PNG telechargeable.
async function enregistrerCarteImage(d) {
  if (typeof html2canvas === "undefined") { toast("Utilise Imprimer → Enregistrer en PDF", 1); return; }
  toast("Préparation de l'image…");
  if (cpMap) cpMap.invalidateSize();
  try {
    const canvas = await html2canvas($("cpFeuille"), { useCORS: true, scale: 2, backgroundColor: "#ffffff", logging: false });
    canvas.toBlob(blob => {
      if (!blob) { toast("Échec de l'image, utilise Imprimer", 1); return; }
      telecharger({ nom: (d.nom || "carte") + ".png", blob }); toast("Image enregistrée");
    }, "image/png");
  } catch (e) { toast("Image impossible : utilise Imprimer → Enregistrer en PDF", 1); }
}
function p0(d) { const p = d.parcelles[0]; return p.geom ? L.geoJSON(p.geom).getBounds().getCenter() : L.latLng(p.lat, p.lng); }
function tableauParcelles(d) {
  const rows = d.parcelles.map((p, i) => `<tr><td>${i + 1}</td><td>${esc(p.commune || "")} ${esc(sansZero(p.section))} ${esc(sansZero(p.numero))}</td><td>${esc(ha(p.contenance || 0))}</td><td>${esc(sansBois(typeDe(p)) ? TYPES[typeDe(p)].l : natureDe(d, p) || "Non précisé")}</td></tr>`).join("");
  const surf = d.parcelles.reduce((s, p) => s + (p.contenance || 0), 0);
  return `<div class="cp-tableau"><h2>Parcelles prospectées — ${esc([...new Set(d.parcelles.map(p => p.commune).filter(Boolean))].join(", "))}</h2><table><thead><tr><th>N°</th><th>Parcelle</th><th>Surface</th><th>Peuplement</th></tr></thead><tbody>${rows}<tr class="cp-total"><td></td><td><b>Total</b></td><td><b>${esc(ha(surf))}</b></td><td><b>${d.parcelles.length} parcelles</b></td></tr></tbody></table></div>`;
}
function fermerCartePresentation() { if (cpMap) { cpMap.remove(); cpMap = null; } const o = $("carteP"); if (o) o.remove(); }

// ---- Prospections sur la carte --------------------------------
// Dossiers masques sur la carte (surtout les imports, pour choisir lesquels afficher).
let dossiersMasques = new Set(ls("pb6_masques", []));
const estMasque = d => dossiersMasques.has(d.id);
function basculerMasque(id) {
  if (dossiersMasques.has(id)) dossiersMasques.delete(id); else dossiersMasques.add(id);
  lss("pb6_masques", [...dossiersMasques]); dessinerProspections();
}
function dessinerProspections() {
  if (!gProspections) return;
  gProspections.clearLayers(); gInitiales.clearLayers(); gInitiales.addTo(gProspections);
  dossiers.forEach(d => {
    if (estMasque(d)) return;
    const initiales = String(d.auteur || "").split(/\s+/).map(x => x[0] || "").join("").toUpperCase();
    // Parcelles des collegues : contour blanc et initiales, pour eviter de prospecter deux fois.
    const collegue = user && (d.auteurId ? d.auteurId !== user.id : d.auteur !== user.nom);
    d.parcelles.forEach((p, i) => {
      const t = TYPES[typeDe(p)], e = etatSuivi(p, d), col = couleurParcelle(d, p);
      // Contour : blanc pour un collegue, bleu pour une parcelle passage + bois (rappel du droit de passage), sinon la teinte du peuplement.
      const contour = collegue ? "#ffffff" : typeDe(p) === "MIXTE" ? TYPES.PASSAGE.c : col.o;
      const style = { color: contour, weight: e.relance ? 3.5 : collegue ? 2.5 : 2, dashArray: e.fini ? "4 4" : null, fillColor: col.c, fillOpacity: collegue ? .5 : .4 };
      const c = p.geom ? L.geoJSON(p.geom, { style }) : L.circleMarker([p.lat, p.lng], Object.assign({ radius: 8 }, style));
      const logo = aLogoPeupl(d, p, i) ? svgPeupl(natureDe(d, p)) : "";
      if (logo || (collegue && initiales)) {
        const centre = p.geom ? c.getBounds().getCenter() : L.latLng(p.lat, p.lng);
        const html = (logo ? `<span class="pl">${logo}</span>` : "") + (collegue && initiales ? `<span class="pi">${esc(initiales)}</span>` : "");
        L.marker(centre, { interactive: false, keyboard: false, icon: L.divIcon({ className: "marq-parcelle", html, iconSize: [0, 0] }) }).addTo(gInitiales);
      }
      c.on("click", ev => {
        L.DomEvent.stopPropagation(ev);
        if (peutEditer() && outil !== "info") { clicCarte(ev.latlng); return; }
        ouvrirDossier(d, "fiche");
      });
      const peu = natureDe(d, p);
      c.bindTooltip(`${d.nom} · ${t.l}${peu ? " · " + peu : ""} · ${initiales}`, { direction: "top", className: "etiquette" });
      c.addTo(gProspections);
    });
  });
}

// ---- Panneaux -------------------------------------------------
function ouvrirSheet(titre, html, plein) {
  $("sheetTitre").textContent = titre;
  // Remplace le corps pour supprimer les anciens ecouteurs.
  const a = $("sheetCorps"), n = a.cloneNode(false); a.replaceWith(n); n.innerHTML = html;
  $("sheet").hidden = false; $("sheet").classList.toggle("plein", !!plein);
}
function fermerSheet() { $("sheet").hidden = true; }
$("sheetFermer").onclick = () => {
  fermerSheet(); parcelleInfo = null;
  if (dossierCourant) { dossierCourant = null; vueDossier = "fiche"; gSel.clearLayers(); enAjout = false; if (outil === "saisie") choisirOutil("info"); }
};
$("btnModules").onclick = ouvrirModules;
$("btnCouches").onclick = panneauCouches;
$("btnRecherche").onclick = panneauRecherche;
$("banEnvoi").onclick = () => { toast("Envoi en cours…"); synchroniser().then(majBanniere); };
$("banSave").onclick = exporterSauvegarde;
// ---- Dossiers prospection ------------------------------------
let filtreDossiers = "tous", rechercheDossiers = "";
const sansAccent = s => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
function texteRecherche(d) {
  return sansAccent([d.nom, d.code, d.commune, d.donnees.lieu_dit, d.auteur].concat(proprietairesDe(d), d.parcelles.map(p => sansZero(p.section) + " " + sansZero(p.numero) + " " + sansZero(p.section) + sansZero(p.numero))).join(" "));
}
function listeDossiers() {
  const f = [["tous", "En cours"], ["moi", "Mes dossiers"], ["relance", "À relancer"], ["brouillon", "Brouillons"], ["import", "📥 Imports"], ["archives", "🗄 Archives"]];
  ouvrirSheet("Dossiers prospection", `<input id="dRech" type="search" placeholder="Commune, n°, propriétaire, parcelle…" value="${esc(rechercheDossiers)}"><div class="filtres">${f.map(([k, l]) => `<button type="button" data-filtre="${k}" class="${k === filtreDossiers ? "on" : ""}">${l}</button>`).join("")}</div><div class="chips legende">${Object.keys(TYPES).map(chipType).join("")}</div><div id="dListe"></div>`, true);
  $("dRech").oninput = e => { rechercheDossiers = e.target.value; rendreListe(); };
  $("sheetCorps").querySelectorAll("[data-filtre]").forEach(b => b.onclick = () => { filtreDossiers = b.dataset.filtre; $("sheetCorps").querySelectorAll("[data-filtre]").forEach(x => x.classList.toggle("on", x === b)); rendreListe(); });
  rendreListe();
}
function rendreImports() {
  const el = $("dListe"); if (!el) return;
  const q = sansAccent(rechercheDossiers).trim().split(/\s+/).filter(Boolean);
  const imps = [...dossiers].reverse().filter(d => estImport(d) && q.every(m => texteRecherche(d).includes(m)));
  if (!imps.length) { el.innerHTML = `<p class="note">Aucun dossier importé. Menu profil → « Importer des parcelles ».</p>`; return; }
  const tousVisibles = imps.every(d => !estMasque(d));
  el.innerHTML = `<div class="imp-barre"><button class="btn btn2" id="impTous">${tousVisibles ? "🙈 Tout masquer" : "👁 Tout afficher"}</button></div>` + imps.map(d => {
    const vis = !estMasque(d);
    return `<div class="dossier-imp"><button class="oeil ${vis ? "on" : ""}" data-oeil="${esc(d.id)}" aria-label="${vis ? "Masquer sur la carte" : "Afficher sur la carte"}">${vis ? "👁" : "🙈"}</button><button class="dossier" data-d="${esc(d.id)}"><b>${esc(d.nom)}</b><small>${d.parcelles.length} parcelle(s) · ${esc(d.cree)}</small></button></div>`;
  }).join("");
  el.querySelectorAll("[data-d]").forEach(b => b.onclick = () => ouvrirDossier(dossiers.find(x => x.id === b.dataset.d)));
  el.querySelectorAll("[data-oeil]").forEach(b => b.onclick = () => { basculerMasque(b.dataset.oeil); rendreImports(); });
  const bt = $("impTous"); if (bt) bt.onclick = () => { const cacher = imps.every(d => !estMasque(d)); imps.forEach(d => { if (cacher) dossiersMasques.add(d.id); else dossiersMasques.delete(d.id); }); lss("pb6_masques", [...dossiersMasques]); dessinerProspections(); rendreImports(); };
}
function rendreListe() {
  if (filtreDossiers === "archives") { listeArchives(); return; }
  if (filtreDossiers === "import") { rendreImports(); return; }
  const q = sansAccent(rechercheDossiers).trim().split(/\s+/).filter(Boolean);
  const l = [...dossiers].reverse().filter(d => {
    if (filtreDossiers === "moi" && d.auteurId !== user.id) return false;
    if (filtreDossiers === "brouillon" && !d.brouillon) return false;
    if (filtreDossiers === "relance" && !d.parcelles.some(p => etatSuivi(p, d).relance)) return false;
    const t = texteRecherche(d); return q.every(m => t.includes(m));
  });
  const el = $("dListe"); if (!el) return;
  el.innerHTML = l.length ? l.map(d => {
    const n = comptesTypes(d), et = d.parcelles.map(p => etatSuivi(p, d)), rel = et.filter(e => e.relance).length, fin = et.filter(e => e.fini).length;
    return `<button class="dossier" data-d="${esc(d.id)}"><b>${esc(d.nom)}</b>${d.brouillon ? ` <span class="brouillon">brouillon</span>` : ""}<div class="chips">${Object.keys(n).map(k => chipType(k) + `<b class="nb">${n[k]}</b>`).join("")}</div><small>${esc(d.auteur)} · ${esc(d.cree)} · ${fin}/${d.parcelles.length} suivi(s) clos${rel ? ` · <span class="relance">${rel} à relancer</span>` : ""}</small></button>`;
  }).join("") : `<p class="note">${dossiers.length ? "Aucun dossier ne correspond." : "Aucun dossier. Déverrouillez le cadenas puis touchez Saisie."}</p>`;
  el.querySelectorAll("[data-d]").forEach(b => b.onclick = () => ouvrirDossier(dossiers.find(x => x.id === b.dataset.d)));
}
$("btnDossiers").onclick = listeDossiers;
$("btnAgenda").onclick = ouvrirAgenda;
$("btnCompte").onclick = async () => {
  const n = await nbAttente();
  ouvrirSheet(user.nom, `<div class="ligne"><span>Identifiant</span><span>${esc(user.id)}</span></div><div class="ligne"><span>En attente d'envoi</span><span>${n}</span></div><h3>Coordonnées reprises dans les courriers</h3><label for="cEmail">E-mail</label><input id="cEmail" type="email" value="${esc(user.email || "")}"><label for="cTel" style="margin-top:10px">Téléphone</label><input id="cTel" type="tel" value="${esc(user.tel || "")}"><label for="cPerso" style="margin-top:10px">E-mail perso (pour recevoir tes documents)</label><input id="cPerso" type="email" placeholder="adresse@perso.fr" value="${esc(user.emailPerso || "")}"><button class="btn btn2" id="cProfil">Enregistrer mes coordonnées</button><h3>Suivi</h3><div class="ligne"><span>Rappel par e-mail après</span><span>${delaiRappel()} jours sans action</span></div><p class="note">Délai commun à l'équipe, modifiable dans l'onglet « Reglages » du Google Sheets.</p><h3>Application</h3>${n ? `<div class="alerte">⚠️ ${n} enregistrement(s) pas encore envoyé(s). Restez sur le réseau et ne supprimez pas l'appli tant que ce n'est pas à zéro.</div>` : ""}<button class="btn btn2" id="cModule">🧩 Changer de module</button><button class="btn btn2" id="cSync">🔄 Synchroniser</button><button class="btn btn2" id="cSauve">💾 Sauvegarder mes données (fichier)</button><p class="note">La sauvegarde télécharge une copie de tous tes dossiers. À faire avant toute mise à jour ou réinstallation, par sécurité.</p><h3>Importer des parcelles (polygones)</h3><button class="btn btn2" id="cPolyImp">📥 Importer KML, GeoJSON, Shapefile, GPX</button><p class="note">Chaque polygone est rattaché au cadastre (section, n°, zonage) et crée un dossier « IMPORT ». KMZ et Shapefile (.zip) acceptés. Depuis QGIS ou Iphigénie.</p><h3>Import / export GPX</h3><button class="btn btn2" id="cGpxImp">📥 Importer un fichier GPX</button><button class="btn btn2" id="cGpxExp">📤 Exporter tout en GPX</button><p class="note">Points → repères, traces → traces, parcelles → contours. Compatible Iphigénie, QGIS, GPS…</p>${user.sheetUrl ? `<a class="btn btn2" style="text-align:center;text-decoration:none" href="${esc(user.sheetUrl)}" target="_blank" rel="noopener">Ouvrir le Google Sheets</a>` : ""}<button class="btn danger" id="cDeco">Se déconnecter</button>`);
  $("cPolyImp").onclick = () => demanderImportPoly();
  $("cGpxImp").onclick = () => $("fichierGpx").click();
  $("cGpxExp").onclick = () => exporterGpx(null);
  $("cModule").onclick = () => { fermerSheet(); ouvrirModules(); };
  $("cSync").onclick = async () => { await synchroniser(); toast("Synchronisation terminée"); };
  $("cDeco").onclick = deconnexion;
  $("cSauve").onclick = exporterSauvegarde;
  $("cProfil").onclick = async () => {
    const email = $("cEmail").value.trim(), tel = $("cTel").value.trim(), perso = $("cPerso").value.trim();
    const r = await apiPost({ action: "update_profil", email, tel });
    if (!r || !r.success) { toast(r && r.error ? r.error : "Réseau nécessaire pour enregistrer", 1); return; }
    user.email = email; user.tel = tel; user.emailPerso = perso; lss("pb5_user", user); toast("Coordonnées enregistrées");
  };
};

// ---- Tâches & agenda partagés ---------------------------------
// Relances issues du suivi (parcelles non terminees avec une date de relance).
function relancesAgenda() {
  const out = [];
  dossiers.forEach(d => d.parcelles.forEach(p => {
    const f = suiviDe(p).f; if (!f.relance || !f.relance.v) return;
    if (etatSuivi(p, d).fini || statutParcelle(p) === "refus") return;
    out.push({ id: "r-" + p.idu, type: "relance", date: f.relance.v, titre: "Relance : " + texteProprio(p), sous: d.nom + " · " + titreParcelle(p), dossierId: d.id, idu: p.idu, fait: false });
  }));
  return out;
}
function itemsAgenda() {
  const t = taches.map(x => ({ id: x.id, type: "tache", date: x.date || "", titre: x.titre, sous: (x.dossierNom || "") + (x.parcelle ? " · " + x.parcelle : ""), dossierId: x.dossierId, idu: x.idu, fait: !!x.fait }));
  return t.concat(relancesAgenda()).sort((a, b) => (a.date || "9999").localeCompare(b.date || "9999"));
}
function majPastilleAgenda() {
  const auj = isoJour(), n = itemsAgenda().filter(i => !i.fait && i.date && i.date <= auj).length, el = $("pastAgenda");
  if (el) { el.textContent = n || ""; el.style.display = n ? "block" : "none"; }
}
function ouvrirAgenda() {
  const items = itemsAgenda(), auj = isoJour(), nf = items.filter(i => !i.fait);
  const retard = nf.filter(i => i.date && i.date < auj), aujd = nf.filter(i => i.date === auj), avenir = nf.filter(i => i.date > auj), sansD = nf.filter(i => !i.date), faites = items.filter(i => i.fait);
  const ligne = i => `<div class="ag-item ${i.type}"><button class="ag-chk ${i.fait ? "on" : ""}" ${i.type === "relance" ? "disabled" : `data-chk="${esc(i.id)}"`} title="${i.type === "relance" ? "Relance automatique du suivi" : "Marquer fait"}">${i.fait ? "✓" : ""}</button><div class="ag-txt" ${i.dossierId ? `data-doss="${esc(i.dossierId)}"` : ""}><b>${esc(i.titre)}</b>${i.sous ? `<small>${esc(i.sous)}</small>` : ""}</div><span class="ag-date">${i.date ? frDate(i.date) : "—"}</span>${i.type === "tache" ? `<button class="ag-sup" data-sup="${esc(i.id)}" aria-label="Supprimer">✕</button>` : ""}</div>`;
  const sec = (t, a, c) => a.length ? `<h3 class="${c || ""}">${t} (${a.length})</h3>${a.map(ligne).join("")}` : "";
  let h = `<div class="ag-new"><input id="agTitre" placeholder="Nouvelle tâche (ex. rappeler M. Martin)"><div class="ag-new2"><input id="agDate" type="date" value="${auj}">${dossierCourant ? `<label class="ag-lier"><input type="checkbox" id="agLier"> lier à « ${esc(dossierCourant.nom)} »</label>` : ""}</div><button class="btn" id="agAjout">+ Ajouter la tâche</button></div>`;
  h += sec("En retard", retard, "rouge") + sec("Aujourd'hui", aujd) + sec("À venir", avenir) + sec("Sans date", sansD);
  if (faites.length) h += `<details class="ag-faites"><summary>Faites (${faites.length})</summary>${faites.map(ligne).join("")}</details>`;
  if (!items.length) h += `<p class="note">Aucune tâche pour l'instant. Les relances notées dans le suivi des parcelles apparaissent ici automatiquement.</p>`;
  h += `<h3>Agenda Google partagé</h3>`;
  if (icsCle && apiUrl) h += `<p class="note">Abonne ton agenda à ce lien (Google Agenda → « Autres agendas » → « À partir de l'URL »). Il se met à jour tout seul, pour toute l'équipe.</p><input id="agIcs" readonly value="${esc(apiUrl + "?action=ics&cle=" + icsCle)}"><button class="btn btn2" id="agCopie">📋 Copier le lien de l'agenda</button>`;
  else h += `<p class="note">Le lien d'agenda s'affichera après une synchronisation (bouton Compte → Synchroniser).</p>`;
  ouvrirSheet("Tâches & agenda", h);
  $("agAjout").onclick = async () => {
    const titre = $("agTitre").value.trim(); if (!titre) { toast("Donne un titre à la tâche", 1); return; }
    const lier = $("agLier") && $("agLier").checked && dossierCourant;
    const t = { id: uuid(), titre, date: $("agDate").value || "", heure: "", dossierId: lier ? dossierCourant.id : "", dossierNom: lier ? dossierCourant.nom : "", idu: "", parcelle: "", fait: false, auteur: user.nom, cree: new Date().toISOString() };
    taches.push(t); await dbPut("taches", t); enfiler({ action: "save_tache", data: t }); majPastilleAgenda(); ouvrirAgenda();
  };
  if ($("agCopie")) $("agCopie").onclick = () => { const i = $("agIcs"); i.select(); try { navigator.clipboard.writeText(i.value); } catch (e) {} toast("Lien copié"); };
  $("sheetCorps").querySelectorAll("[data-chk]").forEach(b => b.onclick = () => basculerTache(b.dataset.chk));
  $("sheetCorps").querySelectorAll("[data-sup]").forEach(b => b.onclick = () => supprimerTache(b.dataset.sup));
  $("sheetCorps").querySelectorAll("[data-doss]").forEach(b => b.onclick = () => { const d = dossiers.find(x => x.id === b.dataset.doss); if (d) { fermerSheet(); ouvrirDossier(d, "fiche"); } });
}
async function basculerTache(id) {
  const t = taches.find(x => x.id === id); if (!t) return;
  t.fait = !t.fait; t.faitPar = t.fait ? user.nom : ""; await dbPut("taches", t); enfiler({ action: "save_tache", data: t }); majPastilleAgenda(); ouvrirAgenda();
}
async function supprimerTache(id) {
  const t = taches.find(x => x.id === id); if (!t || !confirm("Supprimer « " + t.titre + " » ?")) return;
  taches = taches.filter(x => x.id !== id); await dbDel("taches", id); enfiler({ action: "delete_tache", id }); majPastilleAgenda(); ouvrirAgenda();
}

// ---- Lancement ------------------------------------------------
if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) navigator.serviceWorker.register("sw.js").catch(() => {});
(function () {
  const u = ls("pb5_user", null);
  if (u && u.token && apiUrl) { user = u; demarrer(); }
})();

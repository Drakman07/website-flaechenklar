// FlächenKlar · Entwurf „Modell im Split“: links Papier (Heute), rechts eine Szene (Mit FlächenKlar).
// Grundlage ist „Das Modell“; die Szene läuft auf einer eigenen Modellzeit, die Seite auf Stationen 0 bis 9.
// Alle Flächen und Anteile werden aus der Geometrie gerechnet (Gauß-Formel), keine Zahl ist gesetzt.
import * as THREE from "./assets/vendor/three.module.min.js";

const D = window.FK_DATEN;
const wurzel = document.documentElement;
const reduziert = matchMedia("(prefers-reduced-motion: reduce)").matches;
const schmal = () => innerWidth < 820;

// ---------------------------------------------------------------- Beispielhaus (fiktive Beispieldaten)
// Hauptbaukörper 11,50 × 8,40 m mit Satteldach, dazu ein Flügel vorn rechts (5,00 × 3,40 m) mit Quergiebel: ein L.
const HAUS = { b: 11.5, t: 8.4, geschoss: 2.8, kniestock: 1.0, neigung: 45, grenze: 2.3, fl: { x0: 6.5, b: 5.0, t: 3.4 } };
HAUS.tGes = HAUS.t + HAUS.fl.t;
const FARBE = { navy: 0x0f2d5a, teal: 0x1ea596, weiss: 0xffffff, tief: 0x0a2142 };

const fmt = (n, s = 2) => n.toLocaleString("de-DE", { minimumFractionDigits: s, maximumFractionDigits: s });
const gauss = (pkt) => Math.abs(pkt.reduce((s, p, i) => { const q = pkt[(i + 1) % pkt.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;
const grundriss = [[0, 0], [HAUS.b, 0], [HAUS.b, HAUS.tGes], [HAUS.fl.x0, HAUS.tGes], [HAUS.fl.x0, HAUS.t], [0, HAUS.t]];
const tan = Math.tan((HAUS.neigung * Math.PI) / 180);
const firstHoehe = HAUS.kniestock + (HAUS.t / 2) * tan;
const abstand230 = (HAUS.grenze - HAUS.kniestock) / tan; // Abstand von der Traufe, ab dem 2,30 m erreicht sind
const flFirst = HAUS.kniestock + (HAUS.fl.b / 2) * tan; // Firsthöhe des Quergiebels über dem DG-Boden
// Fläche mit lichter Höhe ab 2,30 m: Streifen unter dem Hauptdach plus Streifen unter dem Quergiebel, der bis zur Kehle
// in den Hauptbaukörper hineinreicht (dort ist das Quergiebeldach das höhere). Vereinfachtes, fiktives Beispiel.
const A230 = abstand230, fx0 = HAUS.fl.x0, fx1 = HAUS.fl.x0 + HAUS.fl.b;
const streifen = [[0, A230], [HAUS.b, A230], [HAUS.b, HAUS.t - A230], [fx1 - A230, HAUS.t - A230], [fx1 - A230, HAUS.tGes],
  [fx0 + A230, HAUS.tGes], [fx0 + A230, HAUS.t - A230], [0, HAUS.t - A230]];
const R = {
  eg: gauss(grundriss),
  og: gauss(grundriss),
  dg: gauss(grundriss),
  dg230: gauss(streifen),
};
R.anteil = R.dg230 / R.og; // Bezug: Geschossfläche darunter
R.vollgeschoss = R.anteil > 2 / 3;
R.summe = R.eg + R.og + (R.vollgeschoss ? R.dg : 0);
window.FK_RECHNUNG = R;

// ---------------------------------------------------------------- WebGL vorhanden?
function webglDa() {
  try { const c = document.createElement("canvas"); return !!(c.getContext("webgl2") || c.getContext("webgl")); } catch { return false; }
}
const mit3d = webglDa() && !new URLSearchParams(location.search).has("ohne3d");
wurzel.classList.add(mit3d ? "mit-3d" : "ohne-3d", "welt-an");

// ---------------------------------------------------------------- Texte, die überall gelten
document.querySelectorAll("[data-r]").forEach((el) => {
  const k = el.dataset.r;
  if (k === "anteil") el.textContent = fmt(R.anteil * 100) + " %";
  else if (k === "urteil") el.textContent = R.vollgeschoss ? "Vollgeschoss-Eigenschaft erfüllt (> 2/3)" : "Vollgeschoss-Eigenschaft nicht erfüllt";
  else if (R[k] !== undefined) el.textContent = fmt(R[k]) + " m²";
});

// ---------------------------------------------------------------- Scroll-Position als Stationsnummer s (0 bis 9)
const stationen = [...document.querySelectorAll(".station")];
const fenster = stationen.map((st) => st.querySelector(".fenster"));
const welt = document.getElementById("welt");
function lies() {
  let s = 0;
  for (let i = 0; i < stationen.length; i++) {
    const r = stationen[i].getBoundingClientRect();
    const letzte = i === stationen.length - 1;
    const lang = letzte ? Math.max(1, r.height - innerHeight) : r.height;
    if (r.top <= 0 || i === 0) s = i + Math.min(1, Math.max(0, -r.top / lang));
  }
  return s;
}
const klemm = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
// Runde 9: Station 2 (KI-Vorschlag) ist eingeschoben. Die Seite zählt 0 bis 9 (sr), Szene und alle Abläufe
// rechnen weiter auf der alten Achse 0 bis 8 (s). Während der KI-Station hält die alte Achse auf dem Plan (1,95),
// der Vorschlag läuft auf eigener Zeit k (0 bis 1).
const KI_HALT = 1.95;
const altS = (sr) => (sr <= KI_HALT ? sr : sr < KI_HALT + 1 ? KI_HALT : sr - 1);
const kiZeit = (sr) => klemm(sr - KI_HALT);
// Seitenstation -> Modellzeit des 3D-Ablaufs. Bescheid und Datenschutz (Station 4, 5) halten
// das aufgeschnittene Haus an; die Explosion kommt erst mit dem Umkippen in Station 6.
// Bayern: alle Säulen stehen bei Station 7,7, vor dem Übergang zum Preisteil
const MODELLZEIT = [[0, 0], [4, 4.0], [6.25, 4.05], [7, 5.85], [7.7, 7.0], [9, 8.0]];
function modellZeit(s) {
  for (let i = 1; i < MODELLZEIT.length; i++) {
    const [a, ma] = MODELLZEIT[i - 1], [b, mb] = MODELLZEIT[i];
    if (s <= b) return ma + (mb - ma) * Math.min(1, Math.max(0, (s - a) / (b - a)));
  }
  return MODELLZEIT[MODELLZEIT.length - 1][1];
}
// Teilung der Bühne: L = Anteil der Papierhälfte (Desktop 0,46), split 0..1, Bescheid-Ruck verschiebt das Modell.
const LINIE_MAX = 0.46;
const teilung = { L: 0, split: 0, ruck: 0, seiteS: 0 };
const ab = (s, a, b) => klemm((s - a) / (b - a));
const weich = (t) => t * t * (3 - 2 * t);
const w = (s, a, b) => weich(ab(s, a, b));

// ---------------------------------------------------------------- Höhenleiste
const leiste = [...document.querySelectorAll(".leiste a")];
const leisteMarke = document.querySelector(".leiste__marke");
leiste.forEach((a, i) => a.addEventListener("click", (e) => {
  e.preventDefault();
  const ziel = stationen[i].getBoundingClientRect().top + scrollY + (i ? 2 : 0);
  scrollTo({ top: ziel, behavior: reduziert ? "auto" : "smooth" });
}));

document.querySelectorAll('a[href^="#s"]').forEach((a) => {
  const st = document.querySelector(a.getAttribute("href"));
  if (a.closest(".leiste") || !st || !st.classList.contains("station")) return;
  a.addEventListener("click", (e) => {
    e.preventDefault();
    scrollTo({ top: st.getBoundingClientRect().top + scrollY + st.offsetHeight * 0.35, behavior: reduziert ? "auto" : "smooth" });
  });
});

// ---------------------------------------------------------------- Ebenen, die kein WebGL brauchen
const video = document.getElementById("hero-video");
const platte = document.getElementById("hero-platte");
const masskette = document.getElementById("masskette");
const zaehler = document.getElementById("zaehler-flaeche");
const bescheid = document.getElementById("bescheid");
const bescheidWerte = [...document.querySelectorAll("[data-bescheid]")];
const bescheidZeile = document.querySelector(".bescheid .uebernommen");
const blaetter = [...document.querySelectorAll(".heute .blatt")].map((el) => ({ el, ab: Number(el.dataset.ab), dreh: Number(el.dataset.dreh) }));
const fotos = [...document.querySelectorAll(".heute__foto")].map((el) => ({ el, von: Number(el.dataset.von), bis: Number(el.dataset.bis) }));
const sicher = document.getElementById("sicher");
const sGrenze = document.getElementById("s-grenze"), sRing = document.getElementById("s-ring"), sStrich = document.getElementById("s-strich");
const sAbrufe = [...document.querySelectorAll(".s-abruf")];
const runden = [...document.querySelectorAll(".runde")].map((el) => ({ el, von: Number(el.dataset.von), bis: Number(el.dataset.bis) }));
const BESCHEID = { grund: 620, satzGrund: 1.5, satzGeschoss: 7.5 };
BESCHEID.betragGrund = BESCHEID.grund * BESCHEID.satzGrund;
BESCHEID.betragGeschoss = R.summe * BESCHEID.satzGeschoss;
BESCHEID.gesamt = BESCHEID.betragGrund + BESCHEID.betragGeschoss;

if (video) {
  video.src = schmal() ? video.dataset.m : video.dataset.d;
  video.addEventListener("loadedmetadata", () => video.classList.add("bereit"), { once: true });
}

function ebenen(sr) {
  const s = altS(sr); // alte Achse für Abläufe; Texte, Runden, Fotos, Blätter und Leiste zählen auf sr
  // Hero: Foto hinten, langsamer als der Scroll; Maßkette vorn, schneller.
  const h = ab(s, 0, 1.2);
  if (platte) {
    platte.style.transform = `translate3d(0, ${-h * 8}vh, 0) scale(${1.06 - h * 0.04})`;
    platte.style.opacity = String(1 - 0.78 * w(s, 0.55, 1.4) - 0.22 * w(s, 6.9, 7.5));
  }
  if (video && video.duration && !reduziert) {
    const ziel = Math.min(video.duration - 0.05, ab(s, 0.05, 1.0) * video.duration);
    if (Math.abs(video.currentTime - ziel) > 0.04) video.currentTime = ziel;
  }
  if (masskette) {
    masskette.style.transform = `translate3d(0, ${-h * 46}vh, 0)`;
    // weg, bevor die Kette beim Hochlaufen die Knöpfe unter dem Hero-Text kreuzt
    masskette.style.opacity = String(1 - w(s, 0.08, 0.3));
  }
  if (zaehler) zaehler.textContent = fmt(R.eg * w(s, 1.25, 1.85)) + " m²";
  // Bescheid: Werte laufen mit dem Scroll ein, dann Stille.
  // Bescheid: erst steht das Blatt, dann landen die Geschossplatten in der Zeile, dann zählen die Werte.
  const tb = w(s, 4.64, 4.9);
  if (bescheid) {
    bescheid.classList.toggle("an", s > (schmal() ? 4.3 : 4.06) && s < 5.0);
    bescheid.style.setProperty("--bdreh", (reduziert ? -6 : -20 + 14 * w(s, 4.06, 4.36)).toFixed(2) + "deg");
    // Blatt erscheint klein am rechten Rand, rutscht in die Mitte und wird groß, bevor die Platten einfliegen
    const mitte = schmal() || reduziert ? 1 : w(s, 4.1, 4.32);
    if (mitte < 1 && s > 4.0 && s < 5.0) {
      const W = innerWidth, bw = bescheid.offsetWidth;
      const klein = W - Math.max(28, W * 0.035) - 20 - bw * 0.36;
      bescheid.style.setProperty("--bx", ((1 - mitte) * (klein - bescheid.offsetLeft)).toFixed(1) + "px");
    } else bescheid.style.setProperty("--bx", "0px");
    bescheid.style.setProperty("--bs", (0.72 + 0.28 * mitte).toFixed(3));
    // Anheben beim Erscheinen und Absinken beim Gehen aus dem Scroll statt per CSS-Transition (die ruckelte gegen --bx/--bs)
    const hub = reduziert ? 0 : 1 - w(s, 4.06, 4.2) * (1 - w(s, 5.0, 5.1));
    bescheid.style.setProperty("--bhub", (30 * hub).toFixed(1) + "px");
    bescheid.style.setProperty("--bkipp", (2 + 2 * hub).toFixed(2) + "deg");
  }
  if (bescheidZeile) bescheidZeile.classList.toggle("trifft", s > 4.62 && s < 5.0);
  bescheidWerte.forEach((el) => {
    const k = el.dataset.bescheid;
    const wert = BESCHEID[k] !== undefined ? BESCHEID[k] : R[k];
    el.textContent = fmt(wert * tb) + (k === "summe" ? " m²" : " €");
  });
  // Fenster (Texte): sichtbar, solange ihre Station läuft
  // Steht der Schluss im Fluss (Handy, niedrige Bildschirme), schiebt er sich ab etwa einem Drittel
  // der Bayern-Station herein: dann geht der Bayern-Text früher.
  const letzte = stationen.length - 1;
  fenster.forEach((f, i) => {
    if (!f) return;
    const lokal = sr - i;
    if (i === letzte && schlussImFluss) { f.classList.remove("ruht"); f.style.transform = "none"; return; }
    const aus = Number(f.dataset.aus || 1.02);
    // Handy: der Bayern-Text kommt erst, wenn das zerlegte Modell weg ist (beide stehen dort in einer Spalte)
    const ein = Number((schmal() && f.dataset.einSchmal) || f.dataset.ein || 0);
    // Nacheinander statt übereinander: der alte Text ist weg (bis aus - 0,08), bevor der neue kommt (ab ein - 0,04).
    // Schluss im Fluss: der Text davor geht, bevor der Schluss von unten ins Bild schiebt
    const ende = i === letzte - 1 && schlussImFluss ? [flussRein - 0.13, flussRein - 0.03] : [aus - 0.24, aus - 0.08];
    const sicht = i === letzte ? ab(lokal, -0.04, 0.14) : Math.min(i === 0 ? 1 : ab(lokal, ein - 0.04, ein + 0.14), 1 - ab(lokal, ende[0], ende[1]));
    const o = reduziert ? (lokal > -0.2 && lokal < (i === letzte - 1 && schlussImFluss ? 0.3 : 1) ? 1 : 0) : sicht;
    f.style.opacity = String(o);
    // Unsichtbare Fenster nehmen keine Klicks an, bleiben aber per Tab erreichbar (siehe Fokus unten).
    f.classList.toggle("ruht", o < 0.5);
    f.style.transform = reduziert ? "none" : `translate3d(0, ${(1 - sicht) * 2}vh, 0)`;
  });
  // Teilung: Papier schiebt sich herein (0,55 bis 0,95), die Linie fegt beim Umkippen (6,12 bis 6,42).
  const split = w(s, 0.55, 0.95) * (1 - w(s, 6.12, 6.42));
  // Wie auf der Live-Seite: Station für Station wird Heute schmaler und FlächenKlar breiter (46 % auf 36 %), dann kippt die Linie.
  const neigung = reduziert ? 0 : 0.1 * ab(sr, 1.0, 7.0);
  teilung.split = split; teilung.L = (LINIE_MAX - neigung) * split; teilung.seiteS = s;
  // Bescheid: Szene rückt nach links, damit die Platten sichtbar zum Blatt rechts hinüberfliegen
  teilung.ruck = w(s, 4.02, 4.2) * (1 - w(s, 4.92, 5.1));
  wurzel.style.setProperty("--linie", teilung.L.toFixed(4));
  wurzel.style.setProperty("--split", split.toFixed(4));
  wurzel.classList.toggle("ist-split", split > 0.5);
  const fegen = w(s, 6.12, 6.42);
  blaetter.forEach((b, i) => {
    const da = reduziert ? (sr >= b.ab ? 1 : 0) : w(sr, b.ab, b.ab + 0.12);
    b.el.style.opacity = String(da * (1 - fegen));
    b.el.style.transform = `translate3d(${i * 14 - fegen * (520 + i * 90)}px, ${-i * 24 + (1 - da) * 40 + fegen * (160 - i * 30)}px, 0) rotate(${b.dreh - fegen * (30 + i * 9)}deg)`;
  });
  fotos.forEach((f) => {
    const o = reduziert ? (sr >= f.von && sr < f.bis ? 1 : 0) : w(sr, f.von - 0.12, f.von + 0.04) * (1 - w(sr, f.bis - 0.06, f.bis + 0.06));
    f.el.style.opacity = String(o);
    f.el.style.transform = reduziert ? "none" : `scale(${(1.06 - 0.06 * ab(sr, f.von, f.bis)).toFixed(4)})`;
  });
  if (sicher) {
    sicher.classList.toggle("an", s > 5.04 && s < 5.98);
    const zeich = (el, a, b) => { if (el) el.style.strokeDashoffset = String(reduziert ? 0 : 1 - w(s, a, b)); };
    zeich(sGrenze, 5.1, 5.35); sAbrufe.forEach((el) => zeich(el, 5.3, 5.5)); zeich(sStrich, 5.45, 5.6); zeich(sRing, 5.2, 5.9);
  }
  runden.forEach((r) => {
    // Auch links nacheinander: alte Runde aus bis bis - 0,03, neue ab von - 0,02
    const o = reduziert ? (sr >= r.von && sr < r.bis ? 1 : 0) : w(sr, r.von - 0.02, r.von + 0.08) * (1 - w(sr, r.bis - 0.12, r.bis - 0.03));
    r.el.style.opacity = String(o);
    r.el.style.transform = reduziert ? "none" : `translate3d(0, ${(1 - o) * 1.5}vh, 0)`;
  });
  leiste.forEach((a, i) => a.classList.toggle("ist-hier", Math.floor(sr + 0.001) === i));
  wurzel.classList.toggle("ist-schluss", s > 7.9);
  wurzel.classList.toggle("ist-hero", s < 0.95);
  wurzel.classList.toggle("ist-glocke", s > 5.25 && s < 6.0);
  if (leisteMarke) leisteMarke.style.top = (klemm(sr / (stationen.length - 1)) * 100) + "%";
  wurzel.style.setProperty("--s", sr.toFixed(4));
}

// Schluss im Fluss? (CSS entscheidet per Media Query, hier nur nachgelesen)
let schlussImFluss = false;
// Anteil der vorletzten Station, ab dem der fließende Schluss unten ins Bild kommt
let flussRein = 0.34;
const pruefeFluss = () => {
  const f = fenster[fenster.length - 1];
  schlussImFluss = !!f && getComputedStyle(f).position !== "fixed";
  const st = stationen[stationen.length - 2];
  if (st && st.offsetHeight) flussRein = Math.max(0.2, (st.offsetHeight - innerHeight) / st.offsetHeight);
};
pruefeFluss();
addEventListener("resize", pruefeFluss);

// Tastatur: Fokus in einer Station, deren Text gerade ruht, holt die Station ins Bild.
document.getElementById("welt").addEventListener("focusin", (e) => {
  const st = e.target.closest(".station");
  const f = st && st.querySelector(".fenster");
  if (!f || !f.classList.contains("ruht")) return;
  const ziel = st.getBoundingClientRect().top + scrollY + st.offsetHeight * 0.3;
  scrollTo({ top: ziel, behavior: "auto" });
});

// ---------------------------------------------------------------- ohne WebGL: nur Ebenen und Texte
if (!mit3d) {
  const schleife = () => { ebenen(lies()); requestAnimationFrame(schleife); };
  schleife();
} else {
  baueSzene();
}

function baueSzene() {
  const leinwand = document.getElementById("leinwand");
  const renderer = new THREE.WebGLRenderer({ canvas: leinwand, antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const szene = new THREE.Scene();
  const kamera = new THREE.PerspectiveCamera(34, 1, 0.5, 900); // nah 0,5 statt 0,1: feinere Tiefe, kein Flimmern an Wandecken

  szene.add(new THREE.HemisphereLight(0xffffff, 0x0f2d5a, 1.6));
  const sonne = new THREE.DirectionalLight(0xffffff, 2.2);
  sonne.position.set(-14, 22, 18);
  szene.add(sonne);
  const gegen = new THREE.DirectionalLight(0x9fd9d2, 0.6);
  gegen.position.set(20, 8, -12);
  szene.add(gegen);

  // ---------- Material
  // Fachwerkhaus (Runde 8, Wunsch Alexander): Texturen werden hier gezeichnet, kein Bild wird geladen.
  // Alle Wände tragen UV in Metern (siehe uvMeter), darum passt ein Feld überall gleich groß.
  const HOLZ = "#5b3020", KALK = "#f1e7cf";
  function leinwandTextur(px, meter, zeichne) {
    const c = document.createElement("canvas"); c.width = c.height = px;
    const g = c.getContext("2d");
    zeichne(g, px / meter);
    const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; tx.wrapS = tx.wrapT = THREE.RepeatWrapping;
    tx.repeat.set(1 / meter, 1 / meter); tx.anisotropy = 8;
    return tx;
  }
  function koernung(g, px, staerke) { // leichte Unruhe im Putz, fest gesät, damit jedes Laden gleich aussieht
    let z = 7;
    for (let i = 0; i < px * px / 40; i++) {
      z = (z * 16807) % 2147483647; const x = z % px; z = (z * 16807) % 2147483647; const y = z % px;
      g.fillStyle = (z & 1) ? `rgba(0,0,0,${staerke})` : `rgba(255,255,255,${staerke * 1.4})`; g.fillRect(x, y, 2, 2);
    }
  }
  // Fachwerk: ein Feld 2,80 × 2,80 m (Geschosshöhe), Ständer alle 1,40 m, Riegel auf Brüstungs- und Sturzhöhe, Streben unten
  const fachwerkTex = leinwandTextur(512, 2.8, (g, m) => {
    g.fillStyle = KALK; g.fillRect(0, 0, 512, 512); koernung(g, 512, 0.035);
    const y = (h) => 512 - h * m; // Höhe in Metern -> Pixel (Leinwand oben = Feld oben)
    g.strokeStyle = HOLZ; g.lineCap = "butt";
    const balken = (x1, h1, x2, h2, d) => { g.lineWidth = d * m; g.beginPath(); g.moveTo(x1 * m, y(h1)); g.lineTo(x2 * m, y(h2)); g.stroke(); };
    balken(0, 0.08, 2.8, 0.08, 0.16); balken(0, 2.72, 2.8, 2.72, 0.16);          // Schwelle, Rähm
    [0, 1.4, 2.8].forEach((x) => balken(x, 0, x, 2.8, 0.15));                    // Ständer
    balken(0, 0.86, 2.8, 0.86, 0.12); balken(0, 2.24, 2.8, 2.24, 0.12);           // Brüstungs- und Sturzriegel
    balken(0.08, 0.16, 1.32, 0.8, 0.12); balken(2.72, 0.16, 1.48, 0.8, 0.12);     // Fußstreben
    balken(0.08, 2.3, 0.6, 2.66, 0.1); balken(1.32, 2.3, 0.8, 2.66, 0.1);         // Kopfbänder
    balken(1.48, 2.3, 2.0, 2.66, 0.1); balken(2.72, 2.3, 2.2, 2.66, 0.1);
  });
  // Erdgeschoss: verputzt, Sockel aus Naturstein
  const putzTex = leinwandTextur(512, 2.8, (g, m) => {
    g.fillStyle = "#e7d6b2"; g.fillRect(0, 0, 512, 512); koernung(g, 512, 0.04);
    const sockel = 0.5 * m;
    g.fillStyle = "#8d877c"; g.fillRect(0, 512 - sockel, 512, sockel);
    g.strokeStyle = "rgba(40,36,30,.45)"; g.lineWidth = 2;
    for (let r = 0; r < 3; r++) {
      const y0 = 512 - sockel + r * sockel / 3; g.beginPath(); g.moveTo(0, y0); g.lineTo(512, y0); g.stroke();
      for (let x = (r % 2) * 22; x < 512; x += 44) { g.beginPath(); g.moveTo(x, y0); g.lineTo(x, y0 + sockel / 3); g.stroke(); }
    }
    g.fillStyle = "rgba(255,255,255,.35)"; g.fillRect(0, 512 - sockel - 4, 512, 4);
  });
  // Biberschwanz-Ziegel, ein Feld 2 × 2 m, Reihen parallel zur Traufe
  const dachTex = leinwandTextur(512, 2, (g, m) => {
    g.fillStyle = "#9d4530"; g.fillRect(0, 0, 512, 512);
    const reihe = 0.16 * m, breit = 0.18 * m;
    let z = 11;
    for (let r = 0; r * reihe < 512; r++) {
      for (let x = (r % 2) * breit / 2 - breit; x < 512; x += breit) {
        z = (z * 16807) % 2147483647;
        const ton = 0.85 + (z % 100) / 400;
        g.fillStyle = `rgb(${Math.round(160 * ton)},${Math.round(72 * ton)},${Math.round(50 * ton)})`;
        g.beginPath(); g.moveTo(x + 2, r * reihe); g.lineTo(x + breit - 2, r * reihe); g.lineTo(x + breit - 2, r * reihe + reihe * 0.7);
        g.quadraticCurveTo(x + breit / 2, r * reihe + reihe * 1.15, x + 2, r * reihe + reihe * 0.7); g.fill();
      }
      g.fillStyle = "rgba(40,12,6,.35)"; g.fillRect(0, r * reihe, 512, 3);
    }
  });
  // Fenster: weißer Rahmen mit Kreuz, Glas dunkel mit Lichtkante
  const fensterTex = (() => {
    const c = document.createElement("canvas"); c.width = 128; c.height = 140;
    const g = c.getContext("2d");
    g.fillStyle = "#f6f3ec"; g.fillRect(0, 0, 128, 140);
    const gl = g.createLinearGradient(0, 0, 128, 140); gl.addColorStop(0, "#2b4a74"); gl.addColorStop(0.55, "#132f56"); gl.addColorStop(1, "#0c2243");
    g.fillStyle = gl; g.fillRect(12, 12, 104, 116);
    g.fillStyle = "rgba(255,255,255,.16)"; g.beginPath(); g.moveTo(12, 70); g.lineTo(70, 12); g.lineTo(92, 12); g.lineTo(12, 92); g.fill();
    g.fillStyle = "#f6f3ec"; g.fillRect(59, 12, 10, 116); g.fillRect(12, 52, 104, 9);
    const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; return tx;
  })();
  const ladenTex = (() => {
    const c = document.createElement("canvas"); c.width = 48; c.height = 128;
    const g = c.getContext("2d");
    g.fillStyle = "#3e6a54"; g.fillRect(0, 0, 48, 128);
    g.fillStyle = "rgba(0,0,0,.28)"; for (let y = 10; y < 122; y += 7) g.fillRect(6, y, 36, 2);
    g.strokeStyle = "rgba(0,0,0,.35)"; g.lineWidth = 3; g.strokeRect(3, 3, 42, 122);
    const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; return tx;
  })();
  const mWand = new THREE.MeshStandardMaterial({ color: FARBE.weiss, map: fachwerkTex, roughness: 0.92, metalness: 0, transparent: true });
  const mPutz = new THREE.MeshStandardMaterial({ color: FARBE.weiss, map: putzTex, roughness: 0.95, metalness: 0, transparent: true });
  const mBalken = new THREE.MeshStandardMaterial({ color: HOLZ, roughness: 0.8, transparent: true });
  const mFenster = new THREE.MeshBasicMaterial({ color: FARBE.weiss, map: fensterTex, transparent: true });
  const mLaden = new THREE.MeshStandardMaterial({ color: FARBE.weiss, map: ladenTex, roughness: 0.7, transparent: true, side: THREE.DoubleSide });
  const mKante = new THREE.LineBasicMaterial({ color: 0x2e1a10, transparent: true, opacity: 0.4 });
  const mDach = new THREE.MeshStandardMaterial({ color: FARBE.weiss, map: dachTex, roughness: 0.8, transparent: true, side: THREE.DoubleSide });
  const mKamin = new THREE.MeshStandardMaterial({ color: 0x8b4a36, roughness: 0.9, transparent: true });
  // UV in Metern aus den Ecken der Geometrie: fn(x, y, z, nx, ny, nz) -> [u, v]
  function uvMeter(geo, fn) {
    const p = geo.attributes.position, n = geo.attributes.normal, uv = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i++) {
      const [u, v] = fn(p.getX(i), p.getY(i), p.getZ(i), n.getX(i), n.getY(i), n.getZ(i));
      uv[i * 2] = u; uv[i * 2 + 1] = v;
    }
    geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    return geo;
  }
  const mTeal = new THREE.MeshBasicMaterial({ color: FARBE.teal, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false });
  const mTealLinie = new THREE.LineBasicMaterial({ color: FARBE.teal, transparent: true, opacity: 0 });

  function rasterTextur(hell) {
    const c = document.createElement("canvas"); c.width = c.height = 512;
    const g = c.getContext("2d");
    g.fillStyle = hell ? "#ffffff" : "#123462"; g.fillRect(0, 0, 512, 512);
    g.strokeStyle = hell ? "rgba(15,45,90,.10)" : "rgba(255,255,255,.13)"; g.lineWidth = 2;
    for (let i = 0; i <= 512; i += 32) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 512); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(512, i); g.stroke(); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(HAUS.b / 2, HAUS.t / 2); t.anisotropy = 4;
    return t;
  }
  const plattenRaster = rasterTextur(false); plattenRaster.repeat.set(0.5, 0.5); // Shape-UV in Metern, ein Feld = 2 m
  const mPlatte = new THREE.MeshStandardMaterial({ map: plattenRaster, roughness: 1, transparent: true });

  // ---------- Plan-Blatt (gezeichnet, fiktiver Beispielplan)
  const PLAN = { ox: 2.4, oy: 1.1 }; // Lage des Hauses auf dem Blatt in Metern
  // Fenster je Außenkante (Abstand ab Kantenanfang in m), Kanten in der Reihenfolge des Grundrisses
  const FENSTER = [[1.2, 6.2, 9.0], [9.4], [1.9], [1.05], [1.2, 4.3], []];
  function planTextur() {
    const c = document.createElement("canvas"); c.width = 2048; c.height = 1400;
    const g = c.getContext("2d");
    g.fillStyle = "#fbfcfd"; g.fillRect(0, 0, c.width, c.height);
    g.strokeStyle = "rgba(15,45,90,.06)"; g.lineWidth = 1;
    for (let x = 0; x < c.width; x += 40) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, c.height); g.stroke(); }
    for (let y = 0; y < c.height; y += 40) { g.beginPath(); g.moveTo(0, y); g.lineTo(c.width, y); g.stroke(); }
    // Maßstab: Blatt 20 × 13,67 m, 102,4 px je Meter; Haus ab (2,4 | 1,1)
    const m = 102.4, ox = PLAN.ox * m, oy = PLAN.oy * m;
    const X = (x) => ox + x * m, Y = (y) => oy + y * m;
    const wand = 0.36 * m;
    // Außenwände entlang der Kontur
    g.strokeStyle = "#0f2d5a"; g.lineWidth = wand; g.lineJoin = "miter";
    g.beginPath(); grundriss.forEach(([x, y], i) => (i ? g.lineTo(X(x), Y(y)) : g.moveTo(X(x), Y(y)))); g.closePath(); g.stroke();
    // Innenwände (Flügel mit Durchgang)
    g.fillStyle = "rgba(15,45,90,.85)";
    g.fillRect(X(4.6), Y(0), 0.2 * m, 5.2 * m); g.fillRect(X(4.6), Y(5.2), 3.5 * m, 0.2 * m); g.fillRect(X(8.1), Y(5.2), 0.2 * m, 3.2 * m);
    g.fillRect(X(0), Y(3.9), 2.4 * m, 0.2 * m);
    g.fillRect(X(fx0), Y(HAUS.t) - 0.1 * m, 0.9 * m, 0.2 * m); g.fillRect(X(9.0), Y(HAUS.t) - 0.1 * m, 2.5 * m, 0.2 * m);
    // Fensteröffnungen, dieselben wie am Modell
    grundriss.forEach(([ax, ay], i) => {
      const [bx, by] = grundriss[(i + 1) % grundriss.length];
      const len = Math.hypot(bx - ax, by - ay), ux = (bx - ax) / len, uy = (by - ay) / len;
      FENSTER[i].forEach((o) => {
        const x1 = X(ax + ux * o), y1 = Y(ay + uy * o), x2 = X(ax + ux * (o + 1.3)), y2 = Y(ay + uy * (o + 1.3));
        g.strokeStyle = "#fbfcfd"; g.lineWidth = wand + 2; g.lineCap = "butt"; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
        g.strokeStyle = "#0f2d5a"; g.lineWidth = 2; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
      });
    });
    // Bemaßung
    g.strokeStyle = "rgba(15,45,90,.7)"; g.fillStyle = "#0f2d5a"; g.lineWidth = 2; g.font = "600 34px Geist, Arial, sans-serif"; g.textAlign = "center";
    const kette = (x1, y1, x2, y2, txt, senkrecht) => {
      g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
      [[x1, y1], [x2, y2]].forEach(([x, y]) => { g.beginPath(); g.moveTo(x - 10, y + 10); g.lineTo(x + 10, y - 10); g.stroke(); });
      g.save(); g.translate((x1 + x2) / 2, (y1 + y2) / 2); if (senkrecht) g.rotate(-Math.PI / 2); g.fillText(txt, 0, -12); g.restore();
    };
    kette(X(0), Y(-0.75), X(HAUS.b), Y(-0.75), fmt(HAUS.b));
    kette(X(-0.9), Y(0), X(-0.9), Y(HAUS.t), fmt(HAUS.t), true);
    kette(X(HAUS.b + 0.9), Y(0), X(HAUS.b + 0.9), Y(HAUS.tGes), fmt(HAUS.tGes), true);
    g.font = "400 30px Geist, Arial, sans-serif"; g.fillStyle = "rgba(15,45,90,.75)";
    g.fillText("Wohnen", X(7.9), Y(2.7)); g.fillText("Küche", X(2.3), Y(2.0)); g.fillText("Flur", X(2.3), Y(6.2)); g.fillText("Bad", X(9.8), Y(6.9)); g.fillText("Diele", X(6.3), Y(6.9));
    g.fillText("Arbeiten", X(9.0), Y(10.3));
    // Schriftfeld unten links (rechts steht der Flügel)
    g.strokeStyle = "#0f2d5a"; g.lineWidth = 3; g.strokeRect(40, c.height - 190, 580, 150);
    g.textAlign = "left"; g.fillStyle = "#0f2d5a"; g.font = "700 34px Geist, Arial, sans-serif"; g.fillText("Grundriss EG · M 1:100", 64, c.height - 128);
    g.font = "400 26px Geist, Arial, sans-serif"; g.fillText("Fiktiver Beispielplan, Bauantrag Seite 3", 64, c.height - 80);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    return t;
  }
  const BLATT = { b: 20, t: 20 * (1400 / 2048) };
  const blatt = new THREE.Mesh(new THREE.PlaneGeometry(BLATT.b, BLATT.t), new THREE.MeshStandardMaterial({ map: planTextur(), roughness: 1, transparent: true }));
  blatt.rotation.x = -Math.PI / 2;
  blatt.position.set(-PLAN.ox + BLATT.b / 2, -0.02, -PLAN.oy + BLATT.t / 2);
  szene.add(blatt);
  // Schatten unter dem Blatt
  const schattenTex = (() => { const c = document.createElement("canvas"); c.width = c.height = 128; const g = c.getContext("2d"); const r = g.createRadialGradient(64, 64, 8, 64, 64, 64); r.addColorStop(0, "rgba(0,0,0,.5)"); r.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = r; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); })();
  const schatten = new THREE.Mesh(new THREE.PlaneGeometry(BLATT.b * 1.3, BLATT.t * 1.4), new THREE.MeshBasicMaterial({ map: schattenTex, transparent: true, depthWrite: false }));
  schatten.rotation.x = -Math.PI / 2; schatten.position.set(blatt.position.x, -0.06, blatt.position.z + 0.6);
  szene.add(schatten);

  // ---------- Hilfen für den L-Grundriss
  function flach(pkt) { // waagrechte Fläche aus Grundriss-Punkten (x, z)
    const g = new THREE.ShapeGeometry(new THREE.Shape(pkt.map(([x, z]) => new THREE.Vector2(x, z))));
    g.rotateX(Math.PI / 2); return g;
  }
  function innen(x, z) { // Punkt im Grundriss?
    let c = false;
    for (let i = 0, j = grundriss.length - 1; i < grundriss.length; j = i++) {
      const [xi, zi] = grundriss[i], [xj, zj] = grundriss[j];
      if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
    }
    return c;
  }

  // ---------- Kontur auf dem Plan (sechs Leisten, wachsen nacheinander)
  const kontur = new THREE.Group();
  const ecken = grundriss.map(([x, z]) => new THREE.Vector3(x, 0.03, z));
  const leisten = ecken.map((a, i) => {
    const b = ecken[(i + 1) % ecken.length];
    const len = a.distanceTo(b);
    const g = new THREE.BoxGeometry(len, 0.02, 0.14); g.translate(len / 2, 0, 0);
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: FARBE.teal }));
    m.position.copy(a); m.rotation.y = -Math.atan2(b.z - a.z, b.x - a.x);
    kontur.add(m); return m;
  });
  const konturFlaeche = new THREE.Mesh(flach(grundriss), new THREE.MeshBasicMaterial({ color: FARBE.teal, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
  konturFlaeche.position.y = 0.025;
  kontur.add(konturFlaeche);
  szene.add(kontur);

  // ---------- KI-Vorschlag (Station 2, Runde 9b): Die KI steckt den Grundriss ab, mit Licht.
  // Scan-Raster, schwebender KI-Kern, Laserwand fegt über den Plan, Leuchtpunkte an den Wänden schwärmen zu den Ecken,
  // dort schießen Lichtsäulen hoch, Laserkanten verbinden sie, eine Hologrammwand zeigt den Baukörper, dann die Prüfung.
  // Alles prozedural, keine Texte im WebGL (Plan-Maße und Ecken-Schild sind HTML).
  const ki = new THREE.Group(); ki.visible = false; szene.add(ki);
  const AUS = { x0: -1.0, z0: -1.0, x1: HAUS.b + 1.0, z1: HAUS.tGes + 0.8 }; // Ausschnitt um genau einen Grundriss
  const KI_MITTE = new THREE.Vector3((AUS.x0 + AUS.x1) / 2, 0, (AUS.z0 + AUS.z1) / 2);
  const leucht = (farbe, extra) => new THREE.MeshBasicMaterial(Object.assign({ color: farbe, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }, extra));
  const glutTex = (() => {
    const c = document.createElement("canvas"); c.width = c.height = 128; const g = c.getContext("2d");
    const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    r.addColorStop(0, "rgba(255,255,255,1)"); r.addColorStop(0.18, "rgba(200,255,248,.9)"); r.addColorStop(0.45, "rgba(60,200,185,.35)"); r.addColorStop(1, "rgba(30,165,150,0)");
    g.fillStyle = r; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c);
  })();
  // senkrechter Verlauf für Säulen und Wände: unten hell, Mitte dünn, oben eine helle Kante
  const verlaufTex = (stopps) => {
    const c = document.createElement("canvas"); c.width = 4; c.height = 256; const g = c.getContext("2d");
    const v = g.createLinearGradient(0, 0, 0, 256); stopps.forEach(([o, a]) => v.addColorStop(o, `rgb(${a},${a},${a})`));
    g.fillStyle = v; g.fillRect(0, 0, 4, 256); return new THREE.CanvasTexture(c);
  };
  const saeulenTex = verlaufTex([[0, 0], [0.55, 60], [1, 255]]);
  const wandTex = verlaufTex([[0, 255], [0.05, 140], [0.5, 60], [0.93, 120], [1, 255]]);
  const blattTex = verlaufTex([[0, 0], [0.7, 50], [1, 255]]);

  // Scan-Raster über dem Ausschnitt
  const mRaster = new THREE.LineBasicMaterial({ color: 0x5fd0c3, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
  {
    const pts = [];
    for (let x = AUS.x0; x <= AUS.x1 + 0.01; x += 0.5) pts.push(new THREE.Vector3(x, 0.04, AUS.z0), new THREE.Vector3(x, 0.04, AUS.z1));
    for (let z = AUS.z0; z <= AUS.z1 + 0.01; z += 0.5) pts.push(new THREE.Vector3(AUS.x0, 0.04, z), new THREE.Vector3(AUS.x1, 0.04, z));
    ki.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), mRaster));
  }
  // Ausschnitt-Rahmen (gestrichelt, leuchtend), wird aufgezogen
  const ausschnitt = new THREE.Group(); ausschnitt.position.set(AUS.x0, 0.05, AUS.z0); ki.add(ausschnitt);
  const mStrich = leucht(0x9ff5ea);
  {
    const bx = AUS.x1 - AUS.x0, bz = AUS.z1 - AUS.z0, STR = 0.42, LUECKE = 0.3;
    const strich = (x, z, lang, quer) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(quer ? 0.08 : lang, 0.01, quer ? lang : 0.08), mStrich);
      m.position.set(x, 0, z); ausschnitt.add(m);
    };
    for (let x = 0; x < bx; x += STR + LUECKE) { const l = Math.min(STR, bx - x); strich(x + l / 2, 0, l, false); strich(x + l / 2, bz, l, false); }
    for (let z = 0; z < bz; z += STR + LUECKE) { const l = Math.min(STR, bz - z); strich(0, z + l / 2, l, true); strich(bx, z + l / 2, l, true); }
  }
  // Laserwand, die über den Plan fegt, mit heller Bodenlinie
  const zSpan = AUS.z1 - AUS.z0;
  const mScan = leucht(0x5fd0c3, { alphaMap: blattTex, side: THREE.DoubleSide });
  const scanWand = new THREE.Mesh(new THREE.PlaneGeometry(zSpan, 4.2), mScan);
  scanWand.rotation.y = Math.PI / 2; scanWand.position.set(AUS.x0, 2.1, KI_MITTE.z); ki.add(scanWand);
  const mScanLinie = leucht(0xe8fffb);
  const scanLinie = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.03, zSpan), mScanLinie);
  scanLinie.position.set(AUS.x0, 0.06, KI_MITTE.z); ki.add(scanLinie);

  // Der KI-Kern: Drahtgitter-Ikosaeder mit Glut und zwei Ringen, schwebt über dem Plan
  const kern = new THREE.Group(); ki.add(kern);
  const mKernGitter = new THREE.LineBasicMaterial({ color: 0x7ff0e2, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
  const kernGitter = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(1.15, 1)), mKernGitter); kern.add(kernGitter);
  const kernInnen = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.OctahedronGeometry(0.55, 0)), mKernGitter); kern.add(kernInnen);
  const mKernGlut = new THREE.SpriteMaterial({ map: glutTex, color: 0x9ff5ea, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
  const kernGlut = new THREE.Sprite(mKernGlut); kernGlut.scale.setScalar(4.2); kern.add(kernGlut);
  const mKernRing = leucht(0x5fd0c3, { side: THREE.DoubleSide });
  const kernRinge = [1.9, 2.5].map((r, i) => {
    const m = new THREE.Mesh(new THREE.RingGeometry(r, r + 0.05, 96), mKernRing);
    m.rotation.x = Math.PI / 2 + (i ? 0.5 : -0.35); kern.add(m); return m;
  });

  // Leuchtpunkte an den Wänden (Außenkontur und Innenwände des Plans), je einer Ecke zugeordnet
  const wandStuecke = grundriss.map((a, i) => [a, grundriss[(i + 1) % grundriss.length]]).concat([
    [[4.7, 0], [4.7, 5.2]], [[4.6, 5.3], [8.1, 5.3]], [[8.2, 5.2], [8.2, 8.4]], [[0, 4.0], [2.4, 4.0]], [[6.5, 8.4], [7.4, 8.4]], [[9.0, 8.4], [11.5, 8.4]],
  ]);
  let kiSaat = 7; const kiZufall = () => { kiSaat = (kiSaat * 16807) % 2147483647; return kiSaat / 2147483647; };
  const funken = [];
  wandStuecke.forEach(([[ax, az], [bx, bz]]) => {
    const len = Math.hypot(bx - ax, bz - az), n = Math.ceil(len / 0.07);
    for (let j = 0; j < n; j++) {
      const f = (j + kiZufall()) / n, x = ax + (bx - ax) * f + (kiZufall() - 0.5) * 0.22, z = az + (bz - az) * f + (kiZufall() - 0.5) * 0.22;
      let ziel = 0, best = Infinity;
      grundriss.forEach(([cx, cz], c) => { const d = Math.hypot(cx - x, cz - z); if (d < best) { best = d; ziel = c; } });
      funken.push({ x, z, ziel, an: 0.16 + 0.17 * ((x - AUS.x0) / (AUS.x1 - AUS.x0)), los: 0.36 + 0.1 * kiZufall(), ph: kiZufall() * 6.28, hub: 1.5 + 2.5 * kiZufall() });
    }
  });
  const funkenPos = new Float32Array(funken.length * 3), funkenFarbe = new Float32Array(funken.length * 3);
  const funkenGeo = new THREE.BufferGeometry();
  funkenGeo.setAttribute("position", new THREE.BufferAttribute(funkenPos, 3));
  funkenGeo.setAttribute("color", new THREE.BufferAttribute(funkenFarbe, 3));
  const funkenPunkte = new THREE.Points(funkenGeo, new THREE.PointsMaterial({ size: 0.42, map: glutTex, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true }));
  funkenPunkte.frustumCulled = false; ki.add(funkenPunkte);

  // Absteckpfähle aus Licht: je Ecke eine Säule (Kern und Hof), ein Ring am Boden, ein Strahl zum KI-Kern
  const KI_UNSICHER = 4;
  const ORANGE = new THREE.Color(0xe8892b), TEAL_HELL = new THREE.Color(0x5fd0c3), TEAL_GLUT = new THREE.Color(0x9ff5ea);
  const saeuleGeo = new THREE.CylinderGeometry(1, 1, 1, 20, 1, true); saeuleGeo.translate(0, 0.5, 0);
  const ringGeo = new THREE.RingGeometry(0.42, 0.56, 48); ringGeo.rotateX(-Math.PI / 2);
  const punktGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.04, 24);
  const pfaehle = grundriss.map(([x, z], i) => {
    const farbe = i === KI_UNSICHER ? ORANGE : TEAL_GLUT;
    const mKern = leucht(farbe.clone(), { alphaMap: saeulenTex, side: THREE.DoubleSide });
    const mHof = leucht(farbe.clone(), { alphaMap: saeulenTex, side: THREE.DoubleSide });
    const kernS = new THREE.Mesh(saeuleGeo, mKern); kernS.scale.set(0.06, 0.001, 0.06);
    const hof = new THREE.Mesh(saeuleGeo, mHof); hof.scale.set(0.34, 0.001, 0.34);
    const mRing = leucht(farbe.clone(), { side: THREE.DoubleSide });
    const ring = new THREE.Mesh(ringGeo, mRing);
    const mPunkt = leucht(farbe.clone());
    const punkt = new THREE.Mesh(punktGeo, mPunkt);
    const mGlut = new THREE.SpriteMaterial({ map: glutTex, color: farbe.clone(), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
    const glut = new THREE.Sprite(mGlut); glut.scale.setScalar(1.6);
    const mStrahl = new THREE.LineBasicMaterial({ color: farbe.clone(), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
    const strahlGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
    const strahl = new THREE.Line(strahlGeo, mStrahl); strahl.frustumCulled = false;
    const g = new THREE.Group(); g.position.set(x, 0.05, z); g.add(kernS, hof, ring, punkt, glut); ki.add(g, strahl);
    return { g, kernS, hof, ring, punkt, glut, strahl, mats: [mKern, mHof, mRing, mPunkt, mGlut, mStrahl], an: 0.42 + i * 0.022 };
  });
  // Hologrammwand über der Kontur: zeigt, was hier gleich steht
  const mHolo = leucht(0x5fd0c3, { alphaMap: wandTex, side: THREE.DoubleSide });
  const holo = new THREE.Group(); ki.add(holo);
  grundriss.forEach(([ax, az], i) => {
    const [bx, bz] = grundriss[(i + 1) % grundriss.length];
    const len = Math.hypot(bx - ax, bz - az);
    const geo = new THREE.PlaneGeometry(len, 1); geo.translate(len / 2, 0.5, 0);
    const m = new THREE.Mesh(geo, mHolo); m.position.set(ax, 0.04, az); m.rotation.y = -Math.atan2(bz - az, bx - ax);
    holo.add(m);
  });
  // Plan-Maß je Kante: Länge aus dem Grundriss, Lage außen neben der Kantenmitte (HTML-Etikett)
  const kiKanten = grundriss.map(([ax, az], i) => {
    const [bx, bz] = grundriss[(i + 1) % grundriss.length];
    const len = Math.hypot(bx - ax, bz - az);
    const nx = (bz - az) / len, nz = -(bx - ax) / len; // Außennormale
    return { len, mitte: new THREE.Vector3((ax + bx) / 2 + nx * 1.5, 0.05, (az + bz) / 2 + nz * 1.5) };
  });
  document.querySelectorAll("[data-kante]").forEach((el) => { el.textContent = fmt(kiKanten[Number(el.dataset.kante)].len); });
  // Kamera der KI-Station: flach von vorn links, endet genau in der Stellung, mit der Station 3 das Haus wachsen lässt
  const KI_KAM = { pos: new THREE.Vector3(-15, 16, 30), ziel: new THREE.Vector3(5.75, 0.8, 5.6) };
  const kiKamPos = new THREE.Vector3(), kiKamZiel = new THREE.Vector3(), YACHSE = new THREE.Vector3(0, 1, 0);
  function kiKamera(kk) {
    const bahn = w(kk, 0.12, 1.0);
    const winkel = 0.75 * (1 - bahn); // langsamer Schwenk um den Plan
    const nah = 1 - 0.22 * Math.sin(Math.PI * Math.min(1, bahn * 1.15)); // in der Mitte deutlich näher dran
    kiKamZiel.copy(KI_KAM.ziel);
    kiKamPos.copy(KI_KAM.pos).sub(KI_KAM.ziel).multiplyScalar(nah).applyAxisAngle(YACHSE, winkel).add(KI_KAM.ziel);
    kiKamPos.y -= 2.5 * Math.sin(Math.PI * bahn); // tiefer, damit die Säulen stehen
    // Handy: der Streifen unter dem Papierband ist flach, darum weiter weg und den Blick etwas heben, damit der Kern ins Bild passt
    if (schmal()) { kiKamPos.sub(kiKamZiel).multiplyScalar(1.3).add(kiKamZiel); kiKamZiel.y += 1.4; kiKamPos.y += 1.4; }
  }

  // ---------- Haus
  const haus = new THREE.Group();
  szene.add(haus);
  function kanten(mesh) { const l = new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry, 20), mKante); mesh.add(l); return mesh; }
  const DICKE = 0.3;
  // Ecken: Zwei Wände überlappen dort. Lägen ihre Außenflächen in einer Ebene, flimmerten die zwei Fachwerkmuster
  // (Z-Fighting, gemeldet 13.12.2026). Darum ist die Wand in z-Richtung 2 cm dicker und länger, ihre Flächen liegen 1 cm davor.
  function wandKante(a, b, hoehe, fenster, mat = mWand, extra) { // Wand auf der Kante a -> b, Fenster auf der Außenseite
    const g = new THREE.Group();
    const dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz), ux = dx / len, uz = dz / len;
    const T = DICKE + (extra !== undefined ? extra : Math.abs(dz) > Math.abs(dx) ? 0.02 : 0);
    const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2;
    let nx = uz, nz = -ux;
    if (innen(mx + nx * 0.2, mz + nz * 0.2)) { nx = -nx; nz = -nz; }
    const geo = uvMeter(new THREE.BoxGeometry(len + T, hoehe, T), (x, y, z, nx) => [Math.abs(nx) > 0.5 ? z : x + (len + T) / 2, y + hoehe / 2]);
    const m = kanten(new THREE.Mesh(geo, mat));
    m.position.set(mx, hoehe / 2, mz); m.rotation.y = -Math.atan2(dz, dx); g.add(m);
    (fenster || []).forEach((o) => {
      const f = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 1.35), mFenster);
      const c = o + 0.65;
      f.position.set(a[0] + ux * c + nx * (T / 2 + 0.01), Math.min(1.55, hoehe * 0.55), a[1] + uz * c + nz * (T / 2 + 0.01));
      f.rotation.y = Math.atan2(nx, nz);
      g.add(f);
      [-1, 1].forEach((sd) => { // Fensterläden links und rechts
        const l = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 1.35), mLaden);
        const cl = c + sd * (0.625 + 0.27);
        l.position.set(a[0] + ux * cl + nx * (T / 2 + 0.02), f.position.y, a[1] + uz * cl + nz * (T / 2 + 0.02));
        l.rotation.y = f.rotation.y;
        g.add(l);
      });
    });
    return g;
  }
  function platteMesh() {
    const geo = new THREE.ExtrudeGeometry(new THREE.Shape(grundriss.map(([x, z]) => new THREE.Vector2(x, z))), { depth: 0.22, bevelEnabled: false });
    geo.rotateX(Math.PI / 2);
    return kanten(new THREE.Mesh(geo, [mPlatte, mBalken]));
  }
  const geschosse = [];
  for (let i = 0; i < 2; i++) {
    const g = new THREE.Group();
    g.add(platteMesh());
    const waende = new THREE.Group();
    grundriss.forEach((a, k) => waende.add(wandKante(a, grundriss[(k + 1) % grundriss.length], HAUS.geschoss, FENSTER[k], i === 0 ? mPutz : mWand)));
    g.add(waende);
    g.userData = { waende, basis: i * HAUS.geschoss };
    haus.add(g); geschosse.push(g);
  }
  // Dachgeschoss
  const dg = new THREE.Group();
  dg.add(platteMesh());
  const dgWaende = new THREE.Group();
  const mWandDG = mWand.clone();
  const mitDG = (fn) => { const g = fn(); g.traverse((o) => { if (o.isMesh && o.material === mWand) o.material = mWandDG; }); return g; };
  // Kniestockwände an den Traufen: hinten durchgehend, vorn bis zum Flügel, am Flügel beidseitig
  dgWaende.add(mitDG(() => wandKante([0, 0], [HAUS.b, 0], HAUS.kniestock)));
  dgWaende.add(mitDG(() => wandKante([0, HAUS.t], [fx0, HAUS.t], HAUS.kniestock)));
  dgWaende.add(mitDG(() => wandKante([fx0, HAUS.t], [fx0, HAUS.tGes], HAUS.kniestock, null, mWand, 0.04)));
  dgWaende.add(mitDG(() => wandKante([HAUS.b, HAUS.t], [HAUS.b, HAUS.tGes], HAUS.kniestock, null, mWand, 0.04)));
  const GIEBEL = DICKE + 0.02; // Giebel 1 cm vor den Traufwänden
  const giebelForm = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(HAUS.t, 0), new THREE.Vector2(HAUS.t, HAUS.kniestock), new THREE.Vector2(HAUS.t / 2, firstHoehe), new THREE.Vector2(0, HAUS.kniestock)]);
  [0, HAUS.b].forEach((x) => {
    const geo = new THREE.ExtrudeGeometry(giebelForm, { depth: GIEBEL, bevelEnabled: false });
    const m = kanten(new THREE.Mesh(geo, mWandDG));
    m.rotation.y = -Math.PI / 2; m.position.set(x + GIEBEL / 2, 0, 0);
    const f = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.2), mFenster);
    f.position.set(HAUS.t / 2, firstHoehe * 0.42, x ? GIEBEL + 0.01 : -0.01); if (!x) f.rotation.y = Math.PI;
    m.add(f);
    dgWaende.add(m);
  });
  // Quergiebel des Flügels, vorn
  {
    const fb = HAUS.fl.b;
    const form = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(fb, 0), new THREE.Vector2(fb, HAUS.kniestock), new THREE.Vector2(fb / 2, flFirst), new THREE.Vector2(0, HAUS.kniestock)]);
    const m = kanten(new THREE.Mesh(new THREE.ExtrudeGeometry(form, { depth: DICKE, bevelEnabled: false }), mWandDG));
    m.position.set(fx0, 0, HAUS.tGes - DICKE / 2);
    const f = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.9), mFenster);
    f.position.set(fb / 2, flFirst * 0.42, DICKE + 0.01);
    m.add(f);
    dgWaende.add(m);
  }
  dg.add(dgWaende);
  const neig = (HAUS.neigung * Math.PI) / 180;
  const L = (HAUS.t / 2) / Math.cos(neig) + 0.55;
  const dach = new THREE.Group();
  [1, -1].forEach((seite) => {
    const m = kanten(new THREE.Mesh(uvMeter(new THREE.BoxGeometry(HAUS.b + 0.7, 0.2, L), (x, y, z) => [x, z * seite]), mDach));
    const zMitte = seite > 0 ? HAUS.t * 0.75 + 0.2 : HAUS.t * 0.25 - 0.2;
    m.position.set(HAUS.b / 2, (HAUS.kniestock + firstHoehe) / 2 - 0.05, zMitte);
    m.rotation.x = seite * neig;
    dach.add(m);
  });
  // Dach des Quergiebels: läuft vom Giebel bis in die Kehle des Hauptdachs
  {
    const L2 = (HAUS.fl.b / 2) / Math.cos(neig) + 0.55;
    const zA = HAUS.t - (flFirst - HAUS.kniestock) / tan - 0.3, zB = HAUS.tGes + 0.35;
    [1, -1].forEach((seite) => {
      const m = kanten(new THREE.Mesh(uvMeter(new THREE.BoxGeometry(L2, 0.2, zB - zA), (x, y, z) => [z, x * seite]), mDach));
      m.position.set(seite > 0 ? fx0 + HAUS.fl.b * 0.25 - 0.2 : fx0 + HAUS.fl.b * 0.75 + 0.2, (HAUS.kniestock + flFirst) / 2 - 0.05, (zA + zB) / 2);
      m.rotation.z = seite * neig;
      dach.add(m);
    });
  }
  {
    const zK = HAUS.t * 0.3, unten = firstHoehe - (HAUS.t / 2 - zK) * tan - 0.6, oben = firstHoehe + 0.55;
    const k = kanten(new THREE.Mesh(new THREE.BoxGeometry(0.6, oben - unten, 0.6), mKamin));
    k.position.set(HAUS.b * 0.68, (oben + unten) / 2, zK);
    dach.add(k);
  }
  dg.add(dach);
  // 2,30-m-Ebene (Hauptdach, dazu ein Kind für den Quergiebel) und gefärbter Anteil auf der Platte
  // bündig mit der Außenwand (vorher 0,80 m überstehend, am Quergiebel sah das wie ein Fehler aus)
  const ebene = new THREE.Mesh(new THREE.PlaneGeometry(HAUS.b + DICKE, HAUS.t - 2 * A230), mTeal);
  ebene.rotation.x = -Math.PI / 2; ebene.position.set(HAUS.b / 2, 0.02, HAUS.t / 2);
  const ebeneRand = new THREE.LineSegments(new THREE.EdgesGeometry(ebene.geometry), mTealLinie);
  ebene.add(ebeneRand);
  {
    const zA = HAUS.t - A230, zB = HAUS.tGes + DICKE / 2, breit = HAUS.fl.b - 2 * A230;
    const flEbene = new THREE.Mesh(new THREE.PlaneGeometry(breit, zB - zA), mTeal);
    // Kind der gedrehten Ebene: lokales y zeigt in Welt-minus-z
    flEbene.position.set(fx0 + HAUS.fl.b / 2 - HAUS.b / 2, -((zA + zB) / 2 - HAUS.t / 2), 0);
    flEbene.add(new THREE.LineSegments(new THREE.EdgesGeometry(flEbene.geometry), mTealLinie));
    ebene.add(flEbene);
  }
  dg.add(ebene);
  const anteil = new THREE.Mesh(flach(streifen), new THREE.MeshBasicMaterial({ color: FARBE.teal, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
  anteil.position.y = 0.012;
  dg.add(anteil);
  dg.userData = { waende: dgWaende, basis: 2 * HAUS.geschoss };
  haus.add(dg); geschosse.push(dg);

  // ---------- Bayern-Relief (BKG VG2500, echte Kunden aus kundenkarte.json)
  const relief = new THREE.Group();
  const RELIEF = { breite: 64 };
  const um = D.bayern.umriss[0];
  const lons = um.map((p) => p[0]), lats = um.map((p) => p[1]);
  const lonMin = Math.min(...lons), lonMax = Math.max(...lons), latMin = Math.min(...lats), latMax = Math.max(...lats);
  const COS = Math.cos(((latMin + latMax) / 2) * (Math.PI / 180));
  const k = RELIEF.breite / ((lonMax - lonMin) * COS);
  const mitteLon = (lonMin + lonMax) / 2, mitteLat = (latMin + latMax) / 2;
  const pr = ([lon, lat]) => [(lon - mitteLon) * COS * k, -(lat - mitteLat) * k];
  const form = new THREE.Shape(um.map((p) => { const [x, y] = pr(p); return new THREE.Vector2(x, -y); }));
  const landGeo = new THREE.ExtrudeGeometry(form, { depth: 1.1, bevelEnabled: false });
  landGeo.rotateX(-Math.PI / 2);
  const mLand = new THREE.MeshStandardMaterial({ color: FARBE.navy, roughness: 0.95, transparent: true, opacity: 0 });
  const mLandRand = new THREE.MeshStandardMaterial({ color: 0x15396d, roughness: 0.9, transparent: true, opacity: 0 });
  const land = new THREE.Mesh(landGeo, [mLand, mLandRand]);
  relief.add(land);
  const mBezirk = new THREE.LineBasicMaterial({ color: FARBE.weiss, transparent: true, opacity: 0 });
  D.bayern.bezirke.forEach((b) => b.ringe.forEach((ring) => {
    const pts = ring.map((p) => { const [x, z] = pr(p); return new THREE.Vector3(x, 1.12, z); });
    relief.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), mBezirk));
  }));
  const umrissLinie = new THREE.Line(new THREE.BufferGeometry().setFromPoints(um.map((p) => { const [x, z] = pr(p); return new THREE.Vector3(x, 1.13, z); })), new THREE.LineBasicMaterial({ color: FARBE.teal, transparent: true, opacity: 0 }));
  relief.add(umrissLinie);
  const saeulen = [];
  const mSaeule = new THREE.MeshStandardMaterial({ color: FARBE.teal, roughness: 0.6, emissive: FARBE.teal, emissiveIntensity: 0.25 });
  D.kunden.verwaltungen.forEach((v, vi) => v.punkte.forEach((p) => {
    const [x, z] = pr(p);
    const g = new THREE.CylinderGeometry(0.32, 0.32, 1, 20); g.translate(0, 0.5, 0);
    const s = new THREE.Mesh(g, mSaeule);
    s.position.set(x, 1.1, z); s.scale.set(1, 0.001, 1);
    s.userData = { reihe: vi / Math.max(1, D.kunden.verwaltungen.length - 1), hoehe: 2.4 + (v.punkte.length > 1 ? 0.6 : 0) };
    relief.add(s); saeulen.push(s);
  }));
  relief.position.set(HAUS.b / 2, -1.3, HAUS.t / 2);
  relief.visible = false;
  szene.add(relief);

  // ---------- Geschossplatten: tragen die Flächen in den Bescheid und liegen beim Datenschutz im Rechner
  const MITTE = new THREE.Vector3(HAUS.b / 2, 0, HAUS.tGes / 2);
  const plattenForm = new THREE.Shape(grundriss.map(([x, z]) => new THREE.Vector2(x - MITTE.x, z - MITTE.z)));
  const plattenGeo = new THREE.ExtrudeGeometry(plattenForm, { depth: 0.16, bevelEnabled: false });
  plattenGeo.rotateX(Math.PI / 2);
  const plattenKanten = new THREE.EdgesGeometry(plattenGeo);
  const platten = [0, 1, 2].map(() => {
    const mat = new THREE.MeshStandardMaterial({ color: FARBE.teal, roughness: 0.55, emissive: FARBE.teal, emissiveIntensity: 0.2, transparent: true, opacity: 0, depthWrite: false });
    const kante = new THREE.LineBasicMaterial({ color: 0xbff0ea, transparent: true, opacity: 0 });
    const m = new THREE.Mesh(plattenGeo, mat); m.add(new THREE.LineSegments(plattenKanten, kante));
    m.visible = false; szene.add(m);
    return { m, mat, kante };
  });

  // ---------- Datenschutz: Glasglocke über dem Haus. Daten steigen auf und prallen ab, nur zwei öffentliche Dateien kommen herein.
  const GLOCKE_R = 13;
  const glocke = new THREE.Group(); glocke.position.set(MITTE.x, 0, MITTE.z); glocke.visible = false; szene.add(glocke);
  const kuppel = new THREE.Group(); glocke.add(kuppel);
  const mGlocke = new THREE.MeshBasicMaterial({ color: FARBE.teal, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
  kuppel.add(new THREE.Mesh(new THREE.SphereGeometry(GLOCKE_R, 64, 32, 0, Math.PI * 2, 0, Math.PI / 2), mGlocke));
  const mNetz = new THREE.LineBasicMaterial({ color: 0x5fd0c3, transparent: true, opacity: 0 });
  const netz = new THREE.Group(); kuppel.add(netz);
  [0.0, 0.32, 0.62, 0.9, 1.18].forEach((a) => {
    const r = GLOCKE_R * Math.cos(a), y = GLOCKE_R * Math.sin(a);
    const pts = []; for (let k = 0; k <= 96; k++) { const th = (k / 96) * Math.PI * 2; pts.push(new THREE.Vector3(r * Math.cos(th), y, r * Math.sin(th))); }
    netz.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), mNetz));
  });
  for (let m = 0; m < 12; m++) {
    const th = (m / 12) * Math.PI * 2, pts = [];
    for (let k = 0; k <= 32; k++) { const a = (k / 32) * Math.PI / 2; pts.push(new THREE.Vector3(GLOCKE_R * Math.cos(a) * Math.cos(th), GLOCKE_R * Math.sin(a), GLOCKE_R * Math.cos(a) * Math.sin(th))); }
    netz.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), mNetz));
  }
  // Boden der Glocke: „Ihr Rechner“
  const mBoden = new THREE.MeshBasicMaterial({ color: FARBE.teal, transparent: true, opacity: 0, depthWrite: false });
  const boden = new THREE.Mesh(new THREE.CircleGeometry(GLOCKE_R, 96), mBoden); boden.rotation.x = -Math.PI / 2; boden.position.y = -0.2;
  const mRing = new THREE.MeshBasicMaterial({ color: 0x5fd0c3, transparent: true, opacity: 0, side: THREE.DoubleSide });
  const ring = new THREE.Mesh(new THREE.RingGeometry(GLOCKE_R - 0.1, GLOCKE_R + 0.1, 128), mRing); ring.rotation.x = -Math.PI / 2; ring.position.y = -0.18;
  glocke.add(boden, ring);
  // Datenteilchen: feste Pseudozufallswerte, damit jeder Besuch dasselbe Bild zeigt
  let saat = 11; const zufall = () => { saat = (saat * 16807) % 2147483647; return saat / 2147483647; };
  const mTeilchen = new THREE.MeshBasicMaterial({ color: 0xa8ece3, transparent: true, opacity: 0, depthWrite: false });
  const kugelGeo = new THREE.SphereGeometry(0.28, 12, 8), wellenGeo = new THREE.RingGeometry(0.3, 0.5, 32);
  const ZACHSE = new THREE.Vector3(0, 0, 1);
  const teilchen = Array.from({ length: 26 }, (_, i) => {
    const th = zufall() * Math.PI * 2, e = 0.3 + zufall() * 1.0;
    const dir = new THREE.Vector3(Math.cos(e) * Math.cos(th), Math.sin(e), Math.cos(e) * Math.sin(th));
    const start = new THREE.Vector3((zufall() - 0.5) * 7, 6.2 + zufall() * 2.4, (zufall() - 0.5) * 7);
    const treffer = dir.clone().multiplyScalar(GLOCKE_R * 0.985);
    const kugel = new THREE.Mesh(kugelGeo, mTeilchen);
    const mWelle = new THREE.MeshBasicMaterial({ color: 0x5fd0c3, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
    const welle = new THREE.Mesh(wellenGeo, mWelle); welle.position.copy(treffer); welle.quaternion.setFromUnitVectors(ZACHSE, dir);
    glocke.add(kugel, welle);
    return { start, treffer, kugel, welle, mWelle, versatz: i / 26 + zufall() * 0.02 };
  });
  // Zwei öffentliche Dateien (Update-Prüfung, Lizenz-Hash) kommen von außen herein
  const QUELLE = new THREE.Vector3(-23, 14, 3), KNICK = new THREE.Vector3(-9, 13.5, 2), ZIEL = new THREE.Vector3(0, 6.8, 0);
  const bahn = new THREE.QuadraticBezierCurve3(QUELLE, KNICK, ZIEL);
  const mBahn = new THREE.LineDashedMaterial({ color: 0xffffff, transparent: true, opacity: 0, dashSize: 0.5, gapSize: 0.4 });
  const bahnLinie = new THREE.Line(new THREE.BufferGeometry().setFromPoints(bahn.getPoints(64)), mBahn); bahnLinie.computeLineDistances();
  glocke.add(bahnLinie);
  const blattGeo = new THREE.BoxGeometry(1.5, 0.06, 1.1), blattKante = new THREE.EdgesGeometry(blattGeo);
  const dateien = [0, 1].map(() => {
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false });
    const kante = new THREE.LineBasicMaterial({ color: FARBE.teal, transparent: true, opacity: 0 });
    const m = new THREE.Mesh(blattGeo, mat); m.add(new THREE.LineSegments(blattKante, kante)); m.rotation.set(0.5, 0.3, -0.25);
    glocke.add(m); return { m, mat, kante };
  });
  // Kamera Bescheid: frontal, Blickpunkt tief, damit das Haus beim Aufsteigen über dem Blatt bleibt
  const KAM_B = { pos: new THREE.Vector3(MITTE.x - 3, 17, MITTE.z + 42), ziel: new THREE.Vector3(MITTE.x + 1.5, 0.6, MITTE.z) };
  // Kamera Datenschutz: ganze Glocke samt Dateiquelle links im Bild, über dem Text
  const KAM_D = { pos: new THREE.Vector3(MITTE.x - 5, 16, MITTE.z + 56), ziel: new THREE.Vector3(MITTE.x - 5, -2.5, MITTE.z) };
  const DS_ANKER = new Set(["rechner", "abruf", "wolke"]);

  // ---------- Etiketten (HTML, projiziert)
  const etiketten = [...document.querySelectorAll(".etikett[data-anker]")];
  addEventListener("resize", () => etiketten.forEach((el) => { el._breite = undefined; }));
  // Die Mono-Schrift kommt später als das erste Bild: danach sind die Schilder breiter
  if (document.fonts) document.fonts.ready.then(() => etiketten.forEach((el) => { el._breite = undefined; }));
  const anker = {
    eg: () => new THREE.Vector3(HAUS.b + 0.4, geschosse[0].position.y + 1.4, HAUS.tGes + 0.2),
    og: () => new THREE.Vector3(HAUS.b + 0.4, geschosse[1].position.y + 1.4, HAUS.tGes + 0.2),
    dg: () => new THREE.Vector3(HAUS.b + 0.4, dg.position.y + HAUS.kniestock + 0.6, HAUS.tGes + 0.2),
    ebene: () => new THREE.Vector3(HAUS.b + 0.9, dg.position.y + ebene.position.y, HAUS.t / 2 + 1.2),
    rechner: () => new THREE.Vector3(MITTE.x - GLOCKE_R * 0.74, 0.2, MITTE.z + GLOCKE_R * 0.67),
    abruf: () => QUELLE.clone().add(MITTE).add(new THREE.Vector3(-1.5, 2.4, 0)),
    wolke: () => new THREE.Vector3(MITTE.x + 5.5, GLOCKE_R + 2.2, MITTE.z),
    kiecke: () => new THREE.Vector3(grundriss[KI_UNSICHER][0], 3.2, grundriss[KI_UNSICHER][1]), // an der Lichtsäule der Ecke, über den Plan-Maßen
  };
  kiKanten.forEach((kk, i) => { anker["ki" + i] = () => kk.mitte; });

  // ---------- Kamera-Fahrplan: Station s -> Position und Blickpunkt
  const M = new THREE.Vector3(HAUS.b / 2, 0, HAUS.t / 2);
  const fahrplan = [
    { s: 0.00, pos: [-2.2, 19, 39.5], ziel: [0.35, -2.5, 4.0] },
    { s: 0.55, pos: [0.85, 25, 31.5], ziel: [2.85, -1, 5.0] },
    { s: 1.35, pos: [5.75, 44, 8.2], ziel: [5.75, 0, 8.0] },
    { s: 1.95, pos: [5.75, 44, 8.2], ziel: [5.75, 0, 8.0] },
    { s: 2.45, pos: [-15, 16, 30], ziel: [5.75, 0.8, 5.6] },
    { s: 3.00, pos: [-15, 17, 30], ziel: [5.75, 2.2, 5.6] },
    // Dach-Akt von hinten links: der Flügel steht hinter dem Hauptbaukörper und verdeckt die Ebene nicht
    { s: 3.40, pos: [-24, 15, -9], ziel: [3.5, 5.8, 3.6] },
    { s: 3.95, pos: [-24, 15, -9], ziel: [3.5, 6.0, 3.6] },
    { s: 4.30, pos: [-24, 22, 35], ziel: [3.0, 8.6, 5.6] },
    { s: 5.00, pos: [-20, 21, 38], ziel: [3.0, 8.6, 5.6] },
    { s: 5.30, pos: [-36, 30, 54], ziel: [5.6, 7.2, 5.6] },
    { s: 6.00, pos: [-36, 30, 54], ziel: [5.6, 7.2, 5.6] },
    { s: 6.70, pos: [-4, 66, 58], ziel: [7.0, -1, 2.0] },
    { s: 7.40, pos: [-14, 58, 52], ziel: [3.0, -1, 2.0] },
    { s: 8.00, pos: [-16, 56, 50], ziel: [2.0, -1, 2.0] },
  ];
  const schmalVersatz = new THREE.Vector3();
  function kameraBei(s, pos, ziel) {
    let i = 0; while (i < fahrplan.length - 2 && fahrplan[i + 1].s <= s) i++;
    const a = fahrplan[i], b = fahrplan[i + 1];
    const t = weich(klemm((s - a.s) / (b.s - a.s)));
    pos.set(...a.pos).lerp(new THREE.Vector3(...b.pos), t);
    ziel.set(...a.ziel).lerp(new THREE.Vector3(...b.ziel), t);
  }

  // ---------- Ziehen dreht das Modell
  let dreh = 0, drehZiel = 0, ziehen = null;
  // Die Textfenster liegen über der Leinwand: darum am Fenster lauschen, nur Maus, nicht auf Bedienelementen
  addEventListener("pointerdown", (e) => {
    if (e.pointerType !== "mouse" || e.button || !wurzel.classList.contains("ziehbar")) return;
    if (e.target.closest("a, button, input, select, textarea, label, .leiste, .kopf, .ablage, .fuss")) return;
    ziehen = { x: e.clientX, d: drehZiel }; e.preventDefault();
  });
  addEventListener("pointermove", (e) => { if (ziehen) drehZiel = klemm(ziehen.d + (e.clientX - ziehen.x) * 0.006, -1.2, 1.2); });
  addEventListener("pointerup", () => { ziehen = null; });

  // ---------- Bild für Bild
  const pos = new THREE.Vector3(), ziel = new THREE.Vector3();
  const v = new THREE.Vector3();
  let sIst = lies();
  function groesse() {
    const b = innerWidth, h = innerHeight;
    renderer.setSize(b, h, false);
    kamera.aspect = b / h;
    kamera.fov = schmal() ? 50 : 34;
    kamera.updateProjectionMatrix();
  }
  addEventListener("resize", groesse); groesse();

  // Handy (Runde 9e): Haus und Plan dürfen nicht unter das Schild „Mit FlächenKlar“ bzw. die Kopfzeile rutschen.
  // Je Bild wird die sichtbare Ausdehnung auf den Bildschirm projiziert; ragt sie oben hinaus, schiebt die Kamera
  // die Szene nach unten und zoomt, falls bis zum Text darunter nicht genug Platz ist, etwas heraus.
  const fitBox = new THREE.Box3(), fitTeil = new THREE.Box3(), fitV = new THREE.Vector3();
  let fitSchieb = 0, fitZoom = 1, fitSeite = 0;
  function sichtbareBox() {
    fitBox.makeEmpty();
    (ki.visible ? [haus, blatt, kern] : [haus, blatt]).forEach((wurzelObj) => wurzelObj.traverseVisible((o) => {
      if (!o.isMesh || !o.geometry) return;
      const m = Array.isArray(o.material) ? o.material[0] : o.material;
      if (m && m.transparent && m.opacity < 0.05) return;
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      fitTeil.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld);
      fitBox.union(fitTeil);
    }));
    return fitBox;
  }
  function bildschirmSpanne(box, B, H) {
    let oben = Infinity, unten = -Infinity, links = Infinity, rechts = -Infinity;
    for (let i = 0; i < 8; i++) {
      fitV.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).project(kamera);
      const y = (1 - fitV.y) / 2 * H, x = (fitV.x + 1) / 2 * B;
      oben = Math.min(oben, y); unten = Math.max(unten, y); links = Math.min(links, x); rechts = Math.max(rechts, x);
    }
    return [oben, unten, links, rechts];
  }

  function bild() {
    const sZiel = lies();
    sIst = reduziert ? sZiel : sIst + (sZiel - sIst) * 0.12;
    const sr = sIst, s = altS(sr); // sr: Seite 0 bis 9, s: alte Achse 0 bis 8
    const k = reduziert ? 0 : kiZeit(sr); // KI-Vorschlag, nur mit Bewegung (ohne: der Text erklärt ihn)
    // Reduced Motion: das Modell steht zerlegt, später Bayern. Keine Fahrt, nur Zustände.
    // Datenschutz zeigt das Haus zusammengesetzt (Modellzeit 4,02), auch ohne Bewegung
    const sModell = reduziert ? (s >= 5 && s < 6.05 ? 4.02 : s < 6.95 ? 4.95 : 7.5) : modellZeit(s);
    const T = reduziert ? 2.0 : performance.now() / 1000;
    ebenen(sr);
    // Ziehen nur im Peak (zerlegtes Modell), nur auf dem Desktop
    const ziehbar = !reduziert && !schmal() && s > 6.3 && s < 7.0;
    wurzel.classList.toggle("ziehbar", ziehbar);
    const sm = sModell;

    // Kontur
    leisten.forEach((l, i) => { l.scale.x = Math.max(0.001, ab(sm, 1.25 + i * 0.1, 1.38 + i * 0.1)); });
    kontur.visible = sm > 1.2 && sm < 3.2;
    konturFlaeche.material.opacity = 0.28 * w(sm, 1.8, 1.95) * (1 - w(sm, 2.3, 2.6));
    // KI-Vorschlag (Station 2): Scan, Kern, Funken, Lichtsäulen, Laserkanten, Hologrammwand, Prüfung, Übergabe an Station 3
    const kiAn = k > 0.001 && k < 0.999;
    ki.visible = kiAn;
    const dunkel = kiAn ? w(k, 0.03, 0.15) * (1 - w(k, 0.88, 0.98)) : 0;
    blatt.material.color.setRGB(1 - 0.9 * dunkel, 1 - 0.8 * dunkel, 1 - 0.74 * dunkel); // Scan-Modus: Plan dunkel, leicht teal
    if (kiAn) {
      const aus = 1 - w(k, 0.86, 0.95); // alles Licht geht am Ende in die Kontur zurück
      // Handkontur zieht sich zurück, die KI-Kanten laufen später als Laser von Ecke zu Ecke
      const weg = w(k, 0.02, 0.12);
      leisten.forEach((l, i) => { l.scale.x = Math.max(0.001, k < 0.3 ? 1 - weg : w(k, 0.54 + i * 0.02, 0.6 + i * 0.02)); });
      konturFlaeche.material.opacity = 0.28 * Math.max(1 - w(k, 0.02, 0.1), w(k, 0.86, 0.96));
      mRaster.opacity = 0.16 * w(k, 0.06, 0.16) * aus;
      const zug = Math.max(0.001, w(k, 0.04, 0.14));
      ausschnitt.scale.set(zug, 1, zug);
      mStrich.opacity = 0.9 * Math.min(1, zug * 5) * (1 - w(k, 0.5, 0.62));
      // Laserwand fegt einmal über den Ausschnitt
      const fegen = ab(k, 0.16, 0.33), sx = AUS.x0 + (AUS.x1 - AUS.x0) * fegen;
      const scanO = w(k, 0.15, 0.17) * (1 - w(k, 0.32, 0.35));
      scanWand.position.x = sx; scanLinie.position.x = sx;
      mScan.opacity = 0.95 * scanO; mScanLinie.opacity = scanO;
      // KI-Kern schwebt ein, dreht, pulsiert, steigt am Ende weg
      const kernDa = w(k, 0.08, 0.18) * (1 - w(k, 0.9, 0.98));
      kern.visible = kernDa > 0.002;
      kern.position.set(KI_MITTE.x, 5.0 + 0.35 * Math.sin(T * 1.4) + 6 * w(k, 0.88, 0.98) + 4 * (1 - w(k, 0.08, 0.18)), KI_MITTE.z);
      kern.scale.setScalar(Math.max(0.001, kernDa));
      kernGitter.rotation.set(T * 0.5, T * 0.8, 0); kernInnen.rotation.set(-T * 1.1, T * 0.4, T * 0.3);
      kernRinge[0].rotation.z = T * 0.9; kernRinge[1].rotation.z = -T * 0.6;
      const denkt = 0.75 + 0.25 * Math.sin(T * 5);
      mKernGitter.opacity = 0.9 * kernDa; mKernGlut.opacity = denkt * kernDa; mKernRing.opacity = 0.5 * kernDa;
      kernGlut.scale.setScalar(3.6 + 1.2 * denkt + 2.5 * w(k, 0.36, 0.42) * (1 - w(k, 0.44, 0.52)));
      // Funken: entstehen hinter der Laserwand, flackern auf der Wand, fliegen im Bogen zu ihrer Ecke
      funken.forEach((f, j) => {
        const da = ab(k, f.an, f.an + 0.02), flug = w(k, f.los, f.los + 0.09);
        const [cx, cz] = grundriss[f.ziel];
        const x = f.x + (cx - f.x) * flug, z = f.z + (cz - f.z) * flug;
        const y = 0.1 + 0.08 * Math.sin(T * 7 + f.ph) * (1 - flug) + f.hub * Math.sin(Math.PI * flug);
        funkenPos[j * 3] = x; funkenPos[j * 3 + 1] = da > 0 ? y : -50; funkenPos[j * 3 + 2] = z;
        const hell = da * (1 - ab(flug, 0.85, 1)) * (0.65 + 0.35 * Math.sin(T * 9 + f.ph));
        const c = f.ziel === KI_UNSICHER && flug > 0.3 ? ORANGE : TEAL_GLUT;
        funkenFarbe[j * 3] = c.r * hell; funkenFarbe[j * 3 + 1] = c.g * hell; funkenFarbe[j * 3 + 2] = c.b * hell;
      });
      funkenGeo.attributes.position.needsUpdate = true; funkenGeo.attributes.color.needsUpdate = true;
      // Lichtsäulen an den Ecken, Ringe am Boden, Strahlen zum Kern; die unsichere Ecke pulsiert orange, bis Sie prüfen
      const geprueft = w(k, 0.76, 0.82);
      pfaehle.forEach((pf, i) => {
        const steig = w(k, pf.an, pf.an + 0.05), h = 9 * steig * aus;
        pf.kernS.scale.y = pf.hof.scale.y = Math.max(0.001, h);
        const welle = ab(k, pf.an, pf.an + 0.09);
        pf.ring.scale.setScalar(1 + 5 * welle);
        const unsicher = i === KI_UNSICHER;
        const puls = unsicher && geprueft < 1 ? 0.6 + 0.4 * Math.sin(T * 8) : 1;
        const farbe = unsicher ? ORANGE.clone().lerp(TEAL_GLUT, geprueft) : TEAL_GLUT;
        pf.mats.forEach((m) => m.color.copy(farbe));
        pf.mats[0].opacity = steig * aus * puls; pf.mats[1].opacity = 0.35 * steig * aus * puls;
        pf.mats[2].opacity = (1 - welle) * steig;
        pf.mats[3].opacity = steig * (1 - w(k, 0.92, 0.98));
        pf.mats[4].opacity = steig * aus * puls; pf.glut.scale.setScalar(1.4 + 0.8 * puls + (unsicher ? 1.2 * (1 - geprueft) : 0));
        // Strahl vom Kern zur Säule, flackert, solange die KI rechnet
        const sp = pf.strahl.geometry.attributes.position;
        sp.setXYZ(0, kern.position.x, kern.position.y, kern.position.z); sp.setXYZ(1, pf.g.position.x, 0.06, pf.g.position.z); sp.needsUpdate = true;
        pf.mats[5].opacity = w(k, pf.an - 0.04, pf.an) * (1 - w(k, 0.6, 0.68)) * (0.55 + 0.45 * Math.sin(T * 23 + i * 2.1));
      });
      // Hologrammwand wächst aus der Kontur und sinkt zum Schluss in sie zurück
      const holoH = 2.8 * w(k, 0.58, 0.7) * aus;
      holo.visible = holoH > 0.01;
      holo.children.forEach((m) => { m.scale.y = Math.max(0.001, holoH); });
      mHolo.opacity = 1.0 * w(k, 0.58, 0.64) * (0.85 + 0.15 * Math.sin(T * 3));
    }
    blatt.material.opacity = 1 - w(sm, 3.0, 3.6) * 0.75 - w(sm, 6.0, 6.3) * 0.25;
    blatt.visible = sm < 6.3;
    schatten.visible = blatt.visible;

    // Wände wachsen, Geschosse erscheinen
    const tEG = w(sm, 2.15, 2.5), tOG = w(sm, 2.45, 2.85), tDG = w(sm, 2.95, 3.3);
    [tEG, tOG, tDG].forEach((t, i) => {
      const g = geschosse[i];
      g.visible = t > 0.001;
      g.userData.waende.scale.y = Math.max(0.001, t);
    });
    dach.scale.set(1, 1, 1);
    dach.visible = tDG > 0.6;
    const tDachWeg = w(sm, 3.4, 3.55);
    mDach.opacity = (tDG > 0.6 ? w(sm, 3.15, 3.3) : 0) * (1 - 0.86 * tDachWeg);
    mDach.depthWrite = mDach.opacity > 0.9;
    // 2,30-m-Ebene steigt
    const tEbene = w(sm, 3.45, 3.85);
    ebene.position.y = 0.02 + HAUS.grenze * tEbene;
    mTeal.opacity = 0.42 * w(sm, 3.42, 3.5) * (1 - 0.5 * w(sm, 4.6, 4.9));
    mTealLinie.opacity = w(sm, 3.42, 3.5);
    anteil.material.opacity = 0.62 * w(sm, 3.8, 3.95);

    // Explosion (Peak) und Zurückklappen vor Bayern
    const tExpl = w(sm, 4.12, 4.62) * (1 - w(sm, 5.95, 6.15));
    const gap = 3.4;
    geschosse.forEach((g, i) => { g.position.y = g.userData.basis + i * gap * tExpl; });
    // Haus schrumpft zur Säule über Bayern
    const tKlein = w(sm, 6.05, 6.45);
    haus.scale.setScalar(1 - 0.94 * tKlein);
    haus.position.set(HAUS.b / 2 * 0.94 * tKlein, 0, HAUS.t / 2 * 0.94 * tKlein);
    haus.visible = tKlein < 0.999;
    mWand.opacity = 1 - tKlein; mFenster.opacity = 1 - tKlein; mPlatte.opacity = 1 - tKlein;
    const tSchnitt = w(sm, 3.38, 3.55) * (1 - w(sm, 4.5, 4.9));
    mWandDG.opacity = (1 - tKlein) * (1 - 0.72 * tSchnitt);
    mWandDG.depthWrite = mWandDG.opacity > 0.95;

    // Bescheid: Haus schrumpft, steigt auf und löst sich in die Geschossplatten. Datenschutz: Haus kehrt sauber zurück.
    const tHoch = reduziert || s >= 4.98 ? 0 : w(s, 4.0, 4.3);
    const hSc = 1 - 0.6 * tHoch;
    if (tHoch > 0) { haus.scale.setScalar(hSc); haus.position.set(MITTE.x * (1 - hSc), 7 * tHoch, MITTE.z * (1 - hSc)); }
    const hv = reduziert ? (s >= 4 && s < 5 ? 0 : 1) : 1 - w(s, 4.08, 4.3) * (1 - w(s, 4.98, 5.18));
    const tDS = reduziert ? (s >= 5 && s < 6.05 ? 1 : 0) : w(s, 4.98, 5.18) * (1 - w(s, 5.95, 6.15));
    // im Datenschutz ohne Analyse-Schicht: Dach zu, Ebene und Anteil weg
    mDach.opacity += (1 - mDach.opacity) * tDS; mWandDG.opacity += (1 - mWandDG.opacity) * tDS;
    mTeal.opacity *= 1 - tDS; mTealLinie.opacity *= 1 - tDS; anteil.material.opacity *= 1 - tDS; blatt.material.opacity *= 1 - tDS;
    mDach.depthWrite = mDach.opacity > 0.9;
    mWand.opacity *= hv; mFenster.opacity *= hv; mPlatte.opacity *= hv; mWandDG.opacity *= hv; mDach.opacity *= hv;
    mTeal.opacity *= hv; mTealLinie.opacity *= hv; anteil.material.opacity *= hv; mKante.opacity = 0.4 * hv;
    mWand.depthWrite = mWand.opacity > 0.95; mWandDG.depthWrite = mWandDG.opacity > 0.95;
    // Putz, Balkenlage und Läden gehen mit den Wänden, der Kamin mit dem Dach
    mPutz.opacity = mBalken.opacity = mLaden.opacity = mWand.opacity;
    mPutz.depthWrite = mBalken.depthWrite = mLaden.depthWrite = mWand.depthWrite;
    mKamin.opacity = mDach.opacity; mKamin.depthWrite = mDach.depthWrite;
    if (hv < 0.01) haus.visible = false;
    blatt.material.opacity *= hv; if (hv < 0.01 || blatt.material.opacity < 0.01) { blatt.visible = false; schatten.visible = false; }

    // Bayern
    const tLand = w(sm, 6.15, 6.55);
    relief.visible = tLand > 0.001;
    mLand.opacity = tLand; mLandRand.opacity = tLand; mBezirk.opacity = 0.35 * tLand; umrissLinie.material.opacity = tLand;
    relief.position.y = -1.3 - 4 * (1 - tLand);
    saeulen.forEach((sl) => { const t = w(sm, 6.45 + sl.userData.reihe * 0.4, 6.6 + sl.userData.reihe * 0.4); sl.scale.y = Math.max(0.001, t * sl.userData.hoehe); });

    // Kamera
    kameraBei(sm, pos, ziel);
    // KI-Station: eigene Fahrt. Danach steht die Kamera in der Stellung von Station 3 (alte Zeit 2,45) und bleibt dort,
    // bis die alte Fahrt sie erreicht hat: so gibt es keinen Rücksprung auf die Draufsicht.
    if (!reduziert) {
      let kw = 0, kk = 1;
      if (sr > KI_HALT && sr < KI_HALT + 1) { kw = w(k, 0.02, 0.18); kk = k; } else if (sr >= KI_HALT + 1 && s < 2.45) kw = 1;
      if (kw > 0.001) { kiKamera(kk); pos.lerp(kiKamPos, kw); ziel.lerp(kiKamZiel, kw); }
    }
    if (!reduziert) {
      const orbit = (sm > 4.2 && sm < 6 ? (sm - 4.2) * 0.12 : 0) + (sm > 6.6 ? (sm - 6.6) * 0.1 : 0);
      dreh += (drehZiel - dreh) * 0.1;
      const winkel = orbit + dreh * (sm > 2.2 ? 1 : 0);
      if (!ziehbar) drehZiel *= 0.96;
      if (winkel) { pos.sub(ziel).applyAxisAngle(new THREE.Vector3(0, 1, 0), winkel).add(ziel); }
    }
    const wC = w(s, 4.0, 4.22) * (1 - w(s, 5.95, 6.15));
    if (wC > 0) { pos.lerp(KAM_B.pos, wC); ziel.lerp(KAM_B.ziel, wC); }
    const wD = w(s, 4.96, 5.16) * (1 - w(s, 5.95, 6.15));
    if (wD > 0) { pos.lerp(KAM_D.pos, wD); ziel.lerp(KAM_D.ziel, wD); }
    if (schmal()) { schmalVersatz.set(0, -7 + 4.8 * w(sm, 0.6, 1.2) - 3.8 * w(sm, 5.9, 6.4), 0); ziel.add(schmalVersatz); }
    kamera.position.copy(pos);
    kamera.up.set(0, 1, 0);
    if (Math.abs(pos.x - ziel.x) < 0.2 && Math.abs(pos.z - ziel.z) < 0.4) kamera.up.set(0, 0, -1);
    kamera.lookAt(ziel);
    // Bühne teilen: Bild in die rechte Hälfte (Desktop) bzw. unter das Papierband (Handy) schieben.
    const B = innerWidth, H = innerHeight;
    if (schmal()) {
      // Bild in den Streifen zwischen Papierband (oben) und Text (unten) schieben, kleiner zoomen
      kamera.zoom = 1 - 0.42 * teilung.split;
      const grundVersatz = teilung.split * 0.02 * H + teilung.ruck * 0.1 * H;
      kamera.setViewOffset(B, H, 0, grundVersatz, B, H);
      let schiebSoll = 0, zoomSoll = 1, seiteSoll = 0;
      if (sm > 0.5) {
        kamera.updateMatrixWorld();
        const box = sichtbareBox();
        if (!box.isEmpty()) {
          const [oben, unten, links, rechts] = bildschirmSpanne(box, B, H);
          const sicherOben = Math.max(96, teilung.split * 0.36 * H + 44); // unter Kopfzeile bzw. Schild
          const grenzeUnten = 0.62 * H; // darunter beginnt der Text
          const mitte = H / 2 - grundVersatz; // Zoom wirkt um die Bildachse
          // zu breit (Zerlegt): so weit herauszoomen, dass das Haus mit 12 px Rand in die Breite passt
          const breitPruefen = teilung.split < 0.6; // nur ohne Papierband (Zerlegt, Bayern): sonst löst der breite Plan das aus
          if (breitPruefen && (links < 12 || rechts > B - 12)) zoomSoll = Math.max(0.72, klemm((B - 24) / Math.max(1, rechts - links)));
          if (oben < sicherOben) zoomSoll = Math.min(zoomSoll, Math.max(0.72, klemm((grenzeUnten - sicherOben) / Math.max(1, unten - oben))));
          if (zoomSoll < 1 || oben < sicherOben) {
            const obenNeu = mitte + (oben - mitte) * zoomSoll;
            schiebSoll = Math.max(0, sicherOben - obenNeu);
            // waagrecht mittig, wenn das Haus nach dem Zoomen noch zur Seite hinaushängt
            const lNeu = B / 2 + (links - B / 2) * zoomSoll, rNeu = B / 2 + (rechts - B / 2) * zoomSoll;
            if (breitPruefen && (lNeu < 12 || rNeu > B - 12)) seiteSoll = (lNeu + rNeu) / 2 - B / 2;
          }
        }
      }
      const tempo = reduziert ? 1 : 0.18;
      fitSchieb += (schiebSoll - fitSchieb) * tempo; fitZoom += (zoomSoll - fitZoom) * tempo; fitSeite += (seiteSoll - fitSeite) * tempo;
      kamera.zoom *= fitZoom;
      kamera.setViewOffset(B, H, fitSeite, grundVersatz - fitSchieb, B, H);
    } else {
      // KI-Station: Plan kleiner und höher, darunter steht der große Text mit den drei Schritten
      const kb = reduziert ? 0 : w(sr, 1.98, 2.12) * (1 - w(sr, 2.86, 2.98));
      kamera.zoom = 1 - 0.78 * teilung.L - 0.08 * teilung.ruck;
      kamera.setViewOffset(B, H, -(teilung.L * B) / 2 + teilung.ruck * 0.13 * B, teilung.ruck * 0.05 * H + 0.16 * kb * H, B, H);
    }

    // Desktop: das schrumpfende Haus steigt genau über die Mitte des Blatts (Zielpunkt aus der Blattlage)
    if (tHoch > 0 && bescheid && !schmal()) {
      const r = bescheid.getBoundingClientRect();
      v.set(((r.left + r.width / 2) / innerWidth) * 2 - 1, -((r.top - innerHeight * 0.1) / innerHeight) * 2 + 1, 0.5).unproject(kamera);
      const zielMitte = v.sub(kamera.position).normalize().multiplyScalar(kamera.position.distanceTo(MITTE)).add(kamera.position);
      const hausMitte = new THREE.Vector3(MITTE.x, 4.5, MITTE.z);
      const jetzt = hausMitte.clone().lerp(zielMitte, weich(tHoch));
      haus.position.copy(jetzt).sub(hausMitte.multiplyScalar(hSc));
    }
    // Geschossplatten (brauchen die fertige Kamera, um die Bescheid-Zeile zu treffen)
    const tP = reduziert ? 0 : w(s, 4.12, 4.26) * (1 - w(s, 4.96, 5.02));
    let landeziel = null;
    if (tP > 0.001 && bescheidZeile) {
      const r = bescheidZeile.getBoundingClientRect();
      v.set(((r.left + r.width * 0.3) / innerWidth) * 2 - 1, -((r.top + r.height / 2) / innerHeight) * 2 + 1, 0.5).unproject(kamera);
      landeziel = v.clone().sub(kamera.position).normalize().multiplyScalar(kamera.position.distanceTo(MITTE) * 0.72).add(kamera.position);
    }
    platten.forEach((p, i) => {
      const f = w(s, 4.3 + i * 0.07, 4.58 + i * 0.07);
      const start = new THREE.Vector3(MITTE.x, 0.1 + i * HAUS.geschoss, MITTE.z).multiplyScalar(hSc).add(haus.position);
      p.m.position.copy(landeziel ? start.lerp(landeziel, f) : start);
      p.m.scale.setScalar(Math.max(0.001, hSc * (1 - 0.9 * f)));
      // beim Lösen aus dem Haus zur Kamera kippen, damit die L-Form lesbar ist; im Flug flach in die Zeile drehen
      const kipp = 0.95 * w(s, 4.12, 4.3);
      p.m.rotation.set(kipp * (1 - f) + 1.2 * f, 0.35 * f, 0);
      const o = tP * (1 - ab(f, 0.8, 1));
      p.mat.opacity = 0.9 * o; p.kante.opacity = 0.8 * o; p.m.visible = o > 0.005;
    });
    // Glasglocke
    const tD = w(s, 5.02, 5.3) * (1 - w(s, 5.9, 6.05));
    glocke.visible = tD > 0.005;
    if (glocke.visible) {
      const tGl = reduziert ? 1 : w(s, 5.06, 5.32), tT = reduziert ? 1 : w(s, 5.28, 5.42), tF = reduziert ? 1 : w(s, 5.38, 5.52);
      kuppel.scale.set(1, Math.max(0.001, tGl), 1);
      netz.rotation.y = T * 0.03;
      mGlocke.opacity = 0.07 * tD; mNetz.opacity = 0.62 * tD; mBoden.opacity = 0.08 * tD; mRing.opacity = 0.9 * tD;
      mTeilchen.opacity = tD * tT;
      teilchen.forEach((k) => {
        const ph = (T * 0.16 + k.versatz) % 1;
        if (ph < 0.6) {
          const q = Math.pow(ph / 0.6, 1.25);
          k.kugel.position.copy(k.start).lerp(k.treffer, q);
          k.kugel.scale.setScalar(Math.min(1, ph * 8));
          k.mWelle.opacity = 0;
        } else {
          const r = (ph - 0.6) / 0.4;
          k.kugel.position.copy(k.treffer).lerp(k.start, 0.4 * (1 - Math.pow(1 - r, 2)));
          k.kugel.scale.setScalar(Math.max(0.001, 1 - r));
          const rw = Math.min(1, r / 0.7);
          k.welle.scale.setScalar(1 + 5 * rw);
          k.mWelle.opacity = 0.9 * (1 - rw) * tD * tT;
        }
      });
      mBahn.opacity = 0.35 * tD * tF;
      dateien.forEach((d, k) => {
        const ph = (T * 0.09 + k * 0.5) % 1;
        d.m.position.copy(bahn.getPoint(Math.min(1, ph / 0.85)));
        const o = tD * tF * Math.min(1, ph * 10) * (1 - ab(ph, 0.8, 0.95));
        d.mat.opacity = 0.95 * o; d.kante.opacity = o; d.m.visible = o > 0.005;
      });
    }
    renderer.render(szene, kamera);

    // Etiketten
    const zeigeEtik = w(sm, 4.4, 4.65) * (1 - w(sm, 5.85, 6.0));
    etiketten.forEach((el) => {
      const a = el.dataset.anker;
      let sicht;
      if (a === "kiecke") {
        sicht = kiAn ? w(k, 0.5, 0.56) * (1 - w(k, 0.88, 0.94)) : 0;
        if (el.classList.contains("geprueft") !== k > 0.8) { el.classList.toggle("geprueft", k > 0.8); el._breite = undefined; }
      } else if (a.startsWith("ki")) {
        const i = Number(a.slice(2));
        sicht = kiAn ? w(k, 0.64 + i * 0.02, 0.69 + i * 0.02) * (1 - w(k, 0.9, 0.97)) : 0;
        // mit Haken wird das Schild breiter: dann neu messen, sonst ragt es am Rand hinaus
        if (el.classList.contains("geprueft") !== k > 0.74 + i * 0.012) { el.classList.toggle("geprueft"); el._breite = undefined; }
      } else sicht = a === "ebene" ? w(sm, 3.5, 3.6) * (1 - w(s, 3.92, 4.04)) : DS_ANKER.has(a) ? w(s, 5.3, 5.45) * (1 - w(s, 5.88, 5.98)) : zeigeEtik * hv * (1 - tDS);
      if (sicht < 0.01) { el.style.opacity = "0"; el._breite = undefined; return; } // beim nächsten Einblenden neu messen
      v.copy(anker[a]()).project(kamera);
      let x = (v.x * 0.5 + 0.5) * innerWidth;
      const y = (-v.y * 0.5 + 0.5) * innerHeight;
      // Schild bleibt im Fenster (Handy: die Geschoss-Schilder ragten rechts hinaus). Breite einmal messen, nicht je Bild.
      if (el._breite === undefined) el._breite = el.offsetWidth;
      x = Math.min(x, innerWidth - el._breite - 8);
      el.style.opacity = String(sicht);
      el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
    });
    if (a230) a230.textContent = fmt(HAUS.grenze * tEbene) + " m";
    requestAnimationFrame(bild);
  }
  const a230 = document.getElementById("hoehe-ebene");
  // Vorwärmen: alle Shader einmal beim Laden übersetzen, auch für Teile, die erst später sichtbar werden.
  // Sonst übersetzt der Browser sie beim ersten Auftritt, und das Bild hängt dort kurz (gemessen bei den Platten, s 4,1 bis 4,4).
  const versteckt = [];
  szene.traverse((o) => { if (!o.visible) { versteckt.push(o); o.visible = true; } });
  renderer.compile(szene, kamera);
  versteckt.forEach((o) => { o.visible = false; });
  // Fotos der linken Seite vorab entpacken, damit der erste Wechsel nicht auf das Dekodieren wartet
  document.querySelectorAll(".heute__foto").forEach((img) => { if (img.decode) img.decode().catch(() => {}); });
  wurzel.classList.add("szene-bereit");
  bild();
}

// Prüfskript für die lokale Vorschau einer Seite (Marketing im Leitstand, wo es keinen Browser der
// App gibt; Bericht berichte/2026-12-06-marketing-browser/BERICHT.md, Weg b).
//
// Aufruf: node website/scripts/vorschau-fotos.mjs <Adresse> <Ausgabeordner> [--stellen=0,50,100]
//   <Adresse>  http://localhost:<port>/..., http://127.0.0.1:<port>/..., file:///..., ein Dateipfad
//              oder https://flaechenklar.de/... (nur lesend). Jede andere Adresse wird abgelehnt,
//              ebenso der Port des Leitstands (8772).
//   <Ausgabeordner>  ein Unterordner von berichte/ im Hauptordner, z. B. berichte/2026-12-06-vorschau. Dort landen
//              <variante>-<prozent>.png und ergebnis.txt.
//   --stellen  Scrollstellen in Prozent der Seitenhöhe, höchstens acht (Vorgabe 0,50,100).
// Varianten: desktop (1440x900), mobil (390x844), reduziert (desktop, reduzierte Bewegung).
// Je Variante: ein Foto je Stelle, dazu Konsole, Seitenfehler, gescheiterte Anfragen, Antworten ab
// 400, Anfragen an fremde Hosts (werden blockiert und gemeldet) und seitliches Überlaufen.
//
// Der Browser ist immer ein frischer, flüchtiger Chromium ohne Profil, ohne Cookie und ohne Service
// Worker. Das Skript nimmt nie ein bestehendes Profil und bleibt auf lokale Adressen und
// flaechenklar.de beschränkt. Es liest nichts aus der Seite außer Titel, Höhe und Breite.
//
// Exit 0: nichts gefunden. Exit 1: mindestens ein Befund. Exit 2: falscher Aufruf oder abgelehnte
// Adresse. Exit 3: Playwright oder Chromium lässt sich nicht laden (eine Zeile KEIN_BROWSER).
// Playwright kommt aus tool/node_modules; der Hauptordner folgt aus dem Ort dieser Datei.
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import fs from "node:fs";
import path from "node:path";

const HAUPTORDNER = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const LEITSTAND_PORT = "8772";
const LOKALE_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);
const FRIST_GESAMT_MS = 180_000;
const FRIST_SEITE_MS = 20_000;
const VARIANTEN = [
  { name: "desktop", viewport: { width: 1440, height: 900 }, reducedMotion: "no-preference", isMobile: false },
  { name: "mobil", viewport: { width: 390, height: 844 }, reducedMotion: "no-preference", isMobile: true },
  { name: "reduziert", viewport: { width: 1440, height: 900 }, reducedMotion: "reduce", isMobile: false },
];

function abbruch(code, text) {
  console.error(text);
  process.exit(code);
}

function eigenerHost(host) {
  return host === "flaechenklar.de" || host.endsWith(".flaechenklar.de");
}

function lokaleAdresse(u) {
  return LOKALE_HOSTS.has(u.hostname) && u.port !== LEITSTAND_PORT;
}

// Die Adresse, die geprüft wird, oder ein Grund, warum nicht.
function pruefeAdresse(roh) {
  let u;
  if (!/^[a-z][a-z0-9+.-]*:/i.test(roh) || /^[a-z]:[\\/]/i.test(roh)) {
    if (!fs.existsSync(roh)) return { grund: "Das ist weder eine Adresse noch eine vorhandene Datei." };
    u = pathToFileURL(path.resolve(roh));
  } else {
    try {
      u = new URL(roh);
    } catch {
      return { grund: "Die Adresse ist nicht lesbar." };
    }
  }
  if (u.username || u.password) return { grund: "Adressen mit Benutzer oder Kennwort sind nicht erlaubt." };
  if (u.protocol === "file:") return { url: u };
  if (u.protocol === "http:" && lokaleAdresse(u)) return { url: u };
  if (u.protocol === "https:" && eigenerHost(u.hostname)) return { url: u };
  if (LOKALE_HOSTS.has(u.hostname) && u.port === LEITSTAND_PORT) return { grund: "Der Port des Leitstands ist gesperrt." };
  return { grund: "Erlaubt sind nur lokale Adressen (localhost, 127.0.0.1, Datei) und flaechenklar.de." };
}

function pruefeStellen(roh) {
  const zahlen = roh.split(",").map((s) => Number(s.trim()));
  if (zahlen.length === 0 || zahlen.length > 8 || zahlen.some((z) => !Number.isFinite(z) || z < 0 || z > 100)) return null;
  return [...new Set(zahlen)].sort((a, b) => a - b);
}

const kurz = (text, n = 160) => String(text).replace(/\s+/g, " ").trim().slice(0, n);
function kurzUrl(roh) {
  try {
    const u = new URL(roh);
    return kurz(u.origin === "null" ? u.protocol + u.pathname : u.origin + u.pathname, 120);
  } catch {
    return kurz(roh, 120);
  }
}

// --- Aufruf prüfen -----------------------------------------------------------------------------
const rohArgs = process.argv.slice(2);
const flaggen = rohArgs.filter((a) => a.startsWith("--"));
const stellig = rohArgs.filter((a) => !a.startsWith("--"));
if (stellig.length !== 2 || flaggen.length > 1 || flaggen.some((f) => !f.startsWith("--stellen="))) {
  abbruch(2, "Aufruf: node website/scripts/vorschau-fotos.mjs <Adresse> <Ausgabeordner> [--stellen=0,50,100]");
}
const stellen = flaggen.length ? pruefeStellen(flaggen[0].slice("--stellen=".length)) : [0, 50, 100];
if (!stellen) abbruch(2, "--stellen: bis zu acht Zahlen von 0 bis 100, durch Komma getrennt.");
const ziel = pruefeAdresse(stellig[0]);
if (!ziel.url) abbruch(2, "Adresse abgelehnt: " + ziel.grund);
const ausgabe = path.resolve(stellig[1]);
const relativ = path.relative(path.join(HAUPTORDNER, "berichte"), ausgabe);
if (relativ === "" || relativ.startsWith("..") || path.isAbsolute(relativ)) {
  abbruch(2, "Der Ausgabeordner muss ein Unterordner von berichte/ im Hauptordner sein.");
}

let chromium;
try {
  chromium = createRequire(path.join(HAUPTORDNER, "tool", "package.json"))("playwright").chromium;
} catch (e) {
  console.log("KEIN_BROWSER: " + kurz(e && e.message ? e.message : e, 300));
  process.exit(3);
}

fs.mkdirSync(ausgabe, { recursive: true });
const zeilen = [];
const sage = (z) => {
  zeilen.push(z);
  console.log(z);
};

// --- Eine Variante ------------------------------------------------------------------------------
async function pruefeVariante(browser, v) {
  const fund = { konsoleFehler: new Set(), konsoleWarnung: new Set(), seite: new Set(), gescheitert: new Set(), status: new Set(), blockiert: new Set(), layout: new Set() };
  const kontext = await browser.newContext({
    viewport: v.viewport, reducedMotion: v.reducedMotion, isMobile: v.isMobile, hasTouch: v.isMobile,
    serviceWorkers: "block", acceptDownloads: false,
  });
  try {
    // Nur lokale Hosts und flaechenklar.de: alles andere wird blockiert und gemeldet.
    await kontext.route("**/*", (route) => {
      let u;
      try {
        u = new URL(route.request().url());
      } catch {
        return route.abort("blockedbyclient");
      }
      const frei = ["data:", "blob:", "about:", "file:"].includes(u.protocol)
        || (["http:", "https:"].includes(u.protocol) && (eigenerHost(u.hostname) || lokaleAdresse(u)));
      if (frei) return route.continue();
      fund.blockiert.add(kurzUrl(u.href));
      return route.abort("blockedbyclient");
    });
    const seite = await kontext.newPage();
    seite.on("console", (m) => {
      // Das blockierte Laden steht schon unter "Fremder Host blockiert"; nicht doppelt zählen.
      if (m.type() === "error" && !m.text().includes("ERR_BLOCKED_BY_CLIENT")) fund.konsoleFehler.add(kurz(m.text()));
      else if (m.type() === "warning") fund.konsoleWarnung.add(kurz(m.text()));
    });
    seite.on("pageerror", (e) => fund.seite.add(kurz(e && e.message ? e.message : e)));
    seite.on("requestfailed", (r) => {
      const fehler = (r.failure() && r.failure().errorText) || "?";
      if (!fehler.includes("ERR_BLOCKED_BY_CLIENT")) fund.gescheitert.add(fehler + " " + kurzUrl(r.url()));
    });
    seite.on("response", (r) => {
      if (r.status() >= 400) fund.status.add(r.status() + " " + kurzUrl(r.url()));
    });
    const antwort = await seite.goto(ziel.url.href, { waitUntil: "load", timeout: FRIST_SEITE_MS });
    await seite.waitForTimeout(800);
    const titel = kurz(await seite.title(), 80);
    const hoehe = await seite.evaluate(() => document.documentElement.scrollHeight);
    const ueberlauf = await seite.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    if (ueberlauf > 1) fund.layout.add("seitliches Überlaufen um " + ueberlauf + " px");
    const fotos = [];
    for (const p of stellen) {
      await seite.evaluate((prozent) => {
        const bis = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
        window.scrollTo(0, (bis * prozent) / 100);
      }, p);
      await seite.waitForTimeout(600);
      const datei = path.join(ausgabe, `${v.name}-${String(p).padStart(3, "0")}.png`);
      await seite.screenshot({ path: datei });
      fotos.push(path.relative(HAUPTORDNER, datei).replaceAll("\\", "/"));
    }
    const status = antwort ? String(antwort.status()) : "-";
    sage(`${v.name}: Status ${status}, Titel „${titel}“, Höhe ${hoehe} px, ${fotos.length} Fotos`);
    for (const f of fotos) sage(`  Foto: ${f}`);
    const befunde =
      fund.konsoleFehler.size + fund.seite.size + fund.gescheitert.size + fund.status.size + fund.blockiert.size + fund.layout.size
      + (antwort && antwort.status() >= 400 ? 1 : 0);
    for (const [name, menge] of [["Konsole Fehler", fund.konsoleFehler], ["Seitenfehler", fund.seite], ["Anfrage gescheitert", fund.gescheitert],
      ["Antwort ab 400", fund.status], ["Fremder Host blockiert", fund.blockiert], ["Layout", fund.layout], ["Konsole Warnung (kein Befund)", fund.konsoleWarnung]]) {
      for (const z of [...menge].slice(0, 10)) sage(`  ${name}: ${z}`);
      if (menge.size > 10) sage(`  ${name}: und ${menge.size - 10} weitere`);
    }
    return befunde;
  } finally {
    await kontext.close();
  }
}

// --- Lauf ---------------------------------------------------------------------------------------
const frist = setTimeout(() => abbruch(2, "Frist von 180 s überschritten."), FRIST_GESAMT_MS);
let browser;
let befunde = 0;
try {
  browser = await chromium.launch({ headless: true });
} catch (e) {
  console.log("KEIN_BROWSER: " + kurz(e && e.message ? e.message : e, 300));
  process.exit(3);
}
try {
  sage(`Adresse: ${kurzUrl(ziel.url.href)}`);
  for (const v of VARIANTEN) befunde += await pruefeVariante(browser, v);
  sage(befunde === 0 ? "Ergebnis: kein Befund." : `Ergebnis: ${befunde} Befund(e).`);
} catch (e) {
  sage("FEHLER: " + kurz(e && e.message ? e.message : e, 300));
  befunde += 1;
} finally {
  clearTimeout(frist);
  await browser.close();
  fs.writeFileSync(path.join(ausgabe, "ergebnis.txt"), zeilen.join("\n") + "\n", "utf8");
}
process.exit(befunde === 0 ? 0 : 1);

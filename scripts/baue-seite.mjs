// Baut flaechenklar.de aus den statischen Seiten in seite/ nach dist/ (ersetzt seit 09.11.2026 den Vite-Build).
//
// 1. public/ und seite/ nach dist/ kopieren.
// 2. Aus src/content/versionen.ts: Versionsliste (/versionen), Block „Neu in Version“ (/tutorial) und die
//    Programmversion in Fußzeile und Standzeile. versionen.ts bleibt am Ort, das Release-Werkzeug des
//    Programms (tool/tools/bump-version.js) schreibt dort jeden Release hinein.
// 3. Aus src/content/preise.ts: alle Preislisten für Preiswähler und Sitzungsvorlage (Startseite, über assets/daten.js;
//    das Skript im Browser wählt nach dem Datum), dazu nach Baudatum das Angebot im JSON-LD und die vorgerenderten
//    Steuerangaben (Umgebungsvariable BAUDATUM=JJJJ-MM-TT stellt das Baudatum für eine Probe vor).
// 4. Saubere Adressen: demo.html -> /demo, index.html -> /, relative assets/ und fonts/ -> absolut.
// 5. Kopf je Seite: canonical, Open Graph, Twitter-Karte, Favicons; JSON-LD auf der Startseite.
// 6. Startseite (seit Dezember 2026 „Modell im Split“): dist/assets/daten.js mit Preislisten, Programmversion,
//    Kunden aus src/content/kundenkarte.json und Bayern-Umriss aus src/content/geo/bayern.json (scripts/startdaten.mjs).
//    Die Seite rechnet und zeichnet im Browser daraus; Fußzeile und Steuerangaben sind für Besucher ohne Skript vorgerendert.
//
// Bricht ab, wenn eine Marke fehlt oder ein interner .html-Link übrig bleibt.
// Aufruf: npm run build
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { startDaten } from "./startdaten.mjs";

const WURZEL = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SEITE = path.join(WURZEL, "seite");
const PUBLIC = path.join(WURZEL, "public");
const DIST = path.join(WURZEL, "dist");
const HOST = "https://flaechenklar.de";

const SEITEN = ["index", "demo", "tutorial", "versionen", "impressum", "datenschutz", "404", "ki"];
// Seiten ohne Fußzeile mit Programmversion (die KI-Ankündigung hat eine eigene Fußzeile aus dem Entwurf; die Startseite
// trägt die Version in <span id="version">, siehe unten).
const OHNE_STAND = new Set(["ki", "index"]);
const pfadVon = (name) => (name === "index" ? "/" : "/" + name);

function abbruch(text) {
  console.error("baue-seite: " + text);
  process.exit(1);
}

// ---------- Quellen lesen (TypeScript-Literal ohne Typangaben auswerten)
function literal(datei, name, typ) {
  const ts = fs.readFileSync(path.join(WURZEL, "src", "content", datei), "utf8");
  const start = ts.indexOf("export const " + name);
  if (start < 0) abbruch(datei + ': "export const ' + name + '" nicht gefunden');
  const roh = ts
    .slice(start)
    .replace(new RegExp("^export const " + name + "\\s*:\\s*readonly " + typ + "\\[\\]\\s*=\\s*"), "")
    .replace(/\]\s*as const\s*;\s*$/, "]");
  return new Function("return (" + roh + ");")();
}
const versionen = literal("versionen.ts", "versionen", "Version");
const preislisten = literal("preise.ts", "preislisten", "Preisliste");
const aktuell = versionen[0];
const oeffentlich = versionen
  .filter((v) => v.oeffentlich !== false)
  .map((v) => ({ ...v, punkte: v.punkte.filter((p) => p.oeffentlich !== false) }));
if (!aktuell || !oeffentlich.length) abbruch("versionen.ts leer");

// Stichtag als Datum um 00:00 Ortszeit (wie im Browser), nicht als UTC.
function stichtag(iso) {
  const t = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || "");
  if (!t) abbruch("Stichtag " + JSON.stringify(iso) + " ist kein ISO-Datum (JJJJ-MM-TT)");
  return new Date(+t[1], +t[2] - 1, +t[3]);
}
if (!preislisten.length || preislisten[0].gueltigAb) abbruch("preise.ts: die erste Preisliste darf keinen Stichtag haben");
const klassenVon = (l) => l.stufen.map((p) => p.einwohner).join("|");
preislisten.forEach((l, i) => {
  if (!l.stufen.some((p) => !p.aufAnfrage)) abbruch("preise.ts: Preisliste " + (i + 1) + " ohne Stufe mit Preis");
  if (klassenVon(l) !== klassenVon(preislisten[0])) abbruch("preise.ts: Preisliste " + (i + 1) + " hat andere Einwohnerklassen");
  if (i > 0 && !(stichtag(l.gueltigAb) > (i > 1 ? stichtag(preislisten[i - 1].gueltigAb) : 0))) abbruch("preise.ts: Stichtage nicht aufsteigend");
  if (l.preiseSind === "brutto" && !(l.umsatzsteuerProzent > 0)) abbruch("preise.ts: Preisliste " + (i + 1) + " brutto ohne Steuersatz");
});
// Gültig ist die letzte Liste, deren Stichtag erreicht ist (dieselbe Regel wie im Browser).
const baudatum = process.env.BAUDATUM ? stichtag(process.env.BAUDATUM) : new Date();
const bauListe = preislisten.filter((l) => !l.gueltigAb || baudatum >= stichtag(l.gueltigAb)).pop();
// Geschützte Leerzeichen um das %, damit „19 % USt“ nicht umbricht (Kopie und Word-Datei machen ein Leerzeichen daraus).
const steuerText = (l) => (l.preiseSind === "brutto" ? "einschließlich " + l.umsatzsteuerProzent + "\u00a0%\u00a0USt" : "netto");
const mitPreis = bauListe.stufen.filter((p) => !p.aufAnfrage);

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
// ---------- 1. Kopieren
// Nur den Inhalt leeren: unter Windows hält ein laufendes wrangler dev den Ordner selbst fest (EPERM).
fs.mkdirSync(DIST, { recursive: true });
for (const eintrag of fs.readdirSync(DIST)) fs.rmSync(path.join(DIST, eintrag), { recursive: true, force: true });
fs.cpSync(PUBLIC, DIST, { recursive: true });
fs.cpSync(SEITE, DIST, { recursive: true });

// ---------- Ersetzungen
function marke(text, datei, name, inhalt, kommentar) {
  const [a, b] = kommentar ? ["/\\* " + name + ":START \\*/", "/\\* " + name + ":ENDE \\*/"] : ["<!-- " + name + ":START -->", "<!-- " + name + ":ENDE -->"];
  const re = new RegExp("(" + a + ")[\\s\\S]*?(" + b + ")");
  if (!re.test(text)) abbruch(datei + ": Marken " + name + " fehlen");
  return text.replace(re, (_, s, e) => s + "\n" + inhalt + "\n" + (kommentar ? "  " : "") + e);
}

function genau(text, datei, re, ersatz, was) {
  const n = (text.match(re) || []).length;
  if (n === 0) abbruch(datei + ": " + was + " nicht gefunden");
  return text.replace(re, ersatz);
}

const versionsListe = oeffentlich
  .map(
    (v) =>
      '        <li class="version" data-quelle="versionen.ts">\n' +
      '          <h2 class="version__kopf"><span class="version__nr">Version ' + esc(v.version) + '</span> <time datetime="' + esc(v.iso) + '">' + esc(v.datum) + "</time></h2>\n" +
      '          <ul class="version__punkte">\n' +
      v.punkte.map((p) => "            <li><strong>" + esc(p.titel) + "</strong><span>" + esc(p.text) + "</span></li>").join("\n") + "\n" +
      "          </ul>\n" +
      "        </li>",
  )
  .join("\n");

const n0 = oeffentlich[0];
const neuBlock =
  '          <div class="neu" data-quelle="versionen.ts">\n' +
  '            <p class="neu__kopf"><span class="marke">Neu in Version ' + esc(n0.version) + '</span><time datetime="' + esc(n0.iso) + '">' + esc(n0.datum) + "</time></p>\n" +
  '            <ul class="version__punkte">\n' +
  n0.punkte.map((p) => "              <li><strong>" + esc(p.titel) + "</strong><span>" + esc(p.text) + "</span></li>").join("\n") + "\n" +
  "            </ul>\n" +
  "          </div>";

// Elemente mit data-liste="netto|brutto" (Fußnoten, Hinweis am Preiswähler, Impressum): sichtbar ist nur die Liste zum Baudatum.
// Ein data-ab bekommt den Stichtag der ersten Brutto-Liste (das Impressum schaltet damit im Browser um).
const bruttoAb = (preislisten.find((l) => l.preiseSind === "brutto") || {}).gueltigAb || "";
function listenStand(html, datei) {
  return genau(
    html,
    datei,
    /<(p|div)((?: class="[^"]*")?) data-liste="(netto|brutto)"((?: data-ab="[^"]*")?)( hidden)?>/g,
    (_, tag, klasse, art, ab) =>
      "<" + tag + klasse + ' data-liste="' + art + '"' + (ab ? ' data-ab="' + bruttoAb + '"' : "") + (art === bauListe.preiseSind ? "" : " hidden") + ">",
    "Blöcke je Preisliste (data-liste)",
  );
}

// Alle Einwohnerklassen der Liste zum Baudatum als fertige Tabelle: Der Preiswähler entsteht erst im Browser,
// Suchmaschinen und KI-Dienste lesen oft nur das ausgelieferte HTML.
const preisSpalten = [
  ["Aufmaßmodul, einmalig", "einmalig"],
  ["Bescheidmodul dazu, einmalig", "bescheidModul"],
  ["Wartung je Jahr, nur Aufmaßmodul", "wartung"],
  ["Wartung je Jahr, mit Bescheidmodul", "wartungMitModul"],
];
const preisTabelle =
  "    <table>\n      <thead><tr><th scope=\"col\">Einwohner der Kommune</th>" +
  preisSpalten.map(([titel]) => '<th scope="col">' + esc(titel) + "</th>").join("") +
  "</tr></thead>\n      <tbody>\n" +
  bauListe.stufen
    .map(
      (p) =>
        '        <tr><th scope="row">' + esc(p.einwohner.replace(/\s*[–-]\s*/, " bis ")) + "</th>" +
        (p.aufAnfrage
          ? '<td colspan="' + preisSpalten.length + '">Preis auf Anfrage</td>'
          : preisSpalten.map(([titel, feld]) => '<td data-titel="' + esc(titel) + '">' + esc(p[feld]) + "</td>").join("")) +
        "</tr>",
    )
    .join("\n") +
  "\n      </tbody>\n    </table>\n    <p>" +
  (bauListe.preiseSind === "brutto"
    ? "Preisliste ab 01.01.2027, Endpreise einschließlich " + bauListe.umsatzsteuerProzent + "\u00a0%\u00a0USt. "
    : "Preise netto. ") +
  "Die Pflege ist im Kalenderjahr des Vertragsschlusses inklusive, die Wartung beginnt am 01.01. des Folgejahres.</p>";

// Dieselben Preise als Fließtext für die FAQ im JSON-LD (die Tabelle ohne Tags wäre eine Zahlenreihe ohne Zuordnung).
const preisAntwort =
  bauListe.stufen
    .map((p) => {
      const klasse = p.einwohner.replace(/\s*[–-]\s*/, " bis ") + " Einwohner: ";
      return klasse + (p.aufAnfrage ? "Preis auf Anfrage." : preisSpalten.map(([titel, feld]) => titel + " " + p[feld]).join("; ") + ".");
    })
    .join(" ") +
  " " +
  textOhneTags(preisTabelle.slice(preisTabelle.indexOf("<p>")));

function textOhneTags(html) {
  return html.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").trim();
}

function jsonLd(html, beschreibung) {
  const faq = [...html.matchAll(/<details([^>]*)>\s*<summary>([\s\S]*?)<\/summary>([\s\S]*?)<\/details>/g)].map((m) => ({
    "@type": "Question",
    name: textOhneTags(m[2]),
    acceptedAnswer: { "@type": "Answer", text: m[1].includes("preisliste") ? preisAntwort : textOhneTags(m[3]) },
  }));
  if (!faq.length) abbruch("index.html: keine FAQ (<details>) für das JSON-LD gefunden");
  const zahlen = mitPreis.map((p) => p.einmaligNumeric);
  const bloecke = [
    {
      "@context": "https://schema.org",
      "@type": "SoftwareApplication",
      name: "FlächenKlar",
      operatingSystem: "Windows, macOS, Linux (Browser)",
      applicationCategory: "BusinessApplication",
      applicationSubCategory: "Bauamt-Aufmaß-Software",
      softwareVersion: aktuell.version,
      dateModified: aktuell.iso,
      description: beschreibung,
      url: HOST + "/",
      image: HOST + "/og-image.png",
      inLanguage: "de-DE",
      author: { "@type": "Person", name: "Alexander Geitner" },
      publisher: { "@type": "Organization", name: "FlächenKlar", url: HOST + "/" },
      offers: {
        "@type": "AggregateOffer",
        priceCurrency: "EUR",
        lowPrice: String(Math.min(...zahlen)),
        highPrice: String(Math.max(...zahlen)),
        offerCount: String(mitPreis.length),
        description:
          "Einmalkauf gestaffelt nach Einwohnerklasse der Kommune, über 30.000 Einwohner auf Anfrage." +
          (bauListe.preiseSind === "brutto" ? " Preisliste ab 01.01.2027, Endpreise einschließlich " + bauListe.umsatzsteuerProzent + " % USt." : ""),
      },
    },
    {
      "@context": "https://schema.org",
      "@type": "Organization",
      name: "FlächenKlar",
      url: HOST + "/",
      logo: HOST + "/logo-512.png",
      founder: { "@type": "Person", name: "Alexander Geitner" },
      address: { "@type": "PostalAddress", streetAddress: "Lärchenstraße 18", postalCode: "92361", addressLocality: "Berngau", addressCountry: "DE" },
      contactPoint: { "@type": "ContactPoint", contactType: "customer support", email: "info@flaechenklar.de", telephone: "+49-151-61481639", areaServed: "DE", availableLanguage: "de" },
    },
    { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: faq },
  ];
  return bloecke.map((b) => '<script type="application/ld+json">\n' + JSON.stringify(b, null, 2).replace(/</g, "\\u003c") + "\n</script>").join("\n");
}

function kopf(name, html) {
  const titel = (html.match(/<title>([^<]*)<\/title>/) || [])[1];
  const beschreibung = (html.match(/<meta name="description" content="([^"]*)"/) || [])[1];
  if (!titel || !beschreibung) abbruch(name + ".html: <title> oder description fehlt");
  const icons =
    '<link rel="icon" type="image/svg+xml" href="/favicon.svg">\n' +
    '<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32.png">\n' +
    '<link rel="icon" type="image/png" sizes="16x16" href="/favicon-16.png">\n' +
    '<link rel="icon" type="image/png" sizes="192x192" href="/favicon-192.png">\n' +
    '<link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png">';
  // Das SVG-Favicon als data-URI aus dem Entwurf weicht den Dateien aus public/.
  html = genau(html, name + ".html", /<link rel="icon" href="data:image\/svg\+xml,[^"]*">/, icons, "Favicon (data-URI)");
  if (name === "404") return html;
  const url = HOST + pfadVon(name);
  // Steht in der Seite schon eine robots-Angabe (etwa noindex), gilt sie; sonst index,follow.
  const robots = /<meta name="robots"/.test(html) ? "" : '<meta name="robots" content="index,follow">\n';
  const meta =
    robots +
    '<meta name="theme-color" content="#0F2D5A">\n' +
    '<link rel="canonical" href="' + url + '">\n' +
    '<meta property="og:type" content="website">\n' +
    '<meta property="og:site_name" content="FlächenKlar">\n' +
    '<meta property="og:locale" content="de_DE">\n' +
    '<meta property="og:url" content="' + url + '">\n' +
    '<meta property="og:title" content="' + titel + '">\n' +
    '<meta property="og:description" content="' + beschreibung + '">\n' +
    // ?v= hochzaehlen, wenn sich og-image.png aendert: LinkedIn haelt Bilder je Adresse im Speicher
    '<meta property="og:image" content="' + HOST + '/og-image.png?v=2">\n' +
    '<meta property="og:image:width" content="1200">\n' +
    '<meta property="og:image:height" content="630">\n' +
    '<meta name="twitter:card" content="summary_large_image">\n' +
    '<meta name="twitter:image" content="' + HOST + '/og-image.png?v=2">';
  html = html.replace(/(<meta name="description" content="[^"]*">)/, "$1\n" + meta);
  if (name === "index") html = html.replace("</head>", jsonLd(html, textOhneTags(beschreibung)) + "\n</head>");
  return html;
}

function adressen(text) {
  return text
    .replace(/(["'])(index|demo|tutorial|versionen|impressum|datenschutz|404|ki)\.html/g, (_, q, n) => q + pfadVon(n))
    .replace(/(["'(])(assets|fonts)\//g, "$1/$2/")
    .replace(/(["'])(seiten|rechtstext|scrollcraft)\.(css|js)\b/g, "$1/$2.$3");
}

// ---------- 2. bis 5.
const stand = (v) => v.version + " vom " + v.datum + ".";
for (const name of SEITEN) {
  const datei = path.join(DIST, name + ".html");
  if (!fs.existsSync(datei)) abbruch(name + ".html fehlt in seite/");
  let html = fs.readFileSync(datei, "utf8");
  if (!OHNE_STAND.has(name)) html = genau(html, name + ".html", /(<p class="fuss__stand">Version )\d+\.\d+\.\d+ vom \d{2}\.\d{2}\.\d{4}\./g, "$1" + stand(aktuell), "Fußzeile mit Version");
  if (name === "versionen") {
    html = genau(html, "versionen.html", /(<p class="stand">Aktuelle Programmversion: )\d+\.\d+\.\d+ vom \d{2}\.\d{2}\.\d{4}\./, "$1" + stand(aktuell), "Standzeile");
    html = marke(html, "versionen.html", "VERSIONEN", versionsListe);
  }
  if (name === "tutorial") html = marke(html, "tutorial.html", "NEU", neuBlock);
  if (name === "index") {
    html = marke(html, "index.html", "PREISTABELLE", preisTabelle);
    // Ohne Skript gilt der Stand zum Baudatum; start.js setzt beides aus assets/daten.js neu.
    html = genau(html, "index.html", /(<span id="version">)[^<]*(<\/span>)/, "$1Version " + aktuell.version + " vom " + aktuell.datum + "$2", "Fußzeile mit Version (span#version)");
    html = genau(html, "index.html", /(<span data-v="steuer">)[^<]*(<\/span>)/g, "$1" + steuerText(bauListe) + "$2", "Steuerangabe (data-v=steuer)");
  }
  if (name === "impressum") html = listenStand(html, "impressum.html");
  html = kopf(name, html);
  html = adressen(html);
  const rest = html.match(/(["'])(?!https?:)[a-z0-9-]+\.html\b/g);
  if (rest) abbruch(name + ".html: interne .html-Links übrig: " + [...new Set(rest)].join(", "));
  fs.writeFileSync(datei, html);
}
for (const css of ["seiten.css", "rechtstext.css", "scrollcraft.css"]) {
  const datei = path.join(DIST, css);
  fs.writeFileSync(datei, adressen(fs.readFileSync(datei, "utf8")));
}
// ---------- 6. Daten der Startseite
fs.mkdirSync(path.join(DIST, "assets"), { recursive: true });
fs.writeFileSync(path.join(DIST, "assets", "daten.js"), startDaten(WURZEL, preislisten, aktuell, abbruch));

console.log(
  "baue-seite: " + SEITEN.length + " Seiten nach dist/, Programmversion " + aktuell.version + " (" + aktuell.datum + "), " +
    oeffentlich.length + " von " + versionen.length + " Versionen öffentlich, neueste öffentliche " + n0.version + ", " +
    preislisten.length + " Preislisten, zum Baudatum gilt " + (bauListe.gueltigAb ? "die ab " + bauListe.gueltigAb : "die erste") +
    " (" + bauListe.preiseSind + ", " + mitPreis.length + " Stufen mit Preis).",
);

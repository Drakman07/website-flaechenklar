// Daten der Startseite (seit Dezember 2026, Entwurf „Modell im Split“): schreibt dist/assets/daten.js.
// Die Seite liest daraus Preiswähler, Sitzungsvorlage, Programmversion in der Fußzeile und die Bayernkarte mit den
// Kunden (WebGL). Quellen wie beim übrigen Bau: preise.ts und versionen.ts (von baue-seite.mjs ausgewertet),
// src/content/kundenkarte.json (Sperrliste und Namensfreigabe wie in kundenkarte.mjs) und src/content/geo/bayern.json.
// Hervorgegangen aus lab/daten.mjs des Entwurfs (scrollcraft/builds/flaechenklar-modell).
import fs from "node:fs";
import path from "node:path";

const MONATE = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];

export function startDaten(wurzel, preislisten, aktuell, abbruch) {
  const lies = (...teile) => JSON.parse(fs.readFileSync(path.join(wurzel, "src", "content", ...teile), "utf8"));
  const karte = lies("kundenkarte.json");
  const geo = lies("geo", "bayern.json");

  const gesperrt = new Set(karte.sperrliste || []);
  const zeigt = (v) => karte.name_zeigen === true && v.name_zeigen === true;
  const roh = (karte.verwaltungen || [])
    .filter((v) => !gesperrt.has(v.schluessel))
    .map((v) => ({ ...v, gemeinden: v.gemeinden.filter((g) => !gesperrt.has(g.ags)) }))
    .filter((v) => v.gemeinden.length)
    .sort((a, b) => a.reihenfolge - b.reihenfolge);
  if (!roh.length) abbruch("kundenkarte.json: keine Verwaltung übrig");
  for (const v of roh) {
    if (zeigt(v) && !v.name) abbruch("kundenkarte.json: name_zeigen bei " + v.schluessel + ", aber der Name fehlt");
    if (!v.regierungsbezirk) abbruch("kundenkarte.json: Regierungsbezirk fehlt bei " + v.schluessel);
  }
  const verwaltungen = roh.map((v) => ({
    titel: zeigt(v) ? v.name : "Lkr. " + v.landkreis,
    bezirk: v.regierungsbezirk,
    punkte: v.gemeinden.map((g) => [g.lon, g.lat]),
  }));
  const m = /^(\d{4})-(\d{2})$/.exec(karte.stand || "");
  if (!m || !MONATE[m[2] - 1]) abbruch("kundenkarte.json: stand fehlt (JJJJ-MM)");

  // Umriss und Bezirke auf 3 Nachkommastellen kürzen (rund 100 m), reicht für das Relief.
  const r3 = (ring) => ring.map(([x, y]) => [Math.round(x * 1000) / 1000, Math.round(y * 1000) / 1000]);
  const daten = {
    erzeugt: "scripts/startdaten.mjs aus src/content (preise.ts, versionen.ts, kundenkarte.json, geo/bayern.json)",
    preislisten,
    version: { nummer: aktuell.version, datum: aktuell.datum },
    kunden: {
      stand: MONATE[m[2] - 1] + " " + m[1],
      verwaltungen,
      gemeinden: verwaltungen.reduce((s, v) => s + v.punkte.length, 0),
      bezirke: [...new Set(verwaltungen.map((v) => v.bezirk))].length,
    },
    bayern: {
      quelle: geo.quelle,
      umriss: geo.umriss.map(r3),
      bezirke: geo.bezirke.map((b) => ({ name: b.name, ringe: b.ringe.map(r3) })),
    },
  };
  return "// Erzeugt von scripts/startdaten.mjs beim Bau, nicht von Hand ändern.\nwindow.FK_DATEN = " + JSON.stringify(daten).replace(/</g, "\\u003c") + ";\n";
}

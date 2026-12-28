/*
 * Quelle der Preise für flaechenklar.de: scripts/baue-seite.mjs liest diese
 * Datei beim Bauen und schreibt Preiswähler (Startseite) und JSON-LD-Angebot.
 * Seit der statischen Seite (09.11.2026) ohne Icons, sonst unverändert.
 * Seit 11.12.2026 zwei Listen: 2026 netto (Kleinunternehmer), ab 01.01.2027
 * Endpreise einschließlich USt, auf der Website schon seit 28.12.2026 gezeigt. Beide stehen in der Seite, das Skript im
 * Browser wählt nach dem Datum; der Bau wählt für JSON-LD nach Baudatum.
 * Werte aus tool/docs/geschaeft/shared/konditionen.json (preislisten),
 * Wartung wie wartung_betrag in akquise-skill-source/scripts/konditionen.py.
 */
type PreisstufeBasis = {
  einwohner: string;
};

/**
 * Oberste Einwohnerklasse ohne Listenpreis: "Preis auf Anfrage"
 * (Entscheidung 04.11.2026, die Spanne über 30.000 reicht bis 1,5 Mio.).
 */
export type PreisstufeAufAnfrage = PreisstufeBasis & { aufAnfrage: true };

export type PreisstufeMitPreis = PreisstufeBasis & {
  aufAnfrage?: false;
  einmalig: string;
  einmaligNumeric: number;
  wartung: string;
  wartungNumeric: number;
  /** Bescheidmodul-Add-on, einmalig — Anzeige-String ("250 €"). */
  bescheidModul: string;
  /** Rohwert des Add-ons für Berechnungen/Counter. */
  bescheidModulNumeric: number;
  /** Wartung ab dem Kalenderjahr nach dem Vertragsschluss, MIT Bescheidmodul: 10 % auf (einmalig + bescheidModul). */
  wartungMitModul: string;
  wartungMitModulNumeric: number;
};

export type Preisstufe = PreisstufeMitPreis | PreisstufeAufAnfrage;

/** Liste bis 31.12.2026: Kleinunternehmer nach § 19 UStG, Beträge netto ohne USt. */
export type PreislisteNetto = {
  gueltigAb?: undefined;
  preiseSind: "netto";
  stufen: readonly Preisstufe[];
};

/**
 * Liste ab dem Stichtag: Endpreise einschließlich USt. Wartung 10 % der
 * Bruttobasis, auf den nächsten darstellbaren Betrag in 5-€-Schritten.
 */
export type PreislisteBrutto = {
  /** Erster Tag der Anzeige auf der Website als ISO-Datum, ab 00:00 Ortszeit. */
  gueltigAb: string;
  preiseSind: "brutto";
  umsatzsteuerProzent: number;
  stufen: readonly Preisstufe[];
};

export type Preisliste = PreislisteNetto | PreislisteBrutto;

/**
 * 5-Tier-Pricing fuer kommunale Bauaemter, gestaffelt nach Einwohnerzahl;
 * die fuenfte Klasse (ueber 30.000) ohne Preis, auf Anfrage.
 * Listen nach Stichtag aufsteigend; gültig ist die letzte, deren Stichtag
 * erreicht ist. Alle Listen haben dieselben Einwohnerklassen.
 * - `einmalig` / `wartung`: formatierte Anzeige-Strings ("1.600 €")
 * - `einmaligNumeric` / `wartungNumeric`: rohe Zahlen fuer useCountUp-Counter */
export const preislisten: readonly Preisliste[] = [
  {
    preiseSind: "netto",
    stufen: [
      {
        einwohner: "bis 3.000",
        einmalig: "1.600 €",
        einmaligNumeric: 1600,
        wartung: "160 €",
        wartungNumeric: 160,
        bescheidModul: "250 €",
        bescheidModulNumeric: 250,
        wartungMitModul: "185 €",
        wartungMitModulNumeric: 185,
      },
      {
        einwohner: "3.000 – 8.000",
        einmalig: "3.100 €",
        einmaligNumeric: 3100,
        wartung: "310 €",
        wartungNumeric: 310,
        bescheidModul: "500 €",
        bescheidModulNumeric: 500,
        wartungMitModul: "360 €",
        wartungMitModulNumeric: 360,
      },
      {
        einwohner: "8.000 – 15.000",
        einmalig: "5.800 €",
        einmaligNumeric: 5800,
        wartung: "580 €",
        wartungNumeric: 580,
        bescheidModul: "900 €",
        bescheidModulNumeric: 900,
        wartungMitModul: "670 €",
        wartungMitModulNumeric: 670,
      },
      {
        einwohner: "15.000 – 30.000",
        einmalig: "10.500 €",
        einmaligNumeric: 10500,
        wartung: "1.050 €",
        wartungNumeric: 1050,
        bescheidModul: "1.600 €",
        bescheidModulNumeric: 1600,
        wartungMitModul: "1.210 €",
        wartungMitModulNumeric: 1210,
      },
      {
        einwohner: "über 30.000",
        aufAnfrage: true,
      },
    ],
  },
  {
    // Preisliste ab 01.01.2027, auf der Website seit 28.12.2026 gezeigt (Entscheidung Alexander).
    gueltigAb: "2026-12-28",
    preiseSind: "brutto",
    umsatzsteuerProzent: 19,
    stufen: [
      {
        einwohner: "bis 3.000",
        einmalig: "1.760 €",
        einmaligNumeric: 1760,
        wartung: "175 €",
        wartungNumeric: 175,
        bescheidModul: "275 €",
        bescheidModulNumeric: 275,
        wartungMitModul: "205 €",
        wartungMitModulNumeric: 205,
      },
      {
        einwohner: "3.000 – 8.000",
        einmalig: "3.415 €",
        einmaligNumeric: 3415,
        wartung: "345 €",
        wartungNumeric: 345,
        bescheidModul: "545 €",
        bescheidModulNumeric: 545,
        wartungMitModul: "395 €",
        wartungMitModulNumeric: 395,
      },
      {
        einwohner: "8.000 – 15.000",
        einmalig: "6.375 €",
        einmaligNumeric: 6375,
        wartung: "635 €",
        wartungNumeric: 635,
        bescheidModul: "990 €",
        bescheidModulNumeric: 990,
        wartungMitModul: "735 €",
        wartungMitModulNumeric: 735,
      },
      {
        einwohner: "15.000 – 30.000",
        einmalig: "11.555 €",
        einmaligNumeric: 11555,
        wartung: "1.155 €",
        wartungNumeric: 1155,
        bescheidModul: "1.760 €",
        bescheidModulNumeric: 1760,
        wartungMitModul: "1.330 €",
        wartungMitModulNumeric: 1330,
      },
      {
        einwohner: "über 30.000",
        aufAnfrage: true,
      },
    ],
  },
] as const;

# website-flaechenklar

Marketing-Seite für **FlächenKlar**, das Aufmaß-Werkzeug für bayerische
Bauämter: Geschossflächen aus dem Bauantrags-PDF messen, Aufmaßprotokoll für
die Akte, Bescheid-Entwurf nach Art. 5 KAG Bayern auf Wunsch.

## Stack

- Statische Seiten in `seite/` (HTML, CSS), seit 09.11.2026; die Startseite seit Dezember 2026 mit
  eigenem WebGL-Modell (`start.css`, `start.js`, `modell.js`, Three.js unter `seite/assets/vendor/`),
  die KI-Seite mit der Scroll-Engine `scrollcraft.js`
- Bau-Skript `scripts/baue-seite.mjs` (Node, ohne Abhängigkeiten)
- Cloudflare Workers (Static Assets binding), Deploy via GitHub Actions

Die frühere React-/Vite-/Tailwind-Seite liegt im Tag `react-letzter-stand`.

## Entwicklung

```bash
npm install
npm run dev          # baut dist/ und startet wrangler dev (http://localhost:8787)
npm run typecheck    # TS-Check für src/content und worker
```

Nach Änderungen in `seite/` oder `src/content/` neu bauen (`npm run build`), wrangler
übernimmt `dist/` dann von selbst.

## Was das Bau-Skript macht

- kopiert `public/` und `seite/` nach `dist/`
- füllt aus `src/content/versionen.ts` die Versionsliste (`/versionen`), den Block
  „Neu in Version“ (`/tutorial`) und die Programmversion in jeder Fußzeile
- schreibt für die Startseite `dist/assets/daten.js` (`scripts/startdaten.mjs`): Preislisten aus
  `src/content/preise.ts`, Programmversion, Kunden aus `src/content/kundenkarte.json` und den
  Bayern-Umriss aus `src/content/geo/bayern.json`; Preiswähler, Sitzungsvorlage und Bayernkarte
  rechnen im Browser daraus. Fußzeile und Steuerangaben sind zum Baudatum vorgerendert
- füllt aus `src/content/preise.ts` das Angebot im JSON-LD
- schreibt Links auf saubere Adressen um (`demo.html` → `/demo`, `assets/` → `/assets/`)
- ergänzt je Seite canonical, Open Graph, Twitter-Karte und Favicons, auf der Startseite JSON-LD

`src/content/versionen.ts` bleibt an diesem Ort: das Release-Werkzeug des Programms
(`tool/tools/bump-version.js`) schreibt dort bei jedem Release einen Eintrag hinein.

### Kundenkarte pflegen

- Neuer Kunde: `node scripts/kundenkarte-vorschlag.mjs` liest die CRM-Datenbank nur lesend und
  zeigt, was sich ändert. `--uebernehmen` schreibt `src/content/kundenkarte.json`. Auf die Seite
  kommt es erst mit Bau und Deploy.
- Gemeindenamen stehen nur da, wenn `name_zeigen` in der Datei und an der Verwaltung `true` ist.
  Sonst nennt die Karte den Landkreis, und die Datei enthält gar keine Namen: erst den Schalter
  an der Verwaltung setzen, dann das Skript noch einmal laufen lassen.
- Auf die Karte kommen die CRM-Status `kunde` und `pilotbetrieb`. AGS unter `ausgenommen` schreibt
  das Skript nie in die Datei (dort steht der Arbeitgeber, der im CRM als Pilot geführt wird).
- Eine Gemeinde will nicht erscheinen: AGS oder Schlüssel der Verwaltung in `sperrliste`, neu bauen.
- Ein Schild sitzt schlecht: `beschriftung` an der Verwaltung (`links`, `rechts`, `oben`, `unten`),
  zum Nachrücken `versatz` (`[x, y]` in Einheiten des Kartenblatts).
- Geodaten: BKG (VG2500, VG250), Datenlizenz Deutschland Namensnennung 2.0. Der Quellenvermerk
  steht unter der Karte. Neu aufbereiten mit `scripts/geodaten-aufbereiten.mjs` (Abruf im Kopf der Datei).

## Adressen

| Adresse | Inhalt |
|---|---|
| `/` | Startseite (`/#kontakt` aus alten Mails leitet auf `/demo`) |
| `/demo` | Demo- und Angebotsanfrage (Formspree) |
| `/tutorial` | Tutorial in 13 Kapiteln (Videos von `videos.flaechenklar.de`) |
| `/versionen` | Versionsverlauf |
| `/impressum`, `/datenschutz` | Rechtstexte |

Der Worker leitet per 301 um: `www.` und `http:` auf `https://flaechenklar.de`,
`/tour` auf `/tutorial`, `/<seite>.html` und `/<seite>/` auf `/<seite>`.
Unbekannte Adressen bekommen `404.html` mit Status 404.

## Deployment

Bei jedem Push auf `main` deployt GitHub Actions automatisch zu Cloudflare
Workers (siehe `.github/workflows/deploy.yml`). Die CI fährt vorher `npm run typecheck`, `npm test` und `npm run build`; schlägt eines fehl, bleibt die alte Version live. Erforderliche Repo-Secrets:

- `CLOUDFLARE_API_TOKEN` (Cloudflare Dashboard → My Profile → API Tokens →
  Template „Edit Cloudflare Workers")
- `CLOUDFLARE_ACCOUNT_ID` (Cloudflare Dashboard, rechte Sidebar)

Manuell deployen geht auch:

```bash
npm run deploy
```

## Struktur

```
seite/              # die Seiten (Quelle), Assets und Schriften
src/content/        # versionen.ts und preise.ts (Datenquellen für den Bau)
public/             # Favicons, OG-Bild, robots.txt, sitemap.xml
scripts/            # baue-seite.mjs, Favicon- und OG-Bild-Erzeugung
worker/index.ts     # Canonical-Host, Weiterleitungen
```

## Lizenz

MIT — siehe [LICENSE](./LICENSE).

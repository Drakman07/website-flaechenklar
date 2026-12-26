# FlächenKlar-Website — Session-Memory für Claude

VTT-Untertitel fehlen beim Tutorial bewusst (die alten Kapitel-VTTs passen nicht zum v1.3-Video, das `captions`-Feld ist entfernt). Details: `docs/video-assets.md` → Abschnitt „Tutorial v1.3“.

## Projekt-Kurzbeschreibung

Marketing-Website für **FlächenKlar** (das Aufmaß-Tool für bayerische
Bauämter, lebt im Schwester-Repo `Geschossflächenberechnung Tool`). Diese
Website ist die Sales-Frontline: erklärt das Tool, fängt Interessenten ab,
führt zur Demo-Anfrage.

- Live: https://flaechenklar.de
- DSGVO-bewusst: keine Third-Party-Tracker, keine Cookies, keine Drittanbieter-Embeds

## Architektur-Eckpunkte

- **Seit 09.11.2026 statisch:** Seiten in `seite/`, gebaut von `scripts/baue-seite.mjs` nach `dist/` (Details: `README.md`). Die React-/Vite-/Tailwind-Seite liegt im Tag `react-letzter-stand`. Entwurf, Abnahme und Playwright-Proben: `../../scrollcraft/builds/flaechenklar-split/` (`PLAN-uebernahme.md`, `lab/`, Aufruf mit `BASIS=http://localhost:8787/`).
- **Datenquellen:** `src/content/versionen.ts` (schreibt das Release-Werkzeug des Programms, Pfad nicht ändern) und `src/content/preise.ts`. Feste Versions- oder Preisangaben in `seite/` nicht von Hand pflegen, das Bau-Skript überschreibt sie.
- **Routing:** saubere Adressen über den Asset-Resolver (`/demo` -> `dist/demo.html`), `not_found_handling = "404-page"`; Weiterleitungen im Worker.
- **Animationen** respektieren `prefers-reduced-motion`; Schatten bewusst zurückhaltend (Bauamts-Tonalität).

## R2-Asset-Hosting

- **Bucket:** `flaechenklarvideos` (ENAM-Jurisdiction, kein EU-Lock — für
  öffentliche Marketing-Videos akzeptabel)
- **Custom Domain:** `videos.flaechenklar.de` (verknüpft, SSL aktiv)
- **CORS-Origins:** `https://flaechenklar.de`, `https://www.flaechenklar.de`,
  `http://localhost:5173` (aus der Vite-Zeit, kein Dev-Server nutzt ihn mehr), `http://localhost:8787` (wrangler dev) —
  gesetzt am 12.09.2026 per `npx wrangler r2 bucket cors set flaechenklarvideos --file <json>`
  (JSON-Format: `{"rules":[{"allowed":{"origins":[...],"methods":[...],"headers":[...]},"maxAgeSeconds":3600}]}`)
- **CORS-Methods:** GET, HEAD — **CORS-Headers:** `Range`
- **Achtung `<track>`:** Die CORS-Regel allein reicht nicht. Ein Cross-Origin-VTT
  laedt der Browser nur, wenn das `<video>` `crossOrigin="anonymous"` traegt
  (in `seite/*.html` am `<video>` setzen, sobald ein `<track>` dazukommt). Dann laufen
  MP4 und Poster ebenfalls im CORS-Modus. Beim Umschalten Asset-URLs per `?v=N`
  neu versionieren, sonst kann der `immutable`-Cache eine alte Antwort ohne
  `Access-Control-Allow-Origin` wiederverwenden. Details: `docs/video-assets.md`.
- **CF-Account-ID:** `3604225b1ae285729146aa3a0c8fdf13`

Asset-Namen, Status und Upload: `docs/video-assets.md`.

Upload-Workflow: Dashboard-Drag&Drop oder Wrangler CLI (`wrangler login`
nötig). Details in `docs/video-assets.md`.

## Conventions

- **Commits:** Deutsche Botschaften, ASCII-only-Subject (keine Umlaute),
  Conventional-Commit-Prefix (`feat:`, `fix:`, `refactor:`, `docs:`, `chore:`)
  mit Scope wie `feat(router): …`, `feat(video): …`
- **Branches:** Für größere Features eigene `feature/<name>`-Branches,
  via PR (gh CLI) + `--merge` (Merge-Commit, no-ff) nach main. Kleine
  Doku-Fixes direkt auf main commiten ist ok.
- **PR-Merge:** nur auf ausdrückliche Freigabe des Users (meist merged er selbst auf GitHub).
- **Voiceover-Stil:** „du"-Anrede (User-Entscheidung Mai 2026), nicht
  „Sie". Marketing-Sektionen sind weiter neutral/impersonal — nur
  Video-Voiceover hat „du".

## Verify-Gate (statt Tests)

Das Projekt hat **kein Test-Framework** (Vitest o.ä.) — bewusst, weil
statische Marketing-Site. Gate stattdessen:
- `npm test` (seit 21.12.2026, nur für den Worker: `tests/worker.test.mjs` mit node:test, ohne Abhängigkeit; prüft Weiterleitungen auf den eigenen Host, Sicherheits-Header aus `worker/sicherheit.ts` und Range-Antworten. Läuft noch nicht in der CI.)
- `npm run typecheck` (TS strict, `src/content` und `worker`)
- `npm run build` (Bau-Skript bricht bei fehlender Marke oder übrigem `.html`-Link ab)
- Playwright-Proben aus `../../scrollcraft/builds/flaechenklar-split/lab/` gegen `npm run dev` (Wrangler, Port 8787), darunter `uebernahme.cjs`; für die Startseite „Modell im Split“ (Dezember 2026) `../../scrollcraft/builds/flaechenklar-modell-split/lab/` mit `uebernahme.cjs`, `pruefen.cjs` und `gegencheck.cjs funktion`, jeweils mit `BASIS=http://localhost:8787/`
- Auf Live: PowerShell `Invoke-WebRequest`-basierter Bundle-Check ob
  Asset-URLs im JS auftauchen

### Verhältnis zum Prüf-Gate des Hauptordners

- `website/` ist ganz Änderungsklasse **Bagatelle** (kein Review, kein Gate; Quelle: `../.claude/hooks/pruef_mapping.py`). Entscheidung Alexander: bewusst Bagatelle, weil die Seite keinen Login, keine Daten und keine Zahlung hat und ein Fehler als Layout sichtbar wird, nicht still.
- Wird aus einer Session im Hauptordner committet/gepusht, läuft trotzdem `../.claude/hooks/fk_pruef_gate.py` (PreToolUse) — es blockt nur, wenn seit dem letzten Marker Pfade mit Prüf-Agent editiert wurden.
- Vor `git push`: `py fk.py done` im Hauptordner (Lint, Source↔Live, offene Prüfungen). Regeln: `../CLAUDE.md`, Abschnitte „Prüf-Pflicht“ und „Änderungs-Klassen“.

## Offene Punkte / Roadmap

Roadmap-Kopf und PR-Historie: Memory `project_website_status_verlauf.md`.

## GitHub

- Repo: https://github.com/Drakman07/website-flaechenklar (private)

## Erkenntnisse aus diesem Projektabschnitt

- **Cloudflare R2 ist DSGVO-mäßig die saubere Wahl** für selbst gehostete
  Videos. Kein Cookie-Banner, eigene Custom-Domain, kein Tracker,
  Egress kostenlos. Ein Bauamt-User wird das schätzen.
- **Google-Suche braucht PNG-Favicons, nicht nur SVG.** Auch wenn moderne
  Browser SVG-Favicons mögen, liest der Googlebot bevorzugt PNG-Varianten
  in mehreren Größen (16/32/48/96/192). Zusätzlich muss das
  `Organization`-JSON-LD ein **quadratisches** `logo` referenzieren —
  ein Open-Graph-Banner taugt da nicht. Sichtbarer Favicon in den
  Suchergebnissen kann nach Anpassung 1–4 Wochen brauchen
  (separater Cache als das Knowledge Panel).
- **Branch-Merge-Reihenfolge:** User merged PR auf GitHub manuell,
  bestätigt dann im Chat („gemergt") — erst dann lokalen Branch löschen.
  Vorzeitiges `git branch -d` schlägt als „not yet merged to HEAD" fehl,
  wenn der Merge auf GitHub noch nicht abgeschlossen ist.
- **Worktree-Workflow + Dubious-Ownership auf F:.** Das Repo liegt auf
  einem Laufwerk ohne Filesystem-Ownership (NTFS auf externer Platte),
  daher refused git Operations im Worktree mit „dubious ownership".
  Workaround pro Befehl: `git -c safe.directory='<path>' ...` (modifiziert
  globale Config nicht). `gh`-Befehle stolpern genauso → `--repo
  <owner>/<name>` explizit angeben, dann kann gh die Repo-Detection
  überspringen.
- **PRs erst als fertig melden, wenn alle Commits in der Branch sind.**
  Folgen noch Commits, die PR als Draft führen und erst danach auf
  „ready for review“ stellen; sonst merged Alexander womöglich einen
  Teilstand. Ging ein Commit verloren: revert-of-revert plus cherry-pick
  des verlorenen Commits über eine neue PR.

Rückblick ohne Fallstrick-Charakter (SDD, Video, Animationen, A11y-Muster, Portrait-Pipeline): `../anleitungen/website-historie.md`.

/**
 * Sicherheits-Header fuer jede Antwort des Workers.
 *
 * - HSTS ohne includeSubDomains und ohne preload: die Subdomains sind nicht geprueft.
 * - Rahmenschutz DENY / frame-ancestors 'none': die Seite bettet weder sich selbst
 *   noch fremde Seiten per <iframe> ein (Grep ueber seite/, src/, public/, 21.12.2026).
 *   Kommt eine eigene Einbettung dazu: SAMEORIGIN und frame-ancestors 'self'.
 * - Permissions-Policy: die Seite nutzt weder Kamera noch Mikrofon noch Standort.
 * - CSP bewusst ohne script-src/default-src: die Seiten haben Inline-Skripte,
 *   eine volle CSP ist ein eigener Schritt. object-src 'none' gilt, solange
 *   nirgends <object> oder <embed> steht.
 */
export const SICHERHEITS_HEADER: ReadonlyArray<readonly [string, string]> = [
  ["Strict-Transport-Security", "max-age=31536000"],
  ["X-Content-Type-Options", "nosniff"],
  ["Referrer-Policy", "strict-origin-when-cross-origin"],
  ["Permissions-Policy", "camera=(), microphone=(), geolocation=()"],
  ["X-Frame-Options", "DENY"],
  ["Content-Security-Policy", "frame-ancestors 'none'; base-uri 'self'; object-src 'none'"],
];

/**
 * Haengt die Sicherheits-Header an. Antworten des Asset-Resolvers und von
 * Response.redirect haben unveraenderliche Header, deshalb eine neue Antwort
 * mit kopierten Headern; Status, Inhalt und die uebrigen Header bleiben.
 */
export function mitSicherheitsHeadern(res: Response): Response {
  const neu = new Response(res.body, res);
  for (const [name, wert] of SICHERHEITS_HEADER) {
    neu.headers.set(name, wert);
  }
  return neu;
}

/**
 * Fasst mehrfache Schraegstriche zusammen und nimmt den Schraegstrich am Ende weg.
 * Der URL-Parser hat Backslashes, Tabs und Punkt-Segmente zu diesem Zeitpunkt
 * schon aufgeloest ("/\example.com" und "/.//example.com" kommen als
 * "//example.com" an); Prozent-Formen ("%2F", "%5C") laesst er stehen.
 */
export function saubererPfad(pathname: string): string {
  const einfach = pathname.replace(/\/{2,}/g, "/");
  return einfach.length > 1 ? einfach.replace(/\/$/, "") : einfach;
}

/**
 * Ziel auf dem Ursprung der Anfrage, mit ihrer Abfrage. Der Pfad wird an den
 * Ursprung gehaengt und nicht als Bezug aufgeloest: new URL("//example.com", url)
 * waere eine fremde Adresse.
 */
export function zielAufUrsprung(url: URL, pfad: string): URL {
  return new URL(url.origin + pfad + url.search);
}

/**
 * 301 auf das Ziel, aber nur, wenn es auf dem erlaubten Ursprung liegt.
 * Sonst null: der Aufrufer antwortet dann mit 404 statt weiterzuleiten.
 */
export function sichereUmleitung(ziel: URL, erlaubterUrsprung: string): Response | null {
  if (ziel.origin !== erlaubterUrsprung) return null;
  return Response.redirect(ziel.toString(), 301);
}

/**
 * Pruefung am Ausgang fuer jede Weiterleitung, auch die des Asset-Resolvers
 * (er antwortet auf "%2F"-Formen mit 307 und einem Pfad als Location).
 * Die Location wird so aufgeloest, wie es der Browser taete: "//example.com"
 * und "/\example.com" sind dann fremde Adressen. false = nicht ausliefern.
 */
export function weiterleitungBleibtEigen(
  res: Response,
  url: URL,
  erlaubteUrspruenge: readonly string[],
): boolean {
  if (res.status < 300 || res.status > 399) return true;
  const ort = res.headers.get("Location");
  if (ort === null) return true;
  try {
    return erlaubteUrspruenge.includes(new URL(ort, url).origin);
  } catch {
    return false;
  }
}

// Tests für worker/index.ts. Aufruf: npm test (node --test, ohne Abhängigkeiten).
// Node entfernt die TypeScript-Typen beim Laden selbst (ab Node 22.18 / 23.6).
import { test } from "node:test";
import assert from "node:assert/strict";

import worker from "../worker/index.ts";

const BASIS = "https://flaechenklar.de";

const ERWARTETE_HEADER = {
  "strict-transport-security": "max-age=31536000",
  "x-content-type-options": "nosniff",
  "referrer-policy": "strict-origin-when-cross-origin",
  "permissions-policy": "camera=(), microphone=(), geolocation=()",
  "x-frame-options": "DENY",
  "content-security-policy": "frame-ancestors 'none'; base-uri 'self'; object-src 'none'",
};

const VIDEO = new Uint8Array(100).map((_, i) => i);

/** Weiterleitungen, die der Resolver-Ersatz von sich aus liefert: Pfad -> Location. */
const RESOLVER_ZIELE = new Map([
  ["/r/pfad", "/demo"],
  ["/r/prozent", "/%5Cexample.com"],
  ["/r/kanonisch", "https://flaechenklar.de/demo"],
  ["/r/fremd-1", "//example.com/"],
  ["/r/fremd-2", "/\\example.com"],
  ["/r/fremd-3", "https://example.com/"],
  ["/r/fremd-4", "\\\\example.com"],
  ["/r/fremd-5", "/\t/example.com"],
  ["/r/fremd-6", "http://flaechenklar.de.example.com/"],
  ["/r/kaputt", "https://"],
]);

/** Ersatz für den Asset-Resolver. Merkt sich jede Anfrage, die bei ihm ankommt. */
function assets() {
  const anfragen = [];
  return {
    anfragen,
    async fetch(request) {
      anfragen.push(request);
      const pfad = new URL(request.url).pathname;
      if (pfad === "/" || pfad === "/demo") {
        return new Response("<!doctype html><title>Seite</title>", {
          status: 200,
          headers: {
            "Content-Type": "text/html; charset=utf-8",
            "Cache-Control": "public, max-age=0, must-revalidate",
            ETag: '"abc"',
          },
        });
      }
      if (pfad === "/assets/film.mp4") {
        return new Response(VIDEO, {
          status: 200,
          headers: {
            "Content-Type": "video/mp4",
            "Cache-Control": "public, max-age=31536000, immutable",
          },
        });
      }
      if (pfad === "/resolver-leitet-um") {
        // Response.redirect liefert unveränderliche Header, wie der echte Resolver.
        return Response.redirect(`${BASIS}/demo`, 307);
      }
      if (RESOLVER_ZIELE.has(pfad)) {
        return new Response(null, { status: 307, headers: { Location: RESOLVER_ZIELE.get(pfad) } });
      }
      if (pfad === "/unveraendert") {
        return new Response(null, { status: 304, headers: { ETag: '"abc"' } });
      }
      return new Response("<!doctype html><title>Nicht gefunden</title>", {
        status: 404,
        headers: { "Content-Type": "text/html; charset=utf-8" },
      });
    },
  };
}

async function hole(adresse, init) {
  const env = { ASSETS: assets() };
  const res = await worker.fetch(new Request(adresse, init), env);
  return { res, anfragen: env.ASSETS.anfragen };
}

function pruefeHeader(res, hinweis) {
  for (const [name, wert] of Object.entries(ERWARTETE_HEADER)) {
    assert.equal(res.headers.get(name), wert, `${hinweis}: ${name}`);
  }
}

// ---------------------------------------------------------------------------
// Was der URL-Parser aus den Angriffsformen macht (Befund, kein Worker-Code)
// ---------------------------------------------------------------------------

test("URL-Parser: Backslash wird zum Schrägstrich, Prozent-Formen bleiben stehen", () => {
  const pfad = (roh) => new URL(BASIS + roh).pathname;
  assert.equal(pfad("//example.com/"), "//example.com/");
  assert.equal(pfad("/\\example.com/"), "//example.com/");
  assert.equal(pfad("/\\\\example.com"), "///example.com");
  assert.equal(pfad("/.//example.com/"), "//example.com/");
  assert.equal(pfad("/%2e//example.com/"), "//example.com/");
  assert.equal(pfad("/\t/example.com/"), "//example.com/");
  assert.equal(pfad("/%5Cexample.com/"), "/%5Cexample.com/");
  assert.equal(pfad("/%2F%2Fexample.com/"), "/%2F%2Fexample.com/");
  // Der Kern des Fehlers: ein Pfad mit zwei Schrägstrichen ist als Bezug eine fremde Adresse.
  assert.equal(new URL("//example.com", BASIS + "/").origin, "https://example.com");
  // Die Prozent-Formen bleiben als Bezug auf derselben Domain.
  assert.equal(new URL("/%5Cexample.com", BASIS + "/").origin, BASIS);
  assert.equal(new URL("/%2F%2Fexample.com", BASIS + "/").origin, BASIS);
});

// ---------------------------------------------------------------------------
// Fix 1: keine offene Weiterleitung
// ---------------------------------------------------------------------------

const FREMD = [
  ["//example.com/", "/example.com"],
  ["//example.com", "/example.com"],
  ["///example.com", "/example.com"],
  ["///example.com/", "/example.com"],
  ["////example.com//", "/example.com"],
  ["//example.com/pfad?x=1", "/example.com/pfad?x=1"],
  ["//example.com/pfad/?x=1", "/example.com/pfad?x=1"],
  ["//example.com//pfad//", "/example.com/pfad"],
  ["/\\example.com/", "/example.com"],
  ["/\\example.com", "/example.com"],
  ["/\\/example.com/", "/example.com"],
  ["/\\\\example.com/", "/example.com"],
  ["/.//example.com/", "/example.com"],
  ["/%2e//example.com/", "/example.com"],
  ["/\t/example.com/", "/example.com"],
  ["//example.com/index.html", "/example.com/index.html"],
  ["//example.com%2F", "/example.com%2F"],
  ["//example.com@evil.example/", "/example.com@evil.example"],
];

for (const [roh, sauber] of FREMD) {
  test(`offene Weiterleitung: ${JSON.stringify(roh)} bleibt auf der eigenen Domain`, async () => {
    const { res, anfragen } = await hole(BASIS + roh);
    assert.equal(res.status, 301);
    const ort = res.headers.get("Location");
    assert.equal(new URL(ort).origin, BASIS, `Location zeigt auf fremden Host: ${ort}`);
    assert.equal(ort, BASIS + sauber);
    assert.equal(anfragen.length, 0, "der Resolver darf den unsauberen Pfad nicht sehen");
  });
}

const PROZENT = [
  ["/%5Cexample.com/", "/%5Cexample.com"],
  ["/%5C%5Cexample.com/", "/%5C%5Cexample.com"],
  ["/%2F%2Fexample.com/", "/%2F%2Fexample.com"],
  ["/%2f%2fexample.com/", "/%2f%2fexample.com"],
  ["/%2Fexample.com/", "/%2Fexample.com"],
];

for (const [roh, sauber] of PROZENT) {
  test(`Prozent-Form: ${roh} leitet nur auf die eigene Domain`, async () => {
    const { res } = await hole(BASIS + roh);
    assert.equal(res.status, 301);
    const ort = res.headers.get("Location");
    assert.equal(new URL(ort).origin, BASIS);
    assert.equal(ort, BASIS + sauber);
  });

  test(`Prozent-Form: ${sauber} ohne Schrägstrich am Ende geht an den Resolver (404)`, async () => {
    const { res, anfragen } = await hole(BASIS + sauber);
    assert.equal(res.status, 404);
    assert.equal(res.headers.get("Location"), null);
    assert.equal(anfragen.length, 1);
  });
}

test("mehrfache Schrägstriche im Pfad werden zusammengefasst", async () => {
  for (const [roh, sauber] of [
    ["//", "/"],
    ["///", "/"],
    ["//demo", "/demo"],
    ["/demo//", "/demo"],
    ["//demo//?x=1", "/demo?x=1"],
    ["/a//b", "/a/b"],
    ["/assets//film.mp4", "/assets/film.mp4"],
    ["//tour", "/tutorial"],
    ["//demo.html", "/demo"],
  ]) {
    const { res } = await hole(BASIS + roh);
    assert.equal(res.status, 301, roh);
    assert.equal(res.headers.get("Location"), BASIS + sauber, roh);
  }
});

test("Abfrage mit fremder Adresse ändert das Ziel nicht", async () => {
  const { res } = await hole(`${BASIS}/demo/?weiter=//example.com/&u=https://example.com`);
  assert.equal(res.status, 301);
  const ort = new URL(res.headers.get("Location"));
  assert.equal(ort.origin, BASIS);
  assert.equal(ort.pathname, "/demo");
  assert.equal(ort.search, "?weiter=//example.com/&u=https://example.com");
});

test("zweite Sicherung: sichereUmleitung leitet nie auf einen fremden Ursprung", async () => {
  const { sichereUmleitung } = await import("../worker/sicherheit.ts");
  for (const fremd of [
    "https://example.com/",
    "https://example.com/demo",
    "http://flaechenklar.de/demo",
    "https://www.flaechenklar.de/demo",
    "https://flaechenklar.de.example.com/",
    "https://flaechenklar.de:8443/demo",
    "https://flaechenklar.de@example.com/",
  ]) {
    assert.equal(sichereUmleitung(new URL(fremd), BASIS), null, fremd);
  }
  const res = sichereUmleitung(new URL(`${BASIS}/demo?x=1`), BASIS);
  assert.ok(res instanceof Response);
  assert.equal(res.status, 301);
  assert.equal(res.headers.get("Location"), `${BASIS}/demo?x=1`);
});

test("zweite Sicherung: zielAufUrsprung baut das Ziel ohne Bezugsauflösung", async () => {
  const { zielAufUrsprung } = await import("../worker/sicherheit.ts");
  const url = new URL(`${BASIS}/irgendwas?x=1`);
  // Selbst ein Pfad mit zwei Schrägstrichen kann den Host nicht wechseln.
  for (const pfad of ["//example.com", "/\\example.com", "/demo", "/"]) {
    assert.equal(zielAufUrsprung(url, pfad).origin, BASIS, pfad);
  }
  assert.equal(zielAufUrsprung(url, "/demo").toString(), `${BASIS}/demo?x=1`);
});

test("Ausgang: Weiterleitung des Resolvers auf die eigene Domain geht durch", async () => {
  for (const pfad of ["/r/pfad", "/r/prozent", "/r/kanonisch"]) {
    const { res } = await hole(BASIS + pfad);
    assert.equal(res.status, 307, pfad);
    assert.equal(res.headers.get("Location"), RESOLVER_ZIELE.get(pfad), pfad);
    pruefeHeader(res, pfad);
  }
  // Auch lokal (anderer Ursprung als die Live-Domain) bleibt der Pfad erlaubt.
  const { res } = await hole("http://localhost:8787/r/pfad");
  assert.equal(res.status, 307);
  assert.equal(res.headers.get("Location"), "/demo");
});

test("Ausgang: Weiterleitung des Resolvers auf einen fremden Host wird zu 404", async () => {
  for (const pfad of ["/r/fremd-1", "/r/fremd-2", "/r/fremd-3", "/r/fremd-4", "/r/fremd-5", "/r/fremd-6", "/r/kaputt"]) {
    const { res } = await hole(BASIS + pfad);
    assert.equal(res.status, 404, `${pfad} -> ${RESOLVER_ZIELE.get(pfad)}`);
    assert.equal(res.headers.get("Location"), null, pfad);
    pruefeHeader(res, pfad);
  }
});

// ---------------------------------------------------------------------------
// Host-Weiterleitung (www -> ohne www, http -> https)
// ---------------------------------------------------------------------------

test("www leitet auf die Domain ohne www, Pfad und Abfrage bleiben", async () => {
  const { res, anfragen } = await hole("https://www.flaechenklar.de/demo?x=1");
  assert.equal(res.status, 301);
  assert.equal(res.headers.get("Location"), `${BASIS}/demo?x=1`);
  assert.equal(anfragen.length, 0);
});

test("WWW in Großbuchstaben leitet ebenso um", async () => {
  const { res } = await hole("https://WWW.FlaechenKlar.de/");
  assert.equal(res.status, 301);
  assert.equal(res.headers.get("Location"), `${BASIS}/`);
});

test("http leitet auf https", async () => {
  const { res } = await hole("http://flaechenklar.de/tutorial");
  assert.equal(res.status, 301);
  assert.equal(res.headers.get("Location"), `${BASIS}/tutorial`);
});

test("http://www leitet in einem Schritt auf https ohne www", async () => {
  const { res } = await hole("http://www.flaechenklar.de/");
  assert.equal(res.status, 301);
  assert.equal(res.headers.get("Location"), `${BASIS}/`);
});

test("Host-Weiterleitung nimmt einen fremden Port nicht mit", async () => {
  for (const adresse of ["http://flaechenklar.de:8080/demo", "https://www.flaechenklar.de:8443/demo"]) {
    const { res } = await hole(adresse);
    assert.equal(res.status, 301, adresse);
    assert.equal(res.headers.get("Location"), `${BASIS}/demo`, adresse);
  }
});

test("localhost über http wird nicht auf https gezwungen", async () => {
  const { res, anfragen } = await hole("http://localhost:8787/demo");
  assert.equal(res.status, 200);
  assert.equal(anfragen.length, 1);
});

test("Host-Weiterleitung landet auch mit fremdem Host im Pfad nur auf flaechenklar.de", async () => {
  for (const roh of [
    "//example.com/",
    "///example.com",
    "/\\example.com/",
    "/%5Cexample.com/",
    "/%2F%2Fexample.com/",
    "//example.com/pfad?x=1",
  ]) {
    for (const start of ["https://www.flaechenklar.de", "http://flaechenklar.de", "http://www.flaechenklar.de"]) {
      const { res } = await hole(start + roh);
      assert.equal(res.status, 301, start + roh);
      const ort = new URL(res.headers.get("Location"));
      assert.equal(ort.origin, BASIS, `${start + roh} -> ${ort}`);
    }
  }
});

// ---------------------------------------------------------------------------
// Bestehende Weiterleitungen bleiben
// ---------------------------------------------------------------------------

test("bestehende Weiterleitungen: .html, Schrägstrich am Ende, alte Adressen", async () => {
  for (const [roh, sauber] of [
    ["/demo.html", "/demo"],
    ["/tutorial.html", "/tutorial"],
    ["/versionen.html", "/versionen"],
    ["/impressum.html", "/impressum"],
    ["/datenschutz.html", "/datenschutz"],
    ["/ki.html", "/ki"],
    ["/demo.html?x=1&y=2", "/demo?x=1&y=2"],
    ["/demo/", "/demo"],
    ["/demo/?x=1", "/demo?x=1"],
    ["/demo.html/", "/demo"],
    ["/unbekannt/", "/unbekannt"],
    ["/a/b/", "/a/b"],
    ["/tour", "/tutorial"],
    ["/tour/", "/tutorial"],
    ["/tour?x=1", "/tutorial?x=1"],
    ["/index.html", "/"],
    ["/index", "/"],
  ]) {
    const { res, anfragen } = await hole(BASIS + roh);
    assert.equal(res.status, 301, roh);
    assert.equal(res.headers.get("Location"), BASIS + sauber, roh);
    assert.equal(anfragen.length, 0, roh);
  }
});

test("saubere Adressen gehen ohne Weiterleitung an den Resolver", async () => {
  for (const [pfad, status] of [
    ["/", 200],
    ["/demo", 200],
    ["/demo?x=1", 200],
    ["/unbekannt", 404],
    ["/unbekannt.html", 404],
    ["/a/b.html", 404],
  ]) {
    const { res, anfragen } = await hole(BASIS + pfad);
    assert.equal(res.status, status, pfad);
    assert.equal(res.headers.get("Location"), null, pfad);
    assert.equal(anfragen.length, 1, pfad);
    assert.equal(anfragen[0].url, BASIS + pfad, pfad);
  }
});

test("/404 und /404.html fragen den Resolver nach einer Seite, die es nicht gibt", async () => {
  for (const pfad of ["/404", "/404.html", "/404/"]) {
    const { res, anfragen } = await hole(BASIS + pfad);
    if (pfad === "/404/") {
      assert.equal(res.status, 301);
      assert.equal(res.headers.get("Location"), `${BASIS}/404`);
      continue;
    }
    assert.equal(res.status, 404, pfad);
    assert.equal(new URL(anfragen[0].url).pathname, "/__keine-seite__", pfad);
  }
});

// ---------------------------------------------------------------------------
// Fix 2: Sicherheits-Header an jeder Antwort
// ---------------------------------------------------------------------------

test("Sicherheits-Header: Seite (200)", async () => {
  const { res } = await hole(`${BASIS}/demo`);
  assert.equal(res.status, 200);
  pruefeHeader(res, "200");
});

test("Sicherheits-Header: unbekannter Pfad (404)", async () => {
  const { res } = await hole(`${BASIS}/gibt-es-nicht`);
  assert.equal(res.status, 404);
  pruefeHeader(res, "404");
});

test("Sicherheits-Header: /404", async () => {
  const { res } = await hole(`${BASIS}/404`);
  assert.equal(res.status, 404);
  pruefeHeader(res, "/404");
});

test("Sicherheits-Header: Weiterleitungen des Workers (301)", async () => {
  for (const adresse of [
    `${BASIS}/demo.html`,
    `${BASIS}/demo/`,
    `${BASIS}/tour`,
    `${BASIS}//example.com/`,
    "https://www.flaechenklar.de/",
    "http://flaechenklar.de/",
  ]) {
    const { res } = await hole(adresse);
    assert.equal(res.status, 301, adresse);
    assert.ok(res.headers.get("Location"), adresse);
    pruefeHeader(res, adresse);
  }
});

test("Sicherheits-Header: Weiterleitung des Resolvers (307, unveränderliche Header)", async () => {
  const { res } = await hole(`${BASIS}/resolver-leitet-um`);
  assert.equal(res.status, 307);
  assert.equal(res.headers.get("Location"), `${BASIS}/demo`);
  pruefeHeader(res, "307");
});

test("Sicherheits-Header: 304 ohne Inhalt", async () => {
  const { res } = await hole(`${BASIS}/unveraendert`, { headers: { "If-None-Match": '"abc"' } });
  assert.equal(res.status, 304);
  assert.equal(res.headers.get("ETag"), '"abc"');
  pruefeHeader(res, "304");
});

test("Sicherheits-Header: HEAD-Anfrage", async () => {
  const { res } = await hole(`${BASIS}/demo`, { method: "HEAD" });
  assert.equal(res.status, 200);
  pruefeHeader(res, "HEAD");
});

test("Sicherheits-Header: Video ganz (200), Teil (206) und unerfüllbar (416)", async () => {
  const ganz = await hole(`${BASIS}/assets/film.mp4`);
  assert.equal(ganz.res.status, 200);
  pruefeHeader(ganz.res, "mp4 200");

  const teil = await hole(`${BASIS}/assets/film.mp4`, { headers: { Range: "bytes=0-9" } });
  assert.equal(teil.res.status, 206);
  pruefeHeader(teil.res, "mp4 206");

  const daneben = await hole(`${BASIS}/assets/film.mp4`, { headers: { Range: "bytes=500-" } });
  assert.equal(daneben.res.status, 416);
  pruefeHeader(daneben.res, "mp4 416");
});

test("HSTS ohne includeSubDomains und ohne preload, CSP ohne script-src/default-src", async () => {
  const { res } = await hole(`${BASIS}/`);
  const hsts = res.headers.get("Strict-Transport-Security");
  assert.equal(hsts, "max-age=31536000");
  assert.doesNotMatch(hsts, /includeSubDomains|preload/i);
  const csp = res.headers.get("Content-Security-Policy");
  assert.doesNotMatch(csp, /script-src|default-src|style-src/);
});

test("Header der Seite bleiben erhalten: Content-Type, Cache-Control, ETag, Inhalt", async () => {
  const { res } = await hole(`${BASIS}/demo`);
  assert.equal(res.headers.get("Content-Type"), "text/html; charset=utf-8");
  assert.equal(res.headers.get("Cache-Control"), "public, max-age=0, must-revalidate");
  assert.equal(res.headers.get("ETag"), '"abc"');
  assert.equal(await res.text(), "<!doctype html><title>Seite</title>");
});

test("404 des Resolvers behält Content-Type und Inhalt", async () => {
  const { res } = await hole(`${BASIS}/gibt-es-nicht`);
  assert.equal(res.headers.get("Content-Type"), "text/html; charset=utf-8");
  assert.equal(await res.text(), "<!doctype html><title>Nicht gefunden</title>");
});

// ---------------------------------------------------------------------------
// Range-Anfragen auf die Videos
// ---------------------------------------------------------------------------

test("Video ohne Range: 200, ganze Datei, Accept-Ranges", async () => {
  const { res, anfragen } = await hole(`${BASIS}/assets/film.mp4`);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("Accept-Ranges"), "bytes");
  assert.equal(res.headers.get("Content-Type"), "video/mp4");
  assert.equal(res.headers.get("Cache-Control"), "public, max-age=31536000, immutable");
  assert.deepEqual(new Uint8Array(await res.arrayBuffer()), VIDEO);
  assert.equal(anfragen[0].headers.get("Range"), null);
});

test("Video mit Range: 206 mit dem richtigen Ausschnitt", async () => {
  for (const [range, von, bis] of [
    ["bytes=0-9", 0, 9],
    ["bytes=10-19", 10, 19],
    ["bytes=90-", 90, 99],
    ["bytes=-10", 90, 99],
    ["bytes=95-500", 95, 99],
    ["bytes=0-0", 0, 0],
    ["bytes=-500", 0, 99],
  ]) {
    const { res, anfragen } = await hole(`${BASIS}/assets/film.mp4`, { headers: { Range: range } });
    assert.equal(res.status, 206, range);
    assert.equal(res.headers.get("Content-Range"), `bytes ${von}-${bis}/100`, range);
    assert.equal(res.headers.get("Content-Length"), String(bis - von + 1), range);
    assert.equal(res.headers.get("Accept-Ranges"), "bytes", range);
    assert.equal(res.headers.get("Content-Type"), "video/mp4", range);
    assert.equal(res.headers.get("Cache-Control"), "public, max-age=31536000, immutable", range);
    assert.deepEqual(new Uint8Array(await res.arrayBuffer()), VIDEO.slice(von, bis + 1), range);
    assert.equal(anfragen[0].headers.get("Range"), null, "Range darf nicht beim Resolver ankommen");
  }
});

test("Video mit unerfüllbarer Range: 416 mit Content-Range", async () => {
  for (const range of ["bytes=100-", "bytes=500-600", "bytes=50-40"]) {
    const { res } = await hole(`${BASIS}/assets/film.mp4`, { headers: { Range: range } });
    assert.equal(res.status, 416, range);
    assert.equal(res.headers.get("Content-Range"), "bytes */100", range);
    assert.equal((await res.arrayBuffer()).byteLength, 0, range);
  }
});

test("Video mit unlesbarer Range oder HEAD: 200 statt 206", async () => {
  for (const init of [
    { headers: { Range: "bytes=-" } },
    { headers: { Range: "zeilen=0-9" } },
    { headers: { Range: "bytes=0-9,20-29" } },
    { method: "HEAD", headers: { Range: "bytes=0-9" } },
  ]) {
    const { res } = await hole(`${BASIS}/assets/film.mp4`, init);
    assert.equal(res.status, 200, JSON.stringify(init));
    assert.equal(res.headers.get("Accept-Ranges"), "bytes");
  }
});

test("fehlendes Video: 404 des Resolvers bleibt 404, kein 206", async () => {
  const { res } = await hole(`${BASIS}/assets/fehlt.mp4`, { headers: { Range: "bytes=0-9" } });
  assert.equal(res.status, 404);
  pruefeHeader(res, "mp4 404");
});

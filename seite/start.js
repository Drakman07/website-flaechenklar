// Seitenlogik ohne 3D: Preiswähler, Kundenliste, Versionsangabe, Register der Ablage.
// Alle Zahlen kommen aus assets/daten.js (erzeugt aus preise.ts, kundenkarte.json, versionen.ts).
(() => {
  const D = window.FK_DATEN;
  const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

  // ---------- Preise: gültig ist die letzte Liste, deren Stichtag erreicht ist (Regel wie auf der Live-Seite)
  const heute = new Date();
  const stichtag = (iso) => { const t = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || ""); return t ? new Date(+t[1], +t[2] - 1, +t[3]) : new Date(0); };
  const liste = D.preislisten.filter((l) => !l.gueltigAb || heute >= stichtag(l.gueltigAb)).pop();
  const steuer = liste.preiseSind === "brutto"
    ? "Preisliste ab 01.01.2027: Endpreise einschließlich " + liste.umsatzsteuerProzent + " % USt."
    : "Als Kleinunternehmer nach § 19 UStG weise ich für Leistungen bis 31.12.2026 keine Umsatzsteuer aus. Ab 01.01.2027 bin ich umsatzsteuerpflichtig: Bei Vertragsschluss ab dem 10.12.2026 beginnt die Wartung am 01.01. des Folgejahres und wird nach der dann gültigen Preisliste einschließlich 19 % USt berechnet.";
  const klassen = document.getElementById("klassen");
  const preis = document.getElementById("preis");
  const vKlassen = document.getElementById("v-klassen");
  const vorlage = document.getElementById("vorlage");
  const vModul = document.getElementById("v-modul");
  const alle = (sel) => [...vorlage.querySelectorAll(sel)];
  // Beschriftung wie auf der Live-Seite und im Demo-Formular: „3.000 bis 8.000“
  const klasseText = (p) => p.einwohner.replace(/\s*[–-]\s*/, " bis ");
  const vSteuer = liste.preiseSind === "brutto" ? "einschließlich " + liste.umsatzsteuerProzent + " % USt" : "netto";
  document.getElementById("v-fussnote").textContent = liste.preiseSind === "brutto"
    ? "Preisliste ab 01.01.2027. Alle Beträge sind Endpreise einschließlich " + liste.umsatzsteuerProzent + " % USt." : steuer;
  // Preiswähler im Schluss und Sitzungsvorlage zeigen dieselbe Klasse (wie auf der Live-Seite)
  const zeige = (i) => {
    const p = liste.stufen[i];
    [klassen, vKlassen].forEach((g) => g.querySelectorAll("button").forEach((b, j) => b.setAttribute("aria-pressed", String(i === j))));
    alle('[data-v="liste"], [data-v="preis-liste"]').forEach((e) => { e.hidden = !!p.aufAnfrage; });
    alle('[data-v="einzeln"], [data-v="preis-einzeln"]').forEach((e) => { e.hidden = !p.aufAnfrage; });
    if (!p.aufAnfrage) {
      const werte = { klasse: klasseText(p) + " Einwohner", auf: p.einmalig, bes: p.bescheidModul, "war-auf": p.wartung, war: p.wartungMitModul, steuer: vSteuer };
      Object.keys(werte).forEach((k) => alle('[data-v="' + k + '"]').forEach((e) => { e.textContent = werte[k]; }));
    }
    preis.innerHTML = p.aufAnfrage
      ? '<p class="anfrage"><b>Preis auf Anfrage.</b> Für Kommunen über 30.000 Einwohner erstelle ich ein Einzelangebot.</p>'
      : '<table class="preise"><tbody>' +
        "<tr><td>Aufmaßmodul, einmalig</td><td>" + esc(p.einmalig) + "</td></tr>" +
        "<tr><td>Bescheidmodul dazu</td><td>" + esc(p.bescheidModul) + "</td></tr>" +
        "<tr><td>Wartung je Jahr, nur Aufmaßmodul</td><td>" + esc(p.wartung) + "</td></tr>" +
        "<tr><td>Wartung je Jahr, mit Bescheidmodul</td><td>" + esc(p.wartungMitModul) + "</td></tr>" +
        "</tbody></table>";
    preis.insertAdjacentHTML("beforeend", '<p class="steuer">' + esc(steuer) + "</p>");
  };
  liste.stufen.forEach((p, i) => {
    [klassen, vKlassen].forEach((g) => {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = p.einwohner;
      // erst eine echte Wahl gibt die Klasse an die Demo-Anfrage weiter, die Voreinstellung nicht
      b.addEventListener("click", () => {
        zeige(i);
        document.querySelectorAll('a.knopf[href^="/demo"]').forEach((a) => { a.href = "/demo?klasse=" + encodeURIComponent(klasseText(p)); }); // Bau-Skript macht aus demo.html /demo
      });
      g.appendChild(b);
    });
  });
  zeige(Math.min(1, liste.stufen.length - 1));

  // ---------- Sitzungsvorlage: Bescheidmodul, Gremium, Kopie und Word-Datei (Ablauf wie auf der Live-Seite)
  const modul = () => {
    alle('[data-v="mod"]').forEach((e) => { e.hidden = !vModul.checked; });
    alle('[data-v="ohne-mod"]').forEach((e) => { e.hidden = vModul.checked; });
  };
  vModul.addEventListener("change", modul); modul();
  const gremien = alle("[data-gremium]");
  gremien.forEach((f) => f.addEventListener("input", () => gremien.forEach((g) => { if (g !== f) g.textContent = f.textContent; })));
  // innerText lässt Ausgeblendetes von selbst weg (Klasse über 30.000, Bescheidmodul abgewählt)
  const vorlageTeile = () => {
    const tx = (e) => e.innerText.replace(/\s+/g, " ").trim();
    const gremium = vorlage.querySelector(".beschluss__kopf .feld").textContent.replace(/\s+/g, " ").trim();
    const teile = [{ art: "kopf", text: "Sitzungsvorlage, Gremium: " + gremium }, { art: "titel", text: "Betreff: " + tx(document.getElementById("beschluss-titel")) }];
    alle(".beschluss__punkte > li").forEach((li) => {
      teile.push({ art: "h", text: tx(li.querySelector("h3")) });
      li.querySelectorAll("p").forEach((q) => { if (!q.hidden) teile.push({ art: "p", text: tx(q) }); });
    });
    return teile;
  };
  // RTF öffnet Word ohne Bibliothek und offline. Umlaute als \uN?, Steuerzeichen maskiert.
  const vorlageRtf = () => {
    const maske = (s) => s.replace(/[\\{}]/g, (c) => "\\" + c).replace(/[^\x00-\x7f]/g, (c) => "\\u" + c.charCodeAt(0) + "?");
    const form = { kopf: "\\fs18 ", titel: "\\b\\fs28 ", h: "\\b\\fs24 ", p: "\\fs22 " };
    const koerper = vorlageTeile().map((x) => "{\\pard\\sa200\\sl276\\slmult1" + (x.art === "h" ? "\\sb240" : "") + " " + form[x.art] + maske(x.text) + "\\par}").join("\n");
    return "{\\rtf1\\ansi\\ansicpg1252\\deff0{\\fonttbl{\\f0 Arial;}}\\f0\n" + koerper + "\n}";
  };
  const vStatus = document.getElementById("v-status");
  const melde = (s) => { vStatus.textContent = s; };
  document.getElementById("v-kopieren").addEventListener("click", () => {
    const text = vorlageTeile().map((x) => x.text).join("\n\n") + "\n";
    const notweg = () => {
      const ta = document.createElement("textarea"); ta.value = text; ta.setAttribute("readonly", "");
      ta.style.position = "fixed"; ta.style.opacity = "0"; document.body.appendChild(ta); ta.select();
      let ok = false; try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
      document.body.removeChild(ta);
      melde(ok ? "Text kopiert." : "Kopieren nicht möglich. Bitte den Text im Blatt markieren.");
    };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(() => melde("Text kopiert."), notweg);
    else notweg();
  });
  document.getElementById("v-word").addEventListener("click", () => {
    const url = URL.createObjectURL(new Blob([vorlageRtf()], { type: "application/rtf" }));
    const a = document.createElement("a"); a.href = url; a.download = "Sitzungsvorlage-FlaechenKlar.rtf";
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    melde("Word-Datei geladen.");
  });

  // ---------- Kunden (nur echte Einträge aus kundenkarte.json)
  const K = D.kunden;
  const BEZIRKE = ["Oberbayern", "Niederbayern", "Oberpfalz", "Oberfranken", "Mittelfranken", "Unterfranken", "Schwaben"];
  const ZAHLWORT = ["null", "einem", "zwei", "drei", "vier", "fünf", "sechs", "sieben"];
  document.getElementById("kunden-satz").textContent = K.bezirke === 7
    ? "Gemeinden aus allen sieben Regierungsbezirken Bayerns haben FlächenKlar lizenziert. Jede Säule ist eine Gemeinde."
    : "Gemeinden aus " + (ZAHLWORT[K.bezirke] || K.bezirke) + " von sieben Regierungsbezirken Bayerns haben FlächenKlar lizenziert. Jede Säule ist eine Gemeinde.";
  document.getElementById("bilanz").innerHTML =
    "<div><b>" + K.gemeinden + "</b><span>Gemeinden</span></div>" +
    "<div><b>" + K.verwaltungen.length + "</b><span>Verwaltungen</span></div>" +
    "<div><b>" + K.bezirke + " von 7</b><span>Regierungsbezirke</span></div>";
  const anzahl = (n) => n + (n === 1 ? " Gemeinde" : " Gemeinden");
  document.getElementById("kundenliste").innerHTML = BEZIRKE
    .filter((b) => K.verwaltungen.some((v) => v.bezirk === b))
    .map((b) => "<div><dt>" + esc(b) + "</dt>" + K.verwaltungen.filter((v) => v.bezirk === b)
      .map((v) => "<dd>" + esc(v.titel) + " · " + anzahl(v.punkte.length) + (v.punkte.length > 1 ? " (VG)" : "") + "</dd>").join("") + "</div>")
    .join("");
  document.getElementById("kunden-quelle").textContent = "Stand " + K.stand + ". Kartengrundlage: " + D.bayern.quelle + ", vereinfacht.";

  // ---------- Version
  document.getElementById("version").textContent = "Version " + D.version.nummer + " vom " + D.version.datum;

  // ---------- Register der Ablage (Pfeiltasten wie bei Tabs üblich)
  const reiter = [...document.querySelectorAll('.register [role="tab"]')];
  const leiste = document.querySelector(".register");
  const waehle = (r, fokus) => {
    const vorher = leiste.getBoundingClientRect().top;
    reiter.forEach((x) => {
      const an = x === r;
      x.setAttribute("aria-selected", String(an));
      x.tabIndex = an ? 0 : -1;
      document.getElementById(x.getAttribute("aria-controls")).hidden = !an;
    });
    // Reiterleiste bleibt an ihrer Stelle im Fenster, auch wenn das neue Fach anders hoch ist
    const versatz = leiste.getBoundingClientRect().top - vorher;
    if (Math.abs(versatz) > 1) scrollBy({ top: versatz, behavior: "instant" });
    if (fokus) r.focus({ preventScroll: true });
  };
  // Jedes Fach ist mindestens eine Fensterhöhe hoch (seite.css). Solange die Reiterleiste im Bild ist, bleibt darunter
  // genug Seite, der Wechsel muss nicht klemmen, und waehle() hält die Leiste an ihrer Stelle.
  reiter.forEach((r, i) => {
    r.addEventListener("click", () => waehle(r));
    r.addEventListener("keydown", (e) => {
      if (e.key === "ArrowRight") waehle(reiter[(i + 1) % reiter.length], true);
      if (e.key === "ArrowLeft") waehle(reiter[(i - 1 + reiter.length) % reiter.length], true);
    });
  });
  // Direktlinks auf ein Fach, z. B. flaechenklar.de/#sitzungsvorlage: Fach wählen, Ablage ins Bild
  const anker = { funktionen: "r-funktionen", pruefbogen: "r-it", fachfragen: "r-fragen", "vom-entwickler": "r-praxis", sitzungsvorlage: "r-vorlage" };
  const oeffneAnker = () => {
    const r = document.getElementById(anker[location.hash.slice(1)]);
    if (!r) return;
    waehle(r);
    document.getElementById("ablage").scrollIntoView({ behavior: "instant" });
  };
  oeffneAnker();
  addEventListener("hashchange", oeffneAnker);
  // modell.js verschiebt beim Laden noch die Höhe darüber (mobil rund 230 px), danach einmal nachrichten
  addEventListener("load", () => { if (anker[location.hash.slice(1)]) document.getElementById("ablage").scrollIntoView({ behavior: "instant" }); }, { once: true });

  // ---------- In der Ablage: Höhenleiste und Maßkette aus
  const ablage = document.getElementById("ablage");
  new IntersectionObserver(([e]) => document.documentElement.classList.toggle("ist-ablage", e.isIntersecting), { rootMargin: "0px 0px -40% 0px" }).observe(ablage);
  // Kopfleiste hell erst, wenn die Ablage unter ihr angekommen ist, sonst entsteht über dem Navy eine helle Kante
  const kopf = document.querySelector(".kopf");
  let kopfZug = 0;
  const kopfFarbe = () => {
    kopfZug = 0;
    const r = ablage.getBoundingClientRect(), h = kopf.offsetHeight;
    document.documentElement.classList.toggle("kopf-hell", r.top <= h * 0.5 && r.bottom > h * 0.5);
  };
  addEventListener("scroll", () => { if (!kopfZug) kopfZug = requestAnimationFrame(kopfFarbe); }, { passive: true });
  addEventListener("resize", kopfFarbe); kopfFarbe();
})();

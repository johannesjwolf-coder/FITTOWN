# FitTown – Deployment auf Netlify

Netlify liefert nur das **Frontend** (statische Vite-App + PWA). Backend, Datenbank und Realtime laufen bei
Supabase (siehe [SUPABASE_SETUP.md](SUPABASE_SETUP.md)). Ohne Supabase-Variablen läuft die App im **Gastmodus**
(alles Einzelspieler-Gameplay inkl. Minimap, lebendiger Welt, Karriere und Sammelbuch; Online-Menüs erklären,
dass Online-Funktionen nicht eingerichtet sind).

## 1. Build-Konfiguration

Steht in `netlify.toml`:

* Build-Befehl `npm run build` (TypeScript-Prüfung + Vite-Build), Publish-Ordner `dist`, Node 22
* SPA-Redirect `/* → /index.html (200)` – nötig für Auth-Redirects (E-Mail-Bestätigung, Passwort-Reset)
* `sw.js` ohne Cache, gehashte Assets langfristig gecacht, Sicherheits-Header

## 2. Umgebungsvariablen (Netlify)

*Site configuration → Environment variables → Add a variable* (Scope: Builds, alle Deploy-Kontexte):

| Variable | Wert | Öffentlich? |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | `https://<projekt-ref>.supabase.co` | ja (landet im Bundle) |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Publishable Key (`sb_publishable_…`) bzw. „anon public“ Key | ja (durch RLS abgesichert) |

**Niemals** den Secret-/Service-Role-Key als `VITE_…`-Variable eintragen – alles mit `VITE_` ist im Browser
lesbar. Das Frontend benötigt keinen geheimen Schlüssel.

Danach einen neuen Deploy auslösen (*Deploys → Trigger deploy → Deploy site*), damit Vite die Werte einbaut.

## 3. Auth-Redirects bei Supabase eintragen

Supabase Dashboard → *Authentication → URL Configuration*:

* **Site URL:** `https://fittown.netlify.app` (bzw. eigene Domain)
* **Redirect URLs:** `https://fittown.netlify.app`, `https://fittown.netlify.app/**`,
  `https://*--fittown.netlify.app/**` (Deploy Previews), `http://localhost:5173/**`, `http://localhost:4173/**`

Die App sendet als `emailRedirectTo`/`redirectTo` immer `window.location.origin + pathname`, damit Bestätigungs-
und Reset-Links lokal wie auf Netlify funktionieren (PKCE-Flow, `detectSessionInUrl`).

## 4. Deploy

* **Mit Git (empfohlen):** Netlify-Projekt mit dem Repository verbinden → jeder Push auf den Produktionsbranch
  baut neu. Deploy Previews für Pull Requests funktionieren automatisch (Redirect-URL-Muster s. o.).
* **Manuell:** `npm run build` und den Ordner `dist` deployen (Netlify CLI `netlify deploy --prod --dir=dist`
  oder Drag & Drop). Achtung: Bei verbundenem Git ersetzt der nächste Push einen manuellen Deploy.

## 5. Prüfen nach dem Deploy

1. Seite öffnen → Hauptmenü → Konto: „Registrieren“ zeigt das Formular (nicht „nicht eingerichtet“).
2. Registrieren → Bestätigungsmail → Link öffnet die Netlify-Seite und meldet an.
3. Benutzernamen wählen → Spiel starten → HUD zeigt „Online · Welt #1“.
4. Zweiter Browser/Gerät mit anderem Konto → beide sehen sich in der Stadt.

## 6. PWA & Caching

Der Service Worker cached nur statische Spielassets (JS, CSS, HTML, Icons, Schriften). Supabase-Anfragen
(Auth, REST, Realtime) sind Cross-Origin und werden **nicht** gecacht – private Multiplayer-Daten landen nie im
Service-Worker-Cache. Updates werden automatisch aktiviert (`registerType: autoUpdate`).

## 7. Capacitor (später)

Die App nutzt nur Web-APIs (LocalStorage, Web Audio, WebSocket, fetch) und relative Pfade (`base: './'`).
Für iOS/Android: `npm i @capacitor/core @capacitor/cli`, `npx cap init`, `webDir: dist`, Auth-Redirect-URL der
App (Deep Link) zusätzlich bei Supabase eintragen.

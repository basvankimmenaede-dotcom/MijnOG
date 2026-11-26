# Mijn OG

De club-app van Onze Gezellen Honk- & Softbal: agenda en aanwezigheid,
teams, statistieken, coach-tools (incl. swing-analyse), vervoer en
pushmeldingen. Gebouwd met Next.js (App Router) en Supabase, te installeren
als PWA.

## Lokaal draaien

Vereist Node.js 20.9 of nieuwer.

```bash
npm install
cp .env.example .env.local   # en vul de waarden in
npm run dev                  # http://localhost:3000
```

| Commando        | Wat het doet                         |
|-----------------|--------------------------------------|
| `npm run dev`   | Ontwikkelserver                      |
| `npm run build` | Productie-build                      |
| `npm start`     | Productie-build draaien              |
| `npm test`      | Unit tests van de hulpfuncties       |

## Omgevingsvariabelen

Zie [`.env.example`](.env.example). `SUPABASE_SERVICE_ROLE_KEY`,
`VAPID_PRIVATE_KEY` en `CRON_SECRET` zijn geheim en horen alleen in
`.env.local` en in de Vercel-instellingen.

## Projectstructuur

```
app/
  page.js          Hoofdscherm: sessie, data laden, tabbladen
  layout.js        HTML-layout en metadata
  manifest.js      PWA-manifest
  globals.css      Alle styling
  api/             Server-routes
    admin/         Leden beheren (uitnodigen, e-mail/wachtwoord, koppelen)
    auth/login     Inloggen met gebruikersnaam of e-mail
    calendar       Foys-kalenderfeed ophalen en omzetten
    push/          Pushmeldingen (team, coach, staf, herinneringen)
components/        UI per onderdeel
  agenda, attendance, training, lineup, game-stats   Agenda & wedstrijden
  coach, coach-modals, swing                          Coach-dashboard & swing-analyse
  stats, player-profile, team                         Statistieken & spelers
  admin, more, transport, auth, dashboard             Overige schermen
  ui, images                                          Gedeelde bouwstenen
lib/               Logica zonder UI
  supabase.js      Supabase-client
  swing-ai.js      Houdingsanalyse met MediaPipe
  format, people, events, stats, images, push-client   Hulpfuncties
tests/             Unit tests (node:test)
public/            Iconen, afbeeldingen en service worker (sw.js)
```

## Herinneringen (cron)

`/api/push/reminders` verstuurt herinneringen en verwacht de header
`Authorization: Bearer <CRON_SECRET>`.

## Versies

Dependencies staan vast op exacte versies (`package.json` +
`package-lock.json`). Werk ze bewust bij met `npm install <pakket>@<versie>`
en controleer daarna `npm run build` en `npm test`.

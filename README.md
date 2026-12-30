# Komponentenkatalog

Katalog für optische Komponenten mit Suche nach Kennwerten, Vergleich und Freigabe durch eine zweite Person.

Arbeitsprobe mit Mockdaten, Dezember 2026. Next.js 16, React 19, TypeScript, Tailwind CSS 4, shadcn/ui, PostgreSQL, Drizzle
ORM, Better Auth, oRPC, Bun.

![Photodetektoren für das C-Band mit mindestens 40 GHz](docs/trefferliste.png)

## Starten

```sh
docker compose up
```

Der Katalog läuft dann unter http://localhost:3000. Auf der Anmeldeseite gibt es Testkonten für Lesen, Redaktion und
Freigabe.

## Einstieg in den Code

- [`search.ts`](src/catalog/search.ts): Suche, Sortierung und die Trefferzahlen neben den Filtern, eine Abfrage für alle
  Filter zusammen. [`search.test.ts`](tests/db/search.test.ts) rechnet 200 zufällige Filter in TypeScript nach.
- [`units.ts`](src/catalog/units.ts): rechnet Eingaben wie "0,05 THz" um und fragt bei "1.550" nach, ob 1550 oder 1,55
  gemeint ist.
- [`schema/catalog.ts`](src/db/schema/catalog.ts): Tabellen mit Row Level Security für interne Teile, Entwürfe und Preise.
  Tests pro Rolle: [`permissions.test.ts`](tests/db/permissions.test.ts).
- [`0003_permissions.sql`](drizzle/0003_permissions.sql): Freigabe als Funktionen in der Datenbank.
- [`tests/cluster`](tests/cluster/run.sh): Update in einem Kubernetes-Cluster (kind), während laufend Anfragen kommen. Keine
  darf verloren gehen.

Außerdem: [Entscheidungen](docs/entscheidungen.md), [Betrieb auf einem Cluster](docs/betrieb.md)

## Entwickeln

Voraussetzungen: Bun 1.5, Node.js ab 22, Docker

```sh
docker compose up -d database
cp .env.example .env.local
bun install
bun run db:migrate
bun run db:seed
bun run dev
```

| Befehl                              |                                                                |
| ----------------------------------- | -------------------------------------------------------------- |
| `bun run check`                     | Biome und TypeScript                                           |
| `bun run test`                      | Logik und Datenbank                                            |
| `bun run build && bun run test:e2e` | Playwright gegen den gebauten Server, Barrierefreiheit mit axe |
| `bun run bench`                     | Dauer der wichtigsten Abfragen                                 |
| `bun run db:generate`               | Migration aus dem Drizzle-Schema erzeugen                      |

| Ordner                      |                                                       |
| --------------------------- | ----------------------------------------------------- |
| `src/catalog`               | Fachlogik und Abfragen, ohne Next.js und React        |
| `src/db`                    | Schema mit den Zugriffsregeln, Verbindung             |
| `src/server`                | Daten für die Seiten, Server Actions, oRPC, Anmeldung |
| `src/app`, `src/components` | Oberfläche, greift nur über `src/server` auf Daten zu |
| `drizzle`                   | Migrationen                                           |
| `deploy`                    | Rollen in PostgreSQL, Kubernetes                      |

## REST-Schnittstelle

Jede Trefferliste gibt es mit denselben Parametern als JSON: `/?kategorie=modulatoren&bandbreite=50` und
`/api/v1/komponenten?kategorie=modulatoren&bandbreite=50`. Beschreibung unter `/api/v1/openapi.json`.

## Messwerte

12 000 Komponenten, PostgreSQL 16 auf zwei Kernen mit 2,3 GHz, Median aus 40 Durchläufen, mit aktiven Zugriffsregeln:

|                                 | Treffer |  Liste | Zahlen neben den Filtern |
| ------------------------------- | ------: | -----: | -----------------------: |
| ohne Filter                     |  11 412 |  28 ms |                    23 ms |
| eine Kategorie                  |   2 968 |  17 ms |                    24 ms |
| drei Anforderungen              |     312 |  24 ms |                    39 ms |
| Suche "laser 1550"              |     257 |  13 ms |                    14 ms |
| Suche mit Tippfehler "elbfoton" |     982 | 118 ms |                   116 ms |

## Offen

- Oberfläche für Preise, Sichtbarkeit, Kategorien und Hersteller
- Veröffentlichte Teile zurückziehen
- Datenblätter als Datei
- Benachrichtigung bei neuen Freigaben

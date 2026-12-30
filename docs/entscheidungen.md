# Entscheidungen

## Zugriffsregeln in PostgreSQL

Jede Abfrage läuft in einer Transaktion, die als Erstes `app.user_id` setzt ([`actor.ts`](../src/db/actor.ts)). Die Regeln
stehen im Drizzle-Schema bei den Tabellen. Fehlt in einer neuen Abfrage eine Bedingung, liefert PostgreSQL trotzdem nur
Zeilen, die diese Person sehen darf. Ohne Anmeldung sind das die öffentlichen.

Es gibt drei Datenbankrollen: eine für die Katalogabfragen, eine für Better Auth und eine, der die Tabellen gehören und die
nur Migrationen ausführt. Katalogabfragen kommen dadurch nicht an Passwörter und Sitzungen.

Bei 12 000 Teilen kosten die Regeln je nach Filter 2 bis 11 ms pro Abfrage. Gegen gestohlene Zugangsdaten helfen sie nicht,
denn wer sich als Anwendung an der Datenbank anmeldet, kann jede Person angeben.

## Statuswechsel als Funktionen

Mit zwei Update-Regeln, eine für Autoren und eine für Prüfer, gäbe es eine Lücke. PostgreSQL verknüpft Regeln für denselben
Befehl mit ODER, und zwar getrennt für die alte und die neue Zeile. Wer beide Rollen hat, könnte so den eigenen Entwurf
veröffentlichen.

Einreichen, freigeben, zurückgeben und verwerfen sind deshalb Funktionen
([`0003_permissions.sql`](../drizzle/0003_permissions.sql)), und auf die Spalte `status` hat die Anwendung kein
Schreibrecht. Eine Freigabe gilt nur für den Stand, den der Prüfer vor sich hatte. Wurde die Revision inzwischen geändert,
lehnt die Funktion ab.

## Kennwerte als Zeilen

Ein Modulator hat andere Kennwerte als ein Splitter. Als Spalten bräuchte jede neue Kategorie eine Migration, in JSON gäbe
es weder Fremdschlüssel noch CHECKs. Jeder Kennwert ist deshalb eine Zeile mit Minimum, typischem Wert, Maximum und
Messbedingung. Die Abfragen in [`search.ts`](../src/catalog/search.ts) sind dadurch länger.

## Garantierte Werte und Bänder

Gefiltert wird nach garantierten Werten. Nennt ein Datenblatt nur einen typischen, zählt der.

Wer "1530 bis 1565" eingibt, bekommt Teile, die den ganzen Bereich abdecken. Bei einem Band reicht es, wenn das Teil in
dessen Mitte arbeitet: Verstärker für das L-Band hören bei etwa 1610 nm auf, das Band selbst geht bis 1625 nm. Ein Laser
gehört zu dem Band, in dem seine Nennwellenlänge liegt.

## Kein Cache für Treffer

Im Cache liegen nur Kategorien, Kennwerte und Hersteller. Treffer hängen davon ab, wer fragt, und der Cache von Next.js
liegt im Speicher des einzelnen Containers. Nach einer Freigabe würden die anderen noch den alten Stand zeigen.

Die Seitenrahmen sind vorgerendert, der Inhalt kommt nach. Deshalb antwortet auch eine fehlende Seite mit Status 200, und
eine strenge Content-Security-Policy für Skripte ist nicht möglich.

## Server Actions und oRPC

Formulare laufen über Server Actions. oRPC bedient die Vorschläge im Suchfeld und die REST-Schnittstelle. Die Anmeldung mit
Passwort geht direkt an Better Auth, weil Versuche nur dort begrenzt werden.

## Rollen vom Identity Provider

Mit OpenID Connect bestimmen die Gruppen im Identity Provider die Rolle im Katalog. Gelesen werden sie bei der Anmeldung.
Wer eine Gruppe verliert, behält die Rolle bis zum Ende der Sitzung, höchstens zwölf Stunden. Getestet mit
[`oidc-provider`](../tests/e2e/identity-provider.ts), noch nicht mit Keycloak.

## Bun und Node.js

Bun installiert, testet und führt die Skripte aus. Der Server läuft mit Node.js, weil Next.js Cache Components nur dort
unterstützt.

## Updates im laufenden Betrieb

Alte Container laufen nach dem Umschalten fünf Sekunden weiter, weil noch Anfragen ankommen können. Im Cluster-Test ging
trotzdem eine verloren, 30 Sekunden nach dem Umschalten: Next.js wartet beim Beenden auf offene Verbindungen, und eine
ständig benutzte wird nie frei, bis Kubernetes den Container abbricht. [`shutdown.ts`](../src/server/shutdown.ts) lässt
solche Verbindungen jetzt nach der nächsten Antwort schließen.

Alle Versionen brauchen denselben Schlüssel für Server Actions. Sonst lässt sich ein Formular, das vor dem Update geöffnet
wurde, danach nicht mehr abschicken.

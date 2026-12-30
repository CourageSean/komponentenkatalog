# Betrieb

Für Produktion und Staging gilt dasselbe, die Einstellungen stehen in `deploy/kubernetes/production` und
`deploy/kubernetes/staging`. Gebraucht werden ein Cluster mit Ingress-Controller und PostgreSQL ab Version 16.

## Einmal einrichten

1. Datenbank und Rollen anlegen, mit drei eigenen Passwörtern:

   ```sh
   psql -v owner_password=… -v app_password=… -v auth_password=… -f deploy/postgres/roles.sql
   ```

2. In `kustomization.yaml` und `ingress.yaml` Adresse, Identity Provider und die eigene Registry (`newName`) eintragen, die
   Registry auch in `deploy/kubernetes/migration/kustomization.yaml`.

3. Namespace und Secrets anlegen. Das erste Secret bekommt nur der Job für die Migrationen zu sehen. Das Zertifikat erwartet
   der Ingress im Secret `komponentenkatalog-tls`.

   ```sh
   kubectl create namespace komponentenkatalog-production
   kubectl -n komponentenkatalog-production create secret generic komponentenkatalog-owner \
     --from-literal=DATABASE_OWNER_URL=postgres://catalog_owner:…@…/catalog
   kubectl -n komponentenkatalog-production create secret generic komponentenkatalog \
     --from-literal=DATABASE_APP_URL=postgres://catalog_app:…@…/catalog \
     --from-literal=DATABASE_AUTH_URL=postgres://catalog_auth:…@…/catalog \
     --from-literal=BETTER_AUTH_SECRET="$(openssl rand -base64 32)" \
     --from-literal=OIDC_CLIENT_SECRET=…
   kubectl -n komponentenkatalog-production create secret tls komponentenkatalog-tls --cert=… --key=…
   ```

4. Einen Schlüssel für Server Actions erzeugen (`openssl rand -base64 32`) und dort ablegen, wo die Images gebaut werden. Er
   bleibt für alle Versionen gleich.

## Neue Version

```sh
docker build --target app --build-arg VERSION=1.2.0 --secret id=actions-key,env=ACTIONS_KEY -t …/komponentenkatalog:1.2.0 .
docker build --target migrate -t …/komponentenkatalog-migrate:1.2.0 .
docker push …/komponentenkatalog:1.2.0
docker push …/komponentenkatalog-migrate:1.2.0
deploy/rollout.sh production 1.2.0
```

Zuerst laufen die Migrationen, dann werden die Container nacheinander ausgetauscht. Schlägt die Migration fehl, bleibt die
alte Version stehen. Migrationen dürfen nichts entfernen, was die alte Version noch benutzt.

## Konten

Beim ersten Anmelden über den Identity Provider entsteht das Konto. Die Rolle kommt aus dem Claim `groups` im ID-Token:
`katalog-redaktion` darf überarbeiten, `katalog-freigabe` darf freigeben, alle anderen lesen. Beide Gruppen müssen auf der
obersten Ebene liegen. In Keycloak braucht der Client dafür einen Client Scope mit dem Namen `groups`, darin einen Mapper vom
Typ „Group Membership“ mit dem Claim `groups`.

Versuche bei der Anmeldung mit Passwort werden pro Adresse gezählt. Der Proxy davor muss `X-Forwarded-For` selbst setzen und
darf den Wert aus der Anfrage nicht übernehmen.

## Kategorien, Kennwerte, Hersteller

Dafür gibt es keine Oberfläche. Sie stehen in `catalog.category`, `catalog.parameter`, `catalog.parameter_option`,
`catalog.category_parameter` und `catalog.manufacturer`, ein Beispiel ist [`seed.ts`](../scripts/seed.ts). In Listen und
Filtern erscheinen Änderungen nach ein paar Minuten. Damit auch die Suche neue Namen kennt, danach als `catalog_owner`
ausführen:

```sql
select catalog.refresh_search(id) from catalog.component;
```

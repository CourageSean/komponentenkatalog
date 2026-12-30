#!/bin/sh
# expects the images 1.0.0 and 1.1.0 in the cluster, see ci.yml
set -eu
cd "$(dirname "$0")/../.."
kube() { kubectl --namespace komponentenkatalog-staging "$@"; }

kubectl create namespace komponentenkatalog-staging
kube create configmap database --from-file=deploy/postgres/roles.sql --from-file=deploy/postgres/local.sh
kube apply --filename tests/cluster/database.yaml
kube rollout status --timeout=3m deployment/database

kube create secret generic komponentenkatalog-owner \
  --from-literal=DATABASE_OWNER_URL=postgres://catalog_owner:catalog_owner@database/catalog
kube create secret generic komponentenkatalog \
  --from-literal=DATABASE_APP_URL=postgres://catalog_app:catalog_app@database/catalog \
  --from-literal=DATABASE_AUTH_URL=postgres://catalog_auth:catalog_auth@database/catalog \
  --from-literal=BETTER_AUTH_SECRET="$(openssl rand -base64 32)"

deploy/rollout.sh staging 1.0.0
kube apply --filename tests/cluster/seed.yaml
kube wait --for=jsonpath='{.status.phase}'=Succeeded --timeout=1m pod/seed

kube create configmap visitor --from-file=tests/cluster/visitor.mjs
kube apply --filename tests/cluster/visitor.yaml
kube wait --for=condition=Ready --timeout=1m pod/visitor
deploy/rollout.sh staging 1.1.0

exit_code='{.status.containerStatuses[0].state.terminated.exitCode}'
kube wait --for=jsonpath="$exit_code" --timeout=2m pod/visitor
kube logs visitor
exit "$(kube get pod visitor --output=jsonpath="$exit_code")"

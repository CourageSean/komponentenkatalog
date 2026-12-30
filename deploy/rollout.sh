#!/bin/sh
# deploy/rollout.sh <staging|production> <version>
#
# Migrations run while the old version is still serving, so they must not remove anything it uses.
set -eu
environment=$1
version=$2
namespace=komponentenkatalog-$environment
manifests=$(dirname "$0")/kubernetes
job=komponentenkatalog-migration

kube() { kubectl --namespace "$namespace" "$@"; }
render() { kubectl kustomize "$manifests/$1" | sed "s/:VERSION$/:$version/"; }

kube delete job "$job" --ignore-not-found
render migration | kube apply --filename -
until kube get job "$job" --output=jsonpath='{.status.conditions[*].type}' | grep -qE 'Complete|Failed'; do
  sleep 1
done
if ! kube wait --for=condition=complete --timeout=1s "job/$job"; then
  kube logs "job/$job"
  exit 1
fi

render "$environment" | kubectl apply --filename -
kube rollout status --timeout=5m deployment/komponentenkatalog

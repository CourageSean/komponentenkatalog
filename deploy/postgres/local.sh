#!/bin/sh
# passwords as in .env.example
psql -v ON_ERROR_STOP=1 -U postgres \
  -v owner_password=catalog_owner -v app_password=catalog_app -v auth_password=catalog_auth \
  -f /setup/roles.sql

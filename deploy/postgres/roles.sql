-- psql -v owner_password=... -v app_password=... -v auth_password=... -f roles.sql
--
-- catalog_owner: tables and migrations
-- catalog_app:   catalogue queries, subject to RLS
-- catalog_auth:  Better Auth, schema "auth" only
CREATE ROLE catalog_owner LOGIN NOSUPERUSER NOBYPASSRLS PASSWORD :'owner_password';
CREATE ROLE catalog_app LOGIN NOSUPERUSER NOBYPASSRLS NOINHERIT PASSWORD :'app_password';
CREATE ROLE catalog_auth LOGIN NOSUPERUSER NOBYPASSRLS NOINHERIT PASSWORD :'auth_password';
CREATE DATABASE catalog OWNER catalog_owner;

CREATE EXTENSION IF NOT EXISTS pg_trgm;
--> statement-breakpoint
-- The app only sets app.user_id, the role is looked up here.
CREATE FUNCTION auth.actor_id() RETURNS text
LANGUAGE sql STABLE PARALLEL SAFE SET search_path = ''
RETURN nullif(current_setting('app.user_id', true), '');
--> statement-breakpoint
CREATE FUNCTION auth.actor_role() RETURNS auth.user_role
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
BEGIN ATOMIC
  SELECT role FROM auth."user" WHERE id = auth.actor_id();
END;
--> statement-breakpoint
CREATE FUNCTION auth.is_staff() RETURNS boolean
LANGUAGE sql STABLE SET search_path = ''
RETURN coalesce(auth.actor_role() IN ('editor', 'reviewer'), false);
--> statement-breakpoint
REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA auth FROM PUBLIC;

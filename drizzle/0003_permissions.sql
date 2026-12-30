-- draft -> in_review -> published -> superseded, or from in_review back to draft
--
-- Functions instead of UPDATE policies: policies are combined with OR, so a row can pass USING of one and
-- WITH CHECK of another. Somebody who is author and reviewer could publish their own draft that way.

-- 7 GHz before 70 GHz
CREATE COLLATION catalog.natural_order (provider = icu, locale = 'de-u-kn-true');
--> statement-breakpoint
-- "2,5 GHz" as one number, otherwise "5 GHz" finds it as well
CREATE FUNCTION catalog.document(content text) RETURNS tsvector
LANGUAGE sql IMMUTABLE SET search_path = ''
RETURN to_tsvector('pg_catalog.german', regexp_replace(content, '(\d),(?=\d)', '\1.', 'g'));
--> statement-breakpoint
CREATE FUNCTION catalog.refresh_search(target integer) RETURNS void
LANGUAGE sql SET search_path = ''
BEGIN ATOMIC
  UPDATE catalog.component AS c
  SET search_text = concat_ws(' ', c.part_number, r.title, m.name, k.singular),
      search = setweight(to_tsvector('pg_catalog.simple', c.part_number), 'A')
            || setweight(catalog.document(r.title), 'A')
            || setweight(to_tsvector('pg_catalog.simple', m.name), 'B')
            || setweight(catalog.document(concat_ws(' ', k.name, k.singular)), 'B')
            || setweight(catalog.document(concat_ws(' ', o.labels, r.summary)), 'C')
  FROM catalog.revision AS r, catalog.manufacturer AS m, catalog.category AS k,
    LATERAL (
      SELECT string_agg(option.label, ' ') AS labels
      FROM catalog.revision_value AS v
      JOIN catalog.parameter_option AS option ON option.parameter_id = v.parameter_id AND option.key = v.option_key
      WHERE v.revision_id = r.id
    ) AS o
  WHERE c.id = target AND r.id = c.published_revision_id AND m.id = c.manufacturer_id AND k.id = c.category_id;
END;
--> statement-breakpoint
CREATE FUNCTION catalog.submit_revision(target integer) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  PERFORM FROM catalog.revision
  WHERE id = target AND status = 'draft' AND author_id = auth.actor_id() AND auth.is_staff()
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'not a draft of this person' USING ERRCODE = 'KK001';
  END IF;

  IF EXISTS (
    SELECT FROM catalog.revision AS r
    JOIN catalog.component AS c ON c.id = r.component_id
    JOIN catalog.category_parameter AS cp ON cp.category_id = c.category_id AND cp.required
    LEFT JOIN catalog.revision_value AS v ON v.revision_id = r.id AND v.parameter_id = cp.parameter_id
    WHERE r.id = target AND v.revision_id IS NULL
  ) THEN
    RAISE EXCEPTION 'required values are missing' USING ERRCODE = 'KK002';
  END IF;

  UPDATE catalog.revision
  SET status = 'in_review', submitted_at = now(), reviewer_id = NULL, review_comment = NULL, decided_at = NULL
  WHERE id = target;
END $$;
--> statement-breakpoint
CREATE FUNCTION catalog.discard_revision(target integer) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  part integer;
BEGIN
  DELETE FROM catalog.revision
  WHERE id = target AND status = 'draft' AND author_id = auth.actor_id() AND auth.is_staff()
  RETURNING component_id INTO part;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'not a draft of this person' USING ERRCODE = 'KK001';
  END IF;

  -- a new part goes with its only draft, otherwise its number stays taken
  DELETE FROM catalog.component AS c
  WHERE c.id = part AND NOT EXISTS (SELECT FROM catalog.revision AS r WHERE r.component_id = c.id);
END $$;
--> statement-breakpoint
CREATE FUNCTION catalog.require_review(target integer, seen timestamptz) RETURNS catalog.revision
LANGUAGE plpgsql SET search_path = ''
AS $$
DECLARE
  candidate catalog.revision;
BEGIN
  IF auth.actor_role() IS DISTINCT FROM 'reviewer' THEN
    RAISE EXCEPTION 'only reviewers decide' USING ERRCODE = 'KK003';
  END IF;

  SELECT * INTO candidate FROM catalog.revision WHERE id = target FOR UPDATE;
  -- the second part: returned, changed and submitted again since the reviewer opened the page
  IF candidate.status IS DISTINCT FROM 'in_review' OR candidate.updated_at IS DISTINCT FROM seen THEN
    RAISE EXCEPTION 'not the revision under review' USING ERRCODE = 'KK001';
  END IF;
  IF candidate.author_id = auth.actor_id() THEN
    RAISE EXCEPTION 'authors do not review themselves' USING ERRCODE = 'KK004';
  END IF;
  RETURN candidate;
END $$;
--> statement-breakpoint
CREATE FUNCTION catalog.publish_revision(target integer, seen timestamptz) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  candidate catalog.revision := catalog.require_review(target, seen);
BEGIN
  UPDATE catalog.revision SET status = 'superseded'
  WHERE component_id = candidate.component_id AND status = 'published';

  UPDATE catalog.revision
  SET status = 'published', reviewer_id = auth.actor_id(), decided_at = now()
  WHERE id = target;

  UPDATE catalog.component SET published_revision_id = target WHERE id = candidate.component_id;
  PERFORM catalog.refresh_search(candidate.component_id);
END $$;
--> statement-breakpoint
CREATE FUNCTION catalog.return_revision(target integer, seen timestamptz, comment text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  PERFORM catalog.require_review(target, seen);
  UPDATE catalog.revision
  SET status = 'draft', reviewer_id = auth.actor_id(), review_comment = comment, decided_at = now()
  WHERE id = target;
END $$;
--> statement-breakpoint
REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA catalog FROM PUBLIC;
--> statement-breakpoint
GRANT USAGE ON SCHEMA auth, catalog TO catalog_app;
--> statement-breakpoint
GRANT SELECT ON ALL TABLES IN SCHEMA catalog TO catalog_app;
--> statement-breakpoint
GRANT SELECT (id, name) ON auth."user" TO catalog_app;
--> statement-breakpoint
GRANT INSERT (slug, part_number, category_id, manufacturer_id, visibility, created_by) ON catalog.component TO catalog_app;
--> statement-breakpoint
GRANT INSERT (component_id, number, title, summary, change_note, author_id),
      UPDATE (title, summary, change_note, updated_at) ON catalog.revision TO catalog_app;
--> statement-breakpoint
GRANT INSERT, DELETE ON catalog.revision_value TO catalog_app;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION
  auth.actor_id(), auth.actor_role(), auth.is_staff(),
  catalog.submit_revision(integer), catalog.discard_revision(integer),
  catalog.publish_revision(integer, timestamptz), catalog.return_revision(integer, timestamptz, text)
TO catalog_app;
--> statement-breakpoint
GRANT USAGE ON SCHEMA auth TO catalog_auth;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA auth TO catalog_auth;

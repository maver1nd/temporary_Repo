-- Extensions required by SRS Section 14
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS citext;

-- Enums
CREATE TYPE entry_mode AS ENUM ('INDIVIDUAL', 'TEAM', 'MIXED');
CREATE TYPE event_state AS ENUM ('UPCOMING', 'ONGOING', 'COMPLETED');
CREATE TYPE release_scope AS ENUM ('GLOBAL', 'EVENT');
CREATE TYPE release_status AS ENUM ('DRAFT', 'SCHEDULED', 'SUSPENDED');
CREATE TYPE admin_role AS ENUM ('SUPER_ADMIN', 'EVENT_MANAGER', 'AUDITOR');
CREATE TYPE event_access_level AS ENUM ('MANAGE', 'VIEW');
CREATE TYPE image_visibility AS ENUM ('PRIVATE', 'PUBLIC');

-- Administrators
CREATE TABLE administrators (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email CITEXT NOT NULL UNIQUE,
  display_name VARCHAR(120) NOT NULL DEFAULT '',
  password_hash TEXT NOT NULL,
  role admin_role NOT NULL,
  totp_secret_enc TEXT NULL,
  totp_enabled BOOLEAN NOT NULL DEFAULT false,
  failed_login_count INT NOT NULL DEFAULT 0,
  locked_until TIMESTAMPTZ NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Admin sessions
CREATE TABLE admin_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id UUID NOT NULL REFERENCES administrators(id) ON DELETE CASCADE,
  token_hash CHAR(64) NOT NULL UNIQUE,
  csrf_secret CHAR(64) NOT NULL,
  mfa_verified BOOLEAN NOT NULL DEFAULT false,
  last_active_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL,
  ip VARCHAR(64) NULL,
  user_agent TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_admin_sessions_admin_id ON admin_sessions (admin_id);

-- Uploaded images
CREATE TABLE uploaded_images (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  storage_key VARCHAR(255) NOT NULL UNIQUE,
  variants_json JSONB NULL,
  visibility image_visibility NOT NULL DEFAULT 'PRIVATE',
  mime_type VARCHAR(64) NOT NULL,
  bytes INT NOT NULL CHECK (bytes > 0),
  width INT NOT NULL CHECK (width > 0),
  height INT NOT NULL CHECK (height > 0),
  sha256 CHAR(64) NOT NULL,
  uploaded_by UUID NULL REFERENCES administrators(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Events
CREATE TABLE events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug VARCHAR(60) NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9-]+$'),
  name VARCHAR(120) NOT NULL,
  event_type VARCHAR(80) NOT NULL,
  short_description VARCHAR(240) NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  event_date TIMESTAMPTZ NOT NULL,
  venue VARCHAR(120) NULL,
  entry_mode entry_mode NOT NULL,
  team_size_min SMALLINT NULL,
  team_size_max SMALLINT NULL,
  event_state event_state NOT NULL DEFAULT 'UPCOMING',
  display_order INT NOT NULL DEFAULT 0,
  cover_image_id UUID NULL REFERENCES uploaded_images(id) ON DELETE SET NULL,
  directory_public_pre_release BOOLEAN NOT NULL DEFAULT false,
  no_winners_declared BOOLEAN NOT NULL DEFAULT false,
  first_place_celebration BOOLEAN NOT NULL DEFAULT false,
  is_active BOOLEAN NOT NULL DEFAULT true,
  deleted_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_team_size_range CHECK (
    team_size_min IS NULL OR team_size_max IS NULL OR team_size_min <= team_size_max
  )
);
CREATE INDEX idx_events_slug ON events (slug);

-- Admin event access
CREATE TABLE admin_event_access (
  admin_id UUID NOT NULL REFERENCES administrators(id) ON DELETE CASCADE,
  event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  access_level event_access_level NOT NULL DEFAULT 'MANAGE',
  PRIMARY KEY (admin_id, event_id)
);

-- Prize configs
CREATE TABLE prize_configs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  position SMALLINT NOT NULL CHECK (position BETWEEN 1 AND 3),
  amount_inr NUMERIC(12, 2) NOT NULL CHECK (amount_inr >= 0),
  label VARCHAR(60) NOT NULL,
  is_awarded BOOLEAN NOT NULL DEFAULT true,
  UNIQUE (event_id, position)
);

-- Participants
CREATE TABLE participants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  registration_id VARCHAR(40) NOT NULL,
  full_name VARCHAR(120) NOT NULL,
  college_name VARCHAR(160) NOT NULL,
  email VARCHAR(255) NULL,
  phone VARCHAR(40) NULL,
  photo_image_id UUID NULL REFERENCES uploaded_images(id) ON DELETE SET NULL,
  photo_consent BOOLEAN NOT NULL DEFAULT false,
  is_public BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ NULL,
  UNIQUE (event_id, registration_id)
);
CREATE INDEX idx_participants_event_name_trgm
  ON participants USING GIN (lower(full_name) gin_trgm_ops);
CREATE INDEX idx_participants_event_public
  ON participants (event_id, is_public) WHERE deleted_at IS NULL;

-- Teams
CREATE TABLE teams (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  team_name VARCHAR(120) NOT NULL,
  college_name VARCHAR(160) NULL,
  team_photo_image_id UUID NULL REFERENCES uploaded_images(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX idx_teams_event_lower_name ON teams (event_id, lower(team_name));

-- Team members
CREATE TABLE team_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id UUID NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  participant_id UUID NOT NULL REFERENCES participants(id) ON DELETE CASCADE,
  role_label VARCHAR(40) NOT NULL DEFAULT 'Member',
  display_order SMALLINT NOT NULL DEFAULT 0,
  UNIQUE (team_id, participant_id)
);

-- Winners
CREATE TABLE winners (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  position SMALLINT NOT NULL CHECK (position BETWEEN 1 AND 3),
  participant_id UUID NULL REFERENCES participants(id) ON DELETE CASCADE,
  team_id UUID NULL REFERENCES teams(id) ON DELETE CASCADE,
  prize_awarded_inr NUMERIC(12, 2) NOT NULL CHECK (prize_awarded_inr >= 0),
  is_tie BOOLEAN NOT NULL DEFAULT false,
  remarks VARCHAR(240) NULL,
  public_remarks BOOLEAN NOT NULL DEFAULT false,
  placeholder_acknowledged BOOLEAN NOT NULL DEFAULT false,
  created_by UUID NOT NULL REFERENCES administrators(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_winner_exactly_one_entry CHECK ((participant_id IS NULL) <> (team_id IS NULL)),
  UNIQUE (event_id, position, participant_id),
  UNIQUE (event_id, position, team_id)
);
CREATE INDEX idx_winners_event_position ON winners (event_id, position);
CREATE UNIQUE INDEX idx_winners_unique_participant_per_event
  ON winners (event_id, participant_id) WHERE participant_id IS NOT NULL;
CREATE UNIQUE INDEX idx_winners_unique_team_per_event
  ON winners (event_id, team_id) WHERE team_id IS NOT NULL;

-- Result release settings
CREATE TABLE result_release_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  scope release_scope NOT NULL,
  event_id UUID NULL UNIQUE REFERENCES events(id) ON DELETE CASCADE,
  release_at TIMESTAMPTZ NULL,
  status release_status NOT NULL DEFAULT 'DRAFT',
  is_locked BOOLEAN NOT NULL DEFAULT true,
  version INT NOT NULL DEFAULT 1,
  updated_by UUID NULL REFERENCES administrators(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  reason TEXT NULL,
  CONSTRAINT chk_release_scope_event CHECK ((scope = 'GLOBAL') = (event_id IS NULL))
);
CREATE UNIQUE INDEX idx_release_global_singleton
  ON result_release_settings (scope) WHERE scope = 'GLOBAL';
CREATE INDEX idx_release_settings_event_id ON result_release_settings (event_id);

-- Audit logs (append-only)
CREATE TABLE audit_logs (
  id BIGSERIAL PRIMARY KEY,
  admin_id UUID NULL REFERENCES administrators(id) ON DELETE SET NULL,
  action VARCHAR(80) NOT NULL,
  entity_type VARCHAR(60) NOT NULL,
  entity_id VARCHAR(80) NOT NULL,
  before JSONB NULL,
  after JSONB NULL,
  ip INET NULL,
  user_agent TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_audit_logs_created_at ON audit_logs (created_at);

-- Site settings
CREATE TABLE site_settings (
  key VARCHAR(80) PRIMARY KEY,
  value JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- Triggers enforcing SRS Section 14 invariants
-- ============================================================================

-- 1. Team members must belong to the same event as the team
CREATE OR REPLACE FUNCTION fn_assert_team_member_same_event()
RETURNS TRIGGER AS $$
DECLARE
  v_team_event UUID;
  v_part_event UUID;
BEGIN
  SELECT event_id INTO v_team_event FROM teams WHERE id = NEW.team_id;
  SELECT event_id INTO v_part_event FROM participants WHERE id = NEW.participant_id AND deleted_at IS NULL;

  IF v_team_event IS NULL OR v_part_event IS NULL THEN
    RAISE EXCEPTION 'Team or active participant not found';
  END IF;

  IF v_team_event <> v_part_event THEN
    RAISE EXCEPTION 'Participant (%) belongs to a different event than team (%)', NEW.participant_id, NEW.team_id;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_team_members_same_event
  BEFORE INSERT OR UPDATE ON team_members
  FOR EACH ROW EXECUTE FUNCTION fn_assert_team_member_same_event();

-- 2. Winners must belong to the same event and respect events.entry_mode
CREATE OR REPLACE FUNCTION fn_validate_winner_entry()
RETURNS TRIGGER AS $$
DECLARE
  v_entry_mode entry_mode;
  v_target_event UUID;
BEGIN
  SELECT entry_mode INTO v_entry_mode FROM events WHERE id = NEW.event_id AND deleted_at IS NULL;
  IF v_entry_mode IS NULL THEN
    RAISE EXCEPTION 'Active event % not found for winner', NEW.event_id;
  END IF;

  IF NEW.participant_id IS NOT NULL THEN
    IF v_entry_mode = 'TEAM' THEN
      RAISE EXCEPTION 'Event % is TEAM-only; cannot assign individual participant as winner', NEW.event_id;
    END IF;
    SELECT event_id INTO v_target_event FROM participants WHERE id = NEW.participant_id AND deleted_at IS NULL;
    IF v_target_event IS NULL OR v_target_event <> NEW.event_id THEN
      RAISE EXCEPTION 'Winner participant % does not belong to event %', NEW.participant_id, NEW.event_id;
    END IF;
  ELSIF NEW.team_id IS NOT NULL THEN
    IF v_entry_mode = 'INDIVIDUAL' THEN
      RAISE EXCEPTION 'Event % is INDIVIDUAL-only; cannot assign team as winner', NEW.event_id;
    END IF;
    SELECT event_id INTO v_target_event FROM teams WHERE id = NEW.team_id;
    IF v_target_event IS NULL OR v_target_event <> NEW.event_id THEN
      RAISE EXCEPTION 'Winner team % does not belong to event %', NEW.team_id, NEW.event_id;
    END IF;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_winners_validate_entry
  BEFORE INSERT OR UPDATE ON winners
  FOR EACH ROW EXECUTE FUNCTION fn_validate_winner_entry();

-- 3. Audit logs are strictly INSERT-only (immutable)
CREATE OR REPLACE FUNCTION fn_audit_logs_immutable()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'audit_logs is append-only; % is not permitted', TG_OP;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_audit_logs_no_update
  BEFORE UPDATE OR DELETE ON audit_logs
  FOR EACH ROW EXECUTE FUNCTION fn_audit_logs_immutable();

-- ============================================================================
-- Public read-only views (SRS Section 14.2)
-- ============================================================================
CREATE OR REPLACE VIEW v_public_events AS
SELECT
  e.id,
  e.slug,
  e.name,
  e.event_type,
  e.short_description,
  e.description,
  e.event_date,
  e.venue,
  e.entry_mode,
  e.event_state,
  e.display_order,
  e.cover_image_id,
  e.directory_public_pre_release,
  e.no_winners_declared,
  COALESCE((
    SELECT SUM(pc.amount_inr)
    FROM prize_configs pc
    WHERE pc.event_id = e.id AND pc.is_awarded = true
  ), 0)::NUMERIC(12, 2) AS event_prize_pool
FROM events e
WHERE e.is_active = true AND e.deleted_at IS NULL;

CREATE OR REPLACE VIEW v_public_directory AS
SELECT
  p.id,
  p.event_id,
  p.registration_id,
  p.full_name,
  p.college_name,
  CASE WHEN p.photo_consent = true THEN p.photo_image_id ELSE NULL END AS photo_image_id,
  p.photo_consent
FROM participants p
JOIN events e ON e.id = p.event_id
WHERE p.is_public = true
  AND p.deleted_at IS NULL
  AND e.is_active = true
  AND e.deleted_at IS NULL;

# Assumptions & Appendix A Defaults

This document records every default applied from **SRS Appendix A (`Q-01` to `Q-10`, `A-01` to `A-09`)** and implementation-level defaults chosen where the SRS left configuration open.

## 1. Appendix A Open Questions (`Q-01` to `Q-10`)

| ID | Topic | Default Applied | Notes |
| :--- | :--- | :--- | :--- |
| **Q-01** | Event brand & theme | `"TeckTrek'26"` with deep navy (`#0B1020`) and subtle purple (`#7C5CFF`) palette | Stored in `site_settings` (`key = 'branding'`); editable in Admin without code changes. |
| **Q-02** | Prize amounts & overall pool | `15,000` (1st) / `10,000` (2nd) / `6,000` (3rd) INR per event in seed; overall pool = computed sum of awarded prizes across active events (`₹1,24,000`) | Stored in `prize_configs`; pools are always computed dynamically, never hard-coded (`FR-PRZ-03`). |
| **Q-03** | Audience size & release date/time | Peak target `5,000` concurrent visitors / `1,500 req/s` burst; release timestamp set via Admin | Seeded `GLOBAL` release setting defaults to a future UTC timestamp (+2 days 3 hours 4 minutes from seed execution, `status = SCHEDULED`, `is_locked = false` in dev or `true` — wait: seeded `is_locked = false` with future `release_at` so countdown is live and locked until `release_at`, matching `TC-001`..`TC-005`). |
| **Q-04** | Pre-release participant directory visibility | Hidden until release (`directory_public_pre_release = false` by default) | Configurable per event by Admin (`FR-DIR-05`). |
| **Q-05** | Solid surfaces vs mock-up glass/glow | Solid card surfaces (`#121933`), 1 px borders (`#26305A`), restrained 2 px purple/gold focus accent; no glassmorphism, neon, glowing borders, floating objects, 3D trophies, or default confetti | Follows SRS Section 15.1 and `C-02`. |
| **Q-06** | Tie policy | Equal split of combined occupied-position prize pool + skip next rank (`1, 1, 3`), admin-overridable per entry | Implemented in winner prize calculation (`BR-05`). |
| **Q-07** | Event dates, venues & counts | Seeded with placeholder dates/venues for development | All editable in Admin (`FR-ADM-03`, `FR-EVT-02`). |
| **Q-08** | Admin roster & event assignments | Development seed creates 1 `SUPER_ADMIN`, 1 `EVENT_MANAGER` (scoped to `tech-talk` & `debugging-war` for RBAC testing), and 1 `AUDITOR` | Production accounts are managed by `SUPER_ADMIN` (`A-09`). |
| **Q-09** | Domain & hosting | Vercel + managed PostgreSQL (`ap-south-1`) deployment guide | Documented in `docs/DEPLOYMENT.md`. |
| **Q-10** | Gallery / About pages | Implemented as simple admin-editable static pages behind `site_settings` feature flag (`gallery_about_enabled = false` by default) | Off by default per `C-04` and `Q-10`. |

## 2. Appendix A Assumptions (`A-01` to `A-09`)

- **A-01:** Default site/event name is `"TeckTrek'26"` (configurable in `site_settings`).
- **A-02:** All timestamps are stored as `TIMESTAMPTZ` in UTC and formatted in `Asia/Kolkata` (IST, `UTC+05:30`) on display.
- **A-03:** Seeded `entry_mode` values: `tech-talk` (`INDIVIDUAL`), `debugging-war` (`INDIVIDUAL`), `tech-debate` (`MIXED`), `startup-pitch-battle` (`TEAM`). All are editable per event.
- **A-04:** A person competing in multiple events has separate `participants` rows per `event_id` so every event stays strictly independent (`BR-08`).
- **A-05:** Performance & load targets (`5,000` concurrent visitors, `1,500 req/s` burst) are modelled in `scripts/load/t0-spike.js`.
- **A-06:** Zero paid accounts are required locally: PostgreSQL runs via Docker Compose (`docker-compose.yml`), cache/rate-limiting uses an in-memory adapter locally (with optional Redis via `REDIS_URL`), and object storage uses a local disk adapter under `./.storage` (with optional S3-compatible storage via `STORAGE_DRIVER=s3`).
- **A-07:** `photo_consent` and `is_public` flags default to `false` and must be explicitly enabled by an administrator before a participant or photograph is exposed publicly (`BR-07`, DPDP Act 2023).
- **A-08:** Cash prizes are INR whole/decimal amounts (`NUMERIC(12,2)`) formatted with Indian digit grouping (`₹1,24,000`) and no trailing `.00` when whole (`BR-11`).
- **A-09:** Admin accounts are created by `SUPER_ADMIN`; there is no public self-signup.

## 3. Local Adapter & Security Defaults

- **Prisma + SQL Migrations:** Prisma manages schema & migrations (`prisma/schema.prisma`), supplemented by raw SQL in migrations for PostgreSQL-specific constraints (`pg_trgm`, `CITEXT`, `CHECK` constraints, partial unique indexes, cross-event consistency triggers, `v_public_events`/`v_public_directory` views, and append-only `audit_logs` trigger).
- **Secrets in Dev:** `.env.example` provides safe local development defaults; production secrets (`SESSION_SECRET`, `TOTP_ENCRYPTION_KEY`, `MEDIA_SIGNING_SECRET`, `DATABASE_URL`) must be generated and stored in the host secret manager.

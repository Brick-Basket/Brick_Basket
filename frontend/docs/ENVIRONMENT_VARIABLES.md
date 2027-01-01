# Environment Variables

| Variable | Used by | Required | Notes |
|---|---|---|---|
| `NEXT_PUBLIC_SITE_URL` | `src/app/layout.tsx` (`metadataBase`, Open Graph) | No — falls back to `https://www.brickbasket.co.in` | Placeholder domain, not confirmed — see `docs/OPEN_QUESTIONS.md` #17. Set this to the real production domain before launch. |

No backend/API base URL exists yet — every data-access call goes through a mock adapter (`src/lib/api/adapters/*`, `src/lib/auth/auth-adapter.ts`). When a real backend is available, expect at minimum an `NEXT_PUBLIC_API_BASE_URL` (or server-only equivalent) to be added here alongside the REST adapter implementations described in `docs/ARCHITECTURE.md` section G.

No secrets are used or required by the frontend. Per the master prompt's engineering principles, no secret/backend credential should ever be added to a `NEXT_PUBLIC_*` variable or committed to this repo.

## Planned backend variables (added 1 Jan 2027, none exist yet)

When the backend is built it will need the variables below. Names are proposals; values live only in a secrets manager or the hosting provider's encrypted settings, never in this repository, a `.env` file that is committed, or any `NEXT_PUBLIC_*` variable. Keep separate development, staging and production values.

| Variable | Purpose | Secret |
|---|---|---|
| `DATABASE_URL` | PostgreSQL connection (private network, no public address) | Yes |
| `SESSION_SECRET` | Signs the session cookie and CSRF tokens; rotate on a schedule | Yes |
| `REDIS_URL` | Rate limiting and background jobs | Yes |
| `STORAGE_BUCKET`, `STORAGE_REGION` | Private object storage for documents and photos (India region) | No |
| `STORAGE_ACCESS_KEY_ID`, `STORAGE_SECRET_ACCESS_KEY` | Only if not using an instance role | Yes |
| `EMAIL_PROVIDER_API_KEY`, `EMAIL_FROM` | Transactional email (password reset, notifications) | Key: yes |
| `SMS_PROVIDER_API_KEY` | Only if SMS is chosen (open question #10) | Yes |
| `ALLOWED_ORIGINS` | CORS allow-list for the frontend domain | No |
| `PUBLIC_APP_URL` | Base URL used in email links | No |
| `ANTIVIRUS_ENDPOINT` | File-scan service | No |
| `ENABLE_DEMO_LOGIN` | Must be unset or false in production; gates the one-click demo role buttons | No |
| `SENTRY_DSN` (or equivalent) | Error reporting | No |

On the frontend side, set `NEXT_PUBLIC_API_BASE_URL` (currently commented out in `.env.example`) when the adapters switch to REST, and set `NEXT_PUBLIC_SITE_URL` to the real domain. See `docs/SECURITY_REQUIREMENTS.md` for the secrets rules.

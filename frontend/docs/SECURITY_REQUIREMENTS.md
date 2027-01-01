# BrickBasket — Security requirements for the backend

Added 1 Jan 2027 as part of the backend handover package (see `docs/handover/README.md`). The frontend has no server-side security at all today: the mock sign-in accepts any password and a session can be forged by editing browser storage. This file is the specification the backend is built and reviewed against.

**Baseline:** OWASP ASVS 5.0.0 (May 2025) Level 2 — the usual level for applications with user accounts, personal data and financial transactions — and India's Digital Personal Data Protection (DPDP) Act and Rules. The Act's core duties (reasonable security safeguards, privacy notices, breach reporting) take effect in May 2027, which is likely before go-live, so compliance starts on day one. Failing to keep reasonable safeguards carries the Act's highest penalty (up to ₹250 crore).

This is an engineering plan, not legal advice. A lawyer should confirm how the DPDP Act applies to BrickBasket and approve the notice wording before launch.

**Biggest risks in this system:** a customer seeing another customer's contracts or payments; money moving without a proper second approval; a tampered file or total. The controls are ordered with those in mind.

| Area | Control | Why it matters here |
|---|---|---|
| Sign-in | Passwords hashed with Argon2id; minimum 12 characters with a common-password blocklist; slow-down and lockout after 5 failed attempts; reset links single-use and valid 30 minutes; mandatory authenticator-app two-factor for every staff role, starting with admin, finance and approver | The mock accepts any password |
| Sessions | Opaque session stored on the server, sent in an httpOnly, Secure, SameSite cookie; idle timeout 30 minutes, absolute limit 12 hours; new session on sign-in; CSRF token on every state-changing call; sign-out revokes the session on the server | The frontend HTTP client already sends cookies with each request |
| Permissions | Deny by default; every endpoint declares its permission key and a guard checks it; the role-to-permission map lives in the database, not in code | Frontend permission checks only hide buttons |
| Customer isolation | One reusable filter takes the customer from the session, never from the request; another customer's record returns 404, not 403; an automated test covers every customer-facing list and detail call | Contracts, documents, material receipts, payments, site updates and projects all carry customer data |
| Segregation of duties | A purchase order's level-1 and level-2 approvers must be different people (open question #2, #31); nobody approves a record they created; a second approver for payments above a limit the owner sets | Approval is where money is committed |
| Business integrity | Totals, taxes, balances and statuses computed on the server; every status change and cross-module effect (DPR progress into the schedule, stock reduction on issue) inside one database transaction; payment calls are idempotent; edits use optimistic concurrency | Client totals are a convenience, not a record |
| Input and output | Schema validation on every request using `VALIDATION_RULES.md`; unknown fields rejected; parameterised queries only; output encoded | Almost every frontend rule is a guess (only the ₹5,000 asset limit is owner-confirmed) and must be re-checked on the server |
| Public endpoints | `POST /api/leads` and the estimator's lead capture: rate limit per address, bot challenge, size limit, and the consent text version saved with the lead | The only anonymous entry point |
| Files | Direct upload to a private bucket with a signed link; type checked by content, not extension; size caps (proposal: 15 MB photo, 200 MB video); virus scan before a file becomes visible; downloads through short-lived signed links after a permission check | Drawings, invoice copies and site photos are uploaded by staff and shown to customers |
| Data protection | TLS 1.2 or higher with HSTS; encryption at rest for database, storage and backups; PAN and bank account numbers encrypted per field and masked on screen; no personal data in logs or web addresses | Vendor PAN, bank references and customer contact details |
| Audit trail | Append-only records for contracts, requisitions, purchase orders and leads plus every sign-in, denied request, role change, export and bank or payment entry, with who, when and old-to-new values; the application's database role cannot edit or delete them | Finance and approvals need proof after the fact |
| Secrets and configuration | No secrets in the repository or the frontend bundle; a secrets manager with rotation; separate development, staging and production accounts; production access by named people with two-factor, logged | The frontend repository was public when this was written |
| Supply chain | Lock files; automatic dependency, static-analysis (CodeQL or Semgrep) and secret scans on every pull request; pinned base images | Vercel already blocks a broken build; add security checks beside it |
| Infrastructure | Hosted in India (AWS Mumbai, or Azure Central India); database in a private network with no public address; web firewall with rate rules in front of the API; security headers (CSP, frame-ancestors, nosniff); daily backups, point-in-time recovery, and a restore drill every quarter | Keeps data in India and limits the blast radius |
| Monitoring and response | Central logs; alerts on repeated failed sign-ins, spikes of denied requests, unusual exports and server errors; an incident runbook with a named owner covering the DPDP duty to tell affected people without delay and send the Data Protection Board a detailed update within 72 hours | A breach clock starts when the company becomes aware |
| Privacy (DPDP) | A consent notice with a stated purpose on every form that collects personal data (the Contact form and the estimator already have a consent box; link a real notice to it); a retention schedule and a deletion or anonymising job; a procedure for access, correction and erasure requests; a published grievance contact; written data-processing terms with hosting, email and SMS providers | Customers, vendor contacts and staff are all data principals |

## Frontend items the backend team must not carry over

- The login page's one-click demo role buttons must be switched off in the production build.
- The mock authentication accepts any non-empty password (minimum 6 on register). Real rules are the ones above.
- Nothing in the browser (local storage, cookies the frontend can read) may be trusted as proof of identity or role.

## Sources (checked 13 Nov 2026)

- OWASP Application Security Verification Standard 5.0.0: https://github.com/OWASP/ASVS
- Taxmann, analysis of India's DPDP Act and Rules: https://www.taxmann.com/post/blog/analysis-indias-dpdp-act-and-rules/
- Press Information Bureau, DPDP Rules notification (Nov 2025): https://static.pib.gov.in/WriteReadData/specificdocs/documents/2025/nov/doc20251117695301.pdf

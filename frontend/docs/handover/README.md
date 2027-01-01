# BrickBasket — Backend handover package

Start here. This folder and the files it points to are everything a backend team (human, or a Claude session) needs to build the server behind the finished frontend.

**The full plan** — handover workflow, readiness audit, security plan, build phases, owner decisions and go-live checklist — is the document "BrickBasket backend handover package and secure delivery plan" (`BrickBasket_Backend_Handover_Plan.pdf` and `.docx` in this folder). Read it first; this README is the short version.

## Reading order

1. `docs/handover/BrickBasket_Backend_Handover_Plan.pdf` — the plan, decisions and checklist.
2. `docs/BACKEND_CLAUDE_HANDOFF.md` — the 22-point specification: what is confirmed and what is a frontend guess. Read its §2 (source-of-truth rules) before anything else.
3. `docs/BACKEND_ACTION_PLAN.md` — the build sequence and exit criteria.
4. `docs/SECURITY_REQUIREMENTS.md` — what the backend must do to be secure.
5. `docs/DATA_MODELS.md` and `src/types/domain/*.ts` — the tables and fields.
6. `docs/openapi.yaml` with `docs/API_CONTRACTS.md` — the API contract (see "Known gaps" below).
7. `docs/ROLES_AND_PERMISSIONS.md`, `docs/WORKFLOWS.md`, `docs/STATUS_DEFINITIONS.md`, `docs/VALIDATION_RULES.md`, `docs/ERROR_HANDLING.md` — rules.
8. `docs/OPEN_QUESTIONS.md` — every frontend guess; triaged in the plan's section 8.
9. `docs/API_INTEGRATION_GUIDE.md` and `docs/FRONTEND_BACKEND_HANDOFF.md` — how to switch each adapter from mock to REST.
10. The Admin Handbook (shared privately, not committed to this public repository) — how each screen is used, for acceptance testing.

Do not use older copies: `docs/CHANGELOG-1.md`, `docs/OPEN_QUESTIONS-1.md` and the zip files in `Claude outputs/` are stale.

## What the frontend looks like today (checked 1 Jan 2027)

33 adapter interfaces (the frontend/backend contract, one per module), 38 typed domain files, 89 paths and 139 operations in `openapi.yaml` across 26 resource groups, 8 roles, 107 logged open questions, 163 passing tests in 23 files. Everything runs against in-memory mock data; there is no backend.

## Known gaps, stated plainly

- `openapi.yaml` does not yet cover Projects, Staff, Site Updates, Cash Balance additions, BOQ rates, broadcast notices, the Bank & Cash ledger, or more than the list call for Customers. Item-by-item finalization and multi-requisition Quote Comparisons are also missing. These are described in prose in `API_CONTRACTS.md`. Completing the file is phase 0 of the build.
- Several owner decisions block the build (plan section 8, decisions 1 to 4).
- Names differ between screens and code: Quote Comparison = RFQ; Supply / Service Requirement = Requisition; Material Requisitions (MR) = Store Requisition; Material Receipts = MRC.

## Kickoff prompt for a Claude backend session

> You are the backend engineer for BrickBasket. Read `docs/handover/README.md`, then `docs/BACKEND_CLAUDE_HANDOFF.md` §2, then `docs/BACKEND_ACTION_PLAN.md` and `docs/SECURITY_REQUIREMENTS.md`. Stack: NestJS, PostgreSQL, Prisma. Do not invent business rules: where `OPEN_QUESTIONS.md` has an open item, implement the documented interim behaviour and tag it in code with the question number. Every endpoint must declare a permission and enforce customer isolation on the server. Build one module at a time in the order of the action plan, and for each module deliver contract, permission, isolation and status-transition tests before starting the next. Update `openapi.yaml` in the same change as any contract change, and log it in `CHANGELOG.md`.

## Not legal advice

The privacy points in `SECURITY_REQUIREMENTS.md` are an engineering reading of the DPDP Act and must be confirmed by a lawyer.

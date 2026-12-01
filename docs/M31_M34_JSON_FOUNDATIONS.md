# M31–M34 — JSON foundation increment
Candidate code, not hosted acceptance.

- WorkflowRepository contract separates existing service and queue consumers from concrete Store.
- Per-domain intent journal and file flush before snapshot replacement; recover interrupted writes under the existing lock. No multi-domain transaction guarantee, directory fsync guarantee or distributed locks.
- Optional private chmod-0600 account roster with schema 1 and up to 500 accounts. Each account has username (stable record ownership key; do not rename or reuse), password_hash, role, active. Host provisions and atomically replaces the roster; no public signup, contact verification, password recovery or MFA. Legacy single account remains supported. Credential changes or role revocation invalidate sessions on next identity read. Existing session-scoped login throttle remains a limitation.
- Private My Farm workspace: create, list latest 30, edit with optimistic revision, archive, owner access and role checks. No verified land ownership. Farm data remains staging-only.
- CSV formula-injection protection for mandi text cells.
- PHP regression tests for owner isolation, revisions, recovery and roster permissions.

## Outstanding
Full domain repositories including SQL adapter later; cross-domain transaction recovery, backup/restore drills, scalable search/pagination, global abuse protection, verified identity and organization tenancy, full farm dashboard/crop calendar, all 25 specialized workflows, multilingual screens, external provider authorization and hosted acceptance. No MariaDB runtime requirement. Do not claim completion or deploy real user data before these gates.

# M30 — Connected JSON release candidate

This is the first bounded Stage 1 increment, built on M29. It is not a completed product or host deployment.

- Separate artifact: `krishigo-connected-json-review`. The default `digiops-release` stays a static demo until approved target-host acceptance.
- Dedicated connected UI with hash links to 25 module workspaces, no sample dashboard, no in-memory workflow UI. Six protected domain workflows, protected input records, source-backed mandi explorer, remaining private draft contracts, operations and module controls. Not all 25 modules are operational.
- Same-origin API paths under /krishigo/api/v1; explicit build marker and matching package mode. Private PHP payload now includes LiveMandi.php. Reject private app root inside the public document root.
- Private JSON runtime only. Existing single configured staging login, bounded per-domain store (500 records), per-domain locking and last-good recovery are inherited limitations. No real identity, cross-domain transactions, verified seller onboarding, official external delivery or MariaDB migration.
- CI separately builds and packages the connected candidate. Packaged HTTP regression exercises the disabled mandi route. Tests are not host acceptance.

## Activation checklist (approved protected host only)
1. Deploy public and private payloads to their distinct paths. Configure the private root outside document root, runtime directory outside document root, staging auth and JSON workflows per M14. Do not replace the public demo with this candidate before host acceptance.
2. Configure authorized data.gov.in key and private mandi cache per M29. Never expose the key or private storage via browser assets.
3. Confirm HTTPS, cookie and CSRF behavior, private directory isolation, API routes, provider quotas, source records, backup restoration and mobile screens.
4. Do not collect real personal or commercial data with the single-account pilot. Implement independent account IDs, tenant roles and persistent domain contracts before operational use.

## Remaining stages
Secure repository abstraction and durability, multiuser identity and recovery, source ingestion and freshness, domain-specific workflows, localization, accessibility and exhaustive browser/host testing remain pending. Future MariaDB adapter stays inactive until separately approved.

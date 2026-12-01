# M4 — Cloudways staging acceptance and deployment runbook

**Status:** Staging build integration and tests implemented; **no live Cloudways deployment**. The repository cannot authenticate to your Cloudways console, and no host is assumed.

## Scope and safety

- No Laravel; React/Vite frontend and optional custom PHP API are **separate deployment surfaces**.
- The default frontend is `VITE_DATA_MODE=mock`. Never set `VITE_DATA_MODE=api` for the no-database staging artifact.
- The sample marketplace, mandi data, weather, business listings, user profiles, community and Plant Doctor are **fictional demonstrations**. No real trading, medical diagnosis, or uploads to server.
- Protect staging with Cloudways platform HTTP Basic Auth (or another verified edge access control). `noindex` and `robots.txt` are **not access controls**.
- Configure HTTPS and confirm valid TLS on the actual staging hostname before accepting staging sign-in.
- Do not configure real MySQL credentials, customer records or AI keys on staging.

## GitHub Actions output

The `web` job builds a React static bundle, runs tests and packages a staging-only ZIP with an Apache `.htaccess` file and robots exclusions. The `browser` job then tests Chromium at **1440×900** and **390×844** using Playwright, retaining failure screenshots/trace artifacts. CI never attempts to SSH/deploy to Cloudways.

## Controlled staging rollout (not yet performed)

1. Select a **non-production Cloudways Custom PHP staging application** and create a verified HTTPS hostname. Do not reuse the public production site's document root.
2. Enable access protection at the Cloudways console or at the edge, then verify unauthenticated access is rejected. Test backup / restore independently.
3. Download the approved `krishigo-staging-static-zip` artifact from the successful GitHub Actions run. Extract into the **staging web root only**; the ZIP must contain `index.html`, `assets/`, `.htaccess`, `robots.txt`.
4. Verify `index.html`, assets, and each UI route render; verify that page source contains `noindex` and response includes `X-Robots-Tag: noindex, nofollow, noarchive` when Apache headers are enabled.
5. If Apache ignores `.htaccess` because the site uses NGINX routing, replicate the rules in Cloudways' supported server configuration through its control panel/support; never assume PHP rewrite rules protect static assets.
6. When separately evaluating the PHP test API, set its document root to `apps/api-php/public/` **on another staging application/subdomain**, not alongside arbitrary repository files. Leave `KRISHIGO_STAGE_AUTH` disabled unless deliberately checking HTTPS session behavior. Configure the corresponding access protection, cache bypass, and CORS policy.
7. Run browser acceptance on the deployed URL: no horizontal overflow at 390px, search usable, Plant Doctor clearly demo, saved listings temporary, no network writes, and no PHP errors. Test Firefox and Safari separately before declaring cross-browser acceptance.
8. Do not point live DNS at the staging app, turn on commerce, persist private data, or configure webhooks for automatic production deployment.

## Rollback

Keep the previous **static staging** web root ZIP and the Cloudways application restore point. Revert only the affected staging site after validating that no production domain or user state is shared. No DB rollback is required for the mock bundle.

## Production readiness gaps

Actual PHP API integration and auth hardening, database migrations, verified mandi data, asynchronous Python model inference, privacy/consent, PWA offline policy, public SEO rendering, CSP, full accessibility audit and production load testing remain separate milestones. A green CI run is not production acceptance.


## M5 — DigiOps verified deployment at `/krishigo/`

DigiOps is configured for `indigiti/krishigo`, branch `main`, artifact name
`digiops-release`, browser route `/krishigo/`, public folder
`public_html/krishigo/` and private folder `private_html/krishigo/`.

The workflow now creates an additional **unnested** GitHub Actions artifact named
`digiops-release`, containing:

```text
RELEASE.json                 # not publicly served by DigiOps
public/index.html
public/assets/...
public/manifest.webmanifest
public/favicon.svg
public/.htaccess             # hidden files explicitly included
public/robots.txt
public/STAGING_ONLY.txt
```

DigiOps extracts `public/` into the **configured public folder**. The initial
release carries **no** `private/` payload, PHP backend or database; the configured
private folder remains untouched. Vite uses the prefix `/krishigo/` for its JS,
CSS and public asset URLs. The manifest scope/start URL are also prefixed.

### Operator release gate

1. Open KrishiGo in DigiOps > Deploy, and use **Check update**.
2. Confirm a **successful full CI workflow** on `main`, artifact name exactly
   `digiops-release`, artifact ID, unexpired status and latest expected 40-digit
   commit SHA. The artifact should be associated with the run checked in DigiOps.
3. Confirm this is your intended staging application, access is restricted and
   the public root maps to `public_html/krishigo/`. The application path
   `/krishigo/` is under the DigiOps host; the screenshot alone does not establish
   its external domain or confirm TLS/access restrictions.
4. Only then click **Deploy** in DigiOps. DigiOps performs an atomic public
   release switch and retains previous releases for rollback.
5. Visit the actual `https://<verified-host>/krishigo/`, check both loaded JS and
   CSS assets under `/krishigo/assets/`, mobile UI, noindex, all demo disclaimers,
   and absence of real network writes. Use Health and Releases views for
   post-deploy verification and rollback if necessary.

An Actions success means **release candidate ready**, not proof that it was
published or that the live host is healthy. Neither GitHub CI nor this code
initiates a Cloudways deployment. Do not choose the legacy
`krishigo-staging-static-zip` artifact inside DigiOps; it contains a nested ZIP
and is intended for a manual static deployment process.

## M41–M60 candidate packaging supersedes the M5 artifact description

On the consolidated JSON product branch, `digiops-release` and `krishigo-connected-json-review` contain the same split connected payload. The old static package is explicitly named `krishigo-legacy-demo-review`. This changes artifact selection, not the running host. Deploy only an approved successful main-branch artifact, after configuring private runtime, JSON account roster, feature gates, and permitted provider access. Do not turn off staging access protection or expose private files. Host acceptance remains a separate step.

## Connected runtime: one-time operator provisioning (PR candidate)
DigiOps overlays private files but does not supply PHP-FPM environment variables. For a **fresh** deployment with PHP DOCUMENT_ROOT `/.../public_html` and sibling `private_html/krishigo`, use SSH as the application runtime user, after the split connected release is deployed and staging access protection is verified:

```sh
cd /absolute/application/private_html/krishigo
python3 api-service/bin/provision_runtime.py --public-root /absolute/application/public_html --admin krishigo-admin
```

The script prompts for a strong password, creates a private 0700 host-state directory with a 0600 account roster and activation marker, and enables internal JSON workflows via the connected bootstrap's fixed sibling discovery. No web setup endpoint, default password, automatic operator account or overwriting existing state. Existing explicitly set PHP environment settings override defaults, including disabled values. Existing custom roots require KRISHIGO_PRIVATE_APP_ROOT. The script refuses existing host-state or CLI account/store overrides; check PHP-FPM overrides separately before provisioning. If already configured, retain your existing roster/store rather than create another. The deployment package never includes host-state. The CLI does not grant external provider access, enable AI generation, weather, paid services, market workers or media. Use existing provider settings, cron configuration, and the admin readiness page. Confirm login, module state, real records, and backup host-state after provisioning. If permissions or host paths differ, stop and inspect with the hosting administrator. No hosted activation is performed by GitHub CI.

## Connected-runtime acceptance (not just static HTML health)
Set DigiOps project **Health Path** to `api/v1/ready` (DigiOps prepends the project slug). It returns HTTP 200 with `ok:true` only when the private router, account configuration, JSON store and module registry are usable; HTTP 503 is a failed acceptance, even if the homepage renders. It does not check external providers or expose sensitive diagnostics. Run `python3 api-service/bin/runtime_check.py --public-root /absolute/application/public_html` from the private app directory as the PHP runtime user. If fresh and no existing roster/store, use documented `provision_runtime.py` interactive setup. Do not rerun or overwrite an existing roster. Check actual PHP-FPM environment overrides separately. Test `/api/v1/auth/csrf`, sign in with the operator account and check admin service readiness. Public schemes display official portal navigation even during backend outage; reviewed editorial reading (news/knowledge/schemes/learning) is opt-in for existing hosts with `KRISHIGO_PUBLIC_LIBRARY=enabled`, enabled for fresh provisioned runtime. Drafts, finance, enquiries, accounts and private records retain authentication. No claims of application eligibility, live scheme publication or hosted activation are made.

Existing provisioned state does not automatically opt into public editorial reading by upgrading. To authorize publication of previously reviewed editorial records, set KRISHIGO_PUBLIC_LIBRARY=enabled in the host environment. Fresh setup writes a private public-library.json opt-in marker. Explicit disabled environment settings override this marker. This does not change marketplace, finance or private user access.

## Public-first workspace
The centralized account route accepts only registered internal returnTo keys; redirects never replay writes. New community discussions use a separate consented collection with independent staff approval. Existing legacy community records remain isolated. Trade, service boards and FPO listings are publicly visible only for explicitly consented, reviewed submissions; recognition requires nominee public consent. Private requests, account records and review queues remain authenticated. Weather requires provider configuration; public licensed sugar/exchange reports require KRISHIGO_PUBLIC_LICENSED_MARKETS=enabled and redistribution rights. The bundled official-source registry is link-only, not an imported marketplace or live feed. To import authorized factual resources, run private api-service/bin/resource_import.py --file <approved-json> --store <private JSON store> --public-root <actual document root>. Schema: {schema:1,source_id,rights_reference,reviewed_by,public_redistribution_authorized:true,records:[{title,summary,url,source_date,modules:[7]}]}. Only exact registered source host and module mappings are accepted. Snapshots are atomic and stale imports rejected. No arbitrary fetch or browser upload. The resource endpoint projects only public fields; original rights/reviewer metadata stays private. Existing market collectors remain separate. This release does not automatically scrape external directories or populate fictitious users, nor activate an unprovisioned Cloudways host.

## Independent public market runtime
Public market reads no longer require administrator activation. On a verified separate private deployment root, the first public market request or cron may initialize `market-state/` (0700) without creating accounts or activating protected endpoints. Existing `host-state/markets` installations are retained if no independent store exists. Once initialized `market-state` remains authoritative after account provisioning; explicit `KRISHIGO_MARKET_DATA_DIR` overrides this choice. Explicit host disables remain respected. Never move or delete existing snapshots without backup. `/krishigo/api/v1/public-markets/status` returns limited public collector readiness and coverage, not secrets. Sugar requires an authorized normalized feed, MCX requires approved import and redistribution permission. Public price availability is not proof of protected-runtime activation. Verify both endpoints separately.

### Authorized ChiniMandi HTML reports
Set KRISHIGO_SUGAR_AUTOMATIC=enabled and KRISHIGO_SUGAR_RIGHTS_REFERENCE to the actual authorization reference, then set KRISHIGO_SUGAR_WHOLESALE_FORMAT=html and/or KRISHIGO_SUGAR_TENDERS_FORMAT=html. Configure each corresponding _UNIT to the confirmed source quotation unit (quintal, kg, tonne or 50kg). HTML mode uses only the two fixed ChiniMandi report pages, never transmits a bearer token, and rejects empty or changed tables. JSON mode remains the default. The wholesale parser distinguishes Hyderabad S-30; the ex-mill parser reads headers, supports optional tender numbers, preserves GST components and payment/lifting dates. Generated report identifiers are not supplier tender numbers. Latest observations per city/mill retain missing previously published markets with original dates. Source tables may be populated dynamically; an HTML response containing only headings cannot be imported. Use an authorized populated feed/export in that case. Public display additionally requires authorized redistribution and the existing public licensed markets setting. No rights or unit assumptions are made by the importer.

## Public city weather
Connected release now uses MET Norway Locationforecast 2.0 (CC BY 4.0; identifying User-Agent, conditional cache and source attribution) via the fixed same-origin public-weather endpoint and a private 0700 weather-state directory. This does not activate accounts. Browser permission is requested only on Use my location; nearest supported Maharashtra city within 100 km is calculated locally, and only the city ID is stored or sent. Pune is the explicit default and manual city selection remains available. Model high/low values are derived from samples, not station observations, and unsupported precipitation statistics are not fabricated. Explicit KRISHIGO_WEATHER_ENABLED=disabled is honored. Verify host outbound HTTPS/curl, contact URL and storage. Legacy pilot WeatherApi remains unchanged.

Public exchange registry and explicitly authorized licensed reports no longer require account activation. Existing protected report access remains authenticated when public redistribution is disabled. Never enable KRISHIGO_PUBLIC_LICENSED_MARKETS without actual redistribution rights; no MCX or sugar data is bundled. If public markets still fail, check API error `market_private_runtime_unavailable` (private install path) or `market_storage_or_configuration_unavailable` (owner-only storage or host flags). The bootstrap recognizes the fixed deployed entrypoint when the document root is either public_html or public_html/krishigo. Do not relax storage permissions. The dashboard only shows actual cached source rows and city model forecasts; no illustrative prices or percentages.

# Sugar tender intelligence — ST01–ST12

## Operational acceptance (not a claim of live data)
The existing ChiniMandi parser/importer supports dated mill quotations, grade, season, payment/lifting dates, rate, GST and rate with GST. The quote unit and rights must be confirmed by the operator. This release does not contain copied commercial tender rows or enable public sharing by default.

### ST01: private storage doctor
Run as the Cloudways application owner, from the installed private application directory. Replace paths with the actual absolute paths (not URLs).
```sh
python3 api-service/bin/market_doctor.py --public-root /absolute/app/public_html
python3 api-service/bin/market_doctor.py --public-root /absolute/app/public_html --repair-storage
```
Repair is opt-in, limited to the canonical application-owned market-state/legacy directories, and does not change ownership, follow symlinks, or chmod recursively. If ownership is wrong, the hosting operator must repair it. Confirm PHP-FPM sees the same private store. GET /krishigo/api/v1/public-markets/status returns a redacted reason on initialization failure. The account runtime is not activated by this tool.

### ST02/ST06: authorized collection
Configure these in the application runtime and scheduler environment only, after obtaining actual permission and confirming the unit:
```ini
KRISHIGO_MARKET_IMPORT=enabled
KRISHIGO_MARKET_SYNC=enabled
KRISHIGO_SUGAR_AUTOMATIC=enabled
KRISHIGO_SUGAR_TENDERS_FORMAT=html
KRISHIGO_SUGAR_TENDERS_UNIT=<confirmed-unit>
KRISHIGO_SUGAR_RIGHTS_REFERENCE=<actual-permission-reference>
KRISHIGO_PUBLIC_LICENSED_MARKETS=enabled
```
Use the public flag only if the authorization permits this audience. A licensed JSON endpoint and server-only token are also supported by the existing importer. Schedule the installed private api-service/bin/market_sync.py as the application owner every minute. Its existing interval/cooldown/lock logic controls actual source requests. A due refresh does not imply a live offer. Do not install secrets in Git, VITE variables or public JSON. Check the status, a real nonempty tender response, original observation dates, actual rate unit, and at least three source quotations including GST. No cron or hosting credentials are available from repository CI.

### ST03–ST10: explorer
The dedicated /krishigo/sugar/tenders/ screen defaults to India today and selects the most recent earlier date among available matching observations when today's report is absent. Manual dates are preserved. Filters cover state/zone, mill, grade, season, provider and text. The table separates quoted rate, tax basis, ex-GST, GST, payment and lifting. Data can be refreshed manually and with bounded polling. History uses up to 30 existing archived snapshots, subject to scan, byte and row limits; the client fetches up to 5,000 validated rows with snapshot consistency checks. Reports do not claim completeness beyond these limits. Charts show lowest GST-inclusive daily quote only for a comparable selected mill/grade, single provider, season and unit. CSV export protects spreadsheet formula injection; Excel export is SpreadsheetML XML (not native XLSX). Both export filtered loaded records only.

### ST11: secondary providers
Supported manual tender provider identities: chinimandi, ebuysugar, webuysugar, sugarmart. Use only a reviewed canonical CSV/JSON file matching the existing importer schema. Do not relabel procurement notices as mill sale quotes.
```sh
# Set KRISHIGO_TENDER_EBUYSUGAR_RIGHTS_REFERENCE to a real authorization in private env first.
python3 api-service/bin/market_import.py --source sugar-tenders --provider ebuysugar --file /private/reviewed.json
# Inspect preview and repeat with --approve EXACT_SHA256.
```
Each secondary provider requires its own nonempty rights reference; public display additionally requires that provider ID in KRISHIGO_TENDER_PUBLIC_PROVIDERS (comma-separated), plus the existing global licensed public gate. Automatic ChiniMandi refresh preserves other providers. No unverified secondary API or scraping connector is enabled; manually approved imports are the supported secondary acquisition mode. A new provider is not a verified feed until a real authorized file is accepted.

### ST12: on-screen alerts
A selected comparable quotation unit and tax basis can be evaluated against a user-entered maximum price. Payment/lifting deadlines within a selected day range are counted. These are on-screen alerts only during bounded refresh and are not persistent background push/email notifications. Always confirm tender availability and deadlines with the mill. No external notification channels are configured.

### Release acceptance
Run all repository CI jobs, verify main canonical digiops-release artifact, deploy via DigiOps, then check storage status and verify actual nonempty tenders against source. Report archive/export/filter/alert behavior with a real approved report. Unit and browser fixtures are regression evidence, not production provider acceptance. ST01/02/06/11/12 require separate operational acceptance for live collection/automated secondary data/background delivery.

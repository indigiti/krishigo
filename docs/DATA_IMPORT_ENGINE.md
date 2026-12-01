# Experimental Data Import Engine — branch review only

Source reference: indigiti/krushiworld commit 987590861d6c63858936e0d361f8cd2f7fea12cf. Reuses its published API, scheduling, deterministic normalization, atomic snapshots, content hashes and last-good protection. Does not run duplicate upstream scrapers.

## Host setup
Use the protected PHP review bundle, not the static release. Set KRISHIGO_MARKET_IMPORT=enabled, KRISHIGO_MARKET_DATA_DIR (precreated private writable directory, shared by CLI and PHP with appropriate private ownership/ACL), KRISHIGO_PUBLIC_ROOT (actual public document root), existing staging auth and JSON controls. Optional KRISHIGO_KW_USER and KRISHIGO_KW_PASSWORD are CLI-only upstream Basic credentials. Never commit them. Run Python 3.10+ on Linux. Default is off. No MariaDB.

Run from private api-service:
```sh
python3 bin/market_import.py --source pune
python3 bin/market_import.py --source national --market agmarknet-REPLACE-WITH-ACTUAL-ID
```
Cron: invoke Pune with --scheduled every five minutes, and selected national IDs with --scheduled every six hours (per-partition locks and one-hour failure backoff). National market IDs must come from KrushiWorld's /api/v1/markets, not guessed. No claim of nationwide bulk import. Pune interval is fixed five minutes in this candidate, not the upstream time-of-day acquisition schedule. Actual connectivity and credentials require host acceptance.

Sugar CSV/JSON import is deliberately manual, only with documented redistribution permission and operator-verified data. No automated ChiniMandi scrape or API endpoint has been verified. CSV columns: market_id,market_name,name_en,unit,date,min,max,average,grade,tax_basis,price_type (name_en=Sugar, price_type=quoted, tax_basis=inclusive/exclusive); tenders additionally require tender_id, optionally payment_date,lifting_date. Quote rows can use equal min/max/average. JSON uses ok:true,data.records. Preview then pass the exact SHA256 as --approve, after checking against the original report. The file should contain a complete snapshot per source, not incremental deltas.
```sh
python3 bin/market_import.py --source sugar-wholesale --file /private/approved.csv
python3 bin/market_import.py --source sugar-wholesale --file /private/approved.csv --approve REVIEWED_HASH
```

## API/UI
Authenticated GET /api/v1/staging/market-data/rates?partition=pune&offset=0&limit=50 and staff-only /api/v1/staging/market-data/status. JSON Operations > Market imports reads published records and operational status; no network acquisition from HTTP or fake fallback. Dates older than one day flagged stale (conservative default, holidays not modeled). Price semantics, units and sugar tax basis preserved. Arrivals intentionally unknown because upstream Pune converts absent arrivals to zero.

Current/immutable hash archives/status stored separately in private JSON. Failure leaves current snapshot intact; backups and retention policies remain host responsibilities. Import status is latest attempt, not full job log. No UI upload, queue, configurable field mapping, market directory sync, history/compare API, alerts, Excel/XML/PDF ingestion, rollback UI, automated sugar acquisition or full product integration in this initial review. No live feed validation or deployment is implied by passing offline tests.

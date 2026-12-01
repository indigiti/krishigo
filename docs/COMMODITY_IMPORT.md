# Global commodity EOD import pilot

25 venue identifiers and 61 commodity identifiers are registered; this is a coverage target, not a verified active contract catalogue. No automatic exchange acquisition or paid entitlement is enabled.

Indian official report directory: https://www.sebi.gov.in/curation/commodity_derivatives.html
MCXCCL UDiFF: https://www.mcxccl.com/all-circulars/unified-distilled-file-formats-%28udiff%29
NCDEX UDiFF: https://ncdex.com/markets/bhavcopy
CME settlement access: https://www.cmegroup.com/articles/faqs/access-to-cme-group-settlement-data-faq.html

Run from private api-service, using the same KRISHIGO_MARKET_IMPORT, KRISHIGO_MARKET_DATA_DIR and KRISHIGO_PUBLIC_ROOT settings as the existing market importer.

Canonical CSV columns (JSON accepts array of objects): exchange,commodity,symbol,contract_id,expiry,trade_date,currency,quote_unit,open,high,low,close,settlement,volume,open_interest. Required identity and unit fields; OHLC may all be absent if settlement provided. Do not substitute zero for missing fields. Settlement is independent of close. No FX conversion. One exchange and trading date per file, outright futures only. Import full approved snapshots, not deltas. Contract IDs must be stable and unique per exchange. Prices currently accept nonnegative finite values only; negative-price contracts require extending validation. No options or continuous rolled series.

UDiFF CSV uses commodity segment CO, COF instrument type, exchange Src, FinInstrmId, TckrSymb, TradDt, XpryDt, OpnPric, HghPric, LwPric, ClsPric, SttlmPric, TtlTradgVol, OpnIntrst. Supply a reviewed JSON contract map keyed by FinInstrmId with symbol, commodity, currency and quote_unit. This prevents incorrect lot/unit assumptions. Other instrument types excluded. Real files for each exchange still need acceptance; exchange-specific source codes may need mapping. Extract official ZIPs outside this importer. No direct downloading or scraping.

Example (use actual verified date, file, source URL and internal agreement reference):
```sh
python3 bin/commodity_import.py --exchange mcx --date YYYY-MM-DD --format udiff-csv --file /private/report.csv --contract-map /private/contracts.json --source-url https://www.mcxindia.com/market-data/bhavcopy --rights-reference AGREEMENT-ID
# Review preview, then repeat with --approve EXACT_SHA256
```
Source URL must be HTTPS and contain no credentials or query. Rights reference is an operator attestation, not automatic license verification. Only import data permitted for the intended audience. Data stored in private per-exchange/per-day snapshots plus latest snapshot. Backfill never replaces a later trading day. Conflicting daily revisions fail closed pending manual review. No public unauthenticated routes, no SQL.

Authenticated JSON Operations > Commodity markets shows registry, exchange/commodity filters, historical trading date and paginated contract quotes. API GET /api/v1/staging/commodities/registry and /rates?exchange=mcx&date=latest. No demo price fallback. Future work: vendor-specific acquisition and contract master discovery, actual per-exchange file tests, FX/unit conversions, expiry rolls, charts/heatmaps, alerts, live feed licensing, calendar and entitlement enforcement beyond private staging, retention/recovery. This branch is not a deploy approval.

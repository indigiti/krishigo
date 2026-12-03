# Sugar360 foundation
Six isolated manual import partitions: ex-mill, wholesale, retail, spot, london, new-york. No commercial rows are checked into Git. Existing tender and wholesale routes remain available. Open /krishigo/sugar/ for the new explorer.

Run from the installed private api-service directory, as application owner with existing private market storage configured. Use one saved TSV or Markdown pipe table per dataset, including the original headers. The ex-mill importer accepts repeated identical headers and preserves leading zero/alphanumeric mill codes. Other datasets require exactly one matching header. For the three ex-mill pages, concatenate them as TSV or Markdown with repeated headers, or import separately. Remove UI text that is not part of the table. Do not mix retail and wholesale tables. Explicitly verify unit and tax basis with the publisher. Spot tax may remain unknown; do not calculate comparable after-tax spreads until confirmed.

```sh
# Set KRISHIGO_MARKET_IMPORT=enabled and KRISHIGO_SUGAR360_RIGHTS_REFERENCE privately.
# Example only: unit must be confirmed, and rights reference must be real.
python3 bin/sugar360_import.py --dataset wholesale --file /private/wholesale.tsv --unit quintal --tax inclusive
# Repeat identical command with --approve EXACT_SHA256 from preview.
```

Retail uses kg only if confirmed, spot quintal only if confirmed, ex-mill quintal only if confirmed. London uses USD/tonne and New York US-cent/lb with --tax not-applicable and --quote-date YYYY-MM-DD from the verified quotation; contract month is not exact expiry. Chg is preserved as raw text because its unit is unspecified. No fabricated dates, settlement, or OHLC. All observations stored in private partitions with stable UUIDv5 identities, exact duplicates removed and conflicting records rejected. A code assigned inconsistent states can be imported privately for review but not publicly. Revisions require operator reconciliation. No automatic collector, browser upload, official price index, alerts, procurement calculator, SEO city pages or live futures subscription in this foundation PR.

Public disclosure needs explicit --public at both preview and approval, the existing global licensed market flag, and the matching server-side rights reference in PHP. Without those, the data remains restricted. The repository is public, so never add commercial source rows or rights references to Git. The deployed host needs actual files, authorized rights and environment configuration; a DigiOps artifact alone cannot load them. CI fixtures are synthetic only. 

# Sugar360 geographic intelligence

Routes: /krishigo/sugar/nearby/, /krishigo/sugar/map/, /krishigo/sugar/mills/. Same connected explorer; select a city or opt in to browser location. No account location persistence. Compare the minimum quote per mill for exactly the chosen report date, grade, season, INR and inclusive tax basis. Convert verified units to INR/quintal. No mixing stale per-mill dates. Map/list shows only matched reviewed mill code and state; no name-only fuzzy matching or guessed coordinates.

## Operator registry
Save a reviewed UTF-8 CSV outside public_html. Columns exactly: mill_code,name,state,district,latitude,longitude,source_url,verified_date. Use official mill directories and OpenStreetMap evidence to review each factory site; do not use city centroids. Check provider code and state independently. Verification date is the operator review date. No commercial data or fake locations in Git.

```sh
python3 bin/sugar360_locations.py --file /private/mills.csv
# Review and repeat with --approve EXACT_SHA256
```

The existing private market directory, market import flag and ex-mill rights gates apply. The registry merges reviewed code updates under a lock, separate from price snapshots. Only location GUID, coordinates, district and verification date are projected in authorized quote responses; evidence stays private. No actual mill coordinates are included in this release; the supplied tables contain no coordinates. Public prices still need authorized source import and matching rights reference.

## Maps and privacy
Leaflet is bundled locally and loaded lazily. The optional external OSM map is initiated by user action; ordinary browsing, filter and straight-line distance do not need map tiles. Tile provider may see viewed area. OSM attribution is visible; honor https://operations.osmfoundation.org/policies/tiles/ (no prefetch or offline download). For production scale procure compliant tiles or self-host. No automatic Nominatim/Overpass query and no production routing calls to public OSRM demo. External OSM links point to the selected mill. Estimated road distance uses user multiplier; actual road distance requires a separately provisioned routing service. No push/background alerts, only on-screen price threshold. Source discovery, review and data import remain operational work.

## Acceptance
Test actual reviewed mill and price rows after DigiOps deployment; no map pin should be generated for absent/conflicting registry identity. Verify mobile, permission denied, tile outage, matching grade/season/date, distance, quote unit, cost estimate and public rights gates. CI uses synthetic data only.

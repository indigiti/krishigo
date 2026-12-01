# Private JSON runtime backup and restore

Use only when all PHP requests, workers and scheduled writes have been stopped. This is an offline operator tool, not online coordinated backup or a substitute for a hosted disaster-recovery drill.

```sh
python3 tools/json_runtime_backup.py backup /private/kg/runtime /private/backups/kg-2026-12-01 --offline
python3 tools/json_runtime_backup.py restore /private/backups/kg-2026-12-01 /private/kg/restored-runtime --offline
```

The source must be a dedicated runtime directory, not the private app root. The destination must not exist. Both parents must be private, trusted and outside all web roots. The tool preserves recognized workflow state, last-good, journals, module registry and diagnostic queue documents plus initialization markers. It rejects unknown files, symlinks, malformed JSON and checksum mismatches; locks are not copied. Restore into a new location only. Review restored data and journal recovery before a controlled switch of KRISHIGO_JSON_STORE_DIR.

Credentials, account roster, sessions, provider cache, provider keys and deployment configuration are NOT included. Back these up separately using authorized secret-management procedures. Keep encrypted off-host copies with restricted access and retention. The checksum manifest detects accidental corruption, not a malicious actor able to rewrite both manifest and data. The tool does not establish a verified backup schedule, online consistency or target-host recovery acceptance.

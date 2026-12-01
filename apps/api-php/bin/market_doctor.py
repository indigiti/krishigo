#!/usr/bin/env python3
"""Private operator diagnostic and opt-in safe storage repair. Never print secret values."""
import argparse
import json
import os
from pathlib import Path
import stat

def check(root,public,repair=False):
    root=Path(root)
    public=Path(public)
    if root.resolve(strict=True)!=root or public.resolve(strict=True)!=public or not root.is_dir() or not public.is_dir() or root==public or root in public.parents or public in root.parents:
        raise ValueError("invalid private/public root")
    explicit=os.getenv("KRISHIGO_MARKET_DATA_DIR")
    independent=root/"market-state"
    legacy=root/"host-state/markets"
    if any(p.is_symlink() for p in (independent,root/"host-state",legacy)):
        raise ValueError("unsafe storage link")
    directory=Path(explicit) if explicit else independent if independent.is_dir() else legacy if legacy.is_dir() else independent
    if not directory.is_absolute() or directory.resolve()!=directory or public in directory.parents or directory in public.parents or directory==public:
        raise ValueError("invalid storage path")
    if repair:
        # Only repair the known application-owned paths, never arbitrary env paths.
        if directory not in (independent,legacy) or directory.parent.resolve()!=directory.parent or directory.parent.stat().st_uid!=os.geteuid():
            raise ValueError("repair requires owned application directory")
        if not directory.exists():
            directory.mkdir(mode=0o700)
        if not directory.is_dir() or directory.is_symlink() or directory.stat().st_uid!=os.geteuid():
            raise ValueError("repair requires owned non-symlink directory")
        directory.chmod(0o700)
    present=directory.is_dir()
    result={"storage_exists":present,"storage_private":present and stat.S_IMODE(directory.stat().st_mode)&0o077==0,
            "storage_writable":present and os.access(directory,os.R_OK|os.W_OK|os.X_OK),
            "collector_present":(root/"api-service/bin/market_sync.py").is_file(),
            "market_import_not_disabled":os.getenv("KRISHIGO_MARKET_IMPORT")!="disabled",
            "market_sync_not_disabled":os.getenv("KRISHIGO_MARKET_SYNC")!="disabled"}
    try:
        import market_import
        market_import.sugar_url("sugar-tenders")
        tender_configured=True
    except (ValueError,ImportError):tender_configured=False
    result["tender_source_configured"]=tender_configured
    result["public_tender_display_enabled"]=os.getenv("KRISHIGO_PUBLIC_LICENSED_MARKETS")=="enabled"
    result["tender_snapshot_present"]=present and (directory/"sugar-tenders.json").is_file() and not (directory/"sugar-tenders.json").is_symlink()
    return result

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--public-root",required=True)
    p.add_argument("--repair-storage",action="store_true",help="Explicitly create or chmod an owned private market directory only")
    args=p.parse_args()
    try:
        checks=check(Path(__file__).resolve().parents[2],Path(args.public_root).resolve(strict=True),args.repair_storage)
        ready=all(checks.values())
        print(json.dumps({"ready":ready,"checks":checks,"note":"Run as application owner. PHP-FPM and actual public report response require separate acceptance."}))
        return 0 if ready else 1
    except (OSError,ValueError):
        print(json.dumps({"ready":False,"error":"private_path_or_ownership_invalid"}))
        return 1
if __name__=="__main__":raise SystemExit(main())

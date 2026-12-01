#!/usr/bin/env python3
"""Detach only the fixed scheduler; never fetch from this launcher."""
import os
from pathlib import Path
import subprocess
import sys

def main():
    if len(sys.argv)!=2 or sys.argv[1] not in ("local","national") or os.getenv("KRISHIGO_VISITOR_SYNC")!="enabled":
        return 2
    worker=Path(__file__).resolve().with_name("market_sync.py")
    if not worker.is_file():return 2
    args=[sys.executable,str(worker),"--visitor"]
    if sys.argv[1]=="national":args.append("--national-only")
    subprocess.Popen(args,stdin=subprocess.DEVNULL,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,start_new_session=True,close_fds=True,cwd=worker.parent)
    return 0
if __name__=="__main__":sys.exit(main())

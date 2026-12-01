#!/usr/bin/env python3
"""Bounded scheduled or detached visitor synchronization."""
import datetime as dt
import fcntl
import json
import os
from pathlib import Path
import sys
import market_import as core

def configured(national_only=False):
    if national_only:return [("national","national",None)] if os.getenv("KRISHIGO_OGD_API_KEY","").strip() else []
    sources=[("pune","pune",None)]
    for key in ("sugar-wholesale","sugar-tenders"):
        try:core.sugar_url(key)
        except ValueError:continue
        sources.append((key,key,None))
    return sources

def state(root,key):
    try:
        d=core.read(root/(key+".status.json"))
        t=dt.datetime.fromisoformat(d["attempted_at"])
        return d,t.timestamp()
    except (OSError,ValueError,TypeError,KeyError,AttributeError):
        return {},0

def due(root,entry,now):
    key,source,_=entry
    d,last=state(root,key)
    from native_market import pune
    interval=(60 if d.get("status")=="failed" else max(60,pune.interval()//len(pune.CONFIG["markets"]))) if source=="pune" else (3600 if d.get("status")=="failed" else core.REGISTRY[source]["interval"])
    if not (root/("national-directory.json" if source=="national" else key+".json")).is_file() and d.get("status")!="failed":interval=60
    return last+interval<=now,last

def tick(root, runner=core.run, now=None,national_only=False,visitor=False):
    now=now if now is not None else dt.datetime.now(dt.timezone.utc).timestamp()
    lock=root/("national-worker.lock" if national_only else "sync-worker.lock")
    if lock.is_symlink():raise ValueError("unsafe worker lock")
    with lock.open("a") as fp:
        try:fcntl.flock(fp,fcntl.LOCK_EX|fcntl.LOCK_NB)
        except BlockingIOError:return {"status":"busy"}
        heartbeat=root/("national-heartbeat.json" if national_only else "sync-heartbeat.json")
        if not visitor:core.atomic(root/(("national" if national_only else "local")+"-cron-heartbeat.json"),{"schema":1,"heartbeat_at":core.stamp()})
        sources=configured(national_only)
        info={"schema":1,"heartbeat_at":core.stamp(),"status":"running","trigger":"visitor" if visitor else "cron","configured":[x[0] for x in sources],"results":{}}
        core.atomic(heartbeat,info)
        candidates=[]
        for entry in sources:
            ready,last=due(root,entry,now)
            if ready:
                signal=root/(entry[0]+".refresh-request")
                candidates.append((0 if signal.is_file() and not signal.is_symlink() else 1,last,entry))
        # At most three bounded imports per tick; old requests have priority without bypassing cooldown.
        for _,_,(key,source,market) in sorted(candidates)[:3]:
            info["active_source"]=key;info["heartbeat_at"]=core.stamp();core.atomic(heartbeat,info)
            try:
                if source=="national":
                    try:
                        count=core.native_national(root);out={"status":"imported","attempted_at":core.stamp(),"count":count}
                    except Exception:
                        out={"status":"failed","attempted_at":core.stamp()}
                    core.atomic(root/"national.status.json",out)
                else:out=runner(root,source,market=market,scheduled=True)
                info["results"][key]=out.get("status","unknown")
            except BlockingIOError:
                info["results"][key]="busy";continue
            except Exception:
                info["results"][key]="failed"
            signal=root/(key+".refresh-request")
            if not signal.is_symlink():signal.unlink(missing_ok=True)
        info.pop("active_source",None);info["heartbeat_at"]=core.stamp()
        info["status"]="degraded" if "failed" in info["results"].values() else "healthy"
        core.atomic(heartbeat,info);return info

def main():
    try:
        # Use the same explicit provisioning marker as the PHP runtime; never override host flags.
        private=Path(__file__).resolve().parents[2];state=private/"host-state"
        marker=state/"activation.json"
        if marker.is_file() and not marker.is_symlink() and not state.is_symlink() and state.stat().st_mode&0o077==0 and marker.stat().st_mode&0o077==0 and core.read(marker)=={"schema":1,"active":True}:
            os.environ.setdefault("KRISHIGO_MARKET_DATA_DIR",str(state/"markets"))
            os.environ.setdefault("KRISHIGO_PUBLIC_ROOT",str(private.parent.parent/"public_html"))
            os.environ.setdefault("KRISHIGO_MARKET_IMPORT","enabled")
            os.environ.setdefault("KRISHIGO_MARKET_SYNC","enabled")
        if os.getenv("KRISHIGO_MARKET_IMPORT")!="enabled" or os.getenv("KRISHIGO_MARKET_SYNC")!="enabled":raise ValueError("disabled")
        os.umask(0o077)
        import argparse
        parser=argparse.ArgumentParser(description=__doc__)
        parser.add_argument("--national-only",action="store_true")
        parser.add_argument("--visitor",action="store_true")
        args=parser.parse_args()
        if args.visitor and os.getenv("KRISHIGO_VISITOR_SYNC")!="enabled":raise ValueError("visitor disabled")
        if args.visitor:
            import signal
            signal.alarm(900 if args.national_only else 180)
        result=tick(core.root_path(),national_only=args.national_only,visitor=args.visitor)
        print(json.dumps(result))
        return 1 if result.get("status")=="degraded" else 0
    except Exception as e:
        print(json.dumps({"status":"failed","type":type(e).__name__}));return 1
if __name__=="__main__":sys.exit(main())

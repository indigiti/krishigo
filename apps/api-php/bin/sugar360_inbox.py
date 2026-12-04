"""Consume reviewed Sugar360 inbox jobs; only the private scheduled worker calls this."""
import fcntl,os,re
from pathlib import Path
import market_import as core
import sugar360_import as prices
import sugar360_locations as locations
DATASETS=(*prices.DATASETS,"locations")
def tick(root):
    inbox=root/"sugar360-inbox"
    if not inbox.exists():return None
    if inbox.is_symlink() or not inbox.is_dir() or inbox.stat().st_mode&0o077:raise ValueError("invalid inbox")
    for dataset in DATASETS:
        path=inbox/(dataset+".json");lock=inbox/(dataset+".lock")
        if not path.is_file() or path.is_symlink() or lock.is_symlink():continue
        with lock.open("a") as fp:
            try:fcntl.flock(fp,fcntl.LOCK_EX|fcntl.LOCK_NB)
            except BlockingIOError:continue
            job=core.read(path)
            if job.get("dataset")!=dataset or not re.fullmatch(r"[a-f0-9]{32}",str(job.get("id",""))):raise ValueError("invalid job")
            phase=job.get("status")
            if phase not in ("queued_preview","queued_approval"):continue
            try:
                text=job["text"]
                if not isinstance(text,str) or not text or len(text.encode())>1000000:raise ValueError("invalid data")
                approval=job["result"]["sha256"] if phase=="queued_approval" else None
                if dataset=="locations":
                    result=locations.persist(root,locations.parse(text),approval)
                else:
                    rows=prices.parse(text,dataset,job["unit"],job["tax"],job["quote_date"] or None)
                    result=prices.persist(root,dataset,rows,os.getenv("KRISHIGO_SUGAR360_RIGHTS_REFERENCE",""),job["public"] is True,approval)
                job["result"]=result
                job["status"]="previewed" if phase=="queued_preview" else "imported"
                if phase=="queued_approval":job.pop("text",None)
            except (ValueError,KeyError,TypeError,OSError) as exc:
                job["status"]="failed"
                # Never echo a source row, arbitrary filename or source credentials.
                msg=str(exc) if isinstance(exc,ValueError) else ""
                safe=("conflicting","invalid","approval digest mismatch","authorization","confirm","oversized","no matching","empty registry","multiple market","incomplete","expired","unsupported")
                job["error"]=msg if len(msg)<=180 and any(msg.startswith(x) for x in safe) and "'" not in msg and '"' not in msg else "Import validation failed; review the data and metadata."
                job.pop("text",None)
            job["updated_at"]=core.stamp()
            core.atomic(path,job)
            return {"dataset":dataset,"status":job["status"]}
    return None

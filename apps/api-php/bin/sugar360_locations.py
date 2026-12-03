"""Review and import mill locations independently of commercial quotations."""
import argparse,csv,fcntl,hashlib,io,json,math,os,re,uuid
from pathlib import Path
from urllib.parse import urlsplit
import market_import as core
from sugar360_import import NAMESPACE
def parse(text):
    reader=csv.DictReader(io.StringIO(text))
    fields={"mill_code","name","state","district","latitude","longitude","source_url","verified_date"}
    if set(reader.fieldnames or [])!=fields or len(reader.fieldnames)!=len(fields):raise ValueError("invalid location columns")
    result={}
    for row in reader:
        if None in row or any(v is None for v in row.values()):raise ValueError("invalid row")
        r={k:v.strip() for k,v in row.items()}
        code=r["mill_code"].upper();r["mill_code"]=code
        if not re.fullmatch(r"[A-Z0-9]{1,20}",code) or any(not r[k] or len(r[k])>200 for k in ("name","state","district")):raise ValueError("invalid mill identity")
        lat,lon=float(r["latitude"]),float(r["longitude"])
        if not math.isfinite(lat) or not math.isfinite(lon) or not (6<=lat<=38 and 68<=lon<=98):raise ValueError("coordinate outside India bounds")
        url=urlsplit(r["source_url"])
        if url.scheme!="https" or not url.hostname or url.username or url.password or url.query or url.fragment or len(r["source_url"])>1000:raise ValueError("reviewed HTTPS evidence required")
        d=core.dt.date.fromisoformat(r["verified_date"])
        if d.isoformat()!=r["verified_date"] or d>core.dt.datetime.now(core.TZ).date():raise ValueError("invalid verification date")
        r.update(latitude=lat,longitude=lon,guid=str(uuid.uuid5(NAMESPACE,"mill:"+code)))
        if code in result and result[code]!=r:raise ValueError("conflicting mill location")
        result[code]=r
        if len(result)>10000:raise ValueError("oversize registry")
    if not result:raise ValueError("empty registry")
    return sorted(result.values(),key=lambda r:r["mill_code"])
def persist(root,rows,approve=None):
    lockpath=root/"sugar360-locations.lock";target=root/"sugar360-locations.json"
    if lockpath.is_symlink() or target.is_symlink():raise ValueError("unsafe path")
    with lockpath.open("a") as lock:
        fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
        merged={}
        if target.exists():
            doc=core.read(target)
            if doc.get("schema")!=1 or core.digest(doc["records"])!=doc.get("sha256"):raise ValueError("invalid previous registry")
            merged={r["mill_code"]:r for r in doc["records"]}
        for r in rows:merged[r["mill_code"]]=r
        records=sorted(merged.values(),key=lambda r:r["mill_code"])
        if len(records)>10000:raise ValueError("oversize registry")
        sha=core.digest(records)
        if approve is None:return {"status":"preview","sha256":sha,"count":len(records)}
        if approve!=sha:raise ValueError("approval digest mismatch")
        core.atomic(target,{"schema":1,"records":records,"sha256":sha,"imported_at":core.stamp()})
        return {"status":"imported","count":len(records)}
def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument("--file",type=Path,required=True);p.add_argument("--approve");a=p.parse_args()
    if os.getenv("KRISHIGO_MARKET_IMPORT")!="enabled":p.error("market import disabled")
    try:
        root=core.root_path()
        if root.stat().st_mode&0o077:raise ValueError("private permissions required")
        with a.file.open("rb") as f:raw=f.read(core.MAX+1)
        if len(raw)>core.MAX:raise ValueError("oversize")
        print(json.dumps(persist(root,parse(raw.decode("utf-8-sig")),a.approve)))
    except (ValueError,OSError,KeyError) as e:p.exit(2,str(e)+"\n")
if __name__=="__main__":main()

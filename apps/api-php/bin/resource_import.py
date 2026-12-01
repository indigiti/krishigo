#!/usr/bin/env python3
"""Operator-only authorized resource snapshot import. No public upload, scraping or arbitrary URL fetching."""
import argparse
import datetime as dt
import fcntl
import hashlib
import json
import os
from pathlib import Path
import stat
import tempfile
from urllib.parse import urlsplit
import uuid

MAX_BYTES=2_000_000
def read(path):
    if path.is_symlink() or not path.is_file() or path.stat().st_size>MAX_BYTES:raise ValueError("invalid input file")
    return json.loads(path.read_text(encoding="utf-8"))
def clean(value,limit):
    if not isinstance(value,str) or not value.strip() or len(value.encode())>limit or any(ord(c)<32 and c not in "\n\t" for c in value):raise ValueError("invalid text")
    return value.strip()
def normalize(doc,registry,today=None):
    if not isinstance(doc,dict) or doc.get("schema")!=1 or doc.get("public_redistribution_authorized") is not True:raise ValueError("explicit publication permission required")
    rights=clean(doc.get("rights_reference"),300)
    reviewed=clean(doc.get("reviewed_by"),100)
    source_id=doc.get("source_id")
    catalog={s["id"]:s for s in registry["sources"]}
    if source_id not in catalog:raise ValueError("unknown source")
    source=catalog[source_id];host=urlsplit(source["url"]).hostname
    rows=doc.get("records")
    if not isinstance(rows,list) or not 1<=len(rows)<=500:raise ValueError("invalid record count")
    now=today or dt.date.today();out=[];seen=set()
    for row in rows:
        if not isinstance(row,dict):raise ValueError("invalid record")
        title=clean(row.get("title"),180);summary=clean(row.get("summary"),700)
        url=clean(row.get("url"),500);p=urlsplit(url)
        if p.scheme!="https" or p.hostname!=host or p.port not in (None,443) or p.username or p.password or p.fragment:raise ValueError("unapproved source URL")
        date=clean(row.get("source_date"),10)
        if dt.date.fromisoformat(date).isoformat()!=date or dt.date.fromisoformat(date)>now:raise ValueError("invalid source date")
        modules=row.get("modules")
        if not isinstance(modules,list) or not modules or any(type(m) is not int or m not in source["modules"] for m in modules):raise ValueError("invalid module mapping")
        guid=str(uuid.uuid5(uuid.NAMESPACE_URL,source_id+":"+url+":"+title))
        if guid in seen:raise ValueError("duplicate resource")
        seen.add(guid)
        out.append({"guid":guid,"title":title,"summary":summary,"url":url,"source_date":date,"modules":sorted(set(modules))})
    return {"schema":1,"source_id":source_id,"rights_reference":rights,"reviewed_by":reviewed,"imported_at":dt.datetime.now(dt.timezone.utc).isoformat(),"public_redistribution_authorized":True,"records":out}
def publish(root,doc):
    if root.is_symlink() or root.resolve()!=root or not root.is_dir() or stat.S_IMODE(root.stat().st_mode)&0o077:raise ValueError("private JSON directory required")
    source=doc["source_id"]
    dest=root/("resource-"+source+".json");lock=root/"resource-import.lock"
    if dest.is_symlink() or lock.is_symlink():raise ValueError("unsafe resource path")
    raw=json.dumps(doc,ensure_ascii=False,separators=(",",":")).encode()
    if len(raw)>MAX_BYTES:raise ValueError("snapshot too large")
    fd=os.open(lock,os.O_CREAT|os.O_RDWR|os.O_NOFOLLOW,0o600)
    with os.fdopen(fd,"r+b") as fp:
        fcntl.flock(fp,fcntl.LOCK_EX)
        if dest.exists():
            previous=read(dest)
            latest=max(r["source_date"] for r in previous["records"])
            if max(r["source_date"] for r in doc["records"])<latest:raise ValueError("older snapshot rejected")
            if previous["records"]==doc["records"]:return "unchanged"
        fd,tmp=tempfile.mkstemp(prefix=".resource-",dir=root)
        try:
            with os.fdopen(fd,"wb") as out:os.fchmod(out.fileno(),0o600);out.write(raw);out.flush();os.fsync(out.fileno())
            os.replace(tmp,dest)
        finally:
            if os.path.exists(tmp):os.unlink(tmp)
    return "imported"
def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--file",required=True);p.add_argument("--store",required=True);p.add_argument("--public-root",required=True)
    a=p.parse_args()
    store=Path(a.store).absolute();web=Path(a.public_root).resolve(strict=True)
    if store==web or web in store.parents or store in web.parents:raise ValueError("store must be outside document root")
    reg=Path(__file__).resolve().parents[1]/"fixtures/official-sources.json"
    result=publish(store,normalize(read(Path(a.file)),read(reg)))
    print(json.dumps({"status":result}))
if __name__=="__main__":main()

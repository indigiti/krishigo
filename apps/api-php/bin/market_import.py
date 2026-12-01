#!/usr/bin/env python3
"""Private server CLI; adapted from KrushiWorld refresh.py/national.py at 987590861d6c63858936e0d361f8cd2f7fea12cf.
Collect direct source observations. No SQL or third-party packages.
"""
import argparse
import csv
import datetime as dt
import fcntl
import hashlib
import io
import json
import math
import os
from pathlib import Path
import re
import tempfile
import urllib.request
from urllib.parse import urlsplit
from zoneinfo import ZoneInfo

MAX = 16 * 1024 * 1024
TZ = ZoneInfo("Asia/Kolkata")
MARKET = re.compile(r"agmarknet-[a-z0-9-]{1,100}\Z")
REGISTRY = {
    "pune": {"label": "Pune APMC", "mode": "api", "interval": 300},
    "national": {"label": "AGMARKNET / data.gov.in", "mode": "api", "interval": 21600},
    "sugar-wholesale": {"label": "ChiniMandi wholesale", "mode": "manual-approved", "interval": 1800},
    "sugar-tenders": {"label": "ChiniMandi tenders", "mode": "manual-approved", "interval": 1800},
}

# Secondary providers use reviewed manual files only; no unverified API or scraping.
TENDER_PROVIDERS={"chinimandi":"ChiniMandi tenders","ebuysugar":"eBuySugar tenders","webuysugar":"WeBuySugar tenders","sugarmart":"SugarMart tenders"}

def provider_rows(rows,provider):
    if provider not in TENDER_PROVIDERS:
        raise ValueError("unknown tender provider")
    if provider!="chinimandi":
        if not os.getenv("KRISHIGO_TENDER_"+provider.upper()+"_RIGHTS_REFERENCE","").strip():
            raise ValueError("provider authorization required")
        for row in rows:
            row["source"]=TENDER_PROVIDERS[provider]
            row["feed"]=provider+"-"+row["feed"]
    return rows

def merge_tender_rows(old,new):
    # Each provider/market has independent publication dates. Keep other providers
    # and markets unchanged; never relabel an older quote as current.
    def key(row): return (row["source"],row["market_id"])
    latest={};prior={}
    for row in new:latest[key(row)]=max(latest.get(key(row),""),row["report_date"])
    for row in old:prior[key(row)]=max(prior.get(key(row),""),row["report_date"])
    if any(day<prior.get(k,"") for k,day in latest.items()):
        raise ValueError("older provider report")
    out=new+[row for row in old if key(row) not in latest]
    if len(out)>25000:raise ValueError("oversized tender snapshot")
    return sorted(out,key=lambda row:(row["source"],row["market_id"],row["report_date"],row["grade"] or "",row["tender_id"] or ""))

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None

def partition(source, market=None):
    if source == "national":
        if not isinstance(market, str) or not MARKET.fullmatch(market):
            raise ValueError("invalid market")
        return market
    if source not in REGISTRY or market is not None:
        raise ValueError("invalid source")
    return source

def sugar_url(source):
    if source not in ("sugar-wholesale","sugar-tenders"):
        raise ValueError("invalid sugar source")
    if os.getenv("KRISHIGO_SUGAR_AUTOMATIC")!="enabled" or not os.getenv("KRISHIGO_SUGAR_RIGHTS_REFERENCE","").strip():
        raise ValueError("automatic source disabled")
    suffix="WHOLESALE" if source=="sugar-wholesale" else "TENDERS"
    mode=os.getenv("KRISHIGO_SUGAR_"+suffix+"_FORMAT","json")
    if mode=="html":
        from native_market.sugar import URLS,UNITS
        if os.getenv("KRISHIGO_SUGAR_"+suffix+"_UNIT") not in UNITS:raise ValueError("confirmed quotation unit required")
        return URLS[source]
    if mode!="json":raise ValueError("unsupported sugar format")
    url=os.getenv("KRISHIGO_SUGAR_"+suffix+"_URL","")
    p=urlsplit(url)
    # Operator-configured licensed normalized JSON feed only; no browser URL, redirects or userinfo.
    if p.scheme!="https" or p.hostname not in ("www.chinimandi.com","chinimandi.com") or p.port not in (None,443) or p.username or p.password or p.fragment or not p.path or len(url)>2000:
        raise ValueError("licensed source endpoint required")
    return url

def fetch_sugar(source):
    url=sugar_url(source)
    suffix="WHOLESALE" if source=="sugar-wholesale" else "TENDERS"
    html_mode=os.getenv("KRISHIGO_SUGAR_"+suffix+"_FORMAT","json")=="html"
    headers={"Accept":"text/html,application/xhtml+xml" if html_mode else "application/json","User-Agent":"KrishiGo-DataSync/1.0"}
    token=os.getenv("KRISHIGO_SUGAR_API_TOKEN","")
    if token and not html_mode: headers["Authorization"]="Bearer "+token
    opener=urllib.request.build_opener(urllib.request.ProxyHandler({}),NoRedirect())
    with opener.open(urllib.request.Request(url,headers=headers),timeout=30) as r:
        expected=("text/html","application/xhtml+xml") if html_mode else ("application/json",)
        if r.status!=200 or r.headers.get_content_type() not in expected:
            raise ValueError("invalid licensed source response")
        raw=r.read(MAX+1)
    if len(raw)>MAX: raise ValueError("oversize")
    if html_mode:
        from native_market.sugar import parse
        return parse(raw.decode("utf-8-sig"),source,os.environ["KRISHIGO_SUGAR_"+suffix+"_UNIT"],dt.datetime.now(TZ).date())
    data=json.loads(raw)
    if not isinstance(data,dict) or data.get("ok") is not True or not isinstance(data.get("data"),dict):
        raise ValueError("invalid licensed envelope")
    rows=data["data"].get("records")
    if not isinstance(rows,list) or data["data"].get("count")!=len(rows) or data["data"].get("complete") is not True:
        raise ValueError("incomplete licensed snapshot")
    return data

def fetch(source, market=None):
    partition(source,market)
    if source.startswith("sugar-"):return fetch_sugar(source)
    raise ValueError("use native scheduled source collector")

def native_pune(root):
    from native_market import pune
    # Reuse previously published feed data on failures; one feed per worker tick.
    target=root/"pune.json"
    old=snapshot(target,"pune")["records"] if target.exists() else []
    feeds=pune.CONFIG["markets"]
    cursor=root/"pune-cursor.json"
    position=read(cursor).get("next",0) if cursor.exists() else 0
    index=int(position)%len(feeds);feed=feeds[index]
    atomic(cursor,{"next":(index+1)%len(feeds)})
    prior=[r for r in old if r["feed"]==feed["slug"]]
    previous=max((r["report_date"] for r in prior),default=None)
    found=pune.find_latest_populated(feed,previous)
    if not found:raise ValueError("no populated APMC feed")
    date,rows,_=found
    if previous and date<previous:raise ValueError("older APMC feed")
    fresh=normalize({"ok":True,"data":{"records":rows,"meta":{"records":len(rows)}}},"pune")
    # Preserve all other feeds and their original provenance.
    return sorted([r for r in old if r["feed"]!=feed["slug"]]+fresh,key=lambda r:(r["market_id"],r["feed"],r["commodity"],r["unit"]))

def native_national(root):
    from native_market import national
    key=os.getenv("KRISHIGO_OGD_API_KEY","")
    raw=national.retrieve(key)
    grouped={};metadata={}
    invalid=0
    for row in raw:
        item=national.transform(row)
        if item is None:invalid+=1;continue
        mid=item["market_id"]
        grouped.setdefault(mid,[]).append(item)
        metadata[mid]={"market_id":mid,"name_en":item["market_name"],"state":item["state"],"district":item["district"]}
    if not grouped or invalid>len(raw)*0.1:raise ValueError("invalid national dataset")
    # Validate every partition before replacing any snapshot. Keep old markets on failure.
    normalized={mid:normalize({"ok":True,"data":{"records":items,"count":len(items)}},"national",mid) for mid,items in grouped.items()}
    path=root/"national-directory.json"
    previous=read(path).get("markets",[]) if path.exists() else []
    directory={m["market_id"]:{**m,"records":0} for m in previous}
    stamp_value=stamp()
    failed=0
    for mid,rows in normalized.items():
        try:
            publish(root,mid,rows,stamp_value)
            directory[mid]={**metadata[mid],"records":len(rows)}
        except ValueError:
            failed+=1
            if mid not in directory:raise
    atomic(path,{"schema":1,"markets":sorted(directory.values(),key=lambda m:(m["state"],m["district"],m["name_en"]))})
    if failed:raise ValueError("one or more national markets retained previous snapshot")
    return len(raw)-invalid

def label(row, key, optional=False):
    v = row.get(key)
    if optional and (v is None or v==""):
        return None
    if not isinstance(v,str) or not v.strip() or len(v)>240 or any(ord(c)<32 for c in v):
        raise ValueError("invalid "+key)
    return v.strip()

def number(value):
    if isinstance(value,bool) or not isinstance(value,(int,float,str)):
        raise ValueError("invalid number")
    if isinstance(value,str) and not re.fullmatch(r"\d{1,12}(?:\.\d{1,6})?",value):
        raise ValueError("invalid number")
    v=float(value)
    if not math.isfinite(v) or not 0<=v<=1e12:
        raise ValueError("invalid number")
    return v

def normalize(payload, source, market=None, today=None):
    partition(source,market)
    today=today or dt.datetime.now(TZ).date()
    if not isinstance(payload,dict) or payload.get("ok") is not True or not isinstance(payload.get("data"),dict):
        raise ValueError("invalid envelope")
    data=payload["data"]; raw=data.get("records")
    if not isinstance(raw,list) or not 0<len(raw)<=25000:
        raise ValueError("empty or oversized dataset")
    if source=="national" and data.get("count")!=len(raw):
        raise ValueError("possibly truncated national dataset")
    if source=="pune" and data.get("meta",{}).get("records")!=len(raw):
        raise ValueError("incomplete Pune snapshot")
    result={}
    for r in raw:
        if not isinstance(r,dict):
            raise ValueError("invalid row")
        sugar=source.startswith("sugar-")
        date=label(r,"date")
        day=dt.date.fromisoformat(date)
        if day.isoformat()!=date or day>today:
            raise ValueError("invalid date")
        market_id=label(r,"market_id")
        if not re.fullmatch(r"[a-z0-9-]{1,110}",market_id) or (source=="national" and market_id!=market):
            raise ValueError("invalid market")
        feed=label(r,"feed_slug",True) or market_id
        commodity=label(r,"name_en",True) or label(r,"source_name",True) or label(r,"name_mr")
        unit=label(r,"unit")
        lo,hi,price=(number(r.get(k)) for k in ("min","max","average"))
        if not lo<=price<=hi:
            raise ValueError("invalid range")
        if source=="national" and (r.get("price_type")!="modal" or unit!="quintal"):
            raise ValueError("invalid modal semantics")
        if sugar and (commodity.lower()!="sugar" or not label(r,"grade") or r.get("tax_basis") not in ("inclusive","exclusive") or r.get("price_type")!="quoted"):
            raise ValueError("invalid sugar quote semantics")
        item={"source":REGISTRY[source]["label"],"market_id":market_id,"feed":feed,
              "market":label(r,"market_name",True) or label(r,"market_name_en"),
              "commodity":commodity,"commodity_mr":label(r,"name_mr",True),
              "variety":label(r,"variety",True),"grade":label(r,"grade",True),
              "unit":unit,"currency":"INR","report_date":date,"min":lo,"max":hi,"price":price,
              "price_type":"quoted" if sugar else ("modal" if source=="national" else "average"),
              "tax_basis":r.get("tax_basis") if sugar else None,
              "tender_id":label(r,"tender_id") if source=="sugar-tenders" else None,
              "payment_date":label(r,"payment_date",True) if source=="sugar-tenders" else None,
              "lifting_date":label(r,"lifting_date",True) if source=="sugar-tenders" else None,
              "arrival":number(r["arrival"]) if source=="pune" and r.get("arrival") is not None else None}
        if source=="sugar-tenders" and "rate_ex_gst" in r:
            item.update({k:label(r,k,True) for k in ("mill_code","state_zone","season","tender_number")})
            item["rate_ex_gst"]=number(r["rate_ex_gst"]);item["gst_amount"]=number(r["gst_amount"])
            if abs(item["rate_ex_gst"]+item["gst_amount"]-price)>0.011:raise ValueError("inconsistent GST")
        for field in ("payment_date","lifting_date"):
            if item[field] is not None and dt.date.fromisoformat(item[field]).isoformat()!=item[field]:
                raise ValueError("invalid deadline")
        key=json.dumps([market_id,feed,commodity,item["commodity_mr"],item["variety"],item["grade"],unit,date,item["tax_basis"],item["tender_id"]],ensure_ascii=False)
        # APMC may publish several observations for the same named crop/unit.
        # Preserve distinct native rows, not synthetic grades or averages.
        if source=="pune" and r.get("market_slug")==feed:
            key=json.dumps([key,lo,hi,price,item["arrival"]],ensure_ascii=False)
        if key in result and result[key]!=item:
            raise ValueError("conflicting duplicate")
        result[key]=item
    return [result[k] for k in sorted(result)]

def atomic(path,doc):
    raw=json.dumps(doc,ensure_ascii=False,allow_nan=False,sort_keys=True).encode()
    if len(raw)>MAX:
        raise ValueError("oversize snapshot")
    fd,tmp=tempfile.mkstemp(prefix=".import-",dir=path.parent)
    try:
        with os.fdopen(fd,"wb") as f:
            f.write(raw); f.flush(); os.fsync(f.fileno())
        os.replace(tmp,path)
        dfd=os.open(path.parent,os.O_RDONLY)
        try: os.fsync(dfd)
        finally: os.close(dfd)
    finally:
        if os.path.exists(tmp): os.unlink(tmp)

def digest(rows):
    return hashlib.sha256(json.dumps(rows,ensure_ascii=False,sort_keys=True).encode()).hexdigest()

def read(path):
    if path.is_symlink():
        raise ValueError("unsafe file")
    with path.open("rb") as f: raw=f.read(MAX+1)
    if len(raw)>MAX: raise ValueError("oversize")
    return json.loads(raw)

def snapshot(path,key):
    doc=read(path)
    if doc.get("schema")!=1 or doc.get("partition")!=key or not isinstance(doc.get("records"),list) or not doc["records"] or digest(doc["records"])!=doc.get("sha256"):
        raise ValueError("corrupt snapshot")
    return doc

def publish(root,key,rows,stamp):
    target=root/(key+".json")
    sha=digest(rows)
    if target.exists():
        old=snapshot(target,key)
        def dates(items):
            out={}
            for row in items:
                k=(row["market_id"],row["feed"])
                out[k]=max(out.get(k,""),row["report_date"])
            return out
        current=dates(rows)
        if any(current.get(k,"")<v for k,v in dates(old["records"]).items()):
            raise ValueError("missing or older feed")
        if len(old["records"])>=100 and len(rows)*4<=len(old["records"]):
            raise ValueError("suspicious drop")
        if old["sha256"]==sha:
            return "unchanged"
    doc={"schema":1,"partition":key,"sha256":sha,"imported_at":stamp,"records":rows}
    history=root/"history"; history.mkdir(mode=0o700,exist_ok=True)
    arc=history/(key+"-"+sha+".json")
    if not arc.exists(): atomic(arc,doc)
    else: snapshot(arc,key)
    atomic(target,doc)
    return "imported"

def manual(path,source):
    if not source.startswith("sugar-"):
        raise ValueError("manual input limited to approved sugar sources")
    with path.open("rb") as f: raw=f.read(MAX+1)
    if len(raw)>MAX: raise ValueError("oversize file")
    if path.suffix.lower()==".csv":
        rows=list(csv.DictReader(io.StringIO(raw.decode("utf-8-sig"))))
        return {"ok":True,"data":{"records":rows}}
    if path.suffix.lower()==".json": return json.loads(raw)
    raise ValueError("unsupported file type")

def root_path():
    root=Path(os.environ["KRISHIGO_MARKET_DATA_DIR"]).resolve(strict=True)
    public=Path(os.environ["KRISHIGO_PUBLIC_ROOT"]).resolve(strict=True)
    if not root.is_dir() or not public.is_dir() or root==public or public in root.parents or root in public.parents:
        raise ValueError("private store required")
    return root

def stamp(): return dt.datetime.now(dt.timezone.utc).isoformat()

def run(root,source,market=None,file=None,approve=False,scheduled=False,provider='chinimandi'):
    if provider!='chinimandi' and (source!='sugar-tenders' or file is None):raise ValueError('secondary provider requires reviewed tender file')
    key=partition(source,market)
    status=root/(key+".status.json")
    lock_path=root/(key+".lock")
    if lock_path.is_symlink(): raise ValueError("unsafe lock")
    with lock_path.open("a") as lock:
        fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
        if scheduled and status.exists():
            prev=read(status)
            elapsed=(dt.datetime.now(dt.timezone.utc)-dt.datetime.fromisoformat(prev["attempted_at"])).total_seconds()
            interval=60 if source=="pune" else REGISTRY[source]["interval"] or 3600
            if (root/(key+".json")).is_file() or prev["status"]=="failed":
                if elapsed<(60 if source=="pune" else 3600 if prev["status"]=="failed" else interval):
                    return {"status":"not_due"}
            elif elapsed<60:
                return {"status":"not_due"}
        try:
            if file is None:
                if source=="pune":rows=native_pune(root)
                elif source=="national":raise ValueError("use native national batch scheduler")
                else:
                    rows=normalize(fetch(source,market),source,market)
                    suffix="WHOLESALE" if source=="sugar-wholesale" else "TENDERS"
                    if source=="sugar-tenders" and (root/(key+".json")).exists():
                        rows=merge_tender_rows(snapshot(root/(key+".json"),key)["records"],rows)
                    elif os.getenv("KRISHIGO_SUGAR_"+suffix+"_FORMAT","json")=="html" and (root/(key+".json")).exists():
                        # Rolling reports omit mills/cities that did not publish today.
                        # Preserve previous valid observations and original dates per missing market.
                        old=snapshot(root/(key+".json"),key)["records"]
                        latest={}
                        for row in rows:latest[row["market_id"]]=max(latest.get(row["market_id"],""),row["report_date"])
                        prior={}
                        for row in old:prior[row["market_id"]]=max(prior.get(row["market_id"],""),row["report_date"])
                        rows=[r for r in rows if r["report_date"]>=prior.get(r["market_id"],"")]+[r for r in old if latest.get(r["market_id"],"")<prior[r["market_id"]]]
                        if len(rows)>25000:raise ValueError("oversized rolling report")
                        rows=sorted(rows,key=lambda r:(r["market_id"],r["report_date"],r["grade"] or "",r["tender_id"] or ""))
            else:
                rows=normalize(manual(file,source),source,market)
                if source=="sugar-tenders":
                    rows=provider_rows(rows,provider)
                    if (root/(key+".json")).exists():rows=merge_tender_rows(snapshot(root/(key+".json"),key)["records"],rows)
                if not approve:
                    return {"status":"preview","count":len(rows),"sha256":digest(rows),"sample":rows[:5]}
                # Operator approval is explicit and pinned to the preview hash.
                if approve!=digest(rows):
                    raise ValueError("approval digest mismatch")
            state=publish(root,key,rows,stamp())
            info={"status":state,"attempted_at":stamp(),"count":len(rows)}
            atomic(status,info)
            return info
        except Exception as exc:
            # No raw upstream payload or secret-bearing URLs in logs.
            atomic(status,{"status":"failed","attempted_at":stamp(),"type":type(exc).__name__})
            raise

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--source",choices=list(REGISTRY),required=True)
    p.add_argument("--market")
    p.add_argument("--provider",choices=list(TENDER_PROVIDERS),default="chinimandi",help="Reviewed manual tender provider")
    p.add_argument("--file",type=Path)
    p.add_argument("--approve",help="SHA256 from reviewed manual preview")
    p.add_argument("--scheduled",action="store_true")
    a=p.parse_args()
    try:
        if os.getenv("KRISHIGO_MARKET_IMPORT")!="enabled": raise ValueError("disabled")
        if (a.file is None and a.approve) or (a.file is not None and a.scheduled): raise ValueError("invalid mode")
        os.umask(0o077)
        print(json.dumps(run(root_path(),a.source,a.market,a.file,a.approve,a.scheduled,a.provider),ensure_ascii=False))
        return 0
    except Exception as e:
        print(json.dumps({"status":"failed","type":type(e).__name__}))
        return 1

if __name__=="__main__": raise SystemExit(main())

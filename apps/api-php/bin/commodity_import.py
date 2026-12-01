#!/usr/bin/env python3
"""Contract-aware end-of-day imports. No network, no live-feed claims."""
import argparse
import csv
import datetime as dt
import fcntl
import hashlib
import io
import json
import os
from pathlib import Path
import re
from urllib.parse import urlsplit
import market_import as core

REG=json.loads((Path(__file__).resolve().parents[1]/"fixtures"/"commodity-exchanges.json").read_text())
EX={x["id"]:x for x in REG["exchanges"]}
COM={x["id"] for x in REG["commodities"]}
TOKEN=re.compile(r"[A-Za-z0-9._-]{1,100}\Z")
CURRENCY=re.compile(r"[A-Z]{3}\Z")

def date(s):
    if not isinstance(s,str) or dt.date.fromisoformat(s).isoformat()!=s:
        raise ValueError("invalid date")
    return s

def optional(v):
    return None if v in (None,"") else core.number(v)

def rows_from(path,fmt):
    with path.open("rb") as f: raw=f.read(core.MAX+1)
    if len(raw)>core.MAX: raise ValueError("oversize input")
    if fmt=="canonical-json":
        rows=json.loads(raw)
    else:
        reader=csv.DictReader(io.StringIO(raw.decode("utf-8-sig"),newline=""))
        if not reader.fieldnames or len(set(reader.fieldnames))!=len(reader.fieldnames):
            raise ValueError("duplicate headers")
        rows=list(reader)
    if not isinstance(rows,list) or not 0<len(rows)<=25000 or any(not isinstance(r,dict) or None in r for r in rows):
        raise ValueError("invalid input rows")
    return rows

def udiff(rows,mapping,exchange):
    if exchange not in ("mcx","ncdex","nse","bse"):raise ValueError("unsupported UDiFF exchange")
    out=[]
    for r in rows:
        if r.get("Sgmt")!="CO":raise ValueError("not commodity segment")
        if r.get("Src","").lower()!=exchange:raise ValueError("wrong exchange")
        # Only outright commodity futures. Options/index derivatives require a separate schema.
        if r.get("FinInstrmTp")!="COF":continue
        symbol=r.get("TckrSymb")
        ident=r.get("FinInstrmId")
        meta=mapping.get(ident)
        if not isinstance(meta,dict) or meta.get("symbol")!=symbol:raise ValueError("missing verified contract specification")
        out.append({"exchange":exchange,"commodity":meta.get("commodity"),"symbol":symbol,
                    "contract_id":ident,"expiry":r.get("XpryDt"),"trade_date":r.get("TradDt"),
                    "currency":meta.get("currency"),"quote_unit":meta.get("quote_unit"),
                    "open":r.get("OpnPric"),"high":r.get("HghPric"),"low":r.get("LwPric"),
                    "close":r.get("ClsPric"),"settlement":r.get("SttlmPric"),
                    "volume":r.get("TtlTradgVol"),"open_interest":r.get("OpnIntrst")})
    return out

def normalize(rows,exchange,day):
    if exchange not in EX or date(day)>dt.datetime.now(core.TZ).date().isoformat():raise ValueError("invalid partition")
    if not rows or len(rows)>25000:raise ValueError("empty or oversized futures dataset")
    result={}
    for r in rows:
        if not isinstance(r,dict) or r.get("exchange")!=exchange or date(r.get("trade_date"))!=day:raise ValueError("wrong source or date")
        commodity=r.get("commodity")
        if not isinstance(commodity,str) or commodity not in COM:raise ValueError("unknown commodity")
        symbol=core.label(r,"symbol");ident=core.label(r,"contract_id")
        if not TOKEN.fullmatch(symbol) or not TOKEN.fullmatch(ident):raise ValueError("invalid contract")
        expiry=date(r.get("expiry"))
        if expiry<day:raise ValueError("expired contract")
        currency=core.label(r,"currency")
        if not CURRENCY.fullmatch(currency):raise ValueError("invalid currency")
        unit=core.label(r,"quote_unit")
        values={k:optional(r.get(k)) for k in ("open","high","low","close","settlement","volume","open_interest")}
        o,h,l,c=(values[k] for k in ("open","high","low","close"))
        if any(x is not None for x in (o,h,l,c)) and (None in (o,h,l,c) or not l<=o<=h or not l<=c<=h):
            raise ValueError("invalid OHLC")
        if c is None and values["settlement"] is None:raise ValueError("no published price")
        for k in ("volume","open_interest"):
            if values[k] is not None and not values[k].is_integer():raise ValueError("invalid count")
        item={"exchange":exchange,"commodity":commodity,"symbol":symbol,"contract_id":ident,
              "expiry":expiry,"trade_date":day,"currency":currency,"quote_unit":unit,
              "instrument":"futures","frequency":"end_of_day",**values}
        if ident in result and result[ident]!=item:raise ValueError("conflicting contract")
        result[ident]=item
    return [result[k] for k in sorted(result)]

def provenance(url,rights):
    u=urlsplit(url)
    if u.scheme!="https" or not u.hostname or u.username or u.password or u.query or u.fragment or len(url)>500:
        raise ValueError("source URL must be non-secret HTTPS")
    if not TOKEN.fullmatch(rights):raise ValueError("invalid rights reference")
    return {"source_url":url,"rights_reference":rights}

def persist(root,exchange,day,rows,proof,approval=None):
    doc={"schema":1,"exchange":exchange,"trade_date":day,"provenance":proof,"records":rows}
    sha=hashlib.sha256(json.dumps(doc,sort_keys=True,ensure_ascii=False).encode()).hexdigest()
    if approval is None:return {"status":"preview","count":len(rows),"sha256":sha,"sample":rows[:5]}
    if approval!=sha:raise ValueError("approval digest mismatch")
    doc.update({"sha256":sha,"imported_at":core.stamp()})
    prefix="exchange-"+exchange
    target=root/(prefix+"-"+day+".json")
    current=root/(prefix+"-latest.json")
    with (root/(prefix+".lock")).open("a") as lock:
        fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
        old=core.read(target) if target.exists() else None
        if old and old.get("sha256")!=sha:raise ValueError("daily snapshot conflict; review separately")
        if not old:core.atomic(target,doc)
        else:doc=old
        if not current.exists() or core.read(current)["trade_date"]<=day:
            core.atomic(current,doc)
    return {"status":"unchanged" if old else "imported","count":len(rows),"sha256":sha}

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--exchange",required=True,choices=EX)
    p.add_argument("--date",required=True)
    p.add_argument("--file",type=Path,required=True)
    p.add_argument("--format",choices=["canonical-csv","canonical-json","udiff-csv"],required=True)
    p.add_argument("--contract-map",type=Path)
    p.add_argument("--source-url",required=True)
    p.add_argument("--rights-reference",required=True)
    p.add_argument("--approve")
    a=p.parse_args()
    try:
        if os.getenv("KRISHIGO_MARKET_IMPORT")!="enabled":raise ValueError("disabled")
        os.umask(0o077)
        rows=rows_from(a.file,a.format)
        if a.format=="udiff-csv":
            if not a.contract_map:raise ValueError("contract map required")
            rows=udiff(rows,core.read(a.contract_map),a.exchange)
        rows=normalize(rows,a.exchange,a.date)
        print(json.dumps(persist(core.root_path(),a.exchange,a.date,rows,provenance(a.source_url,a.rights_reference),a.approve),ensure_ascii=False))
        return 0
    except Exception as e:
        print(json.dumps({"status":"failed","type":type(e).__name__}))
        return 1

if __name__=="__main__":raise SystemExit(main())

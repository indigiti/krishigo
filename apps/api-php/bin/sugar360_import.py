"""Private, reviewed Sugar360 table ingestion. No network or public seed data."""
import argparse, datetime as dt, fcntl, hashlib, json, os, re, uuid
from pathlib import Path
import market_import as core
from native_market.sugar import date, number, key, CITIES, UNITS

DATASETS=("ex-mill","wholesale","retail","spot","london","new-york")
SPOT=("delhi","kanpur","kolhapur","kolkata","muzaffarnagar","ahmedabad","bangalore","chennai")
NAMESPACE=uuid.UUID("9677f74c-c7bd-4c25-ae82-d92bf9b95ad9")
def cells(line):
    if "\t" in line: return [v.strip() for v in line.split("\t")]
    if line.strip().startswith("|"): return [v.strip().replace("**","") for v in line.strip().strip("|").split("|")]
    return []
def parse(text,dataset,unit,tax,quote_date=None,today=None):
    today=today or dt.datetime.now(core.TZ).date()
    if dataset not in DATASETS: raise ValueError("unknown dataset")
    futures=dataset in ("london","new-york")
    if futures:
        if unit!=("USD/tonne" if dataset=="london" else "US-cent/lb") or tax!="not-applicable": raise ValueError("confirm futures quote unit")
        day=date(quote_date or "",today)
    elif unit not in UNITS or tax not in ("inclusive","exclusive","unknown"): raise ValueError("confirm physical quote metadata")
    if dataset in ("ex-mill","wholesale","retail") and tax!="inclusive": raise ValueError("supplied reports include GST")
    required=({"month","symbol","last","chg","vol"} if futures else
              {"date","millcode","millname","statezone","grade","season","rate","rategst","ratewithgst","lastdateofpayment","liftingdate"} if dataset=="ex-mill" else
              {"date",*(SPOT if dataset=="spot" else CITIES)})
    cols=None; result={}
    def add(r,identity):
        rid=str(uuid.uuid5(NAMESPACE,json.dumps([dataset,*identity],ensure_ascii=False)))
        r=dict(r,guid=rid,dataset=dataset,unit=unit,tax_basis=tax,currency="USD" if futures else "INR")
        if rid in result and result[rid]!=r: raise ValueError("conflicting observation")
        result[rid]=r
    for line in text.splitlines():
        row=cells(line)
        if not row: continue
        names=[key(v).replace("bengaluru","bangalore").replace("banglore","bangalore") for v in row]
        if required.issubset(names):
            if len(names)!=len(set(names)):raise ValueError("ambiguous header")
            if cols is not None and dataset!="ex-mill":raise ValueError("multiple market tables; split by dataset")
            cols={v:i for i,v in enumerate(names)};continue
        if cols is None or not any(row) or all(re.fullmatch(r"[:\-\s]*",v) for v in row):continue
        if len(row)!=len(cols):raise ValueError("incomplete row")
        get=lambda n:row[cols[n]]
        if futures:
            month=re.sub(r"\s*-\s*"," ",get("month")).strip()
            match=re.fullmatch(r"([A-Za-z]{3,9})\s+(\d{2}|\d{4})",month)
            if not match:raise ValueError("invalid contract month")
            m=dt.datetime.strptime(match[1][:3].title(),"%b").month
            y=int(match[2]);y=y+2000 if y<100 else y
            expiry=f"{y:04d}-{m:02d}"
            if expiry<day[:7]:raise ValueError("expired contract")
            symbol=get("symbol")
            if not re.fullmatch(r"[A-Za-z0-9 \-]{1,40}",symbol):raise ValueError("invalid symbol")
            price=number(get("last")); volume=number(get("vol"))
            change=get("chg")
            if not re.fullmatch(r"[+-]?\d+(?:\.\d+)?",change) or volume!=volume.to_integral_value() or price<=0:raise ValueError("invalid futures quote")
            add(dict(report_date=day,market=symbol,contract_month=expiry,price=float(price),change_raw=change,volume=int(volume),grade="white sugar" if dataset=="london" else "raw sugar"),[day,expiry,symbol])
        else:
            day=date(get("date"),today)
            if dataset=="ex-mill":
                code=get("millcode").upper();grade=get("grade");season=get("season")
                if not re.fullmatch(r"[A-Z0-9]{1,20}",code) or not re.fullmatch(r"\d{4}-\d{2}",season) or not grade or not get("millname") or not get("statezone"):raise ValueError("invalid mill identity")
                rate,gst,total=(number(get(n)) for n in ("rate","rategst","ratewithgst"))
                if rate<=0 or abs(rate+gst-total)>__import__("decimal").Decimal("0.01"):raise ValueError("inconsistent GST")
                pay=date(get("lastdateofpayment"),optional=True);lift=date(get("liftingdate"),optional=True)
                add(dict(report_date=day,market=get("millname"),mill_code=code,state_zone=get("statezone"),grade=grade,season=season,price=float(total),rate_ex_gst=float(rate),gst_amount=float(gst),payment_date=pay,lifting_date=lift),[day,code,grade,season,pay,lift,str(rate),str(gst),str(total)])
            else:
                for city in SPOT if dataset=="spot" else CITIES:
                    value=get(city)
                    if value in ("","-","—","N/A"):continue
                    price=number(value)
                    if price<=0:raise ValueError("invalid physical quote")
                    grade="S-30" if city=="hyderabad" else "M-30"
                    add(dict(report_date=day,market="Bengaluru" if city=="bangalore" else city.title(),grade=grade,price=float(price)),[day,city,grade])
        if len(result)>25000:raise ValueError("oversized dataset")
    if not result:raise ValueError("no matching observations")
    # Conflicting state labels need operator reconciliation rather than silent correction.
    return sorted(result.values(),key=lambda r:(r["report_date"],r["guid"]),reverse=True)

def persist(root,dataset,rows,rights,public=False,approve=None):
    if dataset not in DATASETS or not rights.strip():raise ValueError("authorization reference required")
    target=root/("sugar360-"+dataset+".json"); lockpath=root/("sugar360-"+dataset+".lock")
    if lockpath.is_symlink() or target.is_symlink():raise ValueError("unsafe path")
    with lockpath.open("a") as lock:
        fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
        merged={}
        if target.exists():
            old=core.read(target)
            if old.get("schema")!=1 or old.get("dataset")!=dataset or core.digest(old["records"])!=old.get("sha256"):raise ValueError("invalid previous report")
            merged={r["guid"]:r for r in old["records"]}
            if old.get("rights_sha256")!=hashlib.sha256(rights.encode()).hexdigest():raise ValueError("authorization changed; review existing dataset")
        for row in rows:
            if row["guid"] in merged and merged[row["guid"]]!=row:raise ValueError("conflicting stored observation; review separately")
            merged[row["guid"]]=row
        records=sorted(merged.values(),key=lambda r:(r["report_date"],r["guid"]),reverse=True)
        if len(records)>25000:raise ValueError("partition limit exceeded")
        proof=hashlib.sha256(rights.encode()).hexdigest()
        digest=core.digest([dataset,proof,bool(public),records])
        states={}
        for r in records:
            if "mill_code" in r:states.setdefault(r["mill_code"],set()).add(r["state_zone"])
        warnings=[code for code,v in states.items() if len(v)>1]
        if public and warnings:raise ValueError("conflicting mill states must be reconciled before public display")
        if approve is None:return {"status":"preview","count":len(records),"sha256":digest,"conflicting_mill_states":warnings}
        if approve!=digest:raise ValueError("approval digest mismatch")
        doc={"schema":1,"dataset":dataset,"records":records,"sha256":core.digest(records),"rights_sha256":proof,"public":bool(public),"imported_at":core.stamp()}
        if len(json.dumps(doc,ensure_ascii=False).encode())>core.MAX:raise ValueError("oversized snapshot")
        core.atomic(target,doc)
        return {"status":"imported","count":len(records),"conflicting_mill_states":warnings}

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--dataset",required=True,choices=DATASETS);p.add_argument("--file",required=True,type=Path)
    p.add_argument("--unit",required=True);p.add_argument("--tax",required=True);p.add_argument("--quote-date")
    p.add_argument("--public",action="store_true");p.add_argument("--approve")
    a=p.parse_args()
    if os.getenv("KRISHIGO_MARKET_IMPORT")!="enabled":p.error("market import disabled")
    rights=os.getenv("KRISHIGO_SUGAR360_RIGHTS_REFERENCE","")
    try:
        with a.file.open("rb") as f: raw=f.read(core.MAX+1)
        if len(raw)>core.MAX:raise ValueError("oversize")
        root=core.root_path()
        if root.stat().st_mode&0o077:raise ValueError("private permissions required")
        print(json.dumps(persist(root,a.dataset,parse(raw.decode("utf-8-sig"),a.dataset,a.unit,a.tax,a.quote_date),rights,a.public,a.approve)))
    except (ValueError,OSError,KeyError) as e:p.exit(2,str(e)+"\n")
if __name__=="__main__":main()

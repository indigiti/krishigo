"""Authorized HTML report adapter; pure parsing, no network or credentials."""
import datetime as dt
from decimal import Decimal, InvalidOperation
import hashlib
import json
import re
from .pune import TableParser, clean_text

URLS={"sugar-wholesale":"https://www.chinimandi.com/wholesale-sugar-prices/",
      "sugar-tenders":"https://www.chinimandi.com/sugar-tender-reports/"}
CITIES=("delhi","kanpur","raipur","mumbai","ranchi","kolkata","guwahati","hyderabad","chennai")
UNITS=("quintal","kg","tonne","50kg")
def key(v):return re.sub(r"[^a-z0-9]","",v.lower())
def date(v,today=None,optional=False):
    v=clean_text(v)
    if optional and v in ("","-","—"):return None
    for fmt in ("%d/%m/%Y","%d-%m-%Y","%Y-%m-%d"):
        try:
            d=dt.datetime.strptime(v,fmt).date()
            if today is not None and d>today:raise ValueError("future report")
            return d.isoformat()
        except ValueError:continue
    raise ValueError("invalid sugar date")
def number(v):
    v=clean_text(v).replace("₹","").replace(",","").strip()
    if not re.fullmatch(r"\d{1,12}(?:\.\d{1,6})?",v):raise ValueError("invalid sugar rate")
    n=Decimal(v)
    if not 0<=n<=10**12:raise ValueError("invalid sugar rate")
    return n
def row(city,mid,grade,day,unit,rate,**extra):
    return dict(market_id=mid,market_name=city,name_en="Sugar",unit=unit,date=day,min=str(rate),max=str(rate),average=str(rate),grade=grade,tax_basis="inclusive",price_type="quoted",**extra)
def parse(body,source,unit,today):
    if source not in URLS or unit not in UNITS:raise ValueError("confirmed quote unit required")
    p=TableParser();p.feed(body)
    out=[]
    for table in p.tables:
        columns=None; candidate=[]
        for cells in table:
            h=[key(v) for v in cells]
            required={"date",*CITIES} if source=="sugar-wholesale" else {"date","millcode","millname","statezone","lastdateofpayment","liftingdate","grade","season","rate","rategst","ratewithgst"}
            if required.issubset(h):
                if len(h)!=len(set(h)):raise ValueError("ambiguous sugar headers")
                columns={v:i for i,v in enumerate(h)};continue
            if columns is None:continue
            if not cells or not any(cells):continue
            if len(cells)!=len(columns):raise ValueError("incomplete sugar row")
            get=lambda name:clean_text(cells[columns[name]])
            day=date(get("date"),today)
            if source=="sugar-wholesale":
                for c in CITIES:
                    val=get(c)
                    if val in ("","-","—","N/A"):continue
                    n=number(val)
                    if n<=0:raise ValueError("invalid wholesale rate")
                    candidate.append(row(c.title(),c,"S-30" if c=="hyderabad" else "M-30",day,unit,n))
            else:
                code=get("millcode")
                if not re.fullmatch(r"[A-Za-z0-9]{1,20}",code):raise ValueError("invalid mill code")
                name=get("millname");grade=get("grade");season=get("season");state=get("statezone")
                if not all((name,grade,season,state)):raise ValueError("incomplete mill report")
                base,tax,total=(number(get(k)) for k in ("rate","rategst","ratewithgst"))
                if base<=0 or abs(base+tax-total)>Decimal("0.01"):raise ValueError("inconsistent GST")
                pay=date(get("lastdateofpayment"),optional=True);lift=date(get("liftingdate"),optional=True)
                tender=get("tendernumber") if "tendernumber" in columns else None
                if tender in ("","-","—"):tender=None
                identity=json.dumps([code,day,grade,season,pay,lift,tender,str(base),str(tax),str(total)],ensure_ascii=False)
                rid="report-"+hashlib.sha256(identity.encode()).hexdigest()[:24]
                candidate.append(row(name,"mill-"+code.lower(),grade,day,unit,total,tender_id=rid,tender_number=tender,mill_code=code,state_zone=state,season=season,payment_date=pay,lifting_date=lift,rate_ex_gst=str(base),gst_amount=str(tax)))
            if len(candidate)>25000:raise ValueError("oversized sugar table")
        if candidate and out:raise ValueError("multiple populated matching sugar tables; select an explicit report")
        if candidate:out=candidate
    if not out:raise ValueError("no populated sugar report table")
    # Latest observation per city/mill. Retain every distinct grade/quote on that date.
    latest={}
    for r in out:latest[r["market_id"]]=max(latest.get(r["market_id"],""),r["date"])
    rows=[r for r in out if r["date"]==latest[r["market_id"]]]
    return {"ok":True,"data":{"records":rows,"count":len(rows),"complete":True}}

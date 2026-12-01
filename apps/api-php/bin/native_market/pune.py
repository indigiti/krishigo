"""Pune APMC parser adapted from indigiti/krushiworld 987590861d6c63858936e0d361f8cd2f7fea12cf.
No dependency on the KrushiWorld website. Source requests are bounded and fixed-host.
"""
import hashlib, html, json, math, re, urllib.request, urllib.error, urllib.parse
from pathlib import Path
from datetime import date as calendar_date, datetime, timedelta
from html.parser import HTMLParser
from zoneinfo import ZoneInfo
CONFIG=json.loads(Path(__file__).with_name("config.json").read_text())
COMMODITY_MAP=json.loads(Path(__file__).with_name("commodity_map.json").read_text())
TZ=ZoneInfo("Asia/Kolkata")
def today_str(): return datetime.now(TZ).date().isoformat()
def append_log(*args,**kwargs): pass
class TableParser(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.tables = []
        self.current_table = None
        self.current_row = None
        self.current_cell = None

    def handle_starttag(self, tag, attrs):
        tag = tag.lower()
        if tag == "table":
            self.current_table = []
        elif tag == "tr" and self.current_table is not None:
            self.current_row = []
        elif tag in ("td", "th") and self.current_row is not None:
            self.current_cell = []
        elif tag == "br" and self.current_cell is not None:
            self.current_cell.append(" ")

    def handle_data(self, data):
        if self.current_cell is not None:
            self.current_cell.append(data)

    def handle_endtag(self, tag):
        tag = tag.lower()
        if tag in ("td", "th") and self.current_cell is not None:
            value = clean_text("".join(self.current_cell))
            self.current_row.append(value)
            self.current_cell = None
        elif tag == "tr" and self.current_row is not None:
            if self.current_table is not None and any(self.current_row):
                self.current_table.append(self.current_row)
            self.current_row = None
        elif tag == "table" and self.current_table is not None:
            self.tables.append(self.current_table)
            self.current_table = None


class LinkParser(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.hrefs = []

    def handle_starttag(self, tag, attrs):
        if tag.lower() != "a":
            return
        for key, value in attrs:
            if key.lower() == "href" and value:
                self.hrefs.append(value)


def clean_text(value: str) -> str:
    return re.sub(r"\s+", " ", html.unescape(value or "")).strip()


def parse_number(value: str):
    text = clean_text(value).replace(",", "")
    found = re.search(r"-?\d+(?:\.\d+)?", text)
    if not found:
        return None
    number = float(found.group(0))
    return int(number) if number.is_integer() else number


def resolve_commodity_name(source_name: str) -> tuple[str, str, str]:
    """Return canonical Marathi, English and emoji names without losing unknown source labels."""
    source_name = clean_text(source_name)
    direct = COMMODITY_MAP.get(source_name)
    if isinstance(direct, dict):
        return direct.get("mr") or source_name, direct.get("en") or source_name, direct.get("emoji", "◦")

    folded = source_name.casefold()
    for mr_name, entry in COMMODITY_MAP.items():
        if not isinstance(entry, dict):
            continue
        en_name = clean_text(str(entry.get("en") or ""))
        aliases = [clean_text(str(a)) for a in entry.get("aliases", []) if a]
        if (en_name and en_name.casefold() == folded) or any(a.casefold() == folded for a in aliases):
            return entry.get("mr") or mr_name, en_name or source_name, entry.get("emoji", "◦")

    return source_name, source_name, "◦"



class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,*args): return None

def fetch(url):
    p=urllib.parse.urlsplit(url)
    if p.scheme!="https" or p.netloc!="apmcpune.in" or not p.path.startswith("/bajarbhav/") or p.query or p.fragment:
        raise ValueError("unexpected APMC URL")
    opener=urllib.request.build_opener(urllib.request.ProxyHandler({}),NoRedirect())
    req=urllib.request.Request(url,headers={"User-Agent":"KrishiGo-APMC/1.0","Accept":"text/html,application/xhtml+xml","Accept-Language":"mr,en;q=0.9"})
    try:
        with opener.open(req,timeout=8) as response:
            raw=response.read(2*1024*1024+1)
            if response.status!=200 or len(raw)>2*1024*1024:raise ValueError("invalid APMC response")
            return raw.decode(response.headers.get_content_charset() or "utf-8",errors="replace")
    except urllib.error.HTTPError as exc:
        if exc.code in (404,410): return ""
        raise RuntimeError("APMC request failed") from None

_MONTHS = {"जाने":1,"फेब्रु":2,"मार्च":3,"एप्रि":4,"मे":5,"जून":6,"जुलै":7,"ऑग":8,"सप्टें":9,"ऑक्टो":10,"नोव्हें":11,"डिसें":12}

def valid_date(value):
    try: return calendar_date.fromisoformat(value).isoformat()==value and value<=today_str()
    except (ValueError,TypeError): return False

class HeadingParser(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.active=None; self.parts=[]; self.headings=[]
    def handle_starttag(self,tag,attrs):
        if tag in ("h1","h2","h3","h4","h5","h6"):
            self.active=tag; self.parts=[]
    def handle_data(self,data):
        if self.active:self.parts.append(data)
    def handle_endtag(self,tag):
        if tag==self.active:
            self.headings.append(clean_text("".join(self.parts)));self.active=None

def report_heading_date(body):
    p=HeadingParser();p.feed(body);dates=set()
    for heading in p.headings:
        m=re.search(r"बाजारभाव\s*[-–:]?\s*\([^,]+,\s*(\d{1,2})\s+([^\s,.]+)\.?,\s*(\d{4})\s*\)",heading)
        if not m:continue
        day,month,year=m.groups()
        n=next((v for k,v in _MONTHS.items() if month.startswith(k)),None)
        if n is None:continue
        try:
            value=calendar_date(int(year),n,int(day)).isoformat()
            if valid_date(value):dates.add(value)
        except ValueError:continue
    return next(iter(dates)) if len(dates)==1 else None

def listing_candidates(market, previous_date=None):
    slug=market["slug"]
    limit=max(3,min(31,int(CONFIG.get("date_probe_limit",14))))
    url=f"{CONFIG['source_base'].rstrip('/')}/bajarbhav/daily-bajarbhav-dates/{slug}"
    dates=[today_str()];body=""
    try:
        body=fetch(url)
        parser=LinkParser();parser.feed(body)
        pattern=re.compile(rf"(?:^|/)(?:view|download)-daily-bajarbhav/{re.escape(slug)}/(\d{{4}}-\d{{2}}-\d{{2}})(?:$|[?#/])")
        for href in parser.hrefs:
            m=pattern.search(urllib.parse.unquote(href))
            if m:dates.append(m.group(1))
        heading=report_heading_date(body)
        if heading:dates.append(heading)
    except Exception:pass
    current=calendar_date.fromisoformat(today_str())
    dates.extend((current-timedelta(days=i)).isoformat() for i in range(1,min(limit,8)))
    if previous_date:dates.append(previous_date)
    dates=sorted({d for d in dates if valid_date(d) and (not previous_date or d>=previous_date)},reverse=True)
    # Keep the actual dated listing even when daily probes fill the budget.
    return dates[:limit],body,url

def discover_candidate_dates(market: dict, previous_date: str | None = None) -> list[str]:
    return listing_candidates(market,previous_date)[0]


def discover_latest_date(market: dict) -> str | None:
    dates = discover_candidate_dates(market)
    return dates[0] if dates else None


def parse_rate_table(body: str, market: dict, date: str) -> list[dict]:
    parser = TableParser()
    parser.feed(body)
    best = []
    for table in parser.tables:
        valid = []
        for row in table:
            if len(row) < 6:
                continue
            arrival, min_p, max_p, avg_p = [parse_number(row[i]) for i in range(2, 6)]
            if avg_p is None or min_p is None or max_p is None or not all(math.isfinite(x) for x in (min_p,max_p,avg_p)) or not 0<=min_p<=avg_p<=max_p or not clean_text(row[1]):
                continue
            source_name = clean_text(row[0])
            unit = clean_text(row[1])
            if not source_name or any(k in source_name for k in ["शेतमालाचे नाव", "Commodity"]):
                continue
            name_mr, name_en, emoji = resolve_commodity_name(source_name)
            key_basis = f"{name_en}|{name_mr}".lower().encode("utf-8")
            commodity_key = hashlib.sha1(key_basis).hexdigest()[:14]
            valid.append({
                "commodity_key": commodity_key,
                "source_name": source_name,
                "name_mr": name_mr,
                "name_en": name_en,
                "emoji": emoji,
                "unit": unit,
                "arrival": arrival if arrival is not None and 0<=arrival<=1e12 else None,
                "min": min_p,
                "max": max_p,
                "average": avg_p,
                "date": date,
                "market_slug": market["slug"],
                "feed_slug": market["slug"],
                "market_id": market.get("market_id") or market["slug"],
                "market_name": market["market"],
                "market_name_en": market["market"],
                "market_name_mr": market.get("market_mr") or market["market"],
                "category": market["category"],
                "category_en": market["category"],
                "category_mr": market.get("category_mr") or market["category"],
            })
        if len(valid) > len(best):
            best = valid
    return best


def normalized_hash(records: list[dict]) -> str:
    rows = []
    for r in records:
        rows.append([r["name_mr"], r["unit"], r["arrival"], r["min"], r["max"], r["average"]])
    raw = json.dumps(rows, ensure_ascii=False, separators=(",", ":"), sort_keys=False)
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


def fetch_market_for_date_allow_empty(market: dict, date: str) -> tuple[list[dict], str]:
    url = f"{CONFIG['source_base'].rstrip('/')}/bajarbhav/view-daily-bajarbhav/{market['slug']}/{date}"
    try:
        body = fetch(url)
    except RuntimeError as exc:
        message = str(exc)
        if "HTTP Error 404" in message or "HTTP Error 410" in message:
            return [], url
        raise
    heading=report_heading_date(body)
    if heading is not None and heading!=date:return [],url
    return parse_rate_table(body, market, date), url


def fetch_market_for_date(market: dict, date: str) -> tuple[list[dict], str]:
    records, url = fetch_market_for_date_allow_empty(market, date)
    if not records:
        raise RuntimeError("No valid 6-column rate rows found")
    return records, url


def find_latest_populated(market: dict, previous_date: str | None = None) -> tuple[str, list[dict], str] | None:
    dates,body,listing_url=listing_candidates(market,previous_date)
    heading=report_heading_date(body)
    cached=parse_rate_table(body,market,heading) if heading and (not previous_date or heading>=previous_date) else []
    failed=False
    for date in dates:
        if cached and date==heading:return date,cached,listing_url
        try:records,url=fetch_market_for_date_allow_empty(market,date)
        except (OSError,RuntimeError,ValueError):
            failed=True
            continue
        if records:return date,records,url
    if cached:return heading,cached,listing_url
    if failed:raise RuntimeError("APMC dated reports unavailable")
    return None



def interval(now=None):
    hour=(now or datetime.now(TZ)).hour
    return 900 if 6<=hour<9 else 300 if 9<=hour<15 else 600 if 15<=hour<18 else 3600

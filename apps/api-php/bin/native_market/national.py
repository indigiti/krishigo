"""AGMARKNET normalization derived from indigiti/krushiworld 987590861d6c63858936e0d361f8cd2f7fea12cf."""
import hashlib, math, re, json, urllib.request, urllib.parse
from datetime import datetime, timezone
from .pune import NoRedirect
RESOURCE="9ef84268-d588-465a-a308-a864a43d0070"
ENDPOINT="https://api.data.gov.in/resource/"+RESOURCE
PAGE_SIZE=1000
MAX_ROWS=250000
def slug(label: str) -> str:
    label = re.sub(r"[^a-z0-9]+", "-", label.casefold()).strip("-")
    return label[:55].strip("-") or "market"


def market_id(state: str, district: str, market: str) -> str:
    raw = "|".join([state.casefold().strip(), district.casefold().strip(), market.casefold().strip()])
    return "agmarknet-" + slug(market) + "-" + hashlib.sha1(raw.encode("utf-8")).hexdigest()[:12]


def iso_date(raw: str) -> str | None:
    for pattern in ("%d/%m/%Y", "%Y-%m-%d"):
        try:
            candidate = datetime.strptime(raw.strip(), pattern).date()
            if candidate > datetime.now(timezone.utc).date():
                return None
            return candidate.isoformat()
        except ValueError:
            pass
    return None


def number(raw) -> float | None:
    try:
        result = float(str(raw).replace(",", "").strip())
        return result if math.isfinite(result) and 0 <= result < 1_000_000_000 else None
    except (ValueError, TypeError):
        return None


def transform(row: dict) -> dict | None:
    if not isinstance(row, dict):
        return None
    fields = {str(k).casefold(): v for k, v in row.items()}
    state = str(fields.get("state") or "").strip()
    district = str(fields.get("district") or "").strip()
    market = str(fields.get("market") or "").strip()
    commodity = str(fields.get("commodity") or "").strip()
    date = iso_date(str(fields.get("arrival_date") or ""))
    minimum = number(fields.get("min_price"))
    maximum = number(fields.get("max_price"))
    modal = number(fields.get("modal_price"))
    if not all((state, district, market, commodity, date)) or None in (minimum, maximum, modal):
        return None
    if minimum > maximum or modal < minimum or modal > maximum:
        return None
    commodity_key = hashlib.sha1(commodity.casefold().strip().encode("utf-8")).hexdigest()[:14]
    return {
        "market_id": market_id(state, district, market),
        "market_name": market, "market_name_en": market,
        "name_en": commodity, "name_mr": commodity,
        "commodity_key": commodity_key,
        "category": "Agricultural produce",
        "state": state, "district": district,
        "variety": str(fields.get("variety") or "").strip(),
        "grade": str(fields.get("grade") or "").strip(),
        "date": date, "min": minimum, "max": maximum,
        "average": modal, "price_type": "modal",
        "unit": "quintal", "source": "AGMARKNET / data.gov.in",
        "arrival": None, "change_pct": None,
    }



def retrieve(key):
    if not key.strip(): raise ValueError("AGMARKNET key required")
    rows=[]; expected=None; offset=0
    opener=urllib.request.build_opener(urllib.request.ProxyHandler({}),NoRedirect())
    for _ in range(MAX_ROWS//PAGE_SIZE+1):
        url=ENDPOINT+"?"+urllib.parse.urlencode({"api-key":key,"format":"json","limit":PAGE_SIZE,"offset":offset})
        try:
            with opener.open(urllib.request.Request(url,headers={"Accept":"application/json","User-Agent":"KrishiGo-AGMARKNET/1.0"}),timeout=25) as r:
                raw=r.read(8*1024*1024+1)
                if r.status!=200 or len(raw)>8*1024*1024:raise ValueError("invalid response")
                data=json.loads(raw)
        except Exception:
            raise RuntimeError("AGMARKNET request failed") from None
        batch=data.get("records");total=int(data["total"])
        if not isinstance(batch,list) or not 0<total<=MAX_ROWS or expected not in (None,total) or len(batch)>PAGE_SIZE:
            raise ValueError("incomplete AGMARKNET response")
        expected=total;rows.extend(batch);offset+=len(batch)
        if offset==total:return rows
        if offset>total or len(batch)<PAGE_SIZE:raise ValueError("incomplete AGMARKNET pagination")
    raise ValueError("AGMARKNET pagination limit")

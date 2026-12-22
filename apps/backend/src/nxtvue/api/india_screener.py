"""Screener.in company page scraper: primary source for Indian fundamentals.

Returns the same shape as ``india_data._tt_fundamentals`` (amounts in INR crore) so the
endpoint can merge the two. Everything it cannot read is left ``None``.
"""
from __future__ import annotations

import logging
import re
from typing import Any, Dict, List, Optional
from urllib.parse import quote

import requests
from bs4 import BeautifulSoup

logger = logging.getLogger(__name__)

_BASE = "https://www.screener.in"
_TIMEOUT = 12
_HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 "
        "(KHTML, like Gecko) Chrome/124.0 Safari/537.36"
    ),
    "Accept": "text/html,application/xhtml+xml",
}
_QUARTERS = 8
_YEARS = 10
_HOLD_PERIODS = 12
_PEERS = 8
_ANNOUNCEMENTS = 8


def _num(text: Optional[str]) -> Optional[float]:
    if not text:
        return None
    t = text.replace(",", "").replace("%", "").replace("₹", "").strip()
    try:
        return float(t)
    except ValueError:
        return None


def _text(node: Any) -> str:
    return re.sub(r"\s+", " ", node.get_text(" ", strip=True).replace("\xa0", " ")).strip() if node else ""


def _get_page(symbol: str) -> Optional[str]:
    sym = quote(symbol, safe="")
    r = requests.get(f"{_BASE}/company/{sym}/", headers=_HEADERS, timeout=_TIMEOUT)
    if r.status_code == 404:
        # The URL slug is not always the NSE ticker; ask Screener's own search.
        s = requests.get(
            f"{_BASE}/api/company/search/", params={"q": symbol}, headers=_HEADERS, timeout=_TIMEOUT
        )
        s.raise_for_status()
        hits = s.json()
        pick = next((h for h in hits if str(h.get("url", "")).startswith("/company/")), None)
        if not pick:
            return None
        r = requests.get(_BASE + pick["url"], headers=_HEADERS, timeout=_TIMEOUT)
    r.raise_for_status()
    return r.text


def _top_ratios(soup: BeautifulSoup) -> Dict[str, List[Optional[float]]]:
    out: Dict[str, List[Optional[float]]] = {}
    for li in soup.select("#top-ratios li"):
        name = _text(li.select_one(".name"))
        out[name] = [_num(n.get_text()) for n in li.select(".number")]
    return out


def _quarters(soup: BeautifulSoup) -> List[Dict[str, Any]]:
    table = soup.select_one("#quarters table.data-table")
    if table is None:
        return []
    heads = [(th.get("data-date-key"), _text(th)) for th in table.select("thead th")][1:]
    rows: Dict[str, List[Optional[float]]] = {}
    for tr in table.select("tbody tr"):
        cells = tr.find_all("td")
        if len(cells) < 2:
            continue
        label = re.sub(r"\s*\+\s*$", "", _text(cells[0])).lower()
        rows.setdefault(label, [_num(_text(c)) for c in cells[1:]])

    def pick(*prefixes: str) -> List[Optional[float]]:
        for label, vals in rows.items():
            if any(label.startswith(p) for p in prefixes):
                return vals
        return []

    revenue = pick("sales", "revenue")
    op = pick("operating profit", "financing profit")
    net = pick("net profit")
    eps = pick("eps")

    def at(vals: List[Optional[float]], i: int) -> Optional[float]:
        return vals[i] if i < len(vals) else None

    out = []
    for i, (date, label) in enumerate(heads):
        if at(revenue, i) is None and at(net, i) is None:
            continue
        out.append(
            {
                "period": label.upper(),
                "endDate": f"{date}T00:00:00.000Z" if date else None,
                "revenue": at(revenue, i),
                "operatingProfit": at(op, i),
                "netIncome": at(net, i),
                "eps": at(eps, i),
            }
        )
    return out[-_QUARTERS:]


def _label(cell: Any) -> str:
    return re.sub(r"\s*\+\s*$", "", _text(cell)).lower()


def _series(soup: BeautifulSoup, section: str, keep: int) -> tuple:
    """One ``table.data-table`` as (headers, {label: values}), keeping the last ``keep`` columns."""
    table = soup.select_one(f"#{section} table.data-table")
    if table is None:
        return [], {}
    heads = [_text(th) for th in table.select("thead th")][1:]
    rows: Dict[str, List[Optional[float]]] = {}
    for tr in table.select("tbody tr"):
        cells = tr.find_all("td")
        if len(cells) >= 2:
            rows.setdefault(_label(cells[0]), [_num(_text(c)) for c in cells[1:]])
    return heads[-keep:], {k: v[-keep:] for k, v in rows.items()}


def _pick(rows: Dict[str, List[Optional[float]]], *prefixes: str) -> List[Optional[float]]:
    for label, vals in rows.items():
        if any(label.startswith(p) for p in prefixes):
            return vals
    return []


def _at(vals: List[Optional[float]], i: int) -> Optional[float]:
    return vals[i] if i < len(vals) else None


def _annual(soup: BeautifulSoup) -> Dict[str, Any]:
    """Ten years of P&L, balance sheet and cash flow (INR crore)."""
    ph, pr = _series(soup, "profit-loss", _YEARS + 1)
    revenue, op = _pick(pr, "sales", "revenue"), _pick(pr, "operating profit", "financing profit")
    margin = _pick(pr, "opm", "financing margin")
    net, eps = _pick(pr, "net profit"), _pick(pr, "eps")
    pnl = [
        {
            "period": h.upper(),
            "revenue": _at(revenue, i),
            "operatingProfit": _at(op, i),
            "margin": _at(margin, i),
            "netIncome": _at(net, i),
            "eps": _at(eps, i),
        }
        for i, h in enumerate(ph)
        if _at(revenue, i) is not None or _at(net, i) is not None
    ]
    bh, br = _series(soup, "balance-sheet", _YEARS)
    cap, res = _pick(br, "equity capital"), _pick(br, "reserves")
    debt, assets = _pick(br, "borrowing"), _pick(br, "total assets")
    balance = []
    for i, h in enumerate(bh):
        c, r = _at(cap, i), _at(res, i)
        equity = c + r if c is not None and r is not None else None
        if equity is None and _at(assets, i) is None:
            continue
        balance.append(
            {"period": h.upper(), "equity": equity, "debt": _at(debt, i), "totalAssets": _at(assets, i)}
        )
    ch, cr = _series(soup, "cash-flow", _YEARS)
    ocf, icf = _pick(cr, "cash from operating"), _pick(cr, "cash from investing")
    fin, free = _pick(cr, "cash from financing"), _pick(cr, "free cash flow")
    cash = [
        {
            "period": h.upper(),
            "operating": _at(ocf, i),
            "investing": _at(icf, i),
            "financing": _at(fin, i),
            "free": _at(free, i),
        }
        for i, h in enumerate(ch)
        if _at(ocf, i) is not None
    ]
    return {"pnl": pnl, "balance": balance, "cashflow": cash}


_RANGE_KEYS = {
    "compounded sales growth": "salesGrowth",
    "compounded profit growth": "profitGrowth",
    "stock price cagr": "priceCagr",
    "return on equity": "roe",
}


def _range_label(raw: str) -> str:
    t = raw.lower().rstrip(":").strip()
    if t.startswith("ttm"):
        return "TTM"
    if t in ("1 year", "last year"):
        return "1Y"
    m = re.match(r"(\d+)\s*year", t)
    return f"{m.group(1)}Y" if m else raw


def _growth(soup: BeautifulSoup) -> Dict[str, List[Dict[str, Any]]]:
    out: Dict[str, List[Dict[str, Any]]] = {}
    for table in soup.select("#profit-loss table.ranges-table"):
        key = _RANGE_KEYS.get(_text(table.select_one("th")).lower())
        if not key:
            continue
        rows = []
        for tr in table.select("tr"):
            tds = tr.find_all("td")
            if len(tds) == 2:
                rows.append({"label": _range_label(_text(tds[0])), "value": _num(_text(tds[1]))})
        out[key] = rows
    return out


def _shareholding(soup: BeautifulSoup) -> Optional[Dict[str, Any]]:
    table = soup.select_one("#quarterly-shp table.data-table")
    if table is None:
        return None
    heads = [_text(th) for th in table.select("thead th")][1:]
    rows = {}
    for tr in table.select("tbody tr"):
        cells = tr.find_all("td")
        if len(cells) >= 2:
            rows.setdefault(_label(cells[0]), [_num(_text(c)) for c in cells[1:]])
    keep = _HOLD_PERIODS

    def col(prefix: str) -> List[Optional[float]]:
        return _pick(rows, prefix)[-keep:]

    out = {
        "periods": heads[-keep:],
        "promoters": col("promoters"),
        "fiis": col("fiis"),
        "diis": col("diis"),
        "public": col("public"),
        "shareholders": col("no. of shareholders"),
    }
    return out if any(out[k] for k in ("promoters", "fiis", "diis", "public")) else None


def _qa(soup: BeautifulSoup) -> Dict[str, Any]:
    """Pros / cons and index memberships."""
    pros = [_text(li) for li in soup.select("#analysis .pros li")]
    cons = [_text(li) for li in soup.select("#analysis .cons li")]
    indices = [_text(a) for a in soup.select("#peers .dropdown-menu ul a")]
    return {"pros": pros, "cons": cons, "indices": indices}


_PEER_COLUMNS = (
    ("cmp", "cmp"),
    ("pe", "p/e"),
    ("marketCap", "mar cap"),
    ("divYield", "div yld"),
    ("profitQtr", "np qtr"),
    ("profitVar", "qtr profit var"),
    ("salesQtr", "sales qtr"),
    ("salesVar", "qtr sales var"),
    ("roce", "roce"),
)


def _peers(soup: BeautifulSoup, symbol: str) -> List[Dict[str, Any]]:
    table = soup.select_one("#peers table.data-table")
    if table is None:
        return []
    head_row = table.select_one("tr")
    heads = [_text(th).lower() for th in head_row.find_all("th")] if head_row is not None else []
    idx = {}
    for key, needle in _PEER_COLUMNS:
        pos = next((i for i, h in enumerate(heads) if i > 0 and needle in h), None)
        if pos is not None:
            idx[key] = pos
    out: List[Dict[str, Any]] = []
    for tr in table.select("tr[data-row-company-id]"):
        if "row-group-start" in (tr.get("class") or []):
            continue  # a different (looser) peer group with its own columns
        link = tr.select_one("td a[href^='/company/']")
        if link is None:
            continue
        cells = tr.find_all("td")
        slug = link["href"].split("/")[2]
        row: Dict[str, Any] = {
            "name": _text(link),
            "symbol": slug,
            "self": slug.upper() == symbol.upper(),
            "note": None,
        }
        tip = tr.select_one(".tooltip .font-weight-500")
        if tip is not None:
            row["note"] = _text(tip)
        for key, pos in idx.items():
            row[key] = _num(_text(cells[pos])) if pos < len(cells) else None
        out.append(row)
    return out[:_PEERS]


def _announcements(soup: BeautifulSoup) -> List[Dict[str, Any]]:
    out = []
    for a in soup.select("#documents ul.list-links li a[href]")[:_ANNOUNCEMENTS]:
        meta = a.select_one(".smaller")
        when = meta.select_one("time") if meta is not None else None
        detail = _text(meta)
        if when is not None:
            detail = detail.replace(_text(when), "", 1).lstrip(" -")
        if meta is not None:
            meta_copy = _text(meta)
            title = _text(a).replace(meta_copy, "").strip()
        else:
            title = _text(a)
        out.append(
            {
                "title": title,
                "date": when.get("datetime") if when is not None else None,
                "summary": detail or None,
                "url": a["href"],
            }
        )
    return out


def parse_company_page(html: str) -> Dict[str, Any]:
    soup = BeautifulSoup(html, "lxml")
    ratios = _top_ratios(soup)

    def first(key: str, idx: int = 0) -> Optional[float]:
        vals = ratios.get(key) or []
        return vals[idx] if idx < len(vals) else None

    price, pe, book = first("Current Price"), first("Stock P/E"), first("Book Value")
    name_el = soup.select_one(".company-nav h1 span.min-width-0") or soup.select_one("h1")
    about = soup.select_one(".company-profile .about")
    if about:
        for sup in about.select("sup"):
            sup.decompose()
    logo = soup.select_one(".company-nav h1 img")
    crumbs = [_text(a) for a in soup.select("#peers a[href^='/market/']")]
    canon = soup.select_one("link[rel=canonical]")
    slug = ""
    if canon is not None and canon.get("href"):
        m = re.search(r"/company/([^/]+)/", canon["href"])
        slug = m.group(1) if m else ""

    return {
        "name": _text(name_el) or None,
        "description": _text(about) or None,
        "sector": crumbs[0] if crumbs else None,
        "industry": crumbs[-1] if crumbs else None,
        "logo": logo.get("src") if logo is not None and logo.get("src") else None,
        "ratios": {
            "marketCap": first("Market Cap"),
            "pe": pe,
            "pb": round(price / book, 2) if price and book else None,
            "eps": round(price / pe, 2) if price and pe else None,
            "roe": first("ROE"),
            "dividendYield": first("Dividend Yield"),
            "high52w": first("High / Low", 0),
            "low52w": first("High / Low", 1),
            "roce": first("ROCE"),
            "faceValue": first("Face Value"),
        },
        "quarters": _quarters(soup),
        "growth": _growth(soup),
        "shareholding": _shareholding(soup),
        "annual": _annual(soup),
        "peers": _peers(soup, slug),
        "announcements": _announcements(soup),
        **_qa(soup),
    }


def fetch_screener_fundamentals(symbol: str) -> Optional[Dict[str, Any]]:
    """Scrape one company page. ``None`` when Screener does not know the ticker."""
    html = _get_page(symbol)
    if not html:
        return None
    data = parse_company_page(html)
    if not data["name"] and not data["quarters"] and data["ratios"]["marketCap"] is None:
        return None
    return data

"""US company fundamentals built from SEC EDGAR XBRL filings.

Yahoo's quote-summary endpoint refuses many datacenter IPs (Render's among them) while SEC EDGAR
does not. ``us_data`` tries Yahoo first and falls back to this module, so the same panel is filled
from the company's own 10-K and 10-Q numbers. Needs ``SEC_USER_AGENT``.

Differences from Yahoo: no sector, employee count or beta (EDGAR has none); the market cap is the
live price times the share count on the latest cover page; enterprise value is an estimate
(market cap plus debt less cash and equivalents).
"""

import datetime as dt
import threading
import time
from typing import Any, Dict, List, Optional, Tuple

from . import desk_skills as ds

_MAP_TTL = 24 * 3600
_map_lock = threading.Lock()
_map: Dict[str, Any] = {"at": 0.0, "data": {}}

_OP_CF = ["NetCashProvidedByUsedInOperatingActivities", "NetCashProvidedByUsedInOperatingActivitiesContinuingOperations"]
_INV_CF = ["NetCashProvidedByUsedInInvestingActivities", "NetCashProvidedByUsedInInvestingActivitiesContinuingOperations"]
_FIN_CF = ["NetCashProvidedByUsedInFinancingActivities", "NetCashProvidedByUsedInFinancingActivitiesContinuingOperations"]
_CAPEX = ["PaymentsToAcquirePropertyPlantAndEquipment", "PaymentsToAcquireProductiveAssets"]
_DA = ["DepreciationDepletionAndAmortization", "DepreciationAndAmortization", "DepreciationAmortizationAndAccretionNet"]
_ASSETS = ["Assets"]
_EQUITY = ["StockholdersEquity", "StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest"]
_DEBT = ["LongTermDebt"]
_DEBT_PARTS = ["LongTermDebtNoncurrent", "LongTermDebtCurrent"]
_SHORT_DEBT = ["CommercialPaper"]
_CASH = ["CashAndCashEquivalentsAtCarryingValue"]


def _d(s: str) -> dt.date:
    return dt.date.fromisoformat(s)


def _days(start: str, end: str) -> int:
    return (_d(end) - _d(start)).days


def _ttm(an: Any, cf: Dict[str, Any], concepts: List[str], unit: str = "USD") -> Tuple[Optional[float], Optional[str]]:
    """Trailing twelve months of a flow: last fiscal year + this year's YTD - the same YTD a year ago.

    Several concepts can carry one metric over the years; the one with the newest data wins.
    """
    best: Tuple[Optional[float], Optional[str]] = (None, None)
    for concept in concepts:
        per = an.periods(an.facts_for(cf, concept, unit))
        annual = [(s, e, f) for (s, e), f in per.items() if 350 <= _days(s, e) <= 380]
        if not annual:
            continue
        _, a_end, a = max(annual, key=lambda t: t[1])
        value, end = float(a["val"]), a_end
        ytd = [(s, e, f) for (s, e), f in per.items() if s >= a_end and e > a_end]
        if ytd:
            p_start, p_end, p = max(ytd, key=lambda t: (t[1], _days(t[0], t[1])))
            prior = next(
                (
                    f for (s, e), f in per.items()
                    if abs((_d(s) - (_d(p_start) - dt.timedelta(days=365))).days) <= 10
                    and abs((_d(e) - (_d(p_end) - dt.timedelta(days=365))).days) <= 10
                ),
                None,
            )
            if prior is not None:
                value, end = value + float(p["val"]) - float(prior["val"]), p_end
        if best[1] is None or end > best[1]:
            best = (value, end)
    return best


def _latest(an: Any, cf: Dict[str, Any], concepts: List[str]) -> Optional[float]:
    """Newest balance-sheet (point-in-time) value across the concepts."""
    best: Optional[Tuple[str, str, float]] = None
    for concept in concepts:
        for f in an.facts_for(cf, concept, "USD"):
            if "start" in f or f.get("form", "").split("/")[0] not in ("10-Q", "10-K"):
                continue
            key = (f["end"], f.get("filed", ""), float(f["val"]))
            if best is None or key[:2] > best[:2]:
                best = key
    return best[2] if best else None


def _shares(cf: Dict[str, Any]) -> Optional[float]:
    """Shares outstanding from the newest cover page; classes filed on one date are added together."""
    facts = (cf.get("facts", {}).get("dei", {}).get("EntityCommonStockSharesOutstanding") or {}).get("units", {}).get("shares", [])
    if not facts:
        return None
    newest = max(f["end"] for f in facts)
    return float(sum({float(f["val"]) for f in facts if f["end"] == newest}))


def _ratio(a: Optional[float], b: Optional[float]) -> Optional[float]:
    return None if a is None or not b else a / b


def _pct(a: Optional[float], b: Optional[float]) -> Optional[float]:
    r = _ratio(a, b)
    return None if r is None else r * 100


def _cik(an: Any, fetcher: Any, sym: str) -> Tuple[Optional[str], Optional[str]]:
    with _map_lock:
        if not _map["data"] or time.time() - _map["at"] > _MAP_TTL:
            _map["data"], _map["at"] = an.ticker_ciks(fetcher), time.time()
    return _map["data"].get(sym.replace("-", "."), (None, None))


def sec_fundamentals(sym: str, price: Optional[float]) -> Dict[str, Any]:
    """Same shape as ``us_data._us_fundamentals``. Raises LookupError when EDGAR has nothing usable."""
    an = ds.skill("analyst")
    ua = ds.sec_user_agent()
    if not ua:
        raise LookupError("SEC_USER_AGENT is not set")
    fetcher = an.Fetcher(ua)
    try:
        cik, name = _cik(an, fetcher, sym)
        if not cik:
            raise LookupError(sym)
        cf = fetcher.json(an.FACTS_URL % cik, "companyfacts-CIK%s.json" % cik)
        sub = fetcher.json(an.SUBMISSIONS_URL % cik, "submissions-CIK%s.json" % cik)
    except an.FactsError as exc:
        raise LookupError(str(exc)) from exc

    revenue, rev_end = _ttm(an, cf, an.CONCEPTS["revenue"])
    net_income, ni_end = _ttm(an, cf, an.CONCEPTS["net_income"])
    if revenue is None and net_income is None:
        raise LookupError("no usable XBRL facts for %s" % sym)
    gross, _ = _ttm(an, cf, an.CONCEPTS["gross_profit"])
    if gross is None and revenue is not None:
        cost, _ = _ttm(an, cf, an.CONCEPTS["cost_of_revenue"])
        gross = None if cost is None else revenue - cost
    op_income, _ = _ttm(an, cf, an.CONCEPTS["operating_income"])
    eps, _ = _ttm(an, cf, an.CONCEPTS["eps_diluted"], "USD/shares")
    operating, _ = _ttm(an, cf, _OP_CF)
    investing, _ = _ttm(an, cf, _INV_CF)
    financing, _ = _ttm(an, cf, _FIN_CF)
    paid, _ = _ttm(an, cf, _CAPEX)
    capex = None if paid is None else -abs(paid)
    free_cf = None if operating is None or capex is None else operating + capex
    da, _ = _ttm(an, cf, _DA)

    assets, equity = _latest(an, cf, _ASSETS), _latest(an, cf, _EQUITY)
    debt = _latest(an, cf, _DEBT)
    if debt is None:
        parts = [v for v in (_latest(an, cf, _DEBT_PARTS[:1]), _latest(an, cf, _DEBT_PARTS[1:])) if v is not None]
        debt = sum(parts) if parts else None
    short = _latest(an, cf, _SHORT_DEBT) or 0.0
    cash = _latest(an, cf, _CASH)
    shares = _shares(cf)

    cap = price * shares if price and shares else None
    ev = cap + (debt or 0.0) + short - (cash or 0.0) if cap is not None and (debt is not None or cash is not None) else None
    ebitda = op_income + da if op_income is not None and da is not None else None

    addr = (sub.get("addresses") or {}).get("business") or {}
    place = ", ".join(x for x in ((addr.get("city") or "").title(), addr.get("stateOrCountry")) if x)
    last_period = max(e for e in (rev_end, ni_end) if e)
    return {
        "name": name or sub.get("name"),
        "sector": None,
        "industry": sub.get("sicDescription") or None,
        "employees": None,
        "description": (sub.get("description") or "").strip() or None,
        "headquarters": place or None,
        "website": (sub.get("website") or sub.get("investorWebsite") or "").strip() or None,
        "ratios": {
            "marketCap": cap,
            "enterpriseValue": ev,
            "evToEbitda": _ratio(ev, ebitda),
            "pe": _ratio(price, eps) if eps and eps > 0 else None,
            "ps": _ratio(cap, revenue),
            "pb": _ratio(cap, equity) if equity and equity > 0 else None,
            "priceToCashFlow": _ratio(cap, operating) if operating and operating > 0 else None,
            "priceToFreeCashFlow": _ratio(cap, free_cf) if free_cf and free_cf > 0 else None,
            "revenuePerShare": _ratio(revenue, shares),
            "eps": eps,
            "beta": None,
        },
        "fiscalYearEnd": _fiscal_year_end(an, cf),
        "lastPeriod": last_period,
        "cashFlow": {
            "totalRevenue": revenue, "operating": operating, "investing": investing,
            "financing": financing, "freeCashFlow": free_cf, "capex": capex,
        },
        "margins": {
            "gross": _pct(gross, revenue),
            "operating": _pct(op_income, revenue),
            "net": _pct(net_income, revenue),
            "returnOnAssets": _pct(net_income, assets),
            "returnOnEquity": _pct(net_income, equity),
        },
    }


def _fiscal_year_end(an: Any, cf: Dict[str, Any]) -> Optional[str]:
    """End date of the latest full fiscal year the company has filed a 10-K for."""
    for key in ("revenue", "net_income"):
        ends = [
            e for concept in an.CONCEPTS[key]
            for (s, e) in an.periods(an.facts_for(cf, concept, "USD"))
            if 350 <= _days(s, e) <= 380
        ]
        if ends:
            return max(ends)
    return None

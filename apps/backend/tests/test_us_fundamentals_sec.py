"""US fundamentals: the SEC EDGAR fallback (companyfacts are synthetic, no network)."""
import pytest

from nxtvue.api import us_data, us_sec


def _fact(start, end, val, form="10-Q", filed="2026-01-01"):
    f = {"end": end, "val": val, "form": form, "filed": filed, "accn": end + form, "fy": 2026, "fp": "Q"}
    if start:
        f["start"] = start
    return f


def _facts(**concepts):
    return {"cik": 1, "entityName": "Acme", "facts": {"us-gaap": {
        k: {"units": {("USD/shares" if k.startswith("Earnings") else "USD"): v}} for k, v in concepts.items()
    }, "dei": {"EntityCommonStockSharesOutstanding": {"units": {"shares": [
        {"end": "2026-10-20", "val": 100.0, "form": "10-Q", "filed": "2026-10-25"}]}}}}}


# FY ends Dec 31 2025; the latest 10-Q is the nine months to Sep 30 2026.
REV = [
    _fact("2025-01-01", "2025-12-31", 1000.0, "10-K"),
    _fact("2025-01-01", "2025-09-30", 700.0),
    _fact("2026-01-01", "2026-09-30", 900.0),
]
OP_CF = [
    _fact("2025-01-01", "2025-12-31", 200.0, "10-K"),
    _fact("2025-01-01", "2025-09-30", 140.0),
    _fact("2026-01-01", "2026-09-30", 180.0),
]


@pytest.fixture
def an():
    from nxtvue.api import desk_skills as ds
    return ds.skill("analyst")


def test_ttm_adds_year_to_date_and_removes_the_year_ago_year_to_date(an):
    cf = _facts(Revenues=REV, NetCashProvidedByUsedInOperatingActivities=OP_CF)
    # 1000 + 900 - 700 = 1200 ; 200 + 180 - 140 = 240
    assert us_sec._ttm(an, cf, ["Revenues"]) == (1200.0, "2026-09-30")
    assert us_sec._ttm(an, cf, us_sec._OP_CF) == (240.0, "2026-09-30")


def test_ttm_is_the_fiscal_year_when_no_newer_quarter_exists(an):
    cf = _facts(Revenues=REV[:1])
    assert us_sec._ttm(an, cf, ["Revenues"]) == (1000.0, "2025-12-31")


def test_ttm_is_missing_without_a_full_year(an):
    cf = _facts(Revenues=REV[1:2])
    assert us_sec._ttm(an, cf, ["Revenues"]) == (None, None)


def test_shares_sum_the_classes_filed_on_the_same_cover_date():
    cf = {"facts": {"dei": {"EntityCommonStockSharesOutstanding": {"units": {"shares": [
        {"end": "2026-10-20", "val": 60.0}, {"end": "2026-10-20", "val": 40.0}, {"end": "2026-07-20", "val": 999.0}]}}}}}
    assert us_sec._shares(cf) == 100.0


def test_fiscal_year_end_is_the_latest_filed_full_year(an):
    cf = _facts(Revenues=REV)
    assert us_sec._fiscal_year_end(an, cf) == "2025-12-31"


class _Fetcher:
    def __init__(self, cf, sub):
        self.cf, self.sub = cf, sub

    def json(self, url, name):
        return self.cf if name.startswith("companyfacts") else self.sub


def test_sec_fundamentals_builds_the_same_shape_as_yahoo(monkeypatch, an):
    cf = _facts(
        Revenues=REV, NetIncomeLoss=[_fact("2025-01-01", "2025-12-31", 100.0, "10-K"),
                                     _fact("2025-01-01", "2025-09-30", 70.0), _fact("2026-01-01", "2026-09-30", 90.0)],
        NetCashProvidedByUsedInOperatingActivities=OP_CF,
        PaymentsToAcquirePropertyPlantAndEquipment=[_fact("2025-01-01", "2025-12-31", 40.0, "10-K"),
                                                    _fact("2025-01-01", "2025-09-30", 30.0), _fact("2026-01-01", "2026-09-30", 30.0)],
        StockholdersEquity=[_fact(None, "2026-09-30", 500.0)],
        Assets=[_fact(None, "2026-09-30", 1000.0)],
    )
    sub = {"name": "Acme", "sicDescription": "Widgets", "description": "", "website": "",
           "addresses": {"business": {"city": "AUSTIN", "stateOrCountry": "TX"}}}
    monkeypatch.setattr(us_sec.ds, "sec_user_agent", lambda: "t t@t.com")
    monkeypatch.setattr(an, "Fetcher", lambda ua: _Fetcher(cf, sub))
    monkeypatch.setattr(an, "ticker_ciks", lambda f: {"ACME": ("0000000001", "Acme Corp")})
    monkeypatch.setattr(us_sec, "_map", {"at": 0.0, "data": {}})

    d = us_sec.sec_fundamentals("ACME", price=20.0)

    assert d["name"] == "Acme Corp" and d["industry"] == "Widgets" and d["headquarters"] == "Austin, TX"
    assert d["ratios"]["marketCap"] == 2000.0            # 20 x 100 shares
    assert d["ratios"]["ps"] == pytest.approx(2000 / 1200)
    assert d["ratios"]["pb"] == 4.0
    assert d["cashFlow"]["operating"] == 240.0
    assert d["cashFlow"]["capex"] == -40.0               # 40 + 30 - 30, paid out so negative
    assert d["cashFlow"]["freeCashFlow"] == 200.0
    assert d["margins"]["net"] == pytest.approx(100 * 120 / 1200)   # TTM net income 100+90-70 = 120
    assert d["margins"]["returnOnEquity"] == pytest.approx(100 * 120 / 500)
    assert d["fiscalYearEnd"] == "2025-12-31" and d["lastPeriod"] == "2026-09-30"
    assert set(d) >= {"sector", "employees", "ratios", "cashFlow", "margins"}


def test_sec_fundamentals_needs_a_contact_user_agent(monkeypatch):
    monkeypatch.setattr(us_sec.ds, "sec_user_agent", lambda: None)
    with pytest.raises(LookupError):
        us_sec.sec_fundamentals("ACME", price=1.0)


def test_falls_back_to_sec_when_yahoo_fails(monkeypatch):
    def yahoo_blocked(sym):
        raise RuntimeError("401 Invalid Crumb")

    monkeypatch.setattr(us_data, "_yahoo_fundamentals", yahoo_blocked)
    monkeypatch.setattr(us_data, "_quote_blocking", lambda sym, market: {"price": 12.5})
    seen = {}
    monkeypatch.setattr(us_sec, "sec_fundamentals", lambda sym, price: seen.update(sym=sym, price=price) or {"name": "Acme"})

    assert us_data._us_fundamentals("ACME") == {"name": "Acme"}
    assert seen == {"sym": "ACME", "price": 12.5}


def test_yahoo_result_is_used_when_it_works(monkeypatch):
    monkeypatch.setattr(us_data, "_yahoo_fundamentals", lambda sym: {"name": "from yahoo"})
    monkeypatch.setattr(us_sec, "sec_fundamentals", lambda *a: pytest.fail("SEC must not be called"))
    assert us_data._us_fundamentals("ACME") == {"name": "from yahoo"}

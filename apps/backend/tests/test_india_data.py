"""Unit tests for the India data router (upstream calls are mocked, no network)."""
import asyncio

import pytest
from fastapi import FastAPI, HTTPException
from fastapi.testclient import TestClient

from nxtvue.api import india_data as idata


@pytest.fixture(autouse=True)
def _clean_state():
    idata._cache.clear()
    idata._locks.clear()
    idata._nse_session = None
    yield
    idata._cache.clear()
    idata._locks.clear()
    idata._nse_session = None


@pytest.fixture(autouse=True)
def _no_screener(monkeypatch):
    """Screener.in is the primary fundamentals source; keep tests offline unless one opts in."""
    monkeypatch.setattr(idata, "fetch_screener_fundamentals", lambda s: None)


@pytest.fixture
def client():
    app = FastAPI()
    app.include_router(idata.router, prefix="/api/v1")
    return TestClient(app)


MEMBERS = [
    {"sid": "RELI", "symbol": "RELIANCE", "name": "Reliance Industries Ltd", "sector": "Energy"},
    {"sid": "TCS", "symbol": "TCS", "name": "Tata Consultancy", "sector": "Information Technology"},
]
QUOTES = {
    "RELI": {"sid": "RELI", "price": 1158, "change": -38.2, "dyChange": -3.19, "c": 1196.2, "vol": 100,
             "turnover": 5e9, "ts": 1793183335000},
    "TCS": {"sid": "TCS", "price": 2460, "change": -36.9, "dyChange": -1.48, "c": 2496.9, "vol": 50,
            "turnover": 2e9, "ts": 1793183223000},
}


def test_heatmap_returns_live_rows(client, monkeypatch):
    monkeypatch.setattr(idata, "_tt_members", lambda _id: MEMBERS)
    monkeypatch.setattr(idata, "_tt_quotes", lambda sids: {s: QUOTES[s] for s in sids})
    body = client.get("/api/v1/market/india/heatmap?index=nifty50").json()
    assert body["index"] == "NIFTY50" and body["count"] == 2 and body["stale"] is False
    reliance = body["stocks"][0]
    assert reliance["symbol"] == "RELIANCE" and reliance["changePct"] == -3.19
    assert reliance["turnover"] == 5e9 and reliance["sector"] == "Energy"


def test_heatmap_unknown_index_is_422(client):
    assert client.get("/api/v1/market/india/heatmap?index=NIFTYCRYPTO").status_code == 422


def test_heatmap_skips_stocks_without_a_quote(client, monkeypatch):
    monkeypatch.setattr(idata, "_tt_members", lambda _id: MEMBERS)
    monkeypatch.setattr(idata, "_tt_quotes", lambda sids: {"TCS": QUOTES["TCS"]})
    body = client.get("/api/v1/market/india/heatmap").json()
    assert [s["symbol"] for s in body["stocks"]] == ["TCS"]


def test_heatmap_serves_stale_when_upstream_fails_after_success(client, monkeypatch):
    monkeypatch.setattr(idata, "_tt_members", lambda _id: MEMBERS)
    monkeypatch.setattr(idata, "_tt_quotes", lambda sids: {s: QUOTES[s] for s in sids})
    assert client.get("/api/v1/market/india/heatmap").json()["stale"] is False
    key = ("quotes", "NIFTY50")
    value, _ = idata._cache[key]
    idata._cache[key] = (value, 0)  # expire the entry, then break upstream

    def boom(_sids):
        raise RuntimeError("down")

    monkeypatch.setattr(idata, "_tt_quotes", boom)
    body = client.get("/api/v1/market/india/heatmap").json()
    assert body["stale"] is True and body["count"] == 2


def test_heatmap_502_when_upstream_fails_and_nothing_cached(client, monkeypatch):
    def boom(_id):
        raise RuntimeError("down")

    monkeypatch.setattr(idata, "_tt_members", boom)
    assert client.get("/api/v1/market/india/heatmap").status_code == 502
    assert not idata._cache  # failures are never cached


def test_cache_prevents_second_upstream_call(client, monkeypatch):
    calls = {"n": 0}

    def quotes(sids):
        calls["n"] += 1
        return {s: QUOTES[s] for s in sids}

    monkeypatch.setattr(idata, "_tt_members", lambda _id: MEMBERS)
    monkeypatch.setattr(idata, "_tt_quotes", quotes)
    client.get("/api/v1/market/india/heatmap")
    client.get("/api/v1/market/india/heatmap")
    assert calls["n"] == 1


def test_quotes_resolves_symbols_and_skips_unknown(client, monkeypatch):
    sids = {"RELIANCE": MEMBERS[0], "TCS": MEMBERS[1]}
    monkeypatch.setattr(idata, "_tt_search_sid", lambda s: sids.get(s))
    monkeypatch.setattr(idata, "_tt_quotes", lambda s: {x: QUOTES[x] for x in s})
    body = client.get("/api/v1/market/india/quotes?symbols=reliance,tcs,NOPE").json()
    assert [q["symbol"] for q in body["quotes"]] == ["RELIANCE", "TCS"]
    assert body["quotes"][0]["changePct"] == -3.19


def test_quotes_all_unknown_is_empty_not_error(client, monkeypatch):
    monkeypatch.setattr(idata, "_tt_search_sid", lambda s: None)
    assert client.get("/api/v1/market/india/quotes?symbols=NOPE").json()["quotes"] == []


def test_quotes_validation(client):
    assert client.get("/api/v1/market/india/quotes?symbols=,").status_code == 422
    many = ",".join(f"S{i}" for i in range(26))
    assert client.get(f"/api/v1/market/india/quotes?symbols={many}").status_code == 422
    assert client.get("/api/v1/market/india/quotes?symbols=a%20b").status_code == 422


def test_fundamentals_maps_ratios_and_quarters(client, monkeypatch):
    info = {
        "info": {"name": "Reliance Industries Ltd", "description": "Refining"},
        "gic": {"sector": "Energy", "industry": "Oil, Gas & Consumable Fuels"},
        "isin": "INE002A01018",
        "labels": {"risk": {"title": "Low Risk"}},
        "ratios": {"marketCap": 1567067.98, "pe": 19.4, "indpe": 10.98, "pb": 1.44, "eps": 59.7, "roe": 7.7,
                   "beta": 1.0, "divYield": 0.52, "52wHigh": 1611.8, "52wLow": 1152.2, "marketCapLabel": "Largecap"},
    }
    qtr = [{"displayPeriod": "JUN 2026", "endDate": "2026-06-30", "qIncTrev": 316018, "qIncEbi": 54067,
            "qIncNinc": 20946, "qIncEps": 15.48}]

    def fake_get(url, params=None):
        return qtr if "financials" in url else info

    monkeypatch.setattr(idata, "_tt_search_sid", lambda s: MEMBERS[0])
    monkeypatch.setattr(idata, "_tt_get", fake_get)
    body = client.get("/api/v1/market/india/fundamentals/RELIANCE").json()
    assert body["sector"] == "Energy" and body["risk"] == "Low Risk"
    assert body["ratios"]["industryPe"] == 10.98 and body["ratios"]["high52w"] == 1611.8
    assert body["quarters"] == [{"period": "JUN 2026", "endDate": "2026-06-30", "revenue": 316018,
                                 "operatingProfit": 54067, "netIncome": 20946, "eps": 15.48}]


def test_fundamentals_survives_missing_income_statement(client, monkeypatch):
    info = {"info": {"name": "X"}, "gic": {}, "ratios": {"pe": 10}}

    def fake_get(url, params=None):
        if "financials" in url:
            raise RuntimeError("no financials")
        return info

    monkeypatch.setattr(idata, "_tt_search_sid", lambda s: MEMBERS[0])
    monkeypatch.setattr(idata, "_tt_get", fake_get)
    body = client.get("/api/v1/market/india/fundamentals/RELIANCE").json()
    assert body["quarters"] == [] and body["ratios"]["pe"] == 10


def test_fundamentals_unknown_symbol_404_and_not_cached(client, monkeypatch):
    monkeypatch.setattr(idata, "_tt_search_sid", lambda s: None)
    assert client.get("/api/v1/market/india/fundamentals/NOPE").status_code == 404
    assert ("sid", "NOPE") not in idata._cache


SCREENER = {
    "name": "Fedbank Financial Services Ltd", "description": "NBFC", "sector": "Finance",
    "industry": "NBFC", "logo": "https://cdn-media.screener.in/company-logos/thumbnails/x.webp",
    "ratios": {"marketCap": 4905.0, "pe": 11.3, "pb": 1.55, "eps": 11.59, "roe": 12.6,
               "dividendYield": 0.0, "high52w": 178.0, "low52w": 119.0},
    "quarters": [{"period": "SEP 2026", "endDate": "2026-09-30T00:00:00.000Z", "revenue": 719.0,
                  "operatingProfit": 193.0, "netIncome": 131.0, "eps": 3.49}],
}


def test_fundamentals_screener_only_for_symbol_tickertape_does_not_know(client, monkeypatch):
    monkeypatch.setattr(idata, "fetch_screener_fundamentals", lambda s: SCREENER)
    monkeypatch.setattr(idata, "_tt_search_sid", lambda s: None)
    body = client.get("/api/v1/market/india/fundamentals/FEDFINA").json()
    assert body["logo"] == SCREENER["logo"] and body["name"] == SCREENER["name"]
    assert body["quarters"][0]["revenue"] == 719.0 and body["ratios"]["pe"] == 11.3
    assert body["ratios"]["beta"] is None


def test_fundamentals_screener_primary_tickertape_fills_gaps(client, monkeypatch):
    info = {"info": {"name": "TT name"}, "gic": {}, "ratios": {"pe": 99, "beta": 1.2, "indpe": 15}}
    monkeypatch.setattr(idata, "fetch_screener_fundamentals", lambda s: SCREENER)
    monkeypatch.setattr(idata, "_tt_search_sid", lambda s: MEMBERS[0])
    monkeypatch.setattr(idata, "_tt_get", lambda url, params=None: [] if "financials" in url else info)
    body = client.get("/api/v1/market/india/fundamentals/FEDFINA").json()
    assert body["ratios"]["pe"] == 11.3  # Screener wins
    assert body["ratios"]["beta"] == 1.2 and body["ratios"]["industryPe"] == 15  # filled from Tickertape
    assert body["quarters"][0]["period"] == "SEP 2026"
    assert body["logo"] == SCREENER["logo"]


def test_fundamentals_logo_falls_back_to_tickertape(client, monkeypatch):
    no_logo = {**SCREENER, "logo": None}
    monkeypatch.setattr(idata, "fetch_screener_fundamentals", lambda s: no_logo)
    monkeypatch.setattr(idata, "_tt_search_sid", lambda s: MEMBERS[0])
    monkeypatch.setattr(idata, "_tt_get", lambda url, params=None: [] if "financials" in url else {"ratios": {}})
    assert client.get("/api/v1/market/india/fundamentals/X").json()["logo"].endswith("/RELI.png")


def test_fundamentals_falls_back_to_tickertape_when_screener_is_down(client, monkeypatch):
    def boom(_s):
        raise RuntimeError("screener down")

    info = {"info": {"name": "X"}, "gic": {}, "ratios": {"pe": 10}}
    monkeypatch.setattr(idata, "fetch_screener_fundamentals", boom)
    monkeypatch.setattr(idata, "_tt_search_sid", lambda s: MEMBERS[0])
    monkeypatch.setattr(idata, "_tt_get", lambda url, params=None: [] if "financials" in url else info)
    assert client.get("/api/v1/market/india/fundamentals/RELIANCE").json()["ratios"]["pe"] == 10


def test_screener_parser_reads_nbfc_quarters_and_logo():
    from nxtvue.api import india_screener as scr

    html = """
    <div class="company-nav"><h1><span><img src="https://cdn-media.screener.in/l.webp"></span>
      <span class="min-width-0">Acme Fin Ltd</span></h1></div>
    <div class="company-profile"><div class="about"><p>Lends money.<sup>[1]</sup></p></div></div>
    <ul id="top-ratios">
      <li><span class="name">Market Cap</span><span class="value">₹ <span class="number">4,905</span> Cr.</span></li>
      <li><span class="name">Current Price</span><span class="value"><span class="number">130</span></span></li>
      <li><span class="name">High / Low</span><span class="value"><span class="number">178</span> / <span class="number">119</span></span></li>
      <li><span class="name">Stock P/E</span><span class="value"><span class="number">10</span></span></li>
      <li><span class="name">Book Value</span><span class="value"><span class="number">100</span></span></li>
    </ul>
    <section id="peers"><a href="/market/IN05/">Finance</a><a href="/market/IN05/IN1/">NBFC</a></section>
    <section id="quarters"><table class="data-table"><thead><tr><th></th>
      <th data-date-key="2026-06-30">Jun 2026</th><th data-date-key="2026-09-30">Sep 2026</th></tr></thead>
      <tbody><tr><td class="text">Revenue&nbsp;+</td><td>670</td><td>1,719</td></tr>
      <tr><td class="text">Financing Profit</td><td>167</td><td>193</td></tr>
      <tr><td class="text">Net Profit&nbsp;+</td><td>114</td><td>131</td></tr>
      <tr><td class="text">EPS in Rs</td><td>3.05</td><td>3.49</td></tr></tbody></table></section>
    """
    d = scr.parse_company_page(html)
    assert d["name"] == "Acme Fin Ltd" and d["description"] == "Lends money."
    assert d["logo"] == "https://cdn-media.screener.in/l.webp"
    assert (d["sector"], d["industry"]) == ("Finance", "NBFC")
    assert d["ratios"]["marketCap"] == 4905.0 and d["ratios"]["pb"] == 1.3
    assert d["ratios"]["high52w"] == 178.0 and d["ratios"]["low52w"] == 119.0
    assert d["quarters"][-1] == {"period": "SEP 2026", "endDate": "2026-09-30T00:00:00.000Z",
                                 "revenue": 1719.0, "operatingProfit": 193.0, "netIncome": 131.0, "eps": 3.49}


def test_tt_search_requires_exact_ticker(monkeypatch):
    monkeypatch.setattr(idata, "_tt_get", lambda url, params=None: {
        "stocks": [{"ticker": "M&MFIN", "sid": "MMFS", "name": "x", "sector": "y"},
                   {"ticker": "M&M", "sid": "MAHM", "name": "Mahindra", "sector": "Consumer"}]})
    assert idata._tt_search_sid("M&M")["sid"] == "MAHM"
    assert idata._tt_search_sid("ZZZ") is None


NSE_INDICES = {"data": [
    {"index": "NIFTY 50", "last": 22698.85, "variation": -50.9, "percentChange": -0.22, "advances": 28,
     "declines": 22, "unchanged": "0", "pe": "18.99", "pb": "2.79", "yearHigh": 26373.2, "yearLow": 22179.9},
    {"index": "INDIA VIX", "last": 16.36, "percentChange": -0.28, "pe": "-", "pb": "-"},
]}
NSE_MOVERS = {"NIFTY": {"timestamp": "28-Oct-2026 16:00:00", "data": [
    {"symbol": f"S{i}", "ltp": 100 + i, "perChange": float(i), "trade_quantity": 10} for i in range(8)]}}


def _fake_nse(path):
    if "allIndices" in path:
        return NSE_INDICES
    if "marketStatus" in path:
        return {"marketState": [{"market": "Capital Market", "marketStatus": "Closed",
                                 "marketStatusMessage": "Normal Market has Closed", "tradeDate": "28-Oct-2026 15:30"}]}
    if "live-analysis" in path:
        return NSE_MOVERS
    if "fiidii" in path:
        return [{"category": "DII", "date": "28-Oct-2026", "buyValue": "17240.9", "sellValue": "16597.55",
                 "netValue": "643.35"}]
    raise AssertionError(path)


def test_pulse_combines_sections(client, monkeypatch):
    monkeypatch.setattr(idata, "_nse_get", _fake_nse)
    body = client.get("/api/v1/market/india/pulse?top=3").json()
    assert body["status"]["status"] == "Closed"
    assert body["vix"]["name"] == "INDIA VIX" and body["vix"]["last"] == 16.36
    nifty = body["indices"][0]
    assert nifty["advances"] == 28 and nifty["pe"] == 18.99
    assert body["indices"][1]["pe"] is None  # "-" from NSE becomes null
    assert len(body["gainers"]["rows"]) == 3
    assert body["fiiDii"][0]["net"] == 643.35 and body["stale"] is False


def test_pulse_one_section_failing_does_not_fail_the_rest(client, monkeypatch):
    def partial(path):
        if "fiidii" in path:
            raise RuntimeError("down")
        return _fake_nse(path)

    monkeypatch.setattr(idata, "_nse_get", partial)
    body = client.get("/api/v1/market/india/pulse").json()
    assert body["fiiDii"] is None and body["vix"] is not None


def test_pulse_502_when_nse_fully_down(client, monkeypatch):
    def down(_path):
        raise RuntimeError("blocked")

    monkeypatch.setattr(idata, "_nse_get", down)
    assert client.get("/api/v1/market/india/pulse").status_code == 502


class _Resp:
    def __init__(self, status, payload=None):
        self.status_code = status
        self._payload = payload

    def json(self):
        if self._payload is None:
            raise ValueError("not json")
        return self._payload


class _Session:
    def __init__(self, statuses):
        self.statuses = statuses

    def get(self, url, timeout=None):
        return _Resp(self.statuses.pop(0), {"ok": True})


def test_nse_get_rewarms_session_once_after_rejection(monkeypatch):
    sessions = [_Session([403]), _Session([200])]
    monkeypatch.setattr(idata, "_nse_warm", lambda: sessions.pop(0))
    assert idata._nse_get("/api/x") == {"ok": True}


def test_nse_get_gives_up_after_two_rejections(monkeypatch):
    sessions = [_Session([403]), _Session([403])]
    monkeypatch.setattr(idata, "_nse_warm", lambda: sessions.pop(0))
    with pytest.raises(RuntimeError):
        idata._nse_get("/api/x")


def test_num_handles_dashes_and_none():
    assert idata._num("18.99") == 18.99
    assert idata._num("-") is None
    assert idata._num(None) is None


def test_cached_raises_http_502():
    def boom():
        raise RuntimeError("x")

    with pytest.raises(HTTPException) as e:
        asyncio.run(idata._cached(("k",), 10, boom))
    assert e.value.status_code == 502


def test_heatmap_builds_nse_sector_index_from_csv_list(client, monkeypatch):
    csv_text = "Company Name,Industry,Symbol,Series,ISIN Code\nSun Pharma,Healthcare,SUNPHARMA,EQ,X\nGhost Co,Healthcare,GHOST,EQ,Y\n"

    class _Resp:
        text = csv_text

        def raise_for_status(self):
            pass

    monkeypatch.setattr(idata.requests, "get", lambda *a, **k: _Resp())
    monkeypatch.setattr(idata, "_tt_members", lambda _id: [{"sid": "SUN", "symbol": "SUNPHARMA", "name": "Sun", "sector": "Health Care"}])
    monkeypatch.setattr(idata, "_tt_search_sid", lambda sym: None)  # GHOST has no Tickertape id
    monkeypatch.setattr(idata, "_tt_quotes", lambda sids: {"SUN": {**QUOTES["TCS"], "sid": "SUN"}})
    idata._n500 = (0.0, {})
    body = client.get("/api/v1/market/india/heatmap?index=niftypharma").json()
    assert body["name"] == "NIFTY Pharma" and body["count"] == 1
    assert body["stocks"][0]["symbol"] == "SUNPHARMA" and body["stocks"][0]["sector"] == "Healthcare"
    assert body["stocks"][0]["logo"].endswith("/SUN.png")


def test_screener_parser_extracts_quality_sections():
    from nxtvue.api import india_screener as scr

    html = """
    <html><head><link rel="canonical" href="https://www.screener.in/company/ABC/"></head><body>
    <ul id="top-ratios">
      <li><span class="name">ROCE</span><span class="value"><span class="number">9.06</span>%</span></li>
      <li><span class="name">Face Value</span><span class="value">₹ <span class="number">10.0</span></span></li>
    </ul>
    <section id="analysis"><div class="pros"><ul><li>Good growth</li></ul></div>
      <div class="cons"><ul><li>No dividend</li></ul></div></section>
    <section id="profit-loss">
      <table class="ranges-table"><tr><th colspan="2">Compounded Sales Growth</th></tr>
        <tr><td>5 Years:</td><td>26%</td></tr><tr><td>TTM:</td><td>%</td></tr></table>
      <table class="data-table"><thead><tr><th></th><th data-date-key="2025-03-31">Mar 2025</th></tr></thead>
        <tbody><tr><td>Sales +</td><td>1,000</td></tr><tr><td>OPM %</td><td>20%</td></tr>
        <tr><td>Net Profit +</td><td>100</td></tr></tbody></table>
    </section>
    <section id="balance-sheet"><table class="data-table"><thead><tr><th></th><th>Mar 2025</th></tr></thead>
      <tbody><tr><td>Equity Capital</td><td>10</td></tr><tr><td>Reserves</td><td>90</td></tr>
      <tr><td>Borrowing</td><td>300</td></tr><tr><td>Total Assets</td><td>500</td></tr></tbody></table></section>
    <div id="quarterly-shp"><table class="data-table"><thead><tr><th></th><th>Dec 2025</th><th>Mar 2026</th></tr></thead>
      <tbody><tr><td>Promoters +</td><td>60.0%</td><td>59.5%</td></tr>
      <tr><td>Public +</td><td>40.0%</td><td>40.5%</td></tr></tbody></table></div>
    <section id="peers"><div class="dropdown-menu"><ul><li><a href="/company/1/">BSE 1000</a></li></ul></div></section>
    </body></html>
    """
    d = scr.parse_company_page(html)
    assert d["ratios"]["roce"] == 9.06 and d["ratios"]["faceValue"] == 10.0
    assert d["pros"] == ["Good growth"] and d["cons"] == ["No dividend"]
    assert d["growth"]["salesGrowth"] == [{"label": "5Y", "value": 26.0}, {"label": "TTM", "value": None}]
    assert d["shareholding"]["promoters"] == [60.0, 59.5]
    assert d["annual"]["pnl"][0]["margin"] == 20.0
    assert d["annual"]["balance"][0] == {"period": "MAR 2025", "equity": 100.0, "debt": 300.0, "totalAssets": 500.0}
    assert d["indices"] == ["BSE 1000"]
    assert d["peers"] == [] and d["announcements"] == []

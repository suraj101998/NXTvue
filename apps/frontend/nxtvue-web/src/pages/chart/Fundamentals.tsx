import { useMemo, type CSSProperties } from "react";
import type { IndiaFundamentals } from "@/api/india";
import type { UsFundamentals } from "@/api/desk";
import type { Polled } from "@/hooks/usePolled";
import { big, crore, dash } from "./chartFormat";
import { PanelState, TableWrap } from "./ChartUi";

const st = (
  v: CSSProperties & Record<`--${string}`, string | number>,
): CSSProperties => v;

const Stat = ({ k, v }: { k: string; v: string }) => (
  <div>
    <span className="lb">{k}</span>
    <b>{v}</b>
  </div>
);

function Loading({ p, what }: { p: Polled<unknown>; what: string }) {
  return <PanelState loading={p.loading} error={p.error} what={what} onRetry={p.refresh} />;
}

/** `profile` / `results` render one card of the pair; omitted renders both. */
type Part = "profile" | "results";

export function UsFundamentalsPanels({ f, part }: { f: Polled<UsFundamentals>; part?: Part }) {
  const d = f.data;
  const r = d?.ratios;
  const cf = d?.cashFlow;
  const m = d?.margins;
  const money = (n: number | null | undefined) =>
    n == null ? "—" : `${n < 0 ? "−" : ""}${big(Math.abs(n))}`;
  const margins = m
    ? (
        [
          ["Gross margin", m.gross],
          ["Operating margin", m.operating],
          ["Net margin", m.net],
          ["Return on assets", m.returnOnAssets],
          ["Return on equity", m.returnOnEquity],
        ] as const
      ).filter(([, v]) => v != null)
    : [];
  // ETFs and funds have no operating company behind them: hide what the data source cannot fill.
  const showProfile =
    part !== "results" && (!d || !!(d.sector || d.industry || d.employees));
  const showFund =
    part !== "profile" &&
    (!d ||
      !!(cf && Object.values(cf).some((v) => v != null)) ||
      margins.length > 0);
  if (!d && !f.loading) return null;
  if (!showProfile && !showFund) return null;
  return (
    <section className="r2 fundamentals-row">
      {showProfile && (
        <div className="pn pn-profile">
          <h3>Company profile</h3>
          {!d || !r ? (
            <Loading p={f} what="company profile" />
          ) : (
            <>
              <div className="sub">
                {[
                  d.sector,
                  d.industry,
                  d.employees
                    ? `${Math.round(d.employees / 1000)}K employees`
                    : null,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </div>
              <p className="desc">
                {d.description}
                {d.headquarters ? ` Headquartered in ${d.headquarters}.` : ""}
              </p>
              <div className="st">
                <Stat k="Mkt cap" v={big(r.marketCap)} />
                <Stat k="EV" v={big(r.enterpriseValue)} />
                <Stat k="EV/EBITDA" v={dash(r.evToEbitda)} />
                <Stat k="P/E" v={dash(r.pe)} />
                <Stat k="P/S" v={dash(r.ps)} />
                <Stat k="P/B" v={dash(r.pb)} />
                <Stat k="P/CF" v={dash(r.priceToCashFlow)} />
                <Stat k="P/FCF" v={dash(r.priceToFreeCashFlow)} />
                <Stat k="Rev/share" v={dash(r.revenuePerShare)} />
              </div>
            </>
          )}
        </div>
      )}
      {showFund && (
        <div className="pn pn-profits">
          <h3>Fundamental data</h3>
          {!d || !cf ? (
            <Loading p={f} what="fundamentals" />
          ) : (
            <>
              <div className="sub">
                FY end {d.fiscalYearEnd ?? "—"} · last period{" "}
                {d.lastPeriod ?? "—"}
              </div>
              <TableWrap>
                <table>
                  <thead>
                    <tr>
                      <th>Cash flow (TTM)</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {(
                      [
                        ["Total revenue", cf.totalRevenue],
                        ["Operating", cf.operating],
                        ["Investing", cf.investing],
                        ["Financing", cf.financing],
                        ["Free cash flow", cf.freeCashFlow],
                        ["CapEx", cf.capex],
                      ] as const
                    ).map(([k, v]) => (
                      <tr key={k}>
                        <td>{k}</td>
                        <td
                          className={
                            v == null
                              ? ""
                              : v < 0
                                ? "dn"
                                : k === "Free cash flow"
                                  ? "up"
                                  : ""
                          }
                        >
                          {money(v)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableWrap>
              <div className="bars">
                {margins.map(([k, v]) => (
                  <div key={k} className="br">
                    <span>
                      {k}
                      <b>{(v as number).toFixed(2)}%</b>
                    </span>
                    <i
                      style={st({
                        width: `${Math.max(0, Math.min(100, v as number))}%`,
                      })}
                    />
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}
    </section>
  );
}

export function IndiaFundamentalsPanels({
  f,
  part,
}: {
  f: Polled<IndiaFundamentals>;
  part?: Part;
}) {
  const d = f.data;
  const r = d?.ratios;
  const qs = useMemo(() => d?.quarters ?? [], [d]);
  const num = (v: number | null | undefined) =>
    v == null ? "—" : v.toLocaleString("en-IN", { maximumFractionDigits: 2 });
  const qoq = (pick: (q: (typeof qs)[number]) => number | null) => {
    const a = qs.at(-1);
    const b = qs.at(-2);
    const x = a && pick(a);
    const y = b && pick(b);
    return x != null && y ? (x / y - 1) * 100 : null;
  };
  const rev = qoq((q) => q.revenue);
  const ni = qoq((q) => q.netIncome);
  const bar = (v: number | null) =>
    `${Math.max(4, Math.min(100, Math.abs(v ?? 0) * 3))}%`;
  // ETFs (MON100, NIFTYBEES...) have no company results: show only the panels that have data.
  if (!d && !f.loading) return null;
  const showQuarters = part !== "profile" && (!d || qs.length > 0);
  const showProfile = part !== "results";
  if (!showProfile && !showQuarters) return null;
  return (
    <section className="r2 fundamentals-row">
      {showProfile && (
      <div className="pn pn-profile">
        {!d || !r ? (
          <>
            <h3>Company profile</h3>
            <Loading p={f} what="company profile" />
          </>
        ) : (
          <>
            <h3>{d.name ?? d.symbol}</h3>
            <div className="sub">
              {[
                d.isin ? `ISIN ${d.isin}` : null,
                d.sector,
                d.marketCapLabel,
                d.risk,
              ]
                .filter(Boolean)
                .join(" · ")}
            </div>
            <p className="desc">{d.description}</p>
            <div className="st">
              <Stat k="Mkt cap" v={crore(r.marketCap)} />
              <Stat k="P/E" v={dash(r.pe)} />
              <Stat k="Industry P/E" v={dash(r.industryPe)} />
              <Stat k="P/B" v={dash(r.pb)} />
              <Stat k="EPS" v={r.eps == null ? "—" : `₹${r.eps.toFixed(2)}`} />
              <Stat k="ROE" v={dash(r.roe, 2, "%")} />
              <Stat k="Div. yield" v={dash(r.dividendYield, 2, "%")} />
              <Stat k="Beta" v={dash(r.beta)} />
              <Stat
                k="52W hi / lo"
                v={
                  r.high52w != null && r.low52w != null
                    ? `${num(r.high52w)} / ${num(r.low52w)}`
                    : "—"
                }
              />
            </div>
          </>
        )}
      </div>
      )}
      {showQuarters && (
        <div className="pn pn-profits">
          <h3>Quarterly results</h3>
          {!d ? (
            <Loading p={f} what="quarterly results" />
          ) : (
            <>
              <div className="sub">Amounts in ₹ crore · Source: Screener.in</div>
              <TableWrap>
                <table>
                  <thead>
                    <tr>
                      <th>Quarter</th>
                      <th>Revenue</th>
                      <th>Op. profit</th>
                      <th>Net income</th>
                      <th>EPS</th>
                    </tr>
                  </thead>
                  <tbody>
                    {qs.map((q) => (
                      <tr key={q.period}>
                        <td>{q.period}</td>
                        <td>{num(q.revenue)}</td>
                        <td>{num(q.operatingProfit)}</td>
                        <td>{num(q.netIncome)}</td>
                        <td>{num(q.eps)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableWrap>
              <div className="bars">
                {rev != null && (
                  <div className="br">
                    <span>
                      Revenue QoQ
                      <b
                        className={rev >= 0 ? "up" : "dn"}
                      >{`${rev >= 0 ? "+" : "−"}${Math.abs(rev).toFixed(1)}%`}</b>
                    </span>
                    <i style={{ width: bar(rev) }} />
                  </div>
                )}
                {ni != null && (
                  <div className="br">
                    <span>
                      Net income QoQ
                      <b
                        className={ni >= 0 ? "up" : "dn"}
                      >{`${ni >= 0 ? "+" : "−"}${Math.abs(ni).toFixed(1)}%`}</b>
                    </span>
                    <i style={{ width: bar(ni) }} />
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      )}
    </section>
  );
}

const QC_SERIES = [
  { key: "revenue", label: "Revenue", cls: "s1" },
  { key: "operatingProfit", label: "Op. profit", cls: "s2" },
  { key: "netIncome", label: "Net income", cls: "s3" },
] as const;

const signedPct = (v: number) =>
  `${v >= 0 ? "▲ +" : "▼ −"}${Math.abs(v).toFixed(1)}%`;

/** Compact graphical results card for the hero bento: India quarters, US margins and cash flow. */
export function QuarterlyChart({
  market,
  us,
  india,
}: {
  market: "india" | "us" | "global";
  us: Polled<UsFundamentals>;
  india: Polled<IndiaFundamentals>;
}) {
  const f = market === "us" ? us : india;
  const d = f.data;
  if (market === "global") return <div className="qc"><div className="lb">Results</div><PanelState empty="No company results for this instrument" what="results" /></div>;

  if (market === "india") {
    const qs = (india.data?.quarters ?? []).slice(-4);
    if (!india.data || qs.length === 0) {
      return (
        <div className="qc">
          <div className="lb">Quarterly results</div>
          <PanelState
            loading={f.loading}
            error={f.error}
            what="quarterly results"
            empty={d && qs.length === 0 ? "No quarterly results for this instrument" : undefined}
            onRetry={f.refresh}
          />
        </div>
      );
    }
    const max = Math.max(1, ...qs.flatMap((q) => QC_SERIES.map((s) => Math.abs(q[s.key] ?? 0))));
    const epsMax = Math.max(0.01, ...qs.map((q) => Math.abs(q.eps ?? 0)));
    const last = qs[qs.length - 1];
    const prev = qs.length > 1 ? qs[qs.length - 2] : null;
    const epsCh = last.eps != null && prev?.eps ? ((last.eps - prev.eps) / Math.abs(prev.eps)) * 100 : null;
    return (
      <div className="qc">
        <div className="qc-head">
          <div className="lb">Quarterly results</div>
          <span className="qc-sub">₹ crore · last {qs.length} quarters</span>
        </div>
        <div className="qc-plot" role="img" aria-label={`Quarterly revenue, operating profit, net income and EPS for ${qs.map((q) => q.period).join(", ")}`}>
          {qs.map((q) => (
            <div key={q.period} className="qc-g">
              <div className="qc-bars">
                {QC_SERIES.map((s) => {
                  const v = q[s.key];
                  return (
                    <i
                      key={s.key}
                      className={`qc-b ${s.cls}${v != null && v < 0 ? " neg" : ""}`}
                      style={st({ "--h": `${v == null ? 0 : Math.max(3, (Math.abs(v) / max) * 100)}%` })}
                      title={`${s.label}: ${v == null ? "—" : v.toLocaleString("en-IN", { maximumFractionDigits: 0 })}`}
                    />
                  );
                })}
                <i
                  className={`qc-b s4${q.eps != null && q.eps < 0 ? " neg" : ""}`}
                  style={st({ "--h": `${q.eps == null ? 0 : Math.max(3, (Math.abs(q.eps) / epsMax) * 100)}%`, "--i": QC_SERIES.length })}
                  title={`EPS: ${q.eps == null ? "—" : `₹${q.eps.toFixed(2)}`}`}
                />
              </div>
              <span className="qc-x">{q.period}</span>
              <span className="qc-eps" title={`EPS ${q.eps == null ? "—" : `₹${q.eps.toFixed(2)}`}`}>{q.eps == null ? "—" : `₹${q.eps.toFixed(2)}`}</span>
            </div>
          ))}
        </div>
        <ul className="qc-legend">
          {QC_SERIES.map((s) => {
            const a = last[s.key];
            const b = prev?.[s.key];
            const ch = a != null && b ? (a / b - 1) * 100 : null;
            return (
              <li key={s.key}>
                <i className={`qc-dot ${s.cls}`} />
                <span>{s.label}</span>
                <b>{a == null ? "—" : a.toLocaleString("en-IN", { maximumFractionDigits: 0 })}</b>
                {ch != null && <em className={ch >= 0 ? "up" : "dn"}>{signedPct(ch)}</em>}
              </li>
            );
          })}
          <li>
            <i className="qc-dot s4" />
            <span>EPS (₹)</span>
            <b>{last.eps == null ? "—" : last.eps.toFixed(2)}</b>
            {epsCh != null && <em className={epsCh >= 0 ? "up" : "dn"}>{signedPct(epsCh)}</em>}
          </li>
        </ul>
      </div>
    );
  }

  const m = us.data?.margins;
  const cf = us.data?.cashFlow;
  const rows = m
    ? ([
        ["Gross margin", m.gross],
        ["Operating margin", m.operating],
        ["Net margin", m.net],
        ["Return on equity", m.returnOnEquity],
      ] as const).filter(([, v]) => v != null)
    : [];
  const flows = cf
    ? ([
        ["Operating", cf.operating],
        ["Free cash flow", cf.freeCashFlow],
        ["CapEx", cf.capex],
      ] as const).filter(([, v]) => v != null)
    : [];
  if (!us.data || (rows.length === 0 && flows.length === 0)) {
    return (
      <div className="qc">
        <div className="lb">Margins &amp; cash flow</div>
        <PanelState
          loading={us.loading}
          error={us.error}
          what="margins and cash flow"
          empty={us.data ? "No financial statements for this instrument" : undefined}
          onRetry={us.refresh}
        />
      </div>
    );
  }
  const fmax = Math.max(1, ...flows.map(([, v]) => Math.abs(v as number)));
  return (
    <div className="qc">
      <div className="qc-head">
        <div className="lb">Margins &amp; cash flow</div>
        <span className="qc-sub">TTM{us.data.lastPeriod ? ` · ${us.data.lastPeriod}` : ""}</span>
      </div>
      {flows.length > 0 && (
        <div className="qc-plot" role="img" aria-label="Operating cash flow, free cash flow and capital expenditure">
          {flows.map(([k, v], i) => (
            <div key={k} className="qc-g">
              <div className="qc-bars one">
                <i
                  className={`qc-b s${i + 1}${(v as number) < 0 ? " neg" : ""}`}
                  style={st({ "--h": `${Math.max(3, (Math.abs(v as number) / fmax) * 100)}%` })}
                />
              </div>
              <b className="qc-v">{(v as number) < 0 ? "−" : ""}{big(Math.abs(v as number), 1)}</b>
              <span className="qc-x">{k}</span>
            </div>
          ))}
        </div>
      )}
      <div className="bars qc-margins">
        {rows.map(([k, v]) => (
          <div key={k} className="br">
            <span>
              {k}
              <b>{(v as number).toFixed(1)}%</b>
            </span>
            <i style={st({ width: `${Math.max(2, Math.min(100, v as number))}%` })} />
          </div>
        ))}
      </div>
    </div>
  );
}

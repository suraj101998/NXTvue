import { useMemo, useState, type CSSProperties, type ReactNode } from "react";
import {
  ArrowRight,
  ChartColumn,
  Coins,
  ExternalLink,
  FileText,
  Gauge,
  Landmark,
  Newspaper,
  PieChart,
  Scale,
  ShieldCheck,
  ThumbsUp,
  TrendingDown,
  TrendingUp,
  TriangleAlert,
  Users,
  Wallet,
} from "lucide-react";
import type {
  IndiaFundamentals,
  IndiaGrowthPoint,
  IndiaPeer,
} from "@/api/india";
import { crore, dash } from "./chartFormat";
import { TableWrap } from "./ChartUi";

const st = (
  v: CSSProperties & Record<`--${string}`, string | number>,
): CSSProperties => v;

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
/** "MAR 2019" / "Dec 2023" -> "Mar ’19"; anything else (TTM) is left alone. */
const per = (p: string) => {
  const m = /^([A-Za-z]{3})[A-Za-z]*\s+(\d{4})$/.exec(p.trim());
  return m ? `${cap(m[1])} ’${m[2].slice(2)}` : p;
};
const n0 = (v: number | null | undefined) =>
  v == null ? "—" : v.toLocaleString("en-IN", { maximumFractionDigits: 0 });
const n2 = (v: number | null | undefined) =>
  v == null ? "—" : v.toLocaleString("en-IN", { maximumFractionDigits: 2 });
const signed = (v: number, d = 1, unit = "%") =>
  `${v >= 0 ? "▲ +" : "▼ −"}${Math.abs(v).toFixed(d)}${unit}`;
const tone = (v: number) => (v >= 0 ? "up" : "dn");

function Head({
  icon,
  title,
  sub,
}: {
  icon: ReactNode;
  title: string;
  sub?: string;
}) {
  return (
    <div className="fx-head">
      <span className="fx-ic" aria-hidden="true">
        {icon}
      </span>
      <div>
        <h3>{title}</h3>
        {sub && <div className="sub">{sub}</div>}
      </div>
    </div>
  );
}

const GROWTH = [
  { key: "salesGrowth", tab: "Sales", label: "Sales growth", change: true, series: "revenue", icon: <ChartColumn size={15} /> },
  { key: "profitGrowth", tab: "Profit", label: "Profit growth", change: true, series: "netIncome", icon: <Wallet size={15} /> },
  { key: "priceCagr", tab: "Price", label: "Stock price CAGR", change: true, series: null, icon: <TrendingUp size={15} /> },
  { key: "roe", tab: "ROE", label: "Return on equity", change: false, series: null, icon: <Scale size={15} /> },
] as const;

type GrowthDef = (typeof GROWTH)[number];
type BarItem = { label: string; v: number | null; text: string; dn?: boolean; tip: string };

/** Vertical bars around a zero baseline; every bar has a text value, tooltip and the chart an aria summary. */
function Bars({ items, all, aria }: { items: BarItem[]; all: boolean; aria: string }) {
  const vals = items.map((i) => i.v ?? 0);
  const pos = Math.max(0, ...vals);
  const neg = Math.max(0, ...vals.map((v) => -v));
  const posPct = (pos / (pos + neg || 1)) * 100;
  return (
    <div className="q-bars" role="img" aria-label={aria}>
      {items.map((it, i) => {
        const last = i === items.length - 1;
        const v = it.v ?? 0;
        return (
          <div key={`${it.label}-${i}`} className={`q-bc${last ? " last" : ""}${it.dn ? " dn" : ""}${v < 0 ? " neg" : ""}`} title={it.tip}>
            <span className="q-bv">{all || last ? it.text : ""}</span>
            <span className="q-bz">
              <span className="q-bp" style={{ height: `${posPct}%` }}>
                {v > 0 && <i style={{ height: `${(v / pos) * 100}%` }} />}
              </span>
              <span className="q-bn" style={{ height: `${100 - posPct}%` }}>
                {v < 0 && <i style={{ height: `${(-v / neg) * 100}%` }} />}
              </span>
            </span>
            <span className="q-bl">{it.label}</span>
          </div>
        );
      })}
    </div>
  );
}

const rateText = (v: number | null, change: boolean) =>
  v == null ? "—" : change ? signed(v, 0) : `${v.toFixed(0)}%`;

/** One growth section: the headline, how it got there (bars), the compound rates and whether it is speeding up. */
function GrowthPanel({ g, d }: { g: GrowthDef; d: IndiaFundamentals }) {
  const points = (d.growth?.[g.key] ?? []).filter((p): p is IndiaGrowthPoint => p.value != null);
  const series = g.series;
  const rows = series ? (d.annual?.pnl ?? []).filter((r) => r[series] != null).slice(-9) : [];
  const annual = rows.length > 1;
  const last = points[points.length - 1];
  const base = points.find((p) => p.label === "3Y") ?? points[points.length - 2];
  const diff = last && base && last !== base ? (last.value as number) - (base.value as number) : 0;
  const words = g.change ? ["Accelerating", "Slowing", "Steady"] : ["Improving", "Easing", "Steady"];
  const trend = Math.abs(diff) < 2 ? 2 : diff > 0 ? 0 : 1;
  const TrendIcon = trend === 0 ? TrendingUp : trend === 1 ? TrendingDown : ArrowRight;

  let items: BarItem[];
  let head: string;
  let headTone: string;
  let cap2: string;
  let sum: string | null = null;
  if (annual && series) {
    const vals = rows.map((r) => r[series] as number);
    items = rows.map((r, i) => {
      const v = vals[i];
      const prev = i > 0 ? vals[i - 1] : null;
      const yoy = prev != null && prev !== 0 ? ((v - prev) / Math.abs(prev)) * 100 : null;
      return {
        label: per(r.period),
        v,
        text: crore(v).replace(" lakh cr", "L cr").replace(" cr", ""),
        dn: prev != null && v < prev,
        tip: `${per(r.period)}: ${crore(v)}${yoy == null ? "" : ` (${signed(yoy, 0)} YoY)`}`,
      };
    });
    const f = vals[0];
    const l = vals[vals.length - 1];
    const pct = f !== 0 ? ((l - f) / Math.abs(f)) * 100 : null;
    head = pct == null ? crore(l) : signed(pct, 0);
    headTone = tone(l - f);
    cap2 = `${per(rows[0].period)} → ${per(rows[rows.length - 1].period)}`;
    sum = `${crore(f)} → ${crore(l)}`;
  } else {
    items = points.map((p) => ({
      label: p.label,
      v: p.value,
      text: rateText(p.value, g.change),
      tip: `${p.label}: ${rateText(p.value, g.change)}`,
    }));
    head = rateText(last?.value ?? null, g.change);
    headTone = g.change && last?.value != null ? tone(last.value) : "";
    cap2 = last ? `${last.label} ${g.change ? "compound rate" : "return"}` : "";
  }
  const aria = `${g.label}: ${head} ${cap2}. ${items.map((i) => i.tip).join("; ")}`;
  return (
    <div className="q-gp" role="group" aria-label={g.label}>
      <div className="q-gh">
        <div className="q-hl">
          <b className={headTone}>{head}</b>
          <span>{cap2}</span>
        </div>
        {last && base && (
          <span className={`q-tr t${trend}`}>
            <TrendIcon size={13} aria-hidden="true" />
            {words[trend]}
            <small>
              {last.label} vs {base.label}
            </small>
          </span>
        )}
      </div>
      <Bars items={items} all={!annual} aria={aria} />
      {sum && <div className="q-sum">{sum}</div>}
      {annual && points.length > 0 && (
        <div className="q-rates" aria-label={`${g.label} compound rates`}>
          {points.map((p) => (
            <span key={p.label} className="q-rc">
              <i>{p.label}</i>
              <b className={p.value != null ? tone(p.value) : undefined}>{rateText(p.value, g.change)}</b>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

function GrowthBlock({ d, groups }: { d: IndiaFundamentals; groups: readonly GrowthDef[] }) {
  const [key, setKey] = useState<string>(groups[0].key);
  const g = groups.find((x) => x.key === key) ?? groups[0];
  return (
    <div className="q-gg">
      <div className="q-tabs" role="group" aria-label="Growth section">
        {groups.map((x) => (
          <button
            key={x.key}
            type="button"
            className="q-tab"
            aria-pressed={x.key === g.key}
            onClick={() => setKey(x.key)}
          >
            <span className="q-gi" aria-hidden="true">
              {x.icon}
            </span>
            {x.tab}
          </button>
        ))}
      </div>
      <div className="q-gtitle">{g.label}</div>
      <GrowthPanel key={g.key} g={g} d={d} />
    </div>
  );
}

const LENDER = /financ|bank|nbfc|insur|lend/i;

export function QualityCard({ d }: { d: IndiaFundamentals }) {
  const pros = d.pros ?? [];
  const cons = d.cons ?? [];
  const groups = GROWTH.filter((g) => (d.growth?.[g.key] ?? []).some((p) => p.value != null));
  const roce = d.ratios.roce;
  const fv = d.ratios.faceValue;
  const holders = d.ratios.shareholders;
  const tiles = [
    { k: "ROCE", v: dash(roce, 1, "%"), icon: <Gauge size={16} />, on: roce != null },
    { k: "Face value", v: fv == null ? "—" : `₹${n2(fv)}`, icon: <Coins size={16} />, on: fv != null },
    { k: "Shareholders", v: n0(holders), icon: <Users size={16} />, on: holders != null },
  ].filter((t) => t.on);
  const lender = LENDER.test(`${d.sector ?? ""} ${d.industry ?? ""}`);
  if (!pros.length && !cons.length && !groups.length && !tiles.length) return null;
  return (
    <div className="pn pn-quality">
      <Head icon={<ShieldCheck size={18} />} title="Quality snapshot" sub="Growth, returns and what stands out · Screener.in" />
      {(pros.length > 0 || cons.length > 0) && (
        <div className="q-verdict">
          <span className="q-chip pro">
            <ThumbsUp size={13} aria-hidden="true" />
            {pros.length} {pros.length === 1 ? "strength" : "strengths"}
          </span>
          <span className="q-chip con">
            <TriangleAlert size={13} aria-hidden="true" />
            {cons.length} {cons.length === 1 ? "watch-out" : "watch-outs"}
          </span>
        </div>
      )}
      {tiles.length > 0 && (
        <div className="q-tiles">
          {tiles.map((t, i) => (
            <div key={t.k} className={`fxc${i + 1}`}>
              <span className="q-ti" aria-hidden="true">
                {t.icon}
              </span>
              <span className="lb">{t.k}</span>
              <b>{t.v}</b>
            </div>
          ))}
        </div>
      )}
      {lender && roce != null && (
        <p className="q-foot">ROCE is a weaker signal for lenders: debt is their raw material.</p>
      )}
      {groups.length > 0 && <GrowthBlock d={d} groups={groups} />}
      {(pros.length > 0 || cons.length > 0) && (
        <div className="q-pc">
          {pros.length > 0 && (
            <div className="q-box pro">
              <div className="q-bh">
                <ThumbsUp size={14} aria-hidden="true" />
                Strengths
              </div>
              <ul className="q-list pro" aria-label="Strengths">
                {pros.map((p) => (
                  <li key={p}>
                    <span>
                      <b className="sr-only">Strength: </b>
                      {p}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {cons.length > 0 && (
            <div className="q-box con">
              <div className="q-bh">
                <TriangleAlert size={14} aria-hidden="true" />
                Watch-outs
              </div>
              <ul className="q-list con" aria-label="Weaknesses">
                {cons.map((p) => (
                  <li key={p}>
                    <span>
                      <b className="sr-only">Weakness: </b>
                      {p}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

const HOLD = [
  { key: "promoters", label: "Promoters", cls: "fxc1", judge: true },
  { key: "fiis", label: "FIIs", cls: "fxc2", judge: true },
  { key: "diis", label: "DIIs", cls: "fxc3", judge: true },
  { key: "public", label: "Public", cls: "fxc4", judge: false },
] as const;

const firstLast = (a: (number | null)[]) => {
  const v = a.map((x, i) => [x, i] as const).filter(([x]) => x != null);
  return v.length > 1
    ? { first: v[0][0] as number, last: v[v.length - 1][0] as number }
    : v.length === 1
      ? { first: v[0][0] as number, last: v[0][0] as number }
      : null;
};

export function HoldingCard({ d }: { d: IndiaFundamentals }) {
  const s = d.shareholding;
  if (!s || s.periods.length < 2) return null;
  const n = s.periods.length;
  const rows = HOLD.map((h) => ({ ...h, fl: firstLast(s[h.key]) })).filter((r) => r.fl);
  if (!rows.length) return null;
  const sh = firstLast(s.shareholders);
  const shDelta = sh && sh.first ? (sh.last / sh.first - 1) * 100 : null;
  const label = `Shareholding over ${n} quarters: ${rows
    .map((r) => `${r.label} ${r.fl!.last.toFixed(1)}%`)
    .join(", ")}`;
  return (
    <div className="pn pn-hold">
      <Head
        icon={<PieChart size={18} />}
        title="Shareholding pattern"
        sub={`${per(s.periods[0])} → ${per(s.periods[n - 1])} · % of shares`}
      />
      <div className="hd-plot" role="img" aria-label={label}>
        {s.periods.map((p, i) => (
          <div
            key={p}
            className="hd-col"
            title={`${p}: ${HOLD.map((h) => `${h.label} ${s[h.key][i] == null ? "—" : `${s[h.key][i]!.toFixed(1)}%`}`).join(" · ")}`}
          >
            {HOLD.map((h) => {
              const v = s[h.key][i];
              return v == null ? null : (
                <i key={h.key} className={`hd-seg ${h.cls}`} style={st({ "--h": `${v}%` })} />
              );
            })}
          </div>
        ))}
      </div>
      <div className="hd-x" aria-hidden="true">
        {s.periods.map((p, i) => (
          <span key={p}>{(n - 1 - i) % 3 === 0 ? per(p) : ""}</span>
        ))}
      </div>
      <ul className="qc-legend hd-legend">
        {rows.map((r) => {
          const delta = r.fl!.last - r.fl!.first;
          const flat = Math.abs(delta) < 0.05;
          return (
            <li key={r.key}>
              <i className={`qc-dot ${r.cls}`} />
              <span>{r.label}</span>
              <b>{r.fl!.last.toFixed(1)}%</b>
              <em className={flat || !r.judge ? "" : tone(delta)}>
                {flat ? "No change" : signed(delta, 1, " pts")}
              </em>
            </li>
          );
        })}
      </ul>
      {sh && (
        <div className="hd-sh">
          <Users size={15} aria-hidden="true" />
          <span>
            <b>{n0(sh.last)}</b> shareholders
          </span>
          {shDelta != null && Math.abs(shDelta) >= 0.05 && (
            <em className={tone(shDelta)}>{signed(shDelta, 1)}</em>
          )}
        </div>
      )}
    </div>
  );
}

type View = "pnl" | "bs" | "cf";
type Col = { label: string; vals: (number | null)[]; foot: string | null; eps?: number | null };
type Period = "annual" | "quarterly";

export function AnnualCard({ d }: { d: IndiaFundamentals }) {
  const [view, setView] = useState<View>("pnl");
  const [all, setAll] = useState(false);
  const [period, setPeriod] = useState<Period>("annual");
  const a = d.annual;
  const hasQ = d.quarters.length > 1;
  const hasA = (a?.pnl.length ?? 0) > 1;
  const has = {
    pnl: hasA || hasQ,
    bs: (a?.balance.length ?? 0) > 1,
    cf: (a?.cashflow.length ?? 0) > 1,
  };
  const views = (
    [
      ["pnl", "Profit & loss", <TrendingUp key="p" size={15} />],
      ["bs", "Balance sheet", <Landmark key="b" size={15} />],
      ["cf", "Cash flow", <Wallet key="c" size={15} />],
    ] as const
  ).filter(([k]) => has[k]);
  const cur: View = has[view] ? view : (views[0]?.[0] ?? "pnl");
  // Quarterly applies to the profit & loss statement only; the balance sheet and cash flow are yearly.
  const isQ = cur === "pnl" && hasQ && (!hasA || period === "quarterly");

  const model = useMemo(() => {
    const keep = all ? 11 : 5;
    if (isQ) {
      return {
        series: [
          { label: "Revenue", cls: "fxc1" },
          { label: "Net income", cls: "fxc3" },
        ],
        footLabel: "Op. margin",
        cols: d.quarters.map<Col>((r) => ({
          label: per(r.period),
          vals: [r.revenue, r.netIncome],
          foot: r.operatingProfit != null && r.revenue ? `${((r.operatingProfit / r.revenue) * 100).toFixed(0)}%` : null,
          eps: r.eps,
        })),
        margin: d.quarters.map((r) => (r.operatingProfit != null && r.revenue ? (r.operatingProfit / r.revenue) * 100 : null)),
      };
    }
    if (!a) return null;
    if (cur === "pnl") {
      const rows = a.pnl.slice(-keep);
      return {
        series: [
          { label: "Revenue", cls: "fxc1" },
          { label: "Net income", cls: "fxc3" },
        ],
        footLabel: "Op. margin",
        cols: rows.map<Col>((r) => ({
          label: per(r.period),
          vals: [r.revenue, r.netIncome],
          foot: r.margin == null ? null : `${r.margin.toFixed(0)}%`,
          eps: r.eps,
        })),
        margin: rows.map((r) => r.margin),
      };
    }
    if (cur === "bs") {
      const rows = a.balance.slice(-keep);
      return {
        series: [
          { label: "Equity", cls: "fxc1" },
          { label: "Debt", cls: "fxc4" },
        ],
        footLabel: "Debt / equity",
        cols: rows.map<Col>((r) => ({
          label: per(r.period),
          vals: [r.equity, r.debt],
          foot: r.equity && r.debt != null ? `${(r.debt / r.equity).toFixed(1)}×` : null,
        })),
        margin: [] as (number | null)[],
      };
    }
    const rows = a.cashflow.slice(-keep);
    return {
      series: [
        { label: "Operating", cls: "fxc1" },
        { label: "Investing", cls: "fxc2" },
        { label: "Financing", cls: "fxc3" },
        { label: "Free cash flow", cls: "fxc4" },
      ],
      footLabel: "Net change",
      cols: rows.map<Col>((r) => ({
        label: per(r.period),
        vals: [r.operating, r.investing, r.financing, r.free],
        foot:
          r.operating != null && r.investing != null && r.financing != null
            ? n0(r.operating + r.investing + r.financing)
            : null,
      })),
      margin: [] as (number | null)[],
    };
  }, [a, d.quarters, cur, all, isQ]);

  if (!model || !views.length) return null;
  const { series, cols, margin, footLabel } = model;
  const max = Math.max(1, ...cols.flatMap((c) => c.vals.map((v) => Math.abs(v ?? 0))));
  const showEps = cur === "pnl" && cols.some((c) => c.eps != null);
  // EPS is in ₹ per share, not ₹ crore, so its bars are scaled against their own maximum.
  const epsMax = Math.max(0.01, ...cols.map((c) => Math.abs(c.eps ?? 0)));
  const hasNeg = cols.some((c) => c.vals.some((v) => v != null && v < 0) || (showEps && c.eps != null && c.eps < 0));
  const mMax = Math.max(1, ...margin.map((m) => m ?? 0));
  const line = margin
    .map((m, i) =>
      m == null ? null : `${(((i + 0.5) / cols.length) * 100).toFixed(2)},${(94 - (Math.max(0, m) / mMax) * 84).toFixed(2)}`,
    )
    .filter(Boolean)
    .join(" ");
  const last = cols[cols.length - 1];
  const prev = cols.length > 1 ? cols[cols.length - 2] : null;
  const gw = (series.length + (showEps ? 1 : 0)) * 20 + 26;
  const epsTxt = (v: number | null | undefined) => (v == null ? "—" : `₹${v.toFixed(2)}`);
  const epsCh =
    last.eps != null && prev?.eps != null && prev.eps !== 0 ? ((last.eps - prev.eps) / Math.abs(prev.eps)) * 100 : null;
  return (
    <div className="pn pn-annual">
      <div className="af-top">
        <Head
          icon={<ChartColumn size={18} />}
          title="Financials"
          sub={`₹ crore · ${isQ ? "quarterly" : "annual"} · as reported · Screener.in`}
        />
        <div className="af-ctl">
          {views.length > 1 && (
            <div className="seg" role="group" aria-label="Statement">
              {views.map(([k, l, ic]) => (
                <button
                  key={k}
                  type="button"
                  className={cur === k ? "on" : ""}
                  aria-pressed={cur === k}
                  onClick={() => setView(k)}
                >
                  {ic}
                  <span>{l}</span>
                </button>
              ))}
            </div>
          )}
          {cur === "pnl" && hasA && hasQ && (
            <div className="seg" role="group" aria-label="Period">
              {(["annual", "quarterly"] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  className={isQ === (v === "quarterly") ? "on" : ""}
                  aria-pressed={isQ === (v === "quarterly")}
                  onClick={() => setPeriod(v)}
                >
                  {v === "annual" ? "Annual" : "Quarterly"}
                </button>
              ))}
            </div>
          )}
          {!isQ && (
            <div className="seg" role="group" aria-label="Years shown">
              {([false, true] as const).map((v) => (
                <button
                  key={String(v)}
                  type="button"
                  className={all === v ? "on" : ""}
                  aria-pressed={all === v}
                  onClick={() => setAll(v)}
                >
                  {v ? "All years" : "Last 5"}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
      <div className="af-scroll">
        <div key={`${cur}-${all}-${isQ}`} className="af-wrap" style={st({ "--n": cols.length, "--gw": `${gw}px`, "--nr": hasNeg ? "1fr" : "0px" })}>
          <div
            className="af-stage"
            role="img"
            aria-label={`${series.map((s) => s.label).join(", ")}${showEps ? ", EPS" : ""} for ${cols.map((c) => c.label).join(", ")}`}
          >
            <div className="af-cols">
              {cols.map((c) => (
                <div
                  key={c.label}
                  className="af-col"
                  title={`${c.label}: ${series.map((s, i) => `${s.label} ${n0(c.vals[i])}`).join(" · ")}`}
                >
                  <div className="af-pos">
                    {series.map((s, i) => {
                      const v = c.vals[i];
                      return (
                        <i
                          key={s.label}
                          className={`af-b ${s.cls}`}
                          style={st({ "--h": `${v != null && v > 0 ? Math.max(2, (v / max) * 100) : 0}%`, "--i": i })}
                        />
                      );
                    })}
                    {showEps && (
                      <i
                        className="af-b eps"
                        style={st({ "--h": `${c.eps != null && c.eps > 0 ? Math.max(2, (c.eps / epsMax) * 100) : 0}%`, "--i": series.length })}
                      />
                    )}
                  </div>
                  <div className="af-neg">
                    {series.map((s, i) => {
                      const v = c.vals[i];
                      return (
                        <i
                          key={s.label}
                          className={`af-b neg ${s.cls}`}
                          style={st({ "--h": `${v != null && v < 0 ? Math.max(2, (Math.abs(v) / max) * 100) : 0}%`, "--i": i })}
                        />
                      );
                    })}
                    {showEps && (
                      <i
                        className="af-b neg eps"
                        style={st({ "--h": `${c.eps != null && c.eps < 0 ? Math.max(2, (Math.abs(c.eps) / epsMax) * 100) : 0}%`, "--i": series.length })}
                      />
                    )}
                  </div>
                </div>
              ))}
            </div>
            {cur === "pnl" && line.includes(" ") && (
              <svg className="af-line" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                <polyline points={line} />
              </svg>
            )}
          </div>
          <div className="af-labels" aria-hidden="true">
            {cols.map((c) => (
              <div key={c.label} className="af-lab">
                <span>{c.label}</span>
                <b>{c.foot ?? "—"}</b>
                {showEps && <small className="af-eps">{epsTxt(c.eps)}</small>}
              </div>
            ))}
          </div>
          <div className="af-foot-l">{footLabel}{showEps ? " then EPS" : ""} (rows under each {isQ ? "quarter" : "year"})</div>
        </div>
      </div>
      <ul className="qc-legend af-legend">
        {series.map((s, i) => {
          const a1 = last.vals[i];
          const b1 = prev?.vals[i];
          const ch = a1 != null && b1 != null && a1 > 0 && b1 > 0 ? (a1 / b1 - 1) * 100 : null;
          return (
            <li key={s.label}>
              <i className={`qc-dot ${s.cls}`} />
              <span>{s.label}</span>
              <b>{n0(a1)}</b>
              {ch != null ? <em className={tone(ch)}>{signed(ch)}</em> : <em />}
            </li>
          );
        })}
        {showEps && (
          <li>
            <i className="qc-dot s4" />
            <span>EPS (₹)</span>
            <b>{last.eps == null ? "—" : last.eps.toFixed(2)}</b>
            {epsCh != null ? <em className={tone(epsCh)}>{signed(epsCh)}</em> : <em />}
          </li>
        )}
        {cur === "pnl" && line.includes(" ") && (
          <li>
            <i className="qc-dot fxc2 af-ldot" />
            <span>Operating margin (line)</span>
            <b>{last.foot ?? "—"}</b>
            <em />
          </li>
        )}
      </ul>
    </div>
  );
}

const pctCell = (v: number | null) =>
  v == null ? (
    "—"
  ) : (
    <span className={`pe-v ${tone(v)}`}>{signed(v, 0)}</span>
  );

export function PeersCard({ peers, name }: { peers: IndiaPeer[]; name: string }) {
  if (peers.length < 2) return null;
  return (
    <div className="pn pn-peers">
      <Head
        icon={<Scale size={18} />}
        title="Peer comparison"
        sub={`${name} against listed peers · ₹ crore · Screener.in`}
      />
      <TableWrap>
        <table className="pe-tbl">
          <thead>
            <tr>
              <th>Company</th>
              <th>CMP ₹</th>
              <th>P/E</th>
              <th>Mkt cap</th>
              <th>Div. yield</th>
              <th>Qtr profit</th>
              <th>Profit var.</th>
              <th>Qtr sales</th>
              <th>Sales var.</th>
              <th>ROCE</th>
            </tr>
          </thead>
          <tbody>
            {peers.map((p) => (
              <tr key={p.name} className={p.self ? "me" : undefined}>
                <td>
                  <div className="pe-co">
                    <span className="pe-n">{p.name}</span>
                    {p.self && <span className="pe-me">This stock</span>}
                    {p.note && <small>{p.note}</small>}
                  </div>
                </td>
                <td>{n2(p.cmp)}</td>
                <td>{dash(p.pe, 1)}</td>
                <td>{crore(p.marketCap)}</td>
                <td>{dash(p.divYield, 2, "%")}</td>
                <td>{n0(p.profitQtr)}</td>
                <td>{pctCell(p.profitVar)}</td>
                <td>{n0(p.salesQtr)}</td>
                <td>{pctCell(p.salesVar)}</td>
                <td>{dash(p.roce, 0, "%")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </TableWrap>
    </div>
  );
}

const ann = (iso: string | null) => {
  const t = new Date(iso ?? NaN);
  if (!iso || Number.isNaN(t.getTime())) return { d: "—", y: "" };
  const f = (o: Intl.DateTimeFormatOptions) =>
    t.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", ...o });
  return { d: f({ day: "numeric", month: "short" }), y: f({ year: "numeric" }) };
};

export function NewsCard({ d, showEmpty = false }: { d: IndiaFundamentals; showEmpty?: boolean }) {
  const items = (d.announcements ?? []).filter((x) => x.title);
  if (!items.length && !showEmpty) return null;
  return (
    <div className="pn pn-news">
      <Head icon={<Newspaper size={18} />} title="Recent announcements" sub="Exchange filings · opens the BSE document" />
      {!items.length && <p className="q-foot">No recent exchange announcements for this company.</p>}
      <ul className="nw-list" tabIndex={0} aria-label="Recent announcements">
        {items.map((x) => {
          const t = ann(x.date);
          const safe = /^https:\/\//i.test(x.url);
          const body = (
            <>
              <span className="nw-date">
                <b>{t.d}</b>
                <small>{t.y}</small>
              </span>
              <span className="nw-ic" aria-hidden="true">
                <FileText size={16} />
              </span>
              <span className="nw-txt">
                <b>{x.title}</b>
                {x.summary && <span>{x.summary}</span>}
              </span>
              {safe && <ExternalLink size={15} className="nw-go" aria-hidden="true" />}
            </>
          );
          return (
            <li key={`${x.date}-${x.title}`}>
              {safe ? (
                <a
                  href={x.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`${x.title} (opens the BSE filing in a new tab)`}
                >
                  {body}
                </a>
              ) : (
                <div className="nw-row">{body}</div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}


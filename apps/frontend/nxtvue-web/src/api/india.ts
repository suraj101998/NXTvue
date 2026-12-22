import { getJson, shared } from '@/api/market'

export type HeatmapIndex =
  | 'NIFTY50' | 'NIFTYBANK' | 'NIFTYIT' | 'NIFTYAUTO' | 'NIFTYFMCG' | 'NIFTY100' | 'NIFTY200'
  | 'NIFTYPHARMA' | 'NIFTYMETAL' | 'NIFTYREALTY' | 'NIFTYMEDIA' | 'NIFTYPSUBANK' | 'NIFTYPRIVATEBANK'
  | 'NIFTYFINANCIALSERVICES' | 'NIFTYOILGAS' | 'NIFTYCONSUMERDURABLES' | 'NIFTYHEALTHCARE'
  | 'NIFTYCHEMICALS' | 'NIFTYCEMENT'

/** NSE sector indices the backend can draw a live stock heatmap for, keyed by the index name NSE reports in the pulse. */
export const SECTOR_HEATMAP: Record<string, HeatmapIndex> = {
  'NIFTY BANK': 'NIFTYBANK',
  'NIFTY PRIVATE BANK': 'NIFTYPRIVATEBANK',
  'NIFTY PSU BANK': 'NIFTYPSUBANK',
  'NIFTY FINANCIAL SERVICES': 'NIFTYFINANCIALSERVICES',
  'NIFTY IT': 'NIFTYIT',
  'NIFTY PHARMA': 'NIFTYPHARMA',
  'NIFTY HEALTHCARE INDEX': 'NIFTYHEALTHCARE',
  'NIFTY AUTO': 'NIFTYAUTO',
  'NIFTY FMCG': 'NIFTYFMCG',
  'NIFTY METAL': 'NIFTYMETAL',
  'NIFTY REALTY': 'NIFTYREALTY',
  'NIFTY MEDIA': 'NIFTYMEDIA',
  'NIFTY OIL & GAS': 'NIFTYOILGAS',
  'NIFTY CONSUMER DURABLES': 'NIFTYCONSUMERDURABLES',
  'NIFTY CHEMICALS': 'NIFTYCHEMICALS',
  'NIFTY CEMENT': 'NIFTYCEMENT',
}

export interface IndiaStock {
  symbol: string
  name: string | null
  sector: string | null
  price: number
  change: number | null
  changePct: number | null
  prevClose: number | null
  volume: number | null
  /** Traded value in INR. Used as the heatmap tile size. */
  turnover: number | null
  /** Epoch milliseconds of the last trade. */
  asOf: number | null
  /** Company logo URL. May 404 for small companies, so the image must handle load errors. */
  logo?: string | null
}

export interface IndiaHeatmap {
  index: HeatmapIndex
  name: string
  count: number
  stale: boolean
  stocks: IndiaStock[]
}

export interface IndiaQuotes {
  stale: boolean
  quotes: IndiaStock[]
}

export interface IndiaQuarter {
  period: string
  endDate: string
  revenue: number | null
  operatingProfit: number | null
  netIncome: number | null
  eps: number | null
}

export interface IndiaGrowthPoint {
  label: string
  value: number | null
}

export interface IndiaShareholding {
  periods: string[]
  promoters: (number | null)[]
  fiis: (number | null)[]
  diis: (number | null)[]
  public: (number | null)[]
  shareholders: (number | null)[]
}

export interface IndiaAnnualPnl {
  period: string
  revenue: number | null
  operatingProfit: number | null
  margin: number | null
  netIncome: number | null
  eps: number | null
}

export interface IndiaAnnualBalance {
  period: string
  equity: number | null
  debt: number | null
  totalAssets: number | null
}

export interface IndiaAnnualCashflow {
  period: string
  operating: number | null
  investing: number | null
  financing: number | null
  free: number | null
}

export interface IndiaPeer {
  name: string
  symbol: string | null
  self: boolean
  note: string | null
  cmp: number | null
  pe: number | null
  marketCap: number | null
  divYield: number | null
  profitQtr: number | null
  profitVar: number | null
  salesQtr: number | null
  salesVar: number | null
  roce: number | null
}

export interface IndiaAnnouncement {
  title: string
  date: string | null
  summary: string | null
  url: string
}

export interface IndiaFundamentals {
  symbol: string
  stale: boolean
  logo?: string | null
  name: string | null
  description: string | null
  sector: string | null
  industry: string | null
  isin: string | null
  marketCapLabel: string | null
  risk: string | null
  ratios: {
    /** INR crore. */
    marketCap: number | null
    pe: number | null
    industryPe: number | null
    pb: number | null
    industryPb: number | null
    eps: number | null
    roe: number | null
    beta: number | null
    dividendYield: number | null
    industryDividendYield: number | null
    high52w: number | null
    low52w: number | null
    shareholders: number | null
    roce?: number | null
    faceValue?: number | null
  }
  /** INR crore. */
  quarters: IndiaQuarter[]
  /** Everything below comes from Screener.in and may be absent. */
  pros?: string[]
  cons?: string[]
  indices?: string[]
  growth?: {
    salesGrowth: IndiaGrowthPoint[]
    profitGrowth: IndiaGrowthPoint[]
    priceCagr: IndiaGrowthPoint[]
    roe: IndiaGrowthPoint[]
  }
  shareholding?: IndiaShareholding | null
  annual?: {
    pnl: IndiaAnnualPnl[]
    balance: IndiaAnnualBalance[]
    cashflow: IndiaAnnualCashflow[]
  }
  peers?: IndiaPeer[]
  announcements?: IndiaAnnouncement[]
}

export interface NseIndexRow {
  name: string
  last: number | null
  change: number | null
  changePct: number | null
  advances: number | null
  declines: number | null
  unchanged: number | null
  /** NSE reports 0 for indices without a P/E (e.g. India VIX). */
  pe: number | null
  pb: number | null
  high52w: number | null
  low52w: number | null
}

export interface Mover {
  symbol: string
  price: number | null
  changePct: number | null
  volume: number | null
}

export interface FiiDiiRow {
  category: string
  date: string
  buy: number | null
  sell: number | null
  net: number | null
}

export interface IndiaPulse {
  stale: boolean
  status: { status: string | null; message: string | null; tradeDate: string | null } | null
  vix: NseIndexRow | null
  indices: NseIndexRow[] | null
  gainers: { asOf: string | null; rows: Mover[] } | null
  losers: { asOf: string | null; rows: Mover[] } | null
  fiiDii: FiiDiiRow[] | null
}

const BASE = '/api/v1/market/india'

export function fetchIndiaHeatmap(index: HeatmapIndex, signal?: AbortSignal): Promise<IndiaHeatmap> {
  return getJson(`${BASE}/heatmap?index=${index}`, signal)
}

export function fetchIndiaQuotes(symbols: string[], signal?: AbortSignal): Promise<IndiaQuotes> {
  const path = `${BASE}/quotes?symbols=${encodeURIComponent(symbols.join(','))}`
  return signal ? getJson(path, signal) : shared(path, () => getJson<IndiaQuotes>(path))
}

export function fetchIndiaFundamentals(symbol: string, signal?: AbortSignal): Promise<IndiaFundamentals> {
  return getJson(`${BASE}/fundamentals/${encodeURIComponent(symbol)}`, signal)
}

export function fetchIndiaPulse(signal?: AbortSignal): Promise<IndiaPulse> {
  return getJson(`${BASE}/pulse?top=5`, signal)
}

import { formatSessionDate } from '../../utils/dataFreshness';
import { translate as t, useI18n, getLocale } from '../../i18n';
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDownRight, ArrowUpRight, ArrowRight, Search, Star, X, Loader2, ChevronDown } from 'lucide-react';
import { MarketIndexView, type MarketIndexSnapshot } from './MarketIndexView';
import { StockPriceChart } from '../charts/StockPriceChart';
import { ProStockForecast } from './ProStockForecast';
import { useAuth } from '../../context/AuthContext';
import { VIETNAMESE_STOCKS_METADATA } from '../../data/stockMetadata';
import { type StockMarketPrice } from '../../services/stockMarket';
import { apiFetch } from '../../services/http';
import { formatVND } from '../../utils/formatters';
import { parseWatchlist, searchStock, selectMarketMovers, watchlistKey } from '../../utils/stockResearch';
import { type StockPriceBar } from '../../utils/candlesticks';

type Props = { indexQuote?: { currentPoints: number; changePercent: number; latestDate: string }; indexView: ReactNode; prices: StockMarketPrice[]; loading: boolean; onRetry: () => void; onTrade: (ticker: string, action: 'BUY' | 'SELL') => void };
type UniverseMember = { universe: string; ticker: string; as_of: string; source_url: string; verification: string; latest_date: string | null };
type Stock = StockMarketPrice & { company: string; sector: string };
const percent = (v?: number) => v == null || !Number.isFinite(v) ? '—' : `${v > 0 ? '+' : ''}${v.toFixed(2)}%`;
const tone = (v?: number) => v == null || v === 0 ? 'text-text-secondary' : v > 0 ? 'text-accent-emerald' : 'text-accent-rose';
const benchmarks = [
 {ticker:'VNINDEX', name:'VN-Index', description:'Chỉ số toàn thị trường'},
 {ticker:'VN30', name:'VN30', description:'Chỉ số 30 cổ phiếu lớn'},
 {ticker:'VN100', name:'VN100', description:'Chỉ số 100 cổ phiếu'},
 {ticker:'E1VFVN30', name:'ETF VN30', description:'E1VFVN30 · Quỹ ETF DCVFMVN30'},
];
const indexSymbols = new Set(['VNINDEX','VN30','VN100']);
const shortDate = (v: string) => formatSessionDate(v, getLocale());

export function StockResearch(props: Props) {
  useI18n();
 const { user } = useAuth();
 const storageKey = watchlistKey(user?.id);
 return <StockResearchPanel key={storageKey} {...props} storageKey={storageKey}/>;
}

function StockResearchPanel({ prices, loading, onRetry, onTrade, storageKey, indexView, indexQuote }: Props & { storageKey: string }) {
  useI18n();
 const [catalogOpen, setCatalogOpen] = useState(() => window.matchMedia('(min-width: 1024px)').matches);
 useEffect(() => { const screen = window.matchMedia('(min-width: 1024px)'); const sync = () => setCatalogOpen(screen.matches); screen.addEventListener('change', sync); return () => screen.removeEventListener('change', sync); }, []);
 const [query, setQuery] = useState(''), [scope, setScope] = useState<'all' | 'saved'>('all');
 const [basket, setBasket] = useState('VN100');
 const [vn30,setVn30] = useState<UniverseMember[]>([]);
 const [members,setMembers] = useState<UniverseMember[]>([]), [universeError,setUniverseError] = useState('');
 const [sector, setSector] = useState('ALL'), [sort, setSort] = useState('ticker');
 const [selectedTicker, setSelectedTicker] = useState('VNINDEX');
 const isIndex = indexSymbols.has(selectedTicker);
 const [indexSnapshots, setIndexSnapshots] = useState<Record<string, MarketIndexSnapshot>>({});
 const [indexErrors, setIndexErrors] = useState<Record<string, string>>({});
 const [indexAttempt, setIndexAttempt] = useState(0);
 useEffect(() => {
  const c = new AbortController();
  const loadIndexes = () => { for (const symbol of ['VN30','VN100']) {
   setIndexErrors(old => ({...old, [symbol]: ''}));
   apiFetch(`/api/v1/market/index-history?ticker=${symbol}`, {signal:c.signal})
    .then(async response => { const payload = await response.json(); if (!response.ok || payload.data?.ticker !== symbol || !Array.isArray(payload.data.history) || !Number.isFinite(payload.data.currentPoints) || payload.data.currentPoints <= 0) throw new Error('Chưa tải được dữ liệu chỉ số. Vui lòng thử lại.'); return payload.data as MarketIndexSnapshot; })
    .then(value => { if (!c.signal.aborted) setIndexSnapshots(old => ({...old, [symbol]:value})); })
    .catch(error => { if (!c.signal.aborted) setIndexErrors(old => ({...old,[symbol]:error instanceof Error ? error.message : 'Chưa tải được dữ liệu chỉ số. Vui lòng thử lại.'})); });
  }};
  loadIndexes();
  const timer = window.setInterval(loadIndexes,60000);
  return () => { c.abort(); window.clearInterval(timer); };
 }, [indexAttempt]);
 const [saved, setSaved] = useState<string[]>(() => { try { return parseWatchlist(localStorage.getItem(storageKey)); } catch { return []; } });
 const [storageError, setStorageError] = useState(''), [notice, setNotice] = useState('');
 const [bars, setBars] = useState<StockPriceBar[]>([]), [historyLoading, setHistoryLoading] = useState(false), [historyError, setHistoryError] = useState('');
 const [historyAttempt, setHistoryAttempt] = useState(0);
 const historyTicker = useRef<string>();
 const details = useRef<HTMLElement>(null), forecast = useRef<HTMLDivElement>(null);
 const stocks: Stock[] = useMemo(() => prices.filter(p => p.assetClass === 'STOCK' && Number.isFinite(p.price) && p.price > 0).map(p => {
  const meta = VIETNAMESE_STOCKS_METADATA[p.ticker]; return { ...p, company: meta?.name ?? p.name, sector: meta?.sector ?? 'Chưa phân loại' };
 }).sort((a,b) => a.ticker.localeCompare(b.ticker)), [prices]);
 const selected = isIndex ? undefined : stocks.find(p => p.ticker === selectedTicker);
 const ticker = selected?.ticker;
 const sectors = useMemo(() => [...new Set(stocks.map(s => s.sector))].sort(), [stocks]);
 const membership = useMemo(() => new Set(members.map(m=>m.ticker)),[members]);
 const vn30Membership = useMemo(() => new Set(vn30.map(m=>m.ticker)),[vn30]);
 const activeMembers=basket==='VN30'?vn30:members;
 useEffect(()=>{
  const c=new AbortController();let retry:number|undefined;
  const load=async()=>{try{
   const get=async(group:string)=>{const r=await apiFetch(`/api/v1/market/universe?group=${group}`,{signal:c.signal});const j=await r.json();if(!r.ok||!Array.isArray(j.data))throw new Error();return j.data as UniverseMember[];};
   const [large,bluechips]=await Promise.all([get('VN100'),get('VN30')]);
   const largeSet=new Set(large.map(m=>m.ticker)),smallSet=new Set(bluechips.map(m=>m.ticker));
   if(largeSet.size!==100||smallSet.size!==30||!bluechips.every(m=>largeSet.has(m.ticker)))throw new Error();
   if(!c.signal.aborted){setMembers(large);setVn30(bluechips);setUniverseError('');}
  }catch{if(!c.signal.aborted){setUniverseError('Chưa kiểm tra được danh mục VN30/VN100. Đang thử lại.');retry=window.setTimeout(()=>{void load();},15000);}}};
  void load();return()=>{c.abort();window.clearTimeout(retry);};
 },[]);
 const filtered = useMemo(() => stocks.filter(s => s.ticker !== 'E1VFVN30' && (scope==='saved'||basket==='ALL'||(basket==='VN30'?vn30Membership:membership).has(s.ticker)) && (scope !== 'saved' || saved.includes(s.ticker)) && (sector === 'ALL' || s.sector === sector) && searchStock(`${s.ticker} ${s.company}`).includes(searchStock(query))).sort((a,b) => sort === 'up' ? (b.changeRatio ?? -Infinity) - (a.changeRatio ?? -Infinity) || a.ticker.localeCompare(b.ticker) : sort === 'down' ? (a.changeRatio ?? Infinity) - (b.changeRatio ?? Infinity) || a.ticker.localeCompare(b.ticker) : a.ticker.localeCompare(b.ticker)), [stocks, scope, saved, sector, query, sort, basket, membership, vn30Membership]);
 const movers = useMemo(() => selectMarketMovers(stocks, activeMembers, new Set(filtered.map(stock => stock.ticker))), [stocks, activeMembers, filtered]);
 const savedStocks = saved.map(symbol => stocks.find(s => s.ticker === symbol) ?? (indexSymbols.has(symbol) ? {ticker:symbol, changeRatio:symbol === 'VNINDEX' ? indexQuote?.changePercent : indexSnapshots[symbol]?.changePercent ?? undefined} : null)).filter((value): value is NonNullable<typeof value> => value !== null);
 const unavailable = saved.filter(symbol => !indexSymbols.has(symbol) && !stocks.some(p => p.ticker === symbol));
 const visibleBenchmarks = benchmarks.filter(item => (scope !== 'saved' || saved.includes(item.ticker)) && searchStock(`${item.ticker} ${item.name} ${item.description} ${item.ticker === 'E1VFVN30' ? 'ETFVN30 EFTVN30' : ''}`).includes(searchStock(query)));
 useEffect(() => {
  if (!ticker) { historyTicker.current = undefined; return; }
  const changed = historyTicker.current !== ticker;
  historyTicker.current = ticker;
  const c = new AbortController();if (changed) { setBars([]);setHistoryLoading(true); }setHistoryError('');
  apiFetch(`/api/v1/market/stock-history?ticker=${encodeURIComponent(ticker)}`, { signal: c.signal })
   .then(async r => { const payload = await r.json(); if (!r.ok || !Array.isArray(payload.data)) throw new Error('Chưa tải được lịch sử giá.'); return payload.data as StockPriceBar[]; })
   .then(data => { if (!c.signal.aborted) setBars(data); }).catch(e => { if (!c.signal.aborted) setHistoryError(e instanceof Error ? e.message : 'Chưa tải được lịch sử giá.'); }).finally(() => { if (!c.signal.aborted) setHistoryLoading(false); });
  return () => c.abort();
 }, [ticker, historyAttempt, selected?.tradeDate, selected?.updatedAt, selected?.price]);
 useEffect(() => {
  const sync = (event: StorageEvent) => { if (event.key === storageKey || event.key === null) setSaved(parseWatchlist(event.newValue)); };
  window.addEventListener('storage', sync);return () => window.removeEventListener('storage', sync);
 }, [storageKey]);
 const toggleSave = (symbol: string) => {
  const removing = saved.includes(symbol);
  if (!removing && saved.length >= 50) { setStorageError('Danh sách đã có 50 mã. Bỏ một mã trước khi thêm.');return; }
  const next = removing ? saved.filter(s => s !== symbol) : [...saved, symbol];setSaved(next);setStorageError('');
  try { localStorage.setItem(storageKey, JSON.stringify(next));setNotice(removing ? t("Đã bỏ theo dõi {{value0}}.", { value0: symbol }) : t("Đã lưu {{value0}} vào danh sách theo dõi.", { value0: symbol })); }
  catch { setStorageError('Trình duyệt chưa lưu được danh sách. Thay đổi chỉ giữ trong lần mở này.'); }
 };
 const choose = (symbol: string, scroll = false) => { setSelectedTicker(symbol); if (window.matchMedia('(max-width: 1023px)').matches) setCatalogOpen(false); if (scroll) window.requestAnimationFrame(() => { details.current?.focus({preventScroll:true}); details.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }); };
 return <div className="min-w-0 space-y-3">
  <section aria-label={t("Biến động đáng chú ý")} className="market-movers flex min-w-0 items-center gap-3 border-b border-border-subtle pb-2">
   <h2 className="shrink-0 text-xs font-medium text-text-secondary">{t("Đáng chú ý")} · {basket === 'VN30' ? 'VN30' : 'VN100'}</h2>
   <div className="flex min-w-0 flex-1 flex-wrap gap-x-4 gap-y-1">{movers.map(s => <button key={s.ticker} type="button" title={`${s.company} · ${shortDate(s.tradeDate)}`} onClick={() => choose(s.ticker,true)} className="inline-flex min-h-9 items-center gap-2 rounded px-1 text-xs hover:bg-surface-container-low">
    <span className="font-semibold">{s.ticker}</span><span className={`flex items-center gap-0.5 font-semibold tabular-nums ${tone(s.changeRatio)}`}>{(s.changeRatio ?? 0) > 0 ? <ArrowUpRight size={13}/> : <ArrowDownRight size={13}/>}{percent(s.changeRatio)}</span>
   </button>)}{!movers.length && <p className="text-xs text-text-secondary">{t('Chưa có mã đủ dữ liệu trong bộ lọc hiện tại.')}</p>}</div>
  </section>

  <section className="border-b border-border-subtle pb-2" aria-label={t("Danh sách theo dõi")}>
   <div className="flex flex-wrap items-center gap-x-3 gap-y-2"><h3 className="flex items-center gap-1.5 text-xs font-semibold"><Star size={14} className="text-accent-gold"/>{t("Mã bạn theo dõi ")}<span className="text-[11px] font-normal text-text-secondary">{saved.length}/50</span></h3>
   {saved.length === 0 ? <p className="text-xs text-text-secondary">{t("Nhấn ngôi sao cạnh mã để ghim vào đây.")}</p> : <div className="flex flex-wrap gap-1.5">{savedStocks.map(s => <div key={s.ticker} className={`flex items-center rounded-md border ${selectedTicker === s.ticker ? 'border-accent-emerald/40 bg-accent-emerald-light' : 'border-border-subtle bg-surface-container-low'}`}><button type="button" onClick={() => choose(s.ticker,true)} className="flex items-center gap-2 px-2 py-1.5 text-xs"><strong>{t(s.ticker)}</strong><span className={`text-[11px] tabular-nums ${tone(s.changeRatio)}`}>{percent(s.changeRatio)}</span></button><button type="button" aria-label={t("Bỏ theo dõi {{value0}}", { value0: t(s.ticker) })} onClick={() => toggleSave(s.ticker)} className="mr-0.5 rounded p-2 text-text-secondary hover:bg-surface-container sm:p-1.5"><X size={12}/></button></div>)}{unavailable.map(s => <div key={s} className="flex items-center gap-2 rounded-md border border-border-subtle px-2 py-1.5 text-[11px] text-text-secondary">{t(s)} {t(" · chưa có giá")}<button type="button" aria-label={t("Bỏ theo dõi {{value0}}", { value0: t(s) })} onClick={() => toggleSave(s)} className="p-1"><X size={12}/></button></div>)}</div>}
   </div>
   {notice && <p role="status" className="mt-1.5 text-xs text-accent-emerald">{t(notice)}</p>}{storageError && <p role="alert" className="mt-1.5 text-xs text-accent-rose">{t(storageError)}</p>}
  </section>

  <div className="grid min-w-0 items-start gap-4 lg:grid-cols-[230px_minmax(0,1fr)]">
   <details open={catalogOpen} onToggle={event => setCatalogOpen(event.currentTarget.open)} className="market-catalog min-w-0 border-b border-border-subtle pb-3 lg:border-b-0 lg:border-r lg:pb-0 lg:pr-4" aria-label={t("Tìm cổ phiếu")}>
    <summary className="mb-3 flex min-h-10 cursor-pointer list-none items-center justify-between rounded-lg border border-border-subtle px-3 text-sm lg:hidden"><span>{t("Chọn mã theo dõi")} · <strong>{selectedTicker}</strong></span><ChevronDown size={15}/></summary>
    <div className="space-y-2 border-b border-border-subtle pb-3"><div className="flex gap-1 border-b border-border-subtle pb-2">{(['all','saved'] as const).map(s => <button type="button" key={s} aria-pressed={scope===s} onClick={() => setScope(s)} className={`flex-1 rounded-md px-3 py-2 text-xs font-semibold ${scope===s ? 'bg-accent-emerald-light text-accent-emerald' : 'text-text-secondary'}`}>{t(s==='all' ? t("Tất cả mã") : t("Đã theo dõi ({{value0}})", { value0: saved.length }))}</button>)}</div>
     <div className="relative"><Search size={16} className="absolute left-3 top-3 text-text-secondary"/><input aria-label={t("Tìm mã hoặc doanh nghiệp")} className="w-full rounded-lg border border-border-subtle bg-surface-container-low py-2.5 pl-9 pr-9 text-sm outline-none focus:border-accent-emerald" placeholder={t("Tìm mã hoặc doanh nghiệp…")} value={query} onChange={e => setQuery(e.target.value)} maxLength={100}/>{query && <button type="button" aria-label={t("Xóa tìm kiếm")} onClick={() => setQuery('')} className="absolute right-2 top-2 rounded p-1 text-text-secondary"><X size={16}/></button>}</div>
     <div className="grid grid-cols-2 gap-2"><select aria-label={t("Rổ chỉ số")} value={basket} disabled={!members.length} onChange={e=>{const next=e.target.value;setBasket(next);if(scope==='all'&&next!=='ALL'&&!benchmarks.some(item=>item.ticker===selectedTicker)&&!(next==='VN30'?vn30Membership:membership).has(selectedTicker))setSelectedTicker('VNINDEX');}} className="min-w-0 w-full rounded-lg border border-border-subtle bg-surface-container-lowest px-2 py-2 text-xs"><option value="VN100">VN100</option><option value="VN30">VN30</option><option value="ALL">{t("Toàn bộ mã")}</option></select><select aria-label={t("Lọc ngành")} value={sector} onChange={e => setSector(e.target.value)} className="order-3 col-span-2 min-w-0 w-full rounded-lg border border-border-subtle bg-surface-container-lowest px-2 py-2 text-xs"><option value="ALL">{t("Tất cả ngành")}</option>{sectors.map(s => <option key={s}>{t(s)}</option>)}</select><select aria-label={t("Sắp xếp mã")} value={sort} onChange={e => setSort(e.target.value)} className="min-w-0 w-full rounded-lg border border-border-subtle bg-surface-container-lowest px-2 py-2 text-xs"><option value="ticker">A → Z</option><option value="up">{t("Tăng mạnh")}</option><option value="down">{t("Giảm mạnh")}</option></select></div><p className="text-[11px] text-text-secondary">{filtered.length + visibleBenchmarks.length} {t(" kết quả · Chọn mã để xem chi tiết")}</p>
    </div>
    {visibleBenchmarks.length > 0 && <section className="border-b border-border-subtle pb-2" aria-label={t('Chỉ số và ETF')}>
     <h3 className="py-2 text-[11px] font-medium text-text-secondary">{t('Chỉ số và ETF')}</h3>
     {visibleBenchmarks.map(item => {
      const quote = item.ticker === 'E1VFVN30' ? stocks.find(s => s.ticker === item.ticker) : undefined;
      const index = item.ticker === 'VNINDEX' ? indexQuote : indexSnapshots[item.ticker];
      const value = quote?.price ?? index?.currentPoints;
      const change = quote?.changeRatio ?? index?.changePercent ?? undefined;
      return <div key={item.ticker} className={`flex min-w-0 items-center gap-1 rounded-md ${selectedTicker === item.ticker ? 'bg-accent-emerald-light' : 'hover:bg-surface-container-low'}`}>
       <button type="button" aria-label={t(saved.includes(item.ticker) ? 'Bỏ theo dõi {{symbol}}' : 'Theo dõi {{symbol}}', {symbol:item.ticker})} aria-pressed={saved.includes(item.ticker)} onClick={() => toggleSave(item.ticker)} className="shrink-0 rounded-md p-2 text-text-secondary hover:text-accent-gold"><Star size={15} className={saved.includes(item.ticker) ? 'fill-accent-gold text-accent-gold' : ''}/></button>
       <button type="button" aria-label={indexSymbols.has(item.ticker) ? t('Xem chỉ số {{symbol}}',{symbol:item.ticker}) : `Xem ${item.ticker}`} aria-current={selectedTicker === item.ticker ? 'true' : undefined} onClick={() => choose(item.ticker,window.matchMedia('(max-width: 1023px)').matches)} className="flex min-w-0 flex-1 items-center justify-between gap-2 py-2 pr-2 text-left">
        <span className="min-w-0"><span className="block text-xs font-semibold">{item.name}</span><span className="mt-0.5 block truncate text-[10px] text-text-secondary" title={t(item.description)}>{t(item.description)}</span></span>
        <span className="shrink-0 text-right"><span className="block text-xs font-medium tabular-nums">{value == null ? '—' : value.toLocaleString(getLocale(),{maximumFractionDigits:2})}</span><span className={`block text-[10px] tabular-nums ${tone(change)}`}>{percent(change)}</span></span>
       </button>
      </div>;
     })}
    </section>}
    {universeError&&<p role="status" className="px-4 pt-3 text-xs text-text-secondary">{t(universeError)}</p>}
    <div className="max-h-60 overflow-y-auto lg:max-h-[380px]">{loading && !stocks.length ? <p role="status" className="flex items-center gap-2 p-5 text-sm text-text-secondary"><Loader2 size={16} className="animate-spin"/>{t("Đang tải bảng giá…")}</p> : filtered.map(s => <div key={s.ticker} className={`flex items-center gap-1 border-b border-border-subtle last:border-0 ${ticker===s.ticker ? 'bg-accent-emerald-light' : 'hover:bg-surface-container-low'}`}><button type="button" aria-label={t("{{value0}} {{value1}}", { value0: t(saved.includes(s.ticker) ? 'Bỏ theo dõi' : 'Theo dõi'), value1: t(s.ticker) })} aria-pressed={saved.includes(s.ticker)} onClick={() => toggleSave(s.ticker)} className="ml-2 shrink-0 rounded-lg p-2 text-text-secondary hover:text-accent-gold"><Star size={16} className={saved.includes(s.ticker) ? 'fill-accent-gold text-accent-gold' : ''}/></button><button type="button" aria-label={`Xem ${s.ticker}`} aria-current={ticker===s.ticker ? 'true' : undefined} onClick={() => choose(s.ticker,window.matchMedia('(max-width: 1023px)').matches)} className="flex min-w-0 flex-1 items-center justify-between gap-3 py-3 pr-4 text-left"><div className="min-w-0"><p className="text-sm font-semibold">{t(s.ticker)}</p><p className="mt-1 truncate text-[11px] text-text-secondary" title={t(s.company)}>{t(s.company)}</p></div><div className="shrink-0 text-right"><p className="text-sm font-semibold tabular-nums">{s.price.toLocaleString(getLocale())}</p><p className={`mt-1 text-xs tabular-nums ${tone(s.changeRatio)}`}>{percent(s.changeRatio)}</p></div></button></div>)}
     {!loading && !filtered.length && (!visibleBenchmarks.length || !stocks.length) && <div className="space-y-3 p-5 text-sm text-text-secondary"><p>{t(stocks.length ? scope === 'saved' && !saved.length ? t("Bạn chưa theo dõi mã nào.") : t("Không có mã khớp bộ lọc.") : t("Chưa tải được bảng giá. Không hiển thị giá mẫu."))}</p>{stocks.length ? <button type="button" onClick={() => {setQuery('');setSector('ALL');setScope('all');setBasket('ALL');}} className="font-semibold text-accent-emerald">{t("Xem tất cả mã")}</button> : <button type="button" onClick={onRetry} className="font-semibold text-accent-emerald">{t("Thử tải lại")}</button>}</div>}
    </div>
   </details>

   <section tabIndex={-1} ref={details} className="min-w-0 scroll-mt-24 space-y-4" aria-label={isIndex ? t("Chi tiết {{symbol}}", {symbol:selectedTicker}) : t("Chi tiết cổ phiếu")}>
    {isIndex ? selectedTicker === 'VNINDEX' ? indexView : <MarketIndexView ticker={selectedTicker} snapshot={indexSnapshots[selectedTicker]} error={indexErrors[selectedTicker]} onRetry={() => setIndexAttempt(value => value + 1)}/> : selected ? <>
     <div className="market-chart min-w-0 bg-surface-container-lowest">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border-subtle pb-3">
       <div className="min-w-0"><div className="flex flex-wrap items-baseline gap-x-3 gap-y-1"><h2 className="text-base font-semibold">{ticker}</h2><strong className="text-lg font-semibold tabular-nums">{formatVND(selected.price)}</strong><span className={`text-xs font-semibold tabular-nums ${tone(selected.changeRatio)}`}>{percent(selected.changeRatio)}</span></div><p className="mt-1 text-xs text-text-secondary">{t(selected.company)} · {t('Phiên ')}{shortDate(selected.tradeDate)}</p></div>
       <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => toggleSave(selected.ticker)} aria-pressed={saved.includes(selected.ticker)} className="flex items-center gap-1.5 rounded-lg border border-border-subtle px-3 py-2 text-xs font-semibold text-text-secondary"><Star size={14} className={saved.includes(selected.ticker) ? 'fill-accent-gold text-accent-gold' : ''}/>{t(saved.includes(selected.ticker) ? 'Đang theo dõi' : 'Theo dõi mã')}</button>
        {selected.simulationAvailable !== false && <div className="flex gap-2" aria-label={t('Giao dịch {{value0}}',{value0:ticker})}><button type="button" onClick={() => onTrade(selected.ticker,'BUY')} className="rounded-lg bg-accent-emerald px-3 py-2 text-xs font-semibold text-white">{t('Mua ')}{ticker}</button><button type="button" onClick={() => onTrade(selected.ticker,'SELL')} className="rounded-lg border border-accent-rose/40 px-3 py-2 text-xs font-semibold text-accent-rose">{t('Bán ')}{ticker}</button></div>}
        <button type="button" onClick={() => forecast.current?.scrollIntoView({behavior:'smooth',block:'start'})} className="flex items-center gap-1 rounded px-2 py-2 text-xs font-semibold text-accent-emerald">{t('Xem dự báo')}<ArrowRight size={14}/></button>
       </div>
      </div>
      <div className="pt-3">{historyLoading ? <div role="status" className="flex h-72 items-center justify-center gap-2 text-sm text-text-secondary"><Loader2 size={17} className="animate-spin"/>{t("Đang tải lịch sử ")}{t(ticker)}…</div> : historyError ? <div role="alert" className="space-y-3 py-20 text-center text-sm text-text-secondary"><p>{t(historyError)}</p><button type="button" className="text-accent-emerald" onClick={() => setHistoryAttempt(n=>n+1)}>{t("Thử lại")}</button></div> : <StockPriceChart key={ticker} bars={bars} name={t(selected.ticker)} height={240} initialIndicators={['ma20','ma50']}/>}
      </div>
      {selected.simulationAvailable===false ? <p className="border-t border-border-subtle py-2 text-xs text-text-secondary">{t("Mã này hiện hỗ trợ theo dõi và biểu đồ; chưa hỗ trợ giao dịch mô phỏng.")}</p> : <p className="pt-2 text-[11px] text-text-secondary">{t("Mua bán trong danh mục mô phỏng.")}</p>}
     </div>
    </> : <div className="bg-surface-container-lowest p-10 text-center text-sm text-text-secondary">{t("Chọn một mã có dữ liệu để bắt đầu.")}</div>}
    {!isIndex && <><div ref={forecast} className="scroll-mt-24"><ProStockForecast selectedTicker={ticker}/></div>
    <details className="border-t border-border-subtle py-4 text-xs text-text-secondary"><summary className="flex cursor-pointer list-none items-center justify-between">{t("Cách đọc góc quan sát")}<ChevronDown size={14}/></summary><p className="mt-3 leading-relaxed">{t("Mục Đáng chú ý chỉ chọn mã VN100 hoặc VN30 trong bộ lọc hiện tại, có lịch sử giá và giá cùng phiên mới nhất; xếp theo độ lớn thay đổi giá. Khi xem toàn bộ mã, mục này vẫn giới hạn trong VN100. Theo dõi giúp bạn quay lại các mã quan tâm.")}</p>{activeMembers[0]&&<p className="mt-2 leading-relaxed">{t("Danh mục ")}{t(basket==='VN30'?'VN30':'VN100')} {t(" được đối chiếu ngày ")}{t(shortDate(activeMembers[0].as_of))} {t(" theo ")}<a className="text-accent-emerald underline" href={activeMembers[0].source_url} target="_blank" rel="noreferrer">{t("nguồn dữ liệu")}</a>{t("; chưa xác nhận trực tiếp toàn bộ thông báo HOSE. Đây là danh mục hiện tại, không phải thành phần lịch sử.")}</p>}</details></>}
   </section>
  </div>
 </div>;
}

import { translate as t, getLanguage, useI18n, getLocale } from '../../i18n';
import { formatSessionDate } from '../../utils/dataFreshness';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { RegimeIndicator } from '../market/RegimeIndicator';
import { GoldMarket } from '../market/GoldMarket';
import { StockResearch } from '../market/StockResearch';
import { FeatureNewsImpactPanel } from '../market/FeatureNewsImpactPanel';
import { VNIndexChart } from '../charts/VNIndexChart';
import { TradingDrawer } from '../trading/TradingDrawer';
import { type PortfolioValuation, type RebalancePlan } from '../../types';
import { getStockMarketPrices, type StockMarketPrice } from '../../services/stockMarket';
import { useVNIndex } from '../../services/vnindexStore';
import { forecastHorizonLabel } from '../../utils/regimeDisplay';

interface MarketTabProps {
 plan?: RebalancePlan | null;
 valuation?: PortfolioValuation | null;
 onTradeSuccess?: () => Promise<void> | void;
 onNavigateTab?: (tab: string) => void;
}
export function MarketTab({ plan=null, valuation=null, onTradeSuccess=()=>{}, onNavigateTab }: MarketTabProps) {
  useI18n();
 const { summary: indexData } = useVNIndex();
 const [market,setMarket] = useState<'stocks'|'gold'|'research'>('stocks');
 const [prices,setPrices] = useState<StockMarketPrice[]>([]), [loading,setLoading] = useState(true);
 const mounted = useRef(false), fetching = useRef(false);
 const fetchPrices = useCallback(async () => {
  if (fetching.current) return;
  fetching.current = true;
  try { const data=await getStockMarketPrices();if(mounted.current) setPrices(current=>data.length ? data : current); }
  finally { fetching.current=false;if(mounted.current)setLoading(false); }
 }, []);
 useEffect(() => {mounted.current=true;void fetchPrices();const timer=window.setInterval(()=>{void fetchPrices();},60000);return()=>{mounted.current=false;window.clearInterval(timer);};},[fetchPrices]);
 const [tradeDrawerOpen,setTradeDrawerOpen]=useState(false),[activeTradeTicker,setActiveTradeTicker]=useState('HPG'),[activeTradeAction,setActiveTradeAction]=useState<'BUY'|'SELL'>('BUY');
 const openTrade=(ticker:string,action:'BUY'|'SELL')=>{setActiveTradeTicker(ticker);setActiveTradeAction(action);setTradeDrawerOpen(true);};
 const prediction=plan?.mlPredictions?.find(p=>p.assetClass==='STOCK');
 return <div className="market-page min-w-0 space-y-3">
  <div className="page-actions flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle pb-2"><nav aria-label={t("Chọn thị trường")} className="flex flex-wrap gap-1">{([['stocks',t("Cổ phiếu")],['gold',t("Vàng")],['research',t("Đặc trưng & Tin tức")]] as const).map(([key,label])=><button key={key} type="button" aria-pressed={market===key} onClick={()=>setMarket(key)} className={`rounded-md px-4 py-2 text-sm ${market===key?'bg-accent-emerald-light font-semibold text-accent-emerald':'text-text-secondary hover:bg-surface-container'}`}>{label}</button>)}</nav>{market==='gold'&&<button type="button" onClick={()=>openTrade('GOLD_SJC','BUY')} className="flex items-center gap-2 rounded-lg bg-accent-emerald px-4 py-2.5 text-xs font-semibold text-white"><ArrowUpRight size={15}/>{t("Đặt lệnh mô phỏng")}</button>}</div>
  {market==='gold'?<GoldMarket/>:market==='research'?<FeatureNewsImpactPanel/>:<>
   <StockResearch prices={prices} loading={loading} onRetry={()=>{setLoading(true);void fetchPrices();}} onTrade={openTrade} indexQuote={indexData ?? undefined} indexView={
    <div className="market-chart min-w-0 bg-surface-container-lowest">
     <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2"><h2 className="text-base font-semibold">VN-Index</h2><div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-xs text-text-secondary">{indexData && <strong className="text-sm font-semibold tabular-nums text-text-primary">{indexData.currentPoints.toLocaleString(getLocale(),{maximumFractionDigits:2})} {t('điểm')}</strong>}<span>{t('Phiên ')}{formatSessionDate(indexData?.latestDate, getLocale())}</span></div></div>
     <VNIndexChart height={260} compact/>
     <div className="mt-3 space-y-2 border-t border-border-subtle pt-3"><h2 className="text-sm font-semibold">{t("Dự báo VNINDEX · ")}{forecastHorizonLabel(plan?.horizonSessions??20, getLanguage())}</h2><RegimeIndicator prediction={prediction}/><p className="text-xs text-text-secondary">{prediction?.nativeForecast?.session?t("Dữ liệu phiên {{value0}}. Điểm dự báo chỉ để tham khảo.", { value0: prediction.nativeForecast.session }):t('Xem trạng thái dữ liệu và mô hình trong mục Phân bổ danh mục.')}</p><div className="flex flex-wrap items-center gap-4">{onNavigateTab&&<button type="button" onClick={()=>onNavigateTab('taa')} className="text-xs font-semibold text-accent-emerald">{t("Xem phân bổ danh mục →")}</button>}<button type="button" onClick={()=>setMarket('research')} className="text-xs font-semibold text-accent-blue hover:underline">{t("Xem đặc trưng & tác động tin tức →")}</button></div></div>
    </div>
   }/>

  </>}
  <TradingDrawer isOpen={tradeDrawerOpen} onClose={()=>setTradeDrawerOpen(false)} valuation={valuation} initialTicker={activeTradeTicker} initialAction={activeTradeAction} onTradeSuccess={async()=>{await onTradeSuccess();}}/>
 </div>;
}

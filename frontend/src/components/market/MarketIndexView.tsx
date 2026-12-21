import { translate as t, useI18n, getLocale } from '../../i18n';
import { StockPriceChart } from '../charts/StockPriceChart';
import { type StockPriceBar } from '../../utils/candlesticks';
import { formatSessionDate } from '../../utils/dataFreshness';
import { Loader2 } from 'lucide-react';

export type MarketIndexSnapshot = {
  ticker: string; source: string; latestDate: string; currentPoints: number;
  changePercent: number | null; history: StockPriceBar[]; stale: boolean;
};
export function MarketIndexView({ticker, snapshot, error, onRetry}: {
  ticker: string; snapshot?: MarketIndexSnapshot; error?: string; onRetry: () => void;
}) {
  useI18n();
  return <div className="market-chart min-w-0 space-y-3">
    <div className="flex flex-wrap items-baseline justify-between gap-2">
      <h2 className="text-base font-semibold">{ticker}</h2>
      {snapshot && <p className="text-sm font-semibold tabular-nums">{snapshot.currentPoints.toLocaleString(getLocale(), {maximumFractionDigits:2})} <span className="text-xs font-normal text-text-secondary">{t('điểm')}</span><span className={`ml-3 text-xs ${snapshot.changePercent == null ? 'text-text-secondary' : snapshot.changePercent >= 0 ? 'text-accent-emerald' : 'text-accent-rose'}`}>{snapshot.changePercent == null ? '—' : `${snapshot.changePercent > 0 ? '+' : ''}${snapshot.changePercent.toFixed(2)}%`}</span></p>}
    </div>
    {snapshot && <p className="text-xs text-text-secondary">{t('Phiên ')}{formatSessionDate(snapshot.latestDate, getLocale())} · {snapshot.source}</p>}
    {error && <p role="alert" className="text-sm text-text-secondary">{t(error)} <button type="button" onClick={onRetry} className="font-semibold text-accent-emerald">{t('Thử lại')}</button></p>}
    {snapshot?.stale && <p role="status" className="text-xs text-text-secondary">{t('Đang hiển thị bản tải thành công gần nhất. Nguồn dữ liệu tạm thời chưa cập nhật được.')}</p>}
    {snapshot ? <StockPriceChart key={ticker} bars={snapshot.history} name={ticker} unit="điểm" height={260} initialRange="6M" initialIndicators={['ma20','ma50','ma200']}/> : !error && <p role="status" className="flex h-64 items-center justify-center gap-2 text-sm text-text-secondary"><Loader2 size={16} className="animate-spin"/>{t('Đang tải chỉ số…')}</p>}
    <section aria-label={t('Dự báo chỉ số')} className="space-y-2 border-t border-border-subtle pt-3">
      <h3 className="text-sm font-semibold">{t('Dự báo ')}{ticker}</h3>
      <p className="text-xs leading-5 text-text-secondary">{t('Chưa có mô hình dự báo riêng cho chỉ số này. Bạn vẫn có thể theo dõi giá, biểu đồ và các đường trung bình.')}</p>
    </section>
  </div>;
}

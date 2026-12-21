import { translate as t, useI18n } from '../../i18n';
import { useVNIndex } from '../../services/vnindexStore';
import { StockPriceChart } from './StockPriceChart';
import { DataStamp } from '../guidance/DataStamp';
import { getLocale } from '../../i18n';
interface VNIndexChartProps { height?: number; showControls?: boolean; compact?: boolean }
export function VNIndexChart(props: VNIndexChartProps) {
  useI18n();
  const { summary, error } = useVNIndex();
  if (!summary) return <p role="status" className="py-12 text-center text-sm text-text-secondary">{t(error ?? t("Đang tải VN-Index…"))}</p>;
  return <>
    {error && <p role="alert" className="mb-3 text-xs text-accent-rose">{t(error)} {t(" Đang hiển thị bản tải thành công gần nhất.")}</p>}
    {!props.compact && <div className="mb-4"><h3 className="text-sm font-medium text-text-secondary">VN-Index</h3><p className="mt-1 text-xl font-semibold tabular-nums">{summary.currentPoints.toLocaleString(getLocale(), {maximumFractionDigits:2})} <span className="text-xs font-normal text-text-secondary">{t("điểm")}</span></p><DataStamp session={summary.latestDate}/></div>}
    <StockPriceChart bars={(summary.history ?? []).map(bar => ({...bar, volume:bar.volumeM == null ? undefined : bar.volumeM * 1e6}))} name="VN-Index" unit="điểm" height={props.height ?? 320} initialRange="6M" initialIndicators={props.compact ? ['ma20','ma50','ma200'] : ['ma20','ma50','ma200','rsi']} />
  </>;
}

import { translate as t, useI18n, getLocale } from '../../i18n';
import { DataStamp } from '../guidance/DataStamp';
import { useMemo, useState } from 'react';
import { ComposedChart, Line, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, ReferenceLine } from 'recharts';
import { technicalIndicators, PriceBar } from '../../utils/technicalIndicators';
import { useTheme } from '../../context/ThemeContext';

export function TechnicalPriceChart({ bars, name, unit = 'điểm', height = 320, showControls = true, compact = false, showSummary = true }: {
  bars: PriceBar[]; name: string; unit?: string; height?: number; showControls?: boolean; compact?: boolean; showSummary?: boolean;
}) {
  useI18n();
  const { isDark } = useTheme();
  const [range, setRange] = useState(unit === '₫/chỉ' ? '1M' : '6M');
  const [indicators, setIndicators] = useState(unit === '₫/chỉ' ? ['ma20'] : ['ma20', 'ma50', 'ma200', 'rsi']);
  const full = useMemo(() => technicalIndicators(bars), [bars]);
  const data = useMemo(() => {
    if (range === 'ALL' || !full.length) return full;
    const end = new Date(full[full.length - 1].date + 'T00:00:00Z');
    const months = ({ '1M': 1, '3M': 3, '6M': 6, '1Y': 12 } as Record<string, number>)[range];
    end.setUTCMonth(end.getUTCMonth() - months);
    return full.filter(p => p.date >= end.toISOString().slice(0, 10));
  }, [full, range]);
  const colors: Record<string, string> = { ma20: '#b7791f', ma50: '#818cf8', ma200: '#e87935' };
  const toggle = (key: string) => setIndicators(current => current.includes(key) ? current.filter(v => v !== key) : [...current, key]);
  const latest = full[full.length - 1];
  const number = (value: number) => value.toLocaleString(getLocale(), { maximumFractionDigits: 2 });
  const tick = (date: string) => new Intl.DateTimeFormat(getLocale(), { timeZone: 'UTC', month: '2-digit', day: '2-digit' }).format(new Date(date + 'T00:00:00Z'));
  const grid = isDark ? '#303342' : '#edf1f5';
  const tooltip = { backgroundColor: isDark ? '#18181b' : '#fff', borderColor: grid, borderRadius: 6, fontSize: 12 };
  if (!latest) return <p role="status" className="py-10 text-center text-sm text-text-secondary">{t("Chưa có lịch sử giá ")}{t(name)}.</p>;
  return <div className="min-w-0">
    {!compact && <div className="mb-4 flex flex-wrap items-start justify-between gap-4">
      {showSummary && <div><h3 className="text-sm font-medium text-text-secondary">{t(name)}</h3><p className="mt-1 text-xl font-semibold tabular-nums text-text-primary">{number(latest.close)} <span className="text-xs font-normal text-text-secondary">{t(unit)}</span></p><DataStamp session={latest.date}/></div>}
      {showControls && <div className="flex flex-wrap gap-3">
        <div className="flex flex-wrap gap-1" aria-label={t("Chỉ báo kỹ thuật")}>
          {['ma20', 'ma50', 'ma200', 'rsi', ...(bars.some(b => b.volumeM != null) ? ['volume'] : [])].map(key =>
            <button key={key} type="button" aria-pressed={indicators.includes(key)} onClick={() => toggle(key)}
              className={`rounded-md px-2 py-1.5 text-xs ${indicators.includes(key) ? 'bg-surface-container-high font-semibold text-text-primary' : 'text-text-secondary hover:bg-surface-container'}`}>{t(key === 'rsi' ? 'RSI (14)' : key === 'volume' ? t("Khối lượng") : key.toUpperCase())}</button>)}
        </div>
        <div className="flex flex-wrap gap-1" aria-label={t("Khoảng thời gian biểu đồ")}>
          {['1M', '3M', '6M', '1Y', 'ALL'].map(key => <button key={key} type="button" aria-pressed={range === key} onClick={() => setRange(key)}
            className={`rounded-md px-2 py-1.5 text-xs ${range === key ? 'bg-accent-emerald-light font-semibold text-accent-emerald' : 'text-text-secondary hover:bg-surface-container'}`}>{t(key === 'ALL' ? t("Toàn bộ") : key)}</button>)}
        </div>
      </div>}
    </div>}
    <div style={{ height }} aria-label={t("Biểu đồ giá {{value0}}", { value0: t(name) })}>
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} syncId={name} margin={{ top: 8, right: 12, left: unit === '₫/chỉ' ? 12 : 0, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke={grid} strokeDasharray="3 3" />
          <XAxis dataKey="date" tickFormatter={tick} minTickGap={40} fontSize={11} tickLine={false} stroke="#94a3b8" />
          <YAxis yAxisId="price" domain={['auto', 'auto']} tickFormatter={v => unit === '₫/chỉ' ? (v / 1e6).toLocaleString(getLocale()) + t('tr') : Math.round(v).toString()} fontSize={11} tickLine={false} stroke="#94a3b8" />
          <YAxis yAxisId="volume" hide domain={[0, (max: number) => max * 4]} />
          <Tooltip contentStyle={tooltip} labelFormatter={label => String(label)} formatter={(value: number, label: string) => [number(value) + (label === t('Khối lượng') ? ' ' + t('triệu CP') : ' ' + t(unit)), label]} />
          {indicators.includes('volume') && <Bar yAxisId="volume" dataKey="volumeM" name={t("Khối lượng")} fill="#94a3b8" opacity={0.3} isAnimationActive={false} />}
          <Line yAxisId="price" type="linear" dataKey="close" name={t(name)} stroke="#059669" strokeWidth={2} dot={data.length === 1 ? { r: 4 } : false} isAnimationActive={false} />
          {['ma20', 'ma50', 'ma200'].filter(key => indicators.includes(key)).map(key => <Line key={key} yAxisId="price" dataKey={key} name={t(key.toUpperCase())} stroke={colors[key]} dot={false} strokeWidth={1.5} connectNulls={false} isAnimationActive={false} />)}
        </ComposedChart>
      </ResponsiveContainer>
    </div>
    <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-xs text-text-secondary">
      {(['ma20', 'ma50', 'ma200'] as const).filter(key => indicators.includes(key)).map(key => <span key={key} className="inline-flex items-center gap-1.5"><span className="h-0.5 w-3" style={{ backgroundColor: colors[key] }} />{t(key.toUpperCase())}: {t(latest[key] == null ? t("Chưa đủ dữ liệu") : number(latest[key]!))}</span>)}
    </div>
    {indicators.includes('rsi') && <div className="mt-5 border-t border-border-subtle pt-3" aria-label={t("Chỉ số RSI")}>
      <p className="mb-2 text-xs text-text-secondary">RSI (14): <strong className="tabular-nums text-text-primary">{t(latest.rsi == null ? t("Chưa đủ 15 điểm dữ liệu") : number(latest.rsi))}</strong><span className="ml-3">{t("Mốc tham chiếu 30 / 70")}</span></p>
      {latest.rsi != null && <div className="h-28"><ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} syncId={name} margin={{ top: 5, right: 12, left: unit === '₫/chỉ' ? 12 : 0, bottom: 0 }}>
          <XAxis dataKey="date" tickFormatter={tick} minTickGap={40} fontSize={10} tickLine={false} stroke="#94a3b8" />
          <YAxis domain={[0, 100]} ticks={[0, 30, 70, 100]} fontSize={10} tickLine={false} stroke="#94a3b8" />
          <ReferenceLine y={30} stroke="#94a3b8" strokeDasharray="3 3" /><ReferenceLine y={70} stroke="#94a3b8" strokeDasharray="3 3" />
          <Tooltip contentStyle={tooltip} formatter={(value: number) => [number(value), 'RSI (14)']} />
          <Line dataKey="rsi" name="RSI (14)" stroke="#818cf8" strokeWidth={1.5} dot={false} connectNulls={false} isAnimationActive={false} />
        </ComposedChart>
      </ResponsiveContainer></div>}
    </div>}
    {!compact && <p className="mt-3 text-xs text-text-secondary">{t("MA và RSI được tính trên toàn bộ lịch sử trước khi lọc khoảng thời gian.")}</p>}
  </div>;
}

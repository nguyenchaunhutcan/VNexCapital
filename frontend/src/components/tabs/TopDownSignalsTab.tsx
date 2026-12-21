import { useCallback, useEffect, useState } from 'react';
import { Activity, Eye, RefreshCw, Shield, SlidersHorizontal } from 'lucide-react';
import { translate as t, useI18n, getLocale } from '../../i18n';
import { useAuth } from '../../context/AuthContext';
import { DataStamp } from '../guidance/DataStamp';
import { getTopDownRanking, type TopDownRanking } from '../../services/topDown';

const reasonLabels: Record<string, string> = {
 BEARISH_MARKET: 'Điểm thị trường nghiêng giảm; chưa chọn vị thế mới.',
 HORIZON_CONFLICT: 'Tín hiệu 20 và 60 phiên trái chiều.',
 LOW_CONVICTION: 'Biên điểm chưa đủ rõ để chọn tín hiệu.',
 BULLISH_SELECTIVE: 'Tín hiệu tăng qua ngưỡng chọn lọc.',
 SIDEWAYS_REQUIRE_BREADTH: 'Thị trường đi ngang; cần xác nhận độ rộng.',
 WEAK_MARKET_BREADTH: 'Độ rộng thị trường yếu.',
 SIDEWAYS_BREADTH_NOT_CONFIRMED: 'Độ rộng chưa xác nhận cơ hội trong vùng đi ngang.',
 INSUFFICIENT_QUALIFIED_STOCKS: 'Chưa đủ ba mã cùng qua ngưỡng điểm và thanh khoản.',
 STOCK_FEATURES_PENDING: 'Đang chờ bộ đặc trưng cổ phiếu của phiên mới.',
 STOCK_FEATURES_INVALID: 'Dữ liệu cổ phiếu chưa qua kiểm tra chất lượng.',
 MARKET_DATA_UNAVAILABLE: 'Dự báo thị trường của phiên mới chưa sẵn sàng.',
 MARKET_SESSION_MISMATCH: 'Hai kỳ hạn chưa có dữ liệu cùng phiên.',
 REFIT_REQUIRED: 'Model đã đến hạn huấn luyện và kiểm chứng lại.',
 FEATURE_DISABLED: 'Mô hình tín hiệu và xếp hạng cổ phiếu hiện đang tắt trong cấu hình local này.',
};
const tiers: Record<string, string> = { OBSERVE: 'Quan sát', ACTIONABLE: 'Có thể xem xét', MODERATE: 'Tín hiệu khá rõ', HIGH: 'Tín hiệu mạnh', ULTRA: 'Tín hiệu rất mạnh', UNAVAILABLE: 'Chưa đủ dữ liệu' };
const score = (value?: number | null) => value == null ? '—' : (value * 100).toFixed(1);

export function TopDownSignalsTab() {
 useI18n();
 const { user } = useAuth();
 const [data, setData] = useState<TopDownRanking | null>(null);
 const [loading, setLoading] = useState(false), [error, setError] = useState('');
 const [count, setCount] = useState(10), [attempt, setAttempt] = useState(0);
 const reload = useCallback(() => setAttempt(value => value + 1), []);
 useEffect(() => {
  setData(null); setError('');
  if (!user) return;
  const controller = new AbortController(); let busy = false;
  const load = async () => {
   if (busy) return; busy = true; setLoading(true);
   try { const value = await getTopDownRanking(controller.signal); if (!controller.signal.aborted) { setData(value); setError(''); } }
   catch (e) { if (!controller.signal.aborted) setError(e instanceof Error ? e.message : 'Chưa tải được tín hiệu. Vui lòng thử lại.'); }
   finally { busy = false; if (!controller.signal.aborted) setLoading(false); }
  };
  void load(); const timer = window.setInterval(() => void load(), 60000);
  const focus = () => void load(); window.addEventListener('focus', focus);
  return () => { controller.abort(); window.clearInterval(timer); window.removeEventListener('focus', focus); };
 }, [user?.id, attempt]);
 const signal = data?.market;
 const action = data?.available ? data.action : signal?.available ? signal.action : 'UNAVAILABLE';
 const title = action === 'PROTECT' ? 'Ưu tiên thận trọng' : action === 'SELECTIVE' ? 'Có tín hiệu chọn lọc' : action === 'OBSERVE' ? 'Quan sát thị trường' : 'Đang chờ dữ liệu';
 const Icon = action === 'PROTECT' ? Shield : action === 'SELECTIVE' ? Activity : Eye;
 const reasons = data?.reasons ?? [];
 return <div className="space-y-6 pb-8" data-ui="top-down-signals">
  <div className="flex flex-wrap items-start justify-between gap-3">
   <div><h1 className="text-xl font-semibold">{t('Tín hiệu & xếp hạng')}</h1><p className="mt-2 max-w-3xl text-sm leading-6 text-text-secondary">{t('Theo dõi tín hiệu VN-Index và sức mạnh tương đối của cổ phiếu trong một khu vực nghiên cứu riêng.')}</p></div>
   <button type="button" onClick={reload} disabled={loading || !user} className="flex items-center gap-2 rounded-lg border border-border-subtle px-3 py-2 text-sm disabled:opacity-50"><RefreshCw size={15} className={loading ? 'animate-spin' : ''}/>{t('Tải lại')}</button>
  </div>
  {!user ? <p className="rounded-lg border border-border-subtle p-5 text-sm">{t('Đăng nhập để xem tín hiệu và bảng xếp hạng.')}</p> : <>
   {error && <p role="alert" className="rounded-lg border border-accent-rose/30 p-4 text-sm text-accent-rose">{t(error)}</p>}
   {loading && !data && <p role="status" className="text-sm text-text-secondary">{t('Đang tải tín hiệu và bảng xếp hạng…')}</p>}
   {data && <>
    <section className="rounded-xl border border-border-subtle bg-surface-container-lowest p-5 sm:p-6" aria-label={t('Bộ lọc thị trường')}>
     <div className="flex flex-wrap items-start justify-between gap-4"><div className="flex gap-3"><Icon className="mt-1 text-accent-emerald" size={22}/><div><h2 className="text-lg font-semibold">{t(title)}</h2><p className="mt-1 text-xs text-text-secondary">{t(tiers[signal?.tier ?? 'UNAVAILABLE'] ?? 'Chưa đủ dữ liệu')}</p></div></div>{signal?.session && <DataStamp session={signal.session}/>}</div>
     <div className="mt-4 space-y-1 text-sm leading-6 text-text-secondary">{reasons.map(reason => <p key={reason}>{t(reasonLabels[reason] ?? 'Dữ liệu đang được kiểm tra. Vui lòng tải lại sau.')}</p>)}</div>
     {signal?.available && <>
      <div className="mt-5 grid gap-5 md:grid-cols-2">{([{label:'20 phiên', forecast:signal.t20},{label:'60 phiên', forecast:signal.t60}]).map(item => <div key={item.label}>
       <h3 className="mb-2 text-xs font-semibold text-text-secondary">VN-Index · {t(item.label)}</h3>
       <div className="flex h-2.5 overflow-hidden rounded-full">{item.forecast?.classScores.map((p, i) => <span key={i} style={{width:`${p * 100}%`}} className={['bg-accent-rose','bg-slate-400','bg-accent-emerald'][i]}/>)}</div>
       <div className="mt-2 flex justify-between gap-2 text-xs text-text-secondary">{['Giảm','Đi ngang','Tăng'].map((label,i)=><span key={label}>{t(label)} <strong className="tabular-nums">{score(item.forecast?.classScores[i])}</strong></span>)}</div>
      </div>)}</div>
      <div className="mt-5 flex flex-wrap gap-x-6 gap-y-2 border-t border-border-subtle pt-4 text-xs text-text-secondary"><span>{t('Biên điểm')}: <strong>{score(signal.margin)} / 100</strong></span><span>{t('Điểm chọn lọc')}: <strong>{score(signal.conviction)} / 100</strong></span><span>{t(signal.aligned ? 'Hai kỳ hạn đồng thuận' : 'Hai kỳ hạn khác hướng')}</span></div>
      <p className="mt-3 text-xs leading-5 text-text-secondary">{t('Các điểm dùng để so sánh tín hiệu; chưa được hiệu chuẩn thành xác suất thắng. Quan sát là một kết quả hợp lệ khi tín hiệu chưa rõ.')}</p>
     </>}
    </section>
    <section className="rounded-xl border border-border-subtle bg-surface-container-lowest p-5 sm:p-6" aria-label={t('Xếp hạng cổ phiếu')}>
     <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-base font-semibold">{t('Xếp hạng cổ phiếu · 20 phiên')}</h2><p className="mt-1 text-xs text-text-secondary">{t('Nhóm nghiên cứu gốc')}: {data.eligibleCount}/{data.universeCount} {t('mã đủ điều kiện')}</p></div><label className="flex items-center gap-2 text-xs text-text-secondary"><SlidersHorizontal size={14}/>{t('Hiển thị')}<select aria-label={t('Số mã xếp hạng')} value={count} onChange={event => setCount(Number(event.target.value))} className="rounded-md border border-border-subtle bg-surface-container-lowest px-2 py-1.5"><option value={5}>Top 5</option><option value={10}>Top 10</option><option value={data.eligibleCount || 119}>{t('Tất cả')}</option></select></label></div>
     {data.session && <div className="mt-3"><DataStamp session={data.session}/></div>}
     {!data.available ? <p role="status" className="mt-4 text-sm text-text-secondary">{t(reasonLabels[data.status] ?? 'Đang chờ bộ đặc trưng cổ phiếu của phiên mới.')}</p> : <>
      <p className="my-4 text-sm text-text-secondary">{data.selectedTickers.length ? <>{t('Nhóm qua bộ lọc')}: <strong className="text-text-primary">{data.selectedTickers.join(' · ')}</strong></> : t('Chưa có nhóm cổ phiếu qua toàn bộ bộ lọc. Bảng dưới vẫn hiển thị thứ hạng tham khảo.')}</p>
      <div className="overflow-x-auto"><table className="w-full min-w-[560px] text-left text-sm"><thead className="border-b border-border-subtle text-xs text-text-secondary"><tr>{['Hạng','Mã','Điểm xếp hạng','Điểm tăng','Thanh khoản 20 phiên','Trạng thái'].map(label=><th key={label} className="px-2 py-3 font-medium">{t(label)}</th>)}</tr></thead><tbody className="divide-y divide-border-subtle">{data.rows.slice(0,count).map(row=><tr key={row.ticker} className={row.selected ? 'bg-accent-emerald-light' : ''}><td className="px-2 py-3 text-text-secondary">{row.rank}</td><td className="px-2 py-3 font-semibold">{row.ticker}</td><td className="px-2 py-3 tabular-nums">{score(row.rankScore)} / 100</td><td className="px-2 py-3 tabular-nums">{score(row.upScore)} / 100</td><td className="px-2 py-3 tabular-nums">{(row.medianTradedValue/1e9).toLocaleString(getLocale(),{maximumFractionDigits:1})} {t('tỷ đồng')}</td><td className="px-2 py-3 text-xs text-text-secondary">{t(row.selected ? 'Qua bộ lọc' : row.liquid ? 'Theo dõi' : 'Thanh khoản thấp')}</td></tr>)}</tbody></table></div>
      <p className="mt-4 text-xs leading-5 text-text-secondary">{t('Điểm xếp hạng kết hợp sức mạnh cổ phiếu và bối cảnh thị trường. Ngưỡng thanh khoản của bộ lọc là 5 tỷ đồng mỗi phiên; bảng tham khảo vẫn giữ các mã dưới ngưỡng.')}</p>
     </>}
     {!!data.excludedTickers.length && <details className="mt-4 text-xs text-text-secondary"><summary className="cursor-pointer">{t('Mã chưa đủ dữ liệu hợp lệ')}</summary><p className="mt-2 leading-5">{data.excludedTickers.join(', ')}</p></details>}
    </section>
    <p className="text-xs leading-6 text-text-secondary">{t('Bản tích hợp đang được kiểm chứng ngoài mẫu. Điểm và thứ hạng là dữ liệu nghiên cứu; màn hình này không đặt lệnh hoặc đổi tỷ trọng danh mục.')}</p>
   </>}
  </>}
 </div>;
}

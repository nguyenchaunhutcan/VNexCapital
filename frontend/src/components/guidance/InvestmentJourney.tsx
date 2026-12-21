import { translate as t, useI18n, getLocale } from '../../i18n';
import { useEffect, useRef, useState } from 'react';
import { Check, ArrowRight, ChevronDown } from 'lucide-react';
import type { TabType, RebalancePlan, PortfolioValuation } from '../../types';
import { investmentJourneyState } from '../../utils/investmentJourney';

type Progress = { steps: number; completed: boolean };
type JourneyProps = {
  activeTab: TabType;
  onNavigate: (tab: TabType) => void;
  onDeclareAssets: () => void;
  userId?: number;
  plan?: RebalancePlan | null;
  valuation?: PortfolioValuation | null;
  loading?: boolean;
  onViewPlan?: () => void;
  canViewPlan?: boolean;
};

async function onboardingRequest(step?: number): Promise<Progress> {
  const options: RequestInit = { credentials: 'include', cache: 'no-store' };
  let path = '/api/v1/account/onboarding';
  if (step !== undefined) {
    const csrf = await fetch('/api/v1/auth/csrf', options);
    const protection = await csrf.json();
    if (!csrf.ok || !protection.data?.token || !protection.data?.headerName) throw Error('Vui lòng đăng nhập lại để lưu tiến độ.');
    options.method = 'PUT';
    options.headers = { [protection.data.headerName]: protection.data.token };
    path += '/' + step;
  }
  const response = await fetch(path, options);
  const payload = await response.json();
  if (!response.ok) throw Error(payload.message || 'Chưa lưu được tiến độ. Vui lòng thử lại.');
  if (!payload.data || ![0, 1, 3, 7, 15].includes(payload.data.steps)) throw Error('Chưa tải được tiến độ hướng dẫn.');
  return payload.data;
}

export function InvestmentJourney({ activeTab, onNavigate, onDeclareAssets, userId, plan, valuation, loading = false, onViewPlan, canViewPlan }: JourneyProps) {
  useI18n();
  const [progress, setProgress] = useState<Progress | null>(null);
  const [panel, setPanel] = useState<number | null>(null);
  const [message, setMessage] = useState('');
  const [loadError, setLoadError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const identity = useRef(userId);
  identity.current = userId;

  useEffect(() => { setProgress(null); setPanel(null); setMessage(''); setBusy(false); setCollapsed(false); }, [userId]);
  useEffect(() => {
    let alive = true;
    if (userId) onboardingRequest().then(value => {
      if (alive) { setProgress(value); setLoadError(''); }
    }).catch(error => { if (alive) setLoadError(error instanceof Error ? error.message : 'Chưa tải được tiến độ hướng dẫn.'); });
    return () => { alive = false; };
  }, [activeTab, userId, attempt]);

  const state = investmentJourneyState(valuation, progress?.steps ?? 0);
  useEffect(() => { setPanel(value => value !== null && value < state.nextStep ? Math.min(state.nextStep, 4) : value); }, [state.nextStep]);
  if (!userId || loading || state.completed) return null;
  const current = Math.min(panel ?? state.nextStep, state.nextStep, 4);
  const labels = ['Khai báo tài sản', 'Khảo sát rủi ro', 'Chọn phân bổ', 'Xem kế hoạch'];
  const destinations: TabType[] = ['ledger', 'survey', 'taa', 'taa'];
  const advance = async (step: number) => {
    const account = userId;
    setBusy(true); setMessage('');
    try {
      const value = await onboardingRequest(step);
      if (identity.current !== account) return false;
      setProgress(value);
      return true;
    } catch (error) {
      if (identity.current === account) setMessage(error instanceof Error ? error.message : 'Chưa lưu được tiến độ.');
      return false;
    } finally { if (identity.current === account) setBusy(false); }
  };
  const choose = (step: number) => {
    const target = Math.min(step, state.nextStep, 4);
    setMessage(step > state.nextStep ? t('Hoàn thành bước {{step}} trước để tiếp tục.', {step: state.nextStep}) : '');
    setPanel(target); setCollapsed(false); onNavigate(destinations[target - 1]);
  };
  const action = 'inline-flex items-center justify-center gap-2 rounded-lg bg-accent-emerald px-4 py-2 text-sm font-semibold text-white disabled:opacity-50';
  return <section aria-label={t('Hướng dẫn bắt đầu')} className="rounded-xl border border-border-subtle bg-surface-container-lowest p-4">
    <div className="flex items-center justify-between gap-3">
      <h2 className="text-sm font-semibold">{t('Hướng dẫn bắt đầu')} <span className="ml-2 font-normal tabular-nums text-text-secondary">{state.completedCount}/4</span></h2>
      <button type="button" aria-expanded={!collapsed} onClick={() => setCollapsed(value => !value)} className="flex items-center gap-1 rounded px-2 py-2 text-xs text-text-secondary hover:bg-surface-container"><span>{t(collapsed ? 'Mở hướng dẫn' : 'Thu gọn')}</span><ChevronDown size={14} className={collapsed ? '' : 'rotate-180'}/></button>
    </div>
    {!collapsed && <>
      <ol className="mt-3 grid grid-cols-2 gap-2 lg:grid-cols-4" aria-label={t('Các bước đầu tư mô phỏng')}>
        {labels.map((label, index) => <li key={label}><button type="button" disabled={busy || !progress} onClick={() => choose(index + 1)} aria-current={current === index + 1 ? 'step' : undefined}
          className={`flex min-h-11 w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs disabled:opacity-50 ${current === index + 1 ? 'bg-accent-emerald-light font-semibold text-accent-emerald' : 'hover:bg-surface-container text-text-secondary'}`}>
          <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-current">{state.done[index] ? <Check size={12} aria-label={t('Đã hoàn thành')}/> : index + 1}</span>{t(label)}
        </button></li>)}
      </ol>
      {loadError && <p role="alert" className="mt-3 text-xs text-accent-rose">{t(loadError)} <button type="button" onClick={() => setAttempt(value => value + 1)} className="underline">{t('Thử lại')}</button></p>}
      {message && <p role="status" className="mt-3 text-xs text-text-secondary">{t(message)}</p>}
      <div aria-label={t('Chi tiết bước hướng dẫn')} className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-border-subtle pt-3">
        <div className="min-w-0 flex-1 basis-64 text-sm leading-6">
          <h3 className="font-semibold">{t(labels[current - 1])}</h3>
          {current === 1 && <p className="mt-1 text-xs text-text-secondary">{t('Nhập số tiền hoặc tài sản bạn đang có trong Sổ giao dịch. Nếu bắt đầu bằng tiền mặt, chọn Tiền mặt, nhập số tiền rồi bấm Ghi nhận tiền mặt. Đây là ghi nhận danh mục mô phỏng, không chuyển tiền thật.')}</p>}
          {current === 2 && <p className="mt-1 text-xs text-text-secondary">{t('Tài sản đã được ghi nhận. Trả lời 5 câu hỏi và bấm Lưu khảo sát để xác định mức rủi ro phù hợp trước khi chọn phân bổ.')}</p>}
          {current === 3 && <p className="mt-1 text-xs text-text-secondary">{t('Chọn Giữ phân bổ dài hạn hoặc Theo tín hiệu thị trường ở bên dưới. Chờ lưu lựa chọn, sau đó tiếp tục để xem kế hoạch; bước này chưa mua bán tài sản.')}</p>}
          {current === 4 && <>
            {plan ? <><p className="mt-1 text-xs text-text-secondary">{t(plan.executiveSummary)}</p><p className="mt-2 text-xs tabular-nums">{Object.entries(plan.targetAllocations ?? {}).map(([asset, weight]) => `${t(({STOCK:'Cổ phiếu',GOLD:'Vàng',SAVINGS:'Tiết kiệm',CASH:'Tiền mặt'} as Record<string,string>)[asset] ?? asset)} ${(Number(weight)*100).toLocaleString(getLocale(),{maximumFractionDigits:1})}%`).join(' · ')}</p><p className="mt-1 text-xs text-text-secondary">{t('Hoàn tất hướng dẫn không thực hiện giao dịch. Bạn có thể xem và xác nhận mô phỏng sau trong Phân bổ danh mục.')}</p></> : <p className="mt-1 text-xs text-text-secondary">{t('Chưa tải được kế hoạch. Hãy tải lại dữ liệu rồi thử lại.')}</p>}
          </>}
        </div>
        <div className="flex flex-wrap gap-2">
          {current === 1 && <button type="button" onClick={onDeclareAssets} className={action}>{t('Khai báo tài sản')}<ArrowRight size={15}/></button>}
          {current === 2 && <button type="button" onClick={() => onNavigate('survey')} className={action}>{t('Làm khảo sát')}<ArrowRight size={15}/></button>}
          {current === 3 && (activeTab !== 'taa' ? <button type="button" onClick={() => onNavigate('taa')} className={action}>{t('Chọn phân bổ')}<ArrowRight size={15}/></button> : <button type="button" disabled={busy || !progress || !plan} onClick={async () => { if (await advance(2)) setPanel(4); }} className={action}>{t('Tiếp tục với phân bổ đã lưu')}<ArrowRight size={15}/></button>)}
          {current === 4 && <>
            {canViewPlan && onViewPlan && <button type="button" disabled={busy} onClick={onViewPlan} className="rounded-lg border border-border-subtle px-4 py-2 text-sm">{t('Xem chi tiết kế hoạch')}</button>}
            <button type="button" disabled={busy || !progress || !plan} onClick={async () => { if (await advance(3)) await advance(4); }} className={action}>{t(busy ? 'Đang lưu…' : 'Hoàn tất hướng dẫn')}<Check size={15}/></button>
          </>}
        </div>
      </div>
    </>}
  </section>;
}

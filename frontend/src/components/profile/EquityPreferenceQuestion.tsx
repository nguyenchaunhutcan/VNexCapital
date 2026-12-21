import { translate as t, useI18n } from '../../i18n';
import { useEffect, useState } from 'react';
import { getEquityPreference, saveEquityPreference } from '../../services/api';
import type { EquityPreference } from '../../types';

const choices = [
  { mode: 'ETF', title: 'ETF theo chỉ số', description: 'Cách tiếp cận đơn giản, theo rổ chỉ số VN30 qua ETF E1VFVN30 thay cho tự chọn từng mã. Giá quỹ vẫn có thể giảm.' },
  { mode: 'STOCKS', title: 'Cổ phiếu riêng lẻ', description: 'Phân bổ theo tỷ lệ các cổ phiếu riêng lẻ đang nắm giữ. Nếu chưa có, chọn và mua mã ở tab Thị trường trước.' },
  { mode: 'MIXED', title: 'Kết hợp ETF và cổ phiếu', description: 'Chọn tỷ lệ ETF; phần còn lại phân bổ vào các cổ phiếu riêng lẻ đang nắm giữ.' },
] as const;

export function EquityPreferenceQuestion({ onSaved }: { onSaved?: () => Promise<void> | void }) {
  useI18n();
  const [draft, setDraft] = useState<EquityPreference>({ mode: 'ETF', etfWeight: 1 });
  const [saved, setSaved] = useState<EquityPreference | null>(null);
  const [mixPercent, setMixPercent] = useState(50);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    setLoading(true); setError(null);
    getEquityPreference().then(value => {
      if (!active) return;
      setSaved(value);
      if (value) { setDraft(value); if (value.mode === 'MIXED') setMixPercent(Math.round(value.etfWeight * 100)); }
    }).catch(() => { if (active) setError('Chưa tải được lựa chọn. Đăng nhập và thử lại.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [retry]);
  const save = async () => {
    setSaving(true); setError(null); setMessage(null);
    try {
      const result = await saveEquityPreference(draft);
      setSaved(result);
      await onSaved?.();
      setMessage('Đã lưu cách đầu tư. Chưa tạo giao dịch; tiếp theo mở Phân bổ danh mục để xem kế hoạch mô phỏng.');
    } catch { setError('Không lưu được lựa chọn. Vui lòng thử lại.'); }
    finally { setSaving(false); }
  };
  const dirty = !saved || saved.mode !== draft.mode || saved.etfWeight !== draft.etfWeight;
  return <section aria-label={t("Cách đầu tư phần cổ phiếu")} className="space-y-4 border-b border-border-subtle pb-6">
    <div>
      <h3 className="font-bold text-text-primary">{t("Bạn muốn đầu tư phần cổ phiếu bằng cách nào?")}</h3>
      <p className="mt-1 text-sm text-text-secondary">{t("SAA/TAA quyết định tổng tỷ trọng cổ phiếu. Lựa chọn này quyết định phần đó mua ETF hay cổ phiếu riêng lẻ.")}</p>
    </div>
    {loading ? <p role="status" className="text-sm text-text-secondary">{t("Đang tải lựa chọn…")}</p> : <>
      {!saved && <p className="text-sm text-text-secondary">{t("Chưa lưu lựa chọn. Chọn một phương án và bấm lưu để áp dụng cho kế hoạch mới.")}</p>}
      <fieldset disabled={saving || (!!error && loading)} className="space-y-2">
        <legend className="sr-only">{t("Cách đầu tư phần cổ phiếu")}</legend>
        {choices.map(choice => <label key={choice.mode} className={`flex items-start gap-3 border-b py-4 cursor-pointer ${draft.mode === choice.mode ? 'border-text-primary' : 'border-border-subtle'}`}>
          <input type="radio" name="equity-investment-mode" value={choice.mode} checked={draft.mode === choice.mode}
            onChange={() => { setDraft({ mode: choice.mode, etfWeight: choice.mode === 'ETF' ? 1 : choice.mode === 'STOCKS' ? 0 : mixPercent / 100 }); setMessage(null); }}
            className="mt-1 accent-emerald-600" />
          <span><strong className="flex flex-wrap items-center gap-2 text-sm text-text-primary">{t(choice.title)}{choice.mode === 'ETF' && <span className="rounded bg-accent-emerald-light px-2 py-0.5 text-[10px] font-semibold text-accent-emerald">{t("Khuyến nghị")}</span>}</strong><span className="block mt-1 text-xs text-text-secondary">{t(choice.description)}</span></span>
        </label>)}
        {draft.mode === 'MIXED' && <label className="block space-y-2 text-sm text-text-primary pt-2">
          <span>{t("Tỷ lệ ETF trong phần cổ phiếu: ")}<strong>{t(mixPercent)}%</strong> {t(" · Cổ phiếu riêng lẻ: ")}{t(100 - mixPercent)}%</span>
          <input aria-label={t("Tỷ lệ ETF trong phần cổ phiếu")} type="range" min="1" max="99" step="1" value={mixPercent}
            onChange={event => { const percent = Number(event.target.value); setMixPercent(percent); setDraft({ mode: 'MIXED', etfWeight: percent / 100 }); setMessage(null); }} className="w-full accent-emerald-600" />
          <span className="block text-xs text-text-secondary">{t("Ví dụ tổng cổ phiếu là 40% NAV, ETF chiếm 50% phần này thì ETF là 20% NAV và cổ phiếu riêng lẻ là 20% NAV.")}</span>
        </label>}
      </fieldset>
      <p className="text-xs text-text-secondary">{t("ETF này mô phỏng VN30; tín hiệu VNINDEX chỉ là tham chiếu và hai chỉ số có thể biến động khác nhau. VN30F1 là hợp đồng tương lai, chưa được hỗ trợ trong lựa chọn này.")}</p>
      <button type="button" disabled={saving || !dirty} onClick={() => void save()} className="rounded-lg bg-accent-emerald text-white px-4 py-2 text-sm font-semibold disabled:opacity-50 focus-visible:outline focus-visible:outline-2">{t(saving ? t("Đang lưu…") : t("Lưu cách đầu tư"))}</button>
    </>}
    {error && <p role="alert" className="text-sm text-accent-rose">{t(error)} <button type="button" onClick={() => setRetry(value => value + 1)} className="underline">{t("Tải lại")}</button></p>}
    {message && <p role="status" className="text-sm text-text-secondary">{t(message)}</p>}
  </section>;
}

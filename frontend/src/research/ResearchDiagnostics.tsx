import { translate as t, useI18n } from '../i18n';
import { useEffect, useState } from 'react';
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, Legend } from 'recharts';
import { netScoreLabel } from '../utils/regimeDisplay';
import { personalRequest } from '../services/personalTools';

type Prediction = { signal: number; confidence: number; regimeName: string };
type ModelStatus = {
  stockEngine?: string;
  nativeStockPrediction?: { available: boolean; status: string; session: string | null; modelId: string; classScores: number[]; netScore: number | null };
  stockPrediction: Prediction;
  goldPrediction: Prediction;
  models: {
    taaEnabled: boolean;
    featureVersion: string;
    stock: { loaded: boolean; metadata?: Record<string, string> };
    gold: { loaded: boolean; metadata?: Record<string, string> };
  };
};
type Evaluation = {
  ticker: string;
  artifactTrainEnd: string;
  dataEnd: string;
  folds: {
    trainEnd: string;
    testStart: string;
    purgeSessions: number;
    f1Macro: number;
    mcc: number;
    majorityBaselineF1: number;
  }[];
  backtest: {
    assumptions: { feePerTurnover: number };
    metrics: Record<
      string,
      {
        totalReturn: number;
        maxDrawdown: number;
        annualVolatility: number;
        turnover: number;
      }
    >;
    curves: Record<string, { date: string; nav: number }[]>;
  };
};

const pct = (value: number) => `${(value * 100).toFixed(2)}%`;
export function ResearchDiagnostics() {
  useI18n();
  const [section, setSection] = useState<'models' | 'evaluation'>('models');
  const [models, setModels] = useState<ModelStatus | null>(null);
  const [evaluation, setEvaluation] = useState<Evaluation | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController(); setBusy(true); setError(''); setModels(null); setEvaluation(null);
    const load = async () => {
      if (section === 'models') {
        const result = await personalRequest<ModelStatus>('research/models', { signal: controller.signal });
        if (!result?.models || !result.stockPrediction || !result.goldPrediction) throw new Error('Trạng thái model chưa hợp lệ.');
        if (!controller.signal.aborted) setModels(result);
      } else {
        const result = await personalRequest<Evaluation>('research/evaluation', { signal: controller.signal });
        if (!Array.isArray(result?.folds) || !result.backtest?.curves?.BUY_HOLD) throw new Error('Báo cáo chưa hợp lệ.');
        if (!controller.signal.aborted) setEvaluation(result);
      }
    };
    load().catch(reason => { if (!controller.signal.aborted) setError(reason.message); })
      .finally(() => { if (!controller.signal.aborted) setBusy(false); });
    return () => controller.abort();
  }, [section, retry]);
  const chart = evaluation?.backtest.curves.BUY_HOLD.map((point, i) => ({
    date: point.date, BUY_HOLD: point.nav, SAA: evaluation.backtest.curves.SAA?.[i]?.nav, TAA: evaluation.backtest.curves.TAA?.[i]?.nav,
  })) ?? [];
  return <section className="space-y-6">
    <nav aria-label={t("Nghiên cứu model")} className="flex flex-wrap gap-5 border-b border-border-subtle">
      {([['models', t("Trạng thái model")], ['evaluation', t("Báo cáo kiểm chứng cũ")]] as const).map(([id, label]) =>
        <button type="button" key={id} aria-pressed={section === id} onClick={() => setSection(id)} className={`border-b-2 py-3 text-sm ${section === id ? 'border-accent-emerald text-accent-emerald font-semibold' : 'border-transparent text-text-secondary'}`}>{t(label)}</button>)}
    </nav>
    {busy && <p role="status" className="text-sm text-text-secondary">{t("Đang tải dữ liệu nghiên cứu...")}</p>}
    {error && <div><p role="alert" className="text-sm text-accent-rose">{t(error)}</p><button type="button" onClick={() => setRetry(retry + 1)} className="mt-3 text-sm text-accent-blue">{t("Thử lại")}</button></div>}
      {section === "models" && models && (
        <div className="space-y-4">
          <p className="text-sm font-semibold">
            TAA:{t(" ")}
            {t(models.models.taaEnabled
              ? t("được bật trong cấu hình")
              : t("tắt — giữ SAA; đang kiểm chứng ngoài mẫu"))}
          </p>
          <p className="text-sm">
            {t(models.stockEngine === 'shock-onnx'
              ? t("VNINDEX dùng ensemble shock_shrink chạy ONNX trực tiếp trong backend Java, kỳ hạn 20 phiên. Điểm xu hướng chưa hiệu chỉnh thành xác suất.")
              : models.stockEngine === 'native'
              ? t("VNINDEX dùng ensemble native shock_shrink, horizon 20 phiên. Điểm xu hướng chưa hiệu chỉnh thành xác suất.")
              : t("Hợp đồng ONNX: {{value0}} · 12 chỉ báo từ giá đóng cửa.", { value0: t(models.models.featureVersion) }))}
          </p>
          {(models.stockEngine === 'native' || models.stockEngine === 'shock-onnx') && models.nativeStockPrediction && (
            <div className="border-t border-border-subtle py-4 space-y-2">
              <h3 className="font-semibold">{t("Cổ phiếu VNINDEX · ensemble ")}{t(models.stockEngine === 'shock-onnx' ? 'ONNX' : 'native')}</h3>
              <p className="text-sm">
                {models.nativeStockPrediction.available
                  ? t("Ngày {{value0}} · {{value1}}: {{value2}}", { value0: t(models.nativeStockPrediction.session), value1: t(netScoreLabel(models.nativeStockPrediction.netScore)), value2: models.nativeStockPrediction.netScore == null ? 'Chưa có' : Math.abs(models.nativeStockPrediction.netScore).toFixed(3) })
                  : t("Chưa có dự báo hợp lệ. Giữ tỷ trọng chiến lược; kiểm tra dữ liệu và dịch vụ model.")}
              </p>
              {models.nativeStockPrediction.available && <p className="text-xs text-text-secondary">
                {t("Giảm / đi ngang / tăng: ")}{models.nativeStockPrediction.classScores.map(v => v.toFixed(3)).join(' / ')}{t(". Đây là score quyết định. ")}</p>}
            </div>
          )}
          {(
            [
              [t("Cổ phiếu VNINDEX"), models.stockPrediction, models.models.stock],
              [t("Vàng SJC"), models.goldPrediction, models.models.gold],
            ] as const
          ).filter(([name]) => !['native', 'shock-onnx'].includes(models.stockEngine ?? '') || name !== 'Cổ phiếu VNINDEX').map(([name, prediction, model]) => (
            <div
              className="border-t border-border-subtle py-4 space-y-2"
              key={name}
            >
              <h3 className="font-semibold">{t(name)}</h3>
              <p className="text-sm break-words">
                {t(prediction.regimeName.startsWith("UNAVAILABLE")
                  ? t("Giữ SAA — chưa có dự báo ML hợp lệ")
                  : t("{{value0}} · Điểm của lớp: {{value1}}", { value0: t(prediction.regimeName), value1: pct(prediction.confidence) }))}
              </p>
              <p className="text-xs text-text-secondary break-words">
                {t(prediction.regimeName)} · Model{t(" ")}
                {t(model.loaded ? t("đã nạp") : t("chưa nạp"))} {t(" · Tài sản huấn luyện:")}{t(" ")}
                {t(model.metadata?.ticker ?? t("không rõ"))} {t(" · Kết thúc train:")}{t(" ")}
                {t(model.metadata?.train_end ?? t("không rõ"))}
              </p>
            </div>
          ))}
          <p className="text-sm text-text-secondary">
            {t("Model GC quốc tế bị chặn với danh mục SJC/VND. Thiếu dữ liệu, sai schema hoặc lỗi suy luận đều không phát sinh tín hiệu chiến thuật. ")}</p>
        </div>
      )}
      {section === "evaluation" && evaluation && (
        <div className="space-y-5">
          <p className="text-sm text-text-secondary">
            {t("Đây là báo cáo của model ONNX cũ. Các số liệu này không đánh giá model thị trường đang chạy hoặc model xếp hạng cổ phiếu và ETF. ")}</p>
          <p className="text-sm">
            {t(evaluation.ticker)} {t(" · Dữ liệu đến ")}{t(evaluation.dataEnd)} {t(" · Artifact huấn luyện đến ")}{t(evaluation.artifactTrainEnd)}{t(". Mỗi fold loại 20 mẫu sát ranh giới để tránh nhãn tương lai chồng lên tập kiểm tra. ")}</p>
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <caption className="sr-only">
                {t("Đánh giá walk-forward ngoài mẫu ")}</caption>
              <thead>
                <tr>
                  <th className="py-2">{t("Train đến")}</th>
                  <th>{t("Test từ")}</th>
                  <th>F1 macro</th>
                  <th>Baseline</th>
                  <th>MCC</th>
                </tr>
              </thead>
              <tbody>
                {evaluation.folds.map((f) => (
                  <tr
                    className="border-t border-border-subtle"
                    key={f.testStart}
                  >
                    <td className="py-2 whitespace-nowrap">{t(f.trainEnd)}</td>
                    <td>{t(f.testStart)}</td>
                    <td>{f.f1Macro.toFixed(3)}</td>
                    <td>{f.majorityBaselineF1.toFixed(3)}</td>
                    <td>{f.mcc.toFixed(3)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="h-72" aria-label={t("Tăng trưởng vốn backtest ngoài mẫu")}>
            <ResponsiveContainer>
              <LineChart data={chart}>
                <XAxis dataKey="date" minTickGap={70} />
                <YAxis />
                <Tooltip />
                <Legend />
                {["BUY_HOLD", "SAA", "TAA"].map((key, i) => (
                  <Line
                    key={key}
                    dataKey={key}
                    stroke={["#64748b", "#2563eb", "#059669"][i]}
                    dot={false}
                    isAnimationActive={false}
                  />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <caption className="sr-only">
                {t("Kết quả chiến lược sau chi phí ")}</caption>
              <thead>
                <tr>
                  <th className="py-2">{t("Chiến lược")}</th>
                  <th>{t("Lợi suất")}</th>
                  <th>Drawdown</th>
                  <th>Turnover</th>
                </tr>
              </thead>
              <tbody>
                {Object.entries(evaluation.backtest.metrics).map(
                  ([name, m]) => (
                    <tr key={name} className="border-t border-border-subtle">
                      <td className="py-2">{t(name)}</td>
                      <td>{pct(m.totalReturn)}</td>
                      <td>{pct(m.maxDrawdown)}</td>
                      <td>{m.turnover.toFixed(2)}{t("×")}</td>
                    </tr>
                  ),
                )}
              </tbody>
            </table>
          </div>
          <p className="text-sm text-text-secondary">
            {t("Mô phỏng cổ phiếu/tiền mặt: SAA 35% cổ phiếu, TAA dịch tối đa 15 điểm %. Tín hiệu từ giá đóng cửa đầu kỳ áp dụng cho khoảng giá kế tiếp. Phí ")}{pct(evaluation.backtest.assumptions.feePerTurnover)} {t(" trên turnover; tiền mặt lãi 0%; chưa tính trượt giá, thuế hay vàng. VNINDEX là chỉ số đại diện, không phải mã đặt lệnh. Đây là kiểm chứng nghiên cứu, chưa đồng nhất toàn bộ engine giao dịch thực tế. ")}</p>
        </div>
      )}

  </section>;
}

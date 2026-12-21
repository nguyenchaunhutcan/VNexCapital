import type { MlPredictionInfo } from '../types';

export function forecastHorizonLabel(sessions: number, language = 'vi'): string {
  if (language === 'en') return ({ 20: '1 month', 60: '3 months', 120: '6 months' } as Record<number, string>)[sessions] ?? `${sessions} sessions`;
  return ({ 20: '1 tháng', 60: '3 tháng', 120: '6 tháng' } as Record<number, string>)[sessions] ?? `${sessions} phiên`;
}

export function regimeLabel(prediction?: MlPredictionInfo, language = 'vi'): string {
  if (!prediction) return language === 'en' ? 'No forecast yet' : 'Chưa có dự báo';
  if (prediction.nativeForecast) {
    if (!prediction.nativeForecast.available) return language === 'en' ? 'No valid forecast yet' : 'Chưa có dự báo hợp lệ';
    const horizon = prediction.horizonSessions ?? 20;
    if (language === 'en') return `${prediction.signal === 1 ? 'Upward bias' : prediction.signal === -1 ? 'Downward bias' : 'Sideways'} · ${forecastHorizonLabel(horizon, language)}`;
    return `${prediction.signal === 1 ? 'Nghiêng tăng' : prediction.signal === -1 ? 'Nghiêng giảm' : 'Đi ngang'} · ${forecastHorizonLabel(horizon)}`;
  }
  return prediction.regimeName.startsWith('UNAVAILABLE') ? 'Chưa có dự báo hợp lệ' : prediction.regimeName;
}

export function regimeScore(prediction?: MlPredictionInfo): string {
  if (!prediction) return 'Chưa có';
  const native = prediction.nativeForecast;
  if (native) {
    if (!native.available || native.netScore == null) return 'Chưa có';
    const magnitude = Math.abs(native.netScore);
    return magnitude > 0 && magnitude < 0.001 ? '<0.001' : magnitude.toFixed(3);
  }
  return prediction.regimeName.startsWith('UNAVAILABLE') ? 'Chưa có' : `${(prediction.confidence * 100).toFixed(0)}%`;
}

export function netScoreLabel(score?: number | null): string {
  if (score == null || !Number.isFinite(score)) return 'Điểm xu hướng';
  return score > 0 ? 'Điểm tăng' : score < 0 ? 'Điểm giảm' : 'Điểm cân bằng';
}

export function regimeScoreLabel(prediction?: MlPredictionInfo): string {
  if (!prediction?.nativeForecast) return 'Độ tin cậy';
  return netScoreLabel(prediction.nativeForecast.available ? prediction.nativeForecast.netScore : null);
}

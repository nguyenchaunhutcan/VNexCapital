import { apiFetch } from './http';

type MarketForecast = { available: boolean; status: string; session: string | null; classScores: number[]; modelId: string };
export type MarketSignal = {
 available: boolean; status: string; session: string | null; action: string; tier: string;
 margin: number | null; certainty: number | null; conviction: number | null; aligned: boolean;
 reasons: string[]; t20: MarketForecast | null; t60: MarketForecast | null; policyVersion: string;
};
export type RankedStock = { rank: number; ticker: string; upScore: number; alphaScore: number; rankScore: number; medianTradedValue: number; liquid: boolean; selected: boolean };
export type TopDownRanking = {
 available: boolean; status: string; session: string | null; horizonSessions: number; modelId: string; modelCutoff: string;
 universeCount: number; eligibleCount: number; excludedTickers: string[]; action: string; reasons: string[];
 market: MarketSignal; rows: RankedStock[]; selectedTickers: string[]; evaluationStatus: string; modelSha256: string;
};
export async function getTopDownRanking(signal?: AbortSignal): Promise<TopDownRanking> {
 const response = await apiFetch('/api/v1/research/top-down/ranking', { signal, cache: 'no-store' });
 const payload = await response.json();
 if (!response.ok || !payload.data) throw new Error(payload.message || 'Chưa tải được tín hiệu. Vui lòng thử lại.');
 return payload.data;
}

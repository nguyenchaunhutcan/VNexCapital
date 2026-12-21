/** Browser-local preferences only; never shared between account IDs. */
export function watchlistKey(userId?: number | string) {
  return `equifolio_watchlist_v2:${userId == null ? 'guest' : userId}`;
}
export function parseWatchlist(raw: string | null): string[] {
  try {
    const value: unknown = JSON.parse(raw ?? '[]');
    if (!Array.isArray(value)) return [];
    return [...new Set(value.filter((v): v is string => typeof v === 'string' && /^[A-Z0-9]{2,12}$/.test(v)))].slice(0, 50);
  } catch { return []; }
}
export function searchStock(text: string) {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().trim();
}

type MoverQuote = { ticker: string; price: number; tradeDate: string; changeRatio?: number | null };
type MoverMember = { ticker: string; latest_date: string | null };

/** Highlight a verified basket with chart history, never whole-exchange percentage outliers. */
export function selectMarketMovers<T extends MoverQuote>(quotes: readonly T[], members: readonly MoverMember[], visible: ReadonlySet<string>): T[] {
  const validSession = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value);
  const validQuote = (quote: T) => Number.isFinite(quote.price) && quote.price > 0 && validSession(quote.tradeDate);
  const latestSession = quotes.reduce((latest, quote) => validQuote(quote) && quote.tradeDate > latest ? quote.tradeDate : latest, '');
  const eligible = new Set(members.filter(member => member.latest_date != null && validSession(member.latest_date)).map(member => member.ticker));
  return quotes.filter(quote => validQuote(quote) && quote.tradeDate === latestSession && eligible.has(quote.ticker) && visible.has(quote.ticker)
    && quote.changeRatio != null && Number.isFinite(quote.changeRatio) && quote.changeRatio !== 0)
    .sort((a, b) => Math.abs(b.changeRatio!) - Math.abs(a.changeRatio!) || a.ticker.localeCompare(b.ticker)).slice(0, 3);
}

import type { PortfolioValuation } from '../types';

/** Zero-capital accounts can explore, but cannot produce a funded allocation plan. */
export function hasPortfolioCapital(valuation?: PortfolioValuation | null): boolean {
  return !!valuation && Number.isFinite(valuation.totalNetWorth) && valuation.totalNetWorth > 0;
}

/** Preserve the server's existing survey/allocation/review/finish bit protocol. */
export function investmentJourneyState(valuation: PortfolioValuation | null | undefined, steps: number) {
  const assets = hasPortfolioCapital(valuation);
  const survey = assets && (steps & 1) !== 0;
  const allocation = survey && (steps & 2) !== 0;
  const review = allocation && (steps & 12) === 12;
  const done = [assets, survey, allocation, review];
  const completedCount = done.filter(Boolean).length;
  return { done, completedCount, nextStep: completedCount + 1, completed: review };
}

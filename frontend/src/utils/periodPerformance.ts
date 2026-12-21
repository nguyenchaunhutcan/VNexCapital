/** Returns are percentages from the same flow-adjusted series displayed in the chart. */
export function periodPerformance(points: ReadonlyArray<{ date: string; navReturn: number }>, yearRange?: readonly [number, number]) {
  if (points.length < 2) return null;
  const dates = points.map(point => Date.parse(point.date));
  const growth = points.map(point => 1 + point.navReturn / 100);
  if (dates.some((date, i) => !Number.isFinite(date) || (i > 0 && date <= dates[i - 1]))
      || growth.some(value => !Number.isFinite(value) || value < 0) || growth[0] <= 0) return null;
  const days = (dates[dates.length - 1] - dates[0]) / 86_400_000;
  const factor = growth[growth.length - 1] / growth[0];
  // A calendar-year chart may start/end on a non-trading day. Accept only
  // a requested full-year window with observations within a week of both edges.
  const day = 86_400_000;
  const windowDays = yearRange ? (yearRange[1] - yearRange[0]) / day : 0;
  const coversCalendarYear = !!yearRange && windowDays >= 365 && windowDays <= 366
    && dates[0] >= yearRange[0] && dates[0] <= yearRange[0] + 7 * day
    && dates[dates.length - 1] <= yearRange[1] && dates[dates.length - 1] >= yearRange[1] - 7 * day;
  const annual = Math.expm1(Math.log(factor) * 365.25 / days);
  let peak = growth[0], drawdown = 0;
  for (const value of growth) {
    peak = Math.max(peak, value);
    drawdown = Math.max(drawdown, 1 - value / peak);
  }
  return {
    totalReturn: factor - 1,
    // A few days of fees or price movement must not read as a full-year result.
    annualReturn: (days >= 365 || coversCalendarYear) && Number.isFinite(annual) ? annual : null,
    maxDrawdown: drawdown,
  };
}

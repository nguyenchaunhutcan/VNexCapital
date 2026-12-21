# Annual-return boundary fix — 2026-11-02

The 1Y overview window started on Sunday 2025-11-02, while the first available observation was Monday 2025-11-03. The strict 365-observation-day check suppressed annualized return for that selected calendar year.

The overview now passes its explicit 1Y date window to periodPerformance. A 365–366-day requested window permits observations within seven days of either edge. Annualization still uses actual observation dates. Short histories and shorter selected windows remain unavailable. Updated Vietnamese/English empty-state copy clarifies that the selected period is too short; the annualization tooltip documents the boundary rule.

Validation: TypeScript/Vite build; 38 UI tests and 8 i18n tests. Added regressions for weekend boundaries, leap years, recent portfolios, missing trailing coverage, and short selected windows. Browser checks cover the integrated 1Y display and insufficient recent history, with all API writes blocked.

GitNexus index refreshed. periodPerformance and PerformanceDetails: LOW impact, direct chain to OverviewTab. OverviewTab dynamic caller checked in App source. Full working-tree detect_changes includes preexisting unrelated modifications; no commit created.

Frontend image: `equifolio-frontend:year-boundary-20261102`.
App entry: `/assets/app-BnE0QnTk.js`.
Rollback: `equifolio-frontend:before-year-boundary-20261102`.
Backend and database were not restarted.

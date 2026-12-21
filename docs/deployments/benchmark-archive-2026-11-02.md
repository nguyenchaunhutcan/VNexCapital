# Full-history VN-Index comparison restored — 2026-11-02

ALL portfolio history began in 2020, but BenchmarkStore.publish replaced its shared generation with the DNSE synchronization window (about 900 days). The frontend correctly hid the comparison because earlier portfolio observations had no benchmark.

Benchmark publication now merges the existing archive with incoming observed closes under its advisory lock. Incoming values can correct existing dates; older dates are retained. Prices are normalized for stable checksums. No fabricated history, portfolio-return calculations or missing-data checks were introduced.

`scripts/backfill_vnindex_benchmark.py` atomically published 1,670 verified observed DNSE closes from 2020-01-02 through 2026-10-30, keeping existing live quotes on overlaps and marking prepared performance dirty. Archive checksum: 4f616bba6bf3320dce749ed9e902cfba24e0e77f4f25b444a5506aa448930725. Subsequent startup synchronization retained the 2020 boundary; the worker cleared its dirty queue.

Validation: eight targeted Java tests and a PostgreSQL integration test in a temporary isolated schema passed. Live account demo_balanced_extended: 1,667 portfolio points, every VN-Index observation positive, ALL comparison line/legend visible, benchmark starts at 966.67. No financial records or existing quotes were overwritten by the backfill. Live market jobs continue updating recent dates.

Backend image: equifolio-backend:benchmark-archive-20261102. Additive /app/benchmark-history.jar preserves prior charts/knowledge and i18n overlays. Rollback image: equifolio-backend:before-benchmark-archive-20261102. Frontend unchanged. GitNexus impact was UNKNOWN for the exact publish symbol; callers verified directly in DnseMarketDataService and prepared-performance tests. detect_changes includes prior working-tree changes; no commit made.

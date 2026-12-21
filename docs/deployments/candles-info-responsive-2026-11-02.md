# Market candles, responsive workspace and saved information — 2026-11-02

VN-Index now uses StockPriceChart with default candlesticks, an explicit Candlestick/Price line switch, a six-month default and MA20/50/200 plus RSI. Existing individual-stock candles remain default. Tooltip/axis units distinguish index points from stock currency. DnseMarketDataService includes observed valid open/high/low in its existing summary; missing or inconsistent OHLC is omitted rather than synthesized. Close-only sources, including the existing gold series, retain their line fallback.

Overview and advisor use the available content width at large viewport sizes/browser zoom. Overview's allocation sidebar stacks until the XL breakpoint. Advisor conversation height follows the viewport without a fixed maximum, and individual messages retain a readable maximum measure. Mobile input stays within the viewport.

The advisor library is now labeled “Your information”, accepts only name/content, and supplies a private internal metadata source. Removed the source input and library source row. Existing documents remain accessible. Name and text are indexed together for new/re-saved information; existing indexed content is preserved. Private owner filters remain unchanged.

Validation:
- 17 targeted backend tests, 25 frontend security tests, 38 UI tests, 8 i18n tests passed; TypeScript/Vite production build passed.
- Playwright on preview and live: default index candles, switching to line and back; overview/advisor at 390/1440/2560 widths; no page horizontal overflow; visible chat input; name/content-only submission; English labels.
- Live summary includes valid OHLC for all 613 index bars when checked.
- Live RAG test saved meaningful demo information “Kế hoạch cân bằng CB2020” under account 13, found it with title-only query CB2020, and received an AI answer with the correct demo username and VND 2 billion initial capital, citing that saved information.
- Current retrieval is FULL_TEXT; no embedding provider/model is configured. HYBRID_RRF support exists but was not activated. Generation mode was AI in the live test.

Deployment:
- Frontend: equifolio-frontend:candles-info-20261102; entry /assets/app-CIzgCPdh.js.
- Backend: equifolio-backend:candles-info-v2-20261102. Small overlay /app/charts-knowledge.jar includes DnseMarketDataService, KnowledgeService plus its records, and KnowledgeDocumentPolicy. Existing i18n overlay preserved. The initial live ingest test exposed the missing policy class in the first packaging attempt; v2 includes it and the complete live test passed.
- Rollbacks: equifolio-frontend:before-candles-info-20261102 and equifolio-backend:before-candles-info-20261102.
- No database migrations, database restart or changes to existing documents/financial records. The meaningful demo note remains saved for the user to inspect.

GitNexus refreshed before edits. Frontend chart/library changes LOW; syncVNIndex and ingest report CRITICAL through their common backend callers and were restricted to additive OHLC/index content respectively. Dynamic React callers verified in App source; some reported cross-language callers were spurious. Full working-tree detect_changes reviewed and includes preexisting broad changes. No commit created.

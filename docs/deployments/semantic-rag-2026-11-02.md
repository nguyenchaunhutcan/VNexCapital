# Semantic retrieval enabled — 2026-11-02

Enabled Gemini document/query embeddings at 1,536 dimensions, combined with existing PostgreSQL full-text retrieval through reciprocal rank fusion. KnowledgeService now supports both its previous OpenAI-compatible contract and the Gemini embedContent contract. Gemini uses RETRIEVAL_DOCUMENT for title plus chunk and RETRIEVAL_QUERY for questions, with explicit outputDimensionality=1536. Embeddings are validated and normalized before storage/search. Provider failure still produces the explicit FULL_TEXT_EMBEDDING_UNAVAILABLE fallback.

Local deployment configuration enables EMBEDDING_PROVIDER=gemini, EMBEDDING_MODEL=gemini-embedding-001 and its embedContent URL. The embedding credential falls back to the existing Gemini API key; no credentials were copied into source or logs. application.yml documents the provider setting; the runtime overlay also reads EMBEDDING_PROVIDER directly.

`scripts/reembed_knowledge.py --apply` generated vectors for all 23 existing chunks. Only embeddings, embedding-model metadata and the title/content search index changed. Document contents and owner metadata were preserved with optimistic guards against concurrent edits. The tool previews by default and skips chunks already embedded by this model.

Validation:
- Existing API credential successfully produced a 1,536-dimensional embedding before enabling it.
- Nine targeted tests passed, including the Gemini HTTP payload, query/document tasks, dimension and norm checks, admission validation, title indexing and advisor behavior.
- Live status reports HYBRID_RRF, model gemini-embedding-001, dimensions 1536, privateDocuments=true.
- In demo account 13, added an explicitly illustrative note “Ví dụ demo về khoản đệm”. Query “Lỡ bị sa thải thì sao?” retrieved it via HYBRID_RRF. PostgreSQL confirms its full-text index does NOT match `lo | bi | sa | thai` (lexical_match=false), proving retrieval did not rely on matching keywords. AI chat also returned the note in its citations with retrievalStatus HYBRID_RRF.
- After the illustrative note, all 24/24 chunks have embeddings. Shared system notes remain shared and private owner filters remain in both full-text and vector branches.
- Prior full-history VN-Index fix remains intact: benchmark still begins 2020-01-02 after backend restart.

Backend image: equifolio-backend:semantic-rag-20261102. Additive /app/semantic-knowledge.jar preserves benchmark, charts/knowledge and i18n overlays. Rollback image: equifolio-backend:before-semantic-rag-20261102; disable the embedding URL as well when rolling back to the previous OpenAI-only adapter. No frontend change, database migration or database restart.

GitNexus index refreshed and impact attempted for embed/search/ingest; exact methods unresolved (UNKNOWN). Callers checked in KnowledgeController and CopilotService before editing. Full working-tree detect_changes reviewed; unrelated prior modifications remain. No commit made.

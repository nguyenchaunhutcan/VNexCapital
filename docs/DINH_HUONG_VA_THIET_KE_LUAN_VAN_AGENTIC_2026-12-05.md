# ĐỊNH HƯỚNG ĐỀ TÀI & ĐẶC TẢ KIẾN TRÚC LUẬN VĂN TỐT NGHIỆP KỸ THUẬT PHẦN MỀM

> **Ngày lập:** 05/12/2026  
> **Đối tượng thực hiện:** 01 sinh viên (quỹ thời gian dự kiến: 14–15 tuần / 1 học kỳ)  
> **Nền tảng kế thừa:** Đồ án Niên luận chuyên ngành `CT250H` (*EquiFolio / VNxCapital*)  
> **Trọng tâm định vị:** Cân bằng **50% Nghiên cứu AI Đa tác tử & Định lượng (Agentic AI, XAI, Episodic Memory)** và **50% Kỹ thuật Phần mềm Chuyên sâu (Polyglot Architecture, ACID Double-Entry Ledger, Zero-Trust Verification)**

---

## MỤC LỤC

1. [Chẩn đoán Hiện trạng Đồ án Niên luận & Bài toán Nâng cấp](#1-chẩn-đoán-hiện-trạng-đồ-án-niên-luận--bài-toán-nâng-cấp)
2. [Định vị Đề tài Luận văn, Điểm mới & Cơ sở Khoa học](#2-định-vị-đề-tài-luận-văn-điểm-mới--cơ-sở-khoa-học)
3. [Kiến trúc Tổng thể: Polyglot 2-Service & Cô lập Quyền Schema Zero-Trust](#3-kiến-trúc-tổng-thể-polyglot-2-service--cô-lập-quyền-schema-zero-trust)
4. [Thiết kế Đồ thị Đa Tác tử với Supervisor Orchestrator (`LangGraph`)](#4-thiết-kế-đồ-thị-đa-tác-tử-với-supervisor-orchestrator-langgraph)
5. [Cơ chế Ký ức Phản tư & Tự Kiểm điểm sau `T+20` (`Post-Mortem Episodic Memory`)](#5-cơ-chế-ký-ức-phản-tư--tự-kiểm-điểm-sau-t20-post-mortem-episodic-memory)
6. [Chốt chặn Kiểm chứng Tất định Zero-Trust (`Deterministic Guardrail Verifier`)](#6-chốt-chặn-kiểm-chứng-tất-định-zero-trust-deterministic-guardrail-verifier)
7. [Thiết kế Cơ sở Dữ liệu Mở rộng & Hợp đồng API / SSE Nội bộ](#7-thiết-kế-cơ-sở-dữ-liệu-mở-rộng--hợp-đồng-api--sse-nội-bộ)
8. [Phương pháp Thực nghiệm & Bộ Chỉ số Đánh giá Bảo vệ Luận văn](#8-phương-pháp-thực-nghiệm--bộ-chỉ-số-đánh-giá-bảo-vệ-luận-văn)
9. [Lộ trình Triển khai 14 Tuần (Quy mô 01 Sinh viên)](#9-lộ-trình-triển-khai-14-tuần-quy-mô-01-sinh-viên)

---

## 1. Chẩn đoán Hiện trạng Đồ án Niên luận & Bài toán Nâng cấp

### 1.1. Tài sản kỹ thuật sẵn có cần kế thừa (~65% nền tảng)
Từ kho mã hiện tại, các thành phần đã hoàn thiện tốt và có giá trị tái sử dụng trực tiếp gồm:
- **Lõi Sổ cái kép ACID (`backend/.../ledger`):** Quản lý tài khoản tiền mặt, cổ phiếu, vàng SJC, sổ tiết kiệm có kiểm soát bất biến kế toán $\sum \text{Debit} - \sum \text{Credit} = 0$ trên PostgreSQL 16.
- **Mô hình Học máy Dự báo Chuyển pha VN-Index (`T+20`) & Chọn lọc Đặc trưng:** Quy trình `Purged Walk-Forward`, rút gọn đặc trưng `Boruta + mRMR` (75 đặc trưng cốt lõi) và nhúng suy luận `ONNX Runtime` trong JVM dưới $3\text{ ms}$.
- **Đồ thị Tác động Tin tức – Đặc trưng (`ml/build_news_feature_impact_graph.py`):** Đã khai thác 15.665 bài báo tài chính VNDirect, xác lập Top 25 đặc trưng `TreeSHAP` và 41 liên kết nhân quả Granger / Event Study có ý nghĩa thống kê.
- **Hạ tầng Tìm kiếm Lai (`PostgreSQL 16 + pgvector + FTS`):** Đã có sẵn cấu hình HNSW vector index và GIN full-text index.

### 1.2. Bốn điểm đứt gãy hiện tại khiến dự án chưa đủ tầm Luận văn tốt nghiệp
1. **Đứt mạch giữa Nghiên cứu ML và Ứng dụng Quản lý Tài sản:** Ở niên luận, phần báo cáo học thuật chỉ đóng khung vào dự báo chỉ số chung `VN-Index T+20`, trong khi ứng dụng web quản lý danh mục cá nhân đứng tách biệt như bối cảnh phụ.
2. **Tầng Copilot còn sơ khai (`CopilotService.java`):** Mới dừng ở mức ghép cứng chuỗi dữ liệu vào một câu lệnh đơn (*Single-Shot Prompt Stuffing*) rồi gọi HTTP Gemini API; chưa có khả năng tự lập kế hoạch gọi công cụ (*Agentic Tool-Calling*), chưa kết nối trực tiếp với giải thích `SHAP` và đồ thị tin tức của phiên hiện tại.
3. **Điểm mù ở pha Thị trường Giảm (*Bear Market*) và thiếu cơ chế rút kinh nghiệm:** Mô hình `shock_shrink` có `Recall` lớp Giảm còn thấp (`26,92%`), đồng thời hệ thống chỉ phát dự báo một chiều mà chưa tự đối chiếu lại kết quả thực tế sau 20 phiên để tự hiệu chỉnh nhận định.
4. **Rủi ro từ các nhánh phụ kém hiệu quả:** Mô hình phân loại nhị phân từng mã cổ phiếu lẻ (`AUC = 0,524`) và dự báo kỳ hạn dài `T+60 / T+120` (`Macro-F1 ~ 30%–34%`) chưa đạt ngưỡng tin cậy sử dụng thực tế.

### 1.3. Nguyên tắc cắt gọn phạm vi (YAGNI) để không quá tải
- **Cắt bỏ dứt khoát:** Không đưa mô hình đoán tăng/giảm nhị phân từng mã lẻ và kỳ hạn `T+60/T+120` vào luận văn; không làm đặt lệnh thật qua API công ty chứng khoán (tránh rủi ro pháp lý); không xé vụn nghiệp vụ CRUD thành 5–6 microservices nhỏ lẻ gây mâu thuẫn với tính toàn vẹn ACID của Sổ cái kép.
- **Tập trung toàn lực vào 01 trục xuyên suốt:** Khép kín vòng lặp từ **Tín hiệu ML & Đồ thị Tin tức/SHAP** $\rightarrow$ **Hội đồng Đa tác tử có Điều phối (`Orchestrator`)** $\rightarrow$ **Chốt chặn Kiểm chứng Số học Zero-Trust** $\rightarrow$ **Ghi nhận Sổ cái kép (`Human-in-the-Loop`)** $\rightarrow$ **Tự kiểm điểm Ký ức sau `T+20` phiên**.

---

## 2. Định vị Đề tài Luận văn, Điểm mới & Cơ sở Khoa học

### 2.1. Đề xuất Tên Đề tài Luận văn Tốt nghiệp

- **Phương án A (Chuẩn mực KTPM + AI, khuyên dùng nhất):**
  > **Tiếng Việt:** *Xây dựng hệ thống cố vấn danh mục đầu tư đa tác tử giải thích được kết hợp mô hình dự báo chuyển pha, ký ức phản tư và cơ chế kiểm chứng Zero-Trust*  
  > **Tiếng Anh:** *An Explainable Multi-Agent Investment Advisory System with Regime Forecasting, Episodic Reflection Memory, and Zero-Trust Verification*

- **Phương án B (Nhấn mạnh kiến trúc phần mềm & điều phối tác tử):**
  > **Tiếng Việt:** *Thiết kế và triển khai nền tảng quản trị tài sản cá nhân tích hợp hội đồng tác tử AI có điều phối, giải thích nhân quả XAI và sổ cái kép an toàn*

### 2.2. Bảng cân đối hàm lượng Khoa học & Kỹ thuật Phần mềm (50/50)

| Trụ cột đánh giá | Đóng góp trong Luận văn | Giá trị bảo vệ trước Hội đồng |
| :--- | :--- | :--- |
| **Nghiên cứu AI & Định lượng (50%)** | 1. Kiến trúc **Supervisor Orchestrator + Bull/Bear Debate** giải quyết thiên lệch bỏ sót nhịp giảm của mô hình ML đơn thuần.<br>2. Tích hợp trực tuyến **TreeSHAP + Đồ thị truyền dẫn Tin tức** làm căn cứ lập luận có thể giải thích (*XAI-Grounded Reasoning*).<br>3. Cơ chế **Ký ức Phản tư `T+20` (`Post-Mortem Episodic Memory`)** tự rút bài học khi nhãn tương lai trưởng thành mà không cần huấn luyện lại LLM. | Trả lời triệt để câu hỏi *"Đề tài có đóng góp phương pháp gì vượt lên việc gọi API LLM thông thường?"* và có bảng thực nghiệm **Ablation Study** chứng minh rõ ràng. |
| **Kỹ thuật Phần mềm Hệ thống (50%)** | 1. Kiến trúc **Polyglot 2-Service** (`Java Spring Boot Core` + `Python LangGraph Engine`) phân tách tải tính toán hợp lý.<br>2. **Cô lập quyền CSDL theo Schema** đảm bảo AI không bao giờ tự ý sửa Sổ cái tiền.<br>3. **Deterministic Guardrail Verifier** kiểm tra bất biến số học, lô chẵn `100` cp sàn HOSE, sức mua `T+2.5` và luồng `SSE Streaming` thời gian thực. | Đáp ứng trọn vẹn chuẩn ngành KTPM: tính toàn vẹn giao dịch ACID, an toàn bảo mật Zero-Trust, khả năng mở rộng, kiểm thử tự động và giám sát lỗi. |

### 2.3. Các công trình khoa học quốc tế làm cơ sở lý thuyết
1. **Kiến trúc Hội đồng Đầu tư Đa tác tử & Tranh biện Bull/Bear:** Y. Xiao et al. (2024), *"TradingAgents: Multi-Agents LLM Financial Trading Framework"*, arXiv:2412.20138.
2. **Bộ nhớ Phân tầng & Tự Phản tư Tài chính:** Y. Yu et al. (2024), *"FinMem: A Performance-Enhanced LLM Trading Agent with Layered Memory and Character Design"*, AAAI Symposium; và Y. Yu et al. (2024), *"FinCon: A Synthesized LLM Multi-Agent System with Conceptual Verbal Reinforcement for Enhanced Financial Decision Making"*, NeurIPS 2024.
3. **Học Phản tư qua Ngôn ngữ không cần cập nhật trọng số:** N. Shinn et al. (2023), *"Reflexion: Language Agents with Verbal Reinforcement Learning"*, NeurIPS 2023.
4. **Giải thích Mô hình Cây & Kiểm định Tài chính:** S. M. Lundberg & S.-I. Lee (2017), *"A Unified Approach to Interpreting Model Predictions (SHAP)"*, NeurIPS 2017; M. López de Prado (2018), *"Advances in Financial Machine Learning"*, Wiley.

---

## 3. Kiến trúc Tổng thể: Polyglot 2-Service & Cô lập Quyền Schema Zero-Trust

### 3.1. Lý do kiến trúc (Architectural Decision Record)
Thay vì tách hệ thống thành nhiều microservice CRUD nhỏ lẻ gây phát sinh bài toán giao dịch phân tán (*Distributed Saga*) làm suy yếu tính toàn vẹn ACID của Sổ cái kép, hệ thống áp dụng mẫu kiến trúc **Polyglot Workload Separation** gồm đúng **02 dịch vụ thực thi độc lập**:

1. **`equifolio-core` (`Java 21 + Spring Boot 3` — System of Record & Policy Gatekeeper):**
   - Đảm nhiệm toàn bộ xác thực JWT/CSRF, Sổ cái kép ACID (`accounts`, `transactions`, `entries`), định giá danh mục (`NAV`), quản lý sổ tiết kiệm lãi kép, suy luận `ONNX` độ trễ thấp và thuật toán quy đổi khối lượng lô chẵn sàn HOSE.
   - Đóng vai trò **Chốt chặn Chính sách (Zero-Trust Gate)**: Cung cấp API nội bộ chỉ-đọc cho phía Agent lấy dữ liệu danh mục thật và nhận `ActionProposal` từ Agent để kiểm chứng số học trước khi lưu thành bản nháp chờ người dùng ký duyệt.
2. **`equifolio-agent` (`Python 3.11 + FastAPI + LangGraph` — Cognitive Reasoning & XAI Service):**
   - Vận hành đồ thị tác tử có trạng thái (`Stateful Multi-Agent Graph`) do **Supervisor Orchestrator** điều phối.
   - Trực tiếp tính toán giải thích `TreeSHAP` phiên mới nhất, đối chiếu **Đồ thị nhân quả Tin tức – Đặc trưng**, truy xuất ký ức `pgvector` và chạy tác vụ định kỳ **Tự kiểm điểm sau `T+20` phiên (`Post-Mortem Worker`)**.

### 3.2. Sơ đồ Kiến trúc Hệ thống

```mermaid
flowchart TD
    UI["React SPA Client\n(Portfolio Dashboard + Live Committee SSE UI)"]

    subgraph Core["Khối 1: equifolio-core (Java 21 / Spring Boot 3)"]
        Auth["Security & Rate Limit Layer"]
        Ledger["ACID Double-Entry Ledger\n& NAV Valuation"]
        Onnx["Embedded ONNX Runtime\n& HOSE Lot-100 Optimizer"]
        Verifier["Deterministic Guardrail Verifier\n& HITL Proposal Gate"]
    end

    subgraph AgentEngine["Khối 2: equifolio-agent (Python 3.11 / FastAPI + LangGraph)"]
        Orch["Supervisor Orchestrator\n(Dynamic Planning & Synthesis)"]
        XaiAgent["Macro & XAI Analyst Agent\n(TreeSHAP + News Causal Graph)"]
        Debate["Bull vs. Bear Debate Agents\n(Adversarial Risk Discovery)"]
        QuantAgent["Quant Strategist Agent\n(Deterministic Tool Caller)"]
        Reflect["Post-Mortem Worker\n(T+20 Episodic Reflection)"]
    end

    subgraph DB["PostgreSQL 16 + pgvector + Full-Text Search"]
        PublicSchema[("Schema: public\n(Độc quyền Ghi bởi Java Core)\nusers, accounts, entries, market_prices")]
        AgentSchema[("Schema: agent\n(Độc quyền Ghi bởi Python Agent)\ndecision_episodes, reflection_lessons,\nshap_snapshots, news_causal_edges")]
    end

    UI -->|"REST API (Giao dịch, Phê duyệt HITL)"| Auth
    UI -->|"SSE Stream (Luồng họp Hội đồng AI)"| Auth
    Auth --> Ledger
    Auth --> Verifier
    Auth -->|"Internal Proxy + Context Token"| Orch

    Orch --> XaiAgent
    Orch --> Debate
    Orch --> QuantAgent
    QuantAgent -->|"Read State & Dry-Run Rebalance RPC"| Onnx
    Orch -->|"Submit Structured Response + Proposal"| Verifier
    Verifier -->|"Reject with Error Code (Max 2 Loops)"| Orch

    Ledger -->|"ACID Read/Write"| PublicSchema
    Onnx -->|"Read Prices"| PublicSchema
    XaiAgent -->|"Read-Only Mirror"| PublicSchema
    XaiAgent -->|"Read/Write XAI"| AgentSchema
    Debate -->|"Hybrid Search Lessons"| AgentSchema
    Reflect -->|"Audit Matured T+20 Episodes"| AgentSchema
```

### 3.3. Cơ chế Cô lập Quyền CSDL (`Schema-Level Privilege Isolation`)
- User CSDL `equifolio_core_app` (Java): Toàn quyền `SELECT, INSERT, UPDATE` trên schema `public`; quyền `SELECT` trên schema `agent`.
- User CSDL `equifolio_agent_worker` (Python): Toàn quyền `SELECT, INSERT, UPDATE` trên schema `agent`; **chỉ có quyền `SELECT` trên các View an toàn của schema `public`** (không đọc được password hash/token và tuyệt đối không thể ghi thẳng vào `entries` hay `transactions`).

---

## 4. Thiết kế Đồ thị Đa Tác tử với Supervisor Orchestrator (`LangGraph`)

### 4.1. Vai trò trung tâm của `Supervisor Orchestrator`
Thay vì dùng cây `if/else` cứng nhắc hoặc ép mọi câu hỏi đều phải chạy qua tất cả các Agent gây chậm trễ, **Supervisor Orchestrator** là nút điều hành trung tâm giữ `AgentState` xuyên suốt phiên làm việc:

1. **Phân tích ý định & Lập kế hoạch điều phối động (`Dynamic Execution Plan`):**
   - **Chế độ Trực tiếp (`DIRECT_TOOL_MODE`, mục tiêu `< 2,0s`):** Khi người dùng chỉ tra cứu thông tin khách quan (*"Số dư tiền mặt và tỷ trọng cổ phiếu của tôi hiện là bao nhiêu?"*, *"Hôm nay đặc trưng nào tác động mạnh nhất lên VN-Index?"*), Orchestrator chỉ gọi đúng `PortfolioReadTool` hoặc `XaiSnapshotTool` rồi tổng hợp câu trả lời ngay, **không kích hoạt tranh biện Bull/Bear**.
   - **Chế độ Hội đồng Đầy đủ (`COMMITTEE_DEBATE_MODE`, mục tiêu `6–12s` kèm `SSE Streaming`):** Khi người dùng yêu cầu tư vấn tái cơ cấu, hỏi nên mua/bán trước biến động thị trường, hoặc danh mục đang lệch chuẩn (`Drift > 5%`), Orchestrator triệu tập đầy đủ dây chuyền phân tích – tranh biện – định lượng.
2. **Kiểm soát vòng lặp tự sửa lỗi (`Verification Loop Control`):** Khi `Deterministic Guardrail Verifier` phát hiện sai lệch số liệu hoặc vi phạm ràng buộc lô chẵn/số dư, Orchestrator đọc mã lỗi cụ thể và chỉ điều phối lại đúng Sub-Agent gây lỗi (tối đa `2` vòng lặp).

### 4.2. Sơ đồ Luồng Trạng thái `LangGraph`

```mermaid
stateDiagram-v2
    [*] --> Orchestrator_Plan
    Orchestrator_Plan --> Direct_Tools : Câu hỏi tra cứu / giải thích đơn lẻ
    Direct_Tools --> Deterministic_Verifier : Dự thảo câu trả lời

    Orchestrator_Plan --> Macro_XAI_Analyst : Câu hỏi chiến lược / Tái cơ cấu danh mục
    Macro_XAI_Analyst --> Memory_Retrieval : Xuất tín hiệu ONNX + Top SHAP + Tin tức nhân quả
    Memory_Retrieval --> Bull_Bear_Debate : Nạp Top-K Bài học Phản tư T+20 tương đồng
    Bull_Bear_Debate --> Quant_Strategist : Biên bản lập luận đối kháng 2 chiều
    Quant_Strategist --> Orchestrator_Synthesize : Gọi Dry-Run Optimizer (Lô 100 HOSE, T+2.5, Phí/Thuế)
    Orchestrator_Synthesize --> Deterministic_Verifier : Biên bản Khuyến nghị + ActionProposal JSON

    Deterministic_Verifier --> Stream_Final_Output : PASS (0% lệch số, đúng quy tắc sàn)
    Deterministic_Verifier --> Orchestrator_Plan : FAIL (Trả mã lỗi cụ thể, retry <= 2)
    Deterministic_Verifier --> Safe_Data_Fallback : Vượt quá 2 lần retry
    Stream_Final_Output --> [*]
    Safe_Data_Fallback --> [*]
```

### 4.3. Đặc tả Chức năng & Ràng buộc Công cụ của từng Sub-Agent

| Tên Tác tử | Nhiệm vụ chuyên biệt | Công cụ (Tools) được phép gọi | Đầu ra bắt buộc (Structured Schema) |
| :--- | :--- | :--- | :--- |
| **`Supervisor Orchestrator`** | Lập kế hoạch gọi Agent/Tool, điều phối tranh biện, nhận lỗi từ Verifier để sửa và tổng hợp biên bản cuối cho người dùng. | `route_plan()`, `synthesize_memo()` | `OrchestratorPlan` (`mode`, `selected_agents`, `reasoning_trace`) & `FinalAdvisoryMemo` |
| **`Macro & XAI Analyst`** | Giải thích tại sao mô hình `ONNX` ra nhãn hiện tại bằng đóng góp `TreeSHAP` và nối với các chùm tin tức vĩ mô trong ngày. | `get_onnx_regime_forecast()`, `get_top_shap_drivers()`, `trace_news_causal_edges()` | `MacroXaiReport` (nhãn `T+20`, điểm tin cậy, Top-5 biến `SHAP` tăng/giảm, danh sách tin nguồn) |
| **`Bull Researcher`** | Xây dựng luận điểm ủng hộ nắm giữ/tăng tỷ trọng tài sản sinh lời dựa trên động lượng, định giá và bài học lịch sử thắng lợi. | `retrieve_episodic_lessons(stance='BULL')`, `get_market_breadth()` | `DebateArgument` (`thesis`, `supporting_evidence_ids`, `upside_catalysts`, `confidence`) |
| **`Bear Researcher`** | Đóng vai *Kiểm toán viên rủi ro đối kháng*: soi rọi rủi ro tỷ giá, lãi suất, giải chấp, phân kỳ âm và các lần mô hình từng sập bẫy trong quá khứ. | `retrieve_episodic_lessons(stance='BEAR')`, `get_downside_shock_metrics()` | `DebateArgument` (`risk_warnings`, `historical_trap_matches`, `max_drawdown_threat`, `recommended_hedge`) |
| **`Quant Strategist`** | **Cấm tự nhẩm toán**; chuyển hóa kết luận của Hội đồng thành phương án phân bổ khả thi trên tài khoản thật của người dùng. | `get_user_portfolio_valuation()`, `run_constrained_rebalance_dryrun()`, `check_hose_lot_and_cash()` | `QuantExecutionPlan` (tỷ trọng trước/sau, danh sách lệnh lô `100` cp, phí + thuế `0,1%`, tiền chờ về) |

---

## 5. Cơ chế Ký ức Phản tư & Tự Kiểm điểm sau `T+20` (`Post-Mortem Episodic Memory`)

Đây là đóng góp nghiên cứu trọng tâm giúp hệ thống **tự khôn lên theo thời gian thực tế vận hành** mà không cần huấn luyện lại trọng số LLM:

### 5.1. Vòng đời 3 giai đoạn của một Ký ức Quyết định (`Decision Episode`)

1. **Giai đoạn Ghi nhận (Tại phiên $t$):**
   - Mỗi khi Hội đồng xuất ra một biên bản tư vấn ở chế độ `COMMITTEE_DEBATE_MODE`, hệ thống chụp lại toàn bộ ngữ cảnh vào bảng `agent.decision_episodes`:
     - Vector đặc trưng rút gọn của thị trường tại ngày $t$ (`market_state_embedding` — chuẩn hóa từ Top 25 đặc trưng `SHAP` + trạng thái vĩ mô).
     - Nhãn dự báo của `ONNX`, luận điểm chính của `Bull Researcher`, cảnh báo của `Bear Researcher`, và quyết định cuối cùng của `Orchestrator` (Nghiêng Tăng / Trung lập / Phòng thủ).
     - Mốc ngày đáo hạn kiểm định `maturity_trade_date` = phiên giao dịch thứ $t + 20$.

2. **Giai đoạn Tự kiểm điểm Hậu nghiệm (Chạy tự động mỗi tối sau giờ đóng cửa sàn `15:30`):**
   - `Post-Mortem Worker` quét các bản ghi có `status = 'PENDING_MATURITY'` mà hôm nay đã đủ 20 phiên giao dịch thực tế (`current_trade_date >= maturity_trade_date`).
   - Hệ thống tính lợi suất thực tế $\text{Realized Return}_{t \to t+20}$, biến động cực đại trong kỳ (`Realized Max Drawdown`) và nhãn thực tế đã xảy ra (`REALIZED_BEAR / SIDEWAY / BULL`).
   - Gọi tác vụ **Post-Mortem Critic** đối chiếu dự báo cũ với thực tế:
     - *Trường hợp dự báo đúng:* Ghi nhận tổ hợp tín hiệu nào đã phát huy tác dụng.
     - *Trường hợp dự báo sai (đặc biệt là False Bull khi thị trường thực tế giảm mạnh):* Phân tích xem `Bear Researcher` lúc đó đã cảnh báo đúng đặc trưng nào mà bị `Orchestrator` bỏ qua, từ đó sinh ra một **Bài học Phản tư có cấu trúc (`ReflectionLesson`)** lưu vào bảng `agent.reflection_lessons` kèm chỉ mục `pgvector` HNSW.

3. **Giai đoạn Hồi tưởng khi gặp Bối cảnh Tương đồng (Tại phiên tương lai $t'$):**
   - Trước khi `Bull` và `Bear` bắt đầu tranh biện ở phiên $t'$, nút `Memory_Retrieval` thực hiện truy vấn lai (kết hợp khoảng cách tương đồng trạng thái vĩ mô/SHAP và từ khóa sự kiện) lấy ra **Top-3 Bài học Phản tư trong quá khứ có bối cảnh giống hôm nay nhất** (ưu tiên các ca từng sai lầm — *Hard Negative Episodes*).
   - Nhờ đó, nếu phiên hôm nay xuất hiện mẫu hình "kéo trụ nhưng thanh khoản thỏa thuận tăng đột biến và tỷ giá căng" từng làm mô hình sập bẫy trước đây, `Bear Researcher` và `Orchestrator` có bằng chứng lịch sử cụ thể để hạ tỷ trọng cổ phiếu xuống mức phòng thủ.

---

## 6. Chốt chặn Kiểm chứng Tất định Zero-Trust (`Deterministic Guardrail Verifier`)

Để đảm bảo **0% ảo giác số học (Zero Numerical Hallucination)** và tuân thủ tuyệt đối nghiệp vụ tài chính Việt Nam, mọi phản hồi từ `equifolio-agent` đều phải đi qua lớp kiểm chứng bằng code thuần (không dùng LLM chấm LLM ở bước chặn lỗi runtime):

| Mã Quy tắc | Tên Chốt chặn | Điều kiện Kiểm tra Tất định (Deterministic Check) | Hành vi khi Vi phạm |
| :---: | :--- | :--- | :--- |
| **`V01`** | **Đối chiếu Số dư & NAV (`Numerical Grounding`)** | Mọi con số tiền tệ / tỷ trọng % gắn với tài khoản người dùng trong cấu trúc phản hồi phải khớp với `PortfolioValuationDTO` từ Sổ cái Java (sai số cho phép $\le 0,01\%$). | Bác bỏ, đính kèm bảng số thực từ Java yêu cầu `Orchestrator` viết lại. |
| **`V02`** | **Quy tắc Lô chẵn HOSE (`Lot-Size Rule`)** | Mọi lệnh đề xuất mua/bán cổ phiếu niêm yết sàn HOSE phải có `quantity > 0` và `quantity % 100 == 0`; vàng SJC phải tuân theo bội số đơn vị hợp lệ trong `assets`. | Bác bỏ, trả về khối lượng làm tròn hợp lệ gần nhất từ `PortfolioOptimizerService`. |
| **`V03`** | ** Khả năng Thanh toán & Chu kỳ `T+2.5` (`Cash Solvency`)** | Tổng giá trị mua dự kiến + phí môi giới ước tính (`0,15%`) không được vượt quá `Tiền mặt khả dụng hiện tại` (không được cộng gộp tiền bán cổ phiếu chưa về tài khoản nếu không ở chế độ kế hoạch tuần tự 2 bước). | Bác bỏ, ép tách thành kế hoạch 2 giai đoạn (*Bán chờ tiền về $\rightarrow$ Giải ngân*) hoặc giảm khối lượng mua. |
| **`V04`** | **Biên độ Khẩu vị Rủi ro (`Risk Profile Bound`)** | Tỷ trọng nhóm tài sản rủi ro (`STOCK`) sau cơ cấu không được vượt quá trần cho phép của hồ sơ khảo sát người dùng (`w_SAA + 15%`). | Bác bỏ, cắt trần về ngưỡng an toàn tối đa của hồ sơ rủi ro. |
| **`V05`** | **Tính xác thực của Trích dẫn (`Citation Integrity`)** | Mọi thẻ trích dẫn `[1], [2], ...` trong văn bản trả lời phải tồn tại trong mảng `evidence[]` của đúng phiên truy vấn đó và URL/ID bài báo không được tự chế. | Cắt bỏ trích dẫn ma hoặc yêu cầu tổng hợp lại chỉ từ tập `evidence[]` hợp lệ. |

---

## 7. Thiết kế Cơ sở Dữ liệu Mở rộng & Hợp đồng API / SSE Nội bộ

### 7.1. DDL mở rộng cho Schema `agent` (PostgreSQL 16 + `pgvector`)

```sql
CREATE SCHEMA IF NOT EXISTS agent;

-- 1. Bảng lưu ảnh chụp giải thích SHAP hàng ngày của mô hình chuyển pha
CREATE TABLE agent.shap_daily_snapshots (
    id BIGSERIAL PRIMARY KEY,
    trade_date DATE NOT NULL UNIQUE,
    model_version VARCHAR(64) NOT NULL,
    predicted_regime VARCHAR(16) NOT NULL,          -- BEARISH, SIDEWAY, BULLISH
    regime_scores JSONB NOT NULL,                   -- Điểm/xác suất đã hiệu chỉnh của 3 lớp
    top_positive_features JSONB NOT NULL,           -- Top đặc trưng kéo về Bull kèm giá trị SHAP
    top_negative_features JSONB NOT NULL,           -- Top đặc trưng kéo về Bear kèm giá trị SHAP
    linked_news_events JSONB NOT NULL DEFAULT '[]', -- Các liên kết Tin tức -> Đặc trưng kích hoạt trong ngày
    state_embedding vector(64) NOT NULL,            -- Vector trạng thái thị trường phục vụ tìm phiên tương đồng
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_shap_snapshots_embedding
    ON agent.shap_daily_snapshots USING hnsw (state_embedding vector_cosine_ops);

-- 2. Bảng lưu từng phiên họp tư vấn của Hội đồng Đa tác tử (Decision Episodes)
CREATE TABLE agent.decision_episodes (
    id UUID PRIMARY KEY,
    user_id BIGINT NOT NULL,
    episode_trade_date DATE NOT NULL,
    maturity_trade_date DATE,                       -- Phiên thứ t+20 để đối soát hậu nghiệm
    orchestrator_mode VARCHAR(32) NOT NULL,         -- DIRECT_TOOL_MODE | COMMITTEE_DEBATE_MODE
    user_query TEXT NOT NULL,
    portfolio_snapshot JSONB NOT NULL,              -- NAV, tỷ trọng, mã nắm giữ tại thời điểm tư vấn
    macro_xai_report JSONB,
    bull_argument JSONB,
    bear_argument JSONB,
    quant_plan JSONB,
    final_stance VARCHAR(24),                       -- DEFENSIVE | NEUTRAL | CONSTRUCTIVE
    verifier_retries INT NOT NULL DEFAULT 0,
    verifier_passed BOOLEAN NOT NULL DEFAULT TRUE,
    audit_status VARCHAR(24) NOT NULL DEFAULT 'PENDING_MATURITY', -- NOT_APPLICABLE | PENDING_MATURITY | AUDITED
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_episodes_maturity ON agent.decision_episodes (audit_status, maturity_trade_date);

-- 3. Bảng lưu Bài học Phản tư sau khi đủ T+20 phiên thực tế
CREATE TABLE agent.reflection_lessons (
    id BIGSERIAL PRIMARY KEY,
    episode_id UUID NOT NULL REFERENCES agent.decision_episodes(id),
    episode_trade_date DATE NOT NULL,
    audited_trade_date DATE NOT NULL,
    realized_return_20d NUMERIC(10, 6) NOT NULL,
    realized_max_drawdown_20d NUMERIC(10, 6) NOT NULL,
    realized_regime VARCHAR(16) NOT NULL,
    winning_agent VARCHAR(24) NOT NULL,             -- BULL | BEAR | ONNX_BASE
    failure_type VARCHAR(32),                       -- NONE | FALSE_BULL_TRAP | MISSED_RECOVERY | OVER_DEFENSIVE
    lesson_summary TEXT NOT NULL,                   -- Bài học ngắn gọn dưới 120 từ để nạp vào prompt tương lai
    key_warning_features JSONB NOT NULL,
    context_embedding vector(384) NOT NULL,         -- Embedding ngữ nghĩa + bối cảnh vĩ mô
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_reflection_lessons_embedding
    ON agent.reflection_lessons USING hnsw (context_embedding vector_cosine_ops);
```

### 7.2. Giao thức Streaming `SSE` hiển thị "Phòng họp Hội đồng Đầu tư" trên Giao diện
Khi chạy ở chế độ `COMMITTEE_DEBATE_MODE`, frontend nhận luồng sự kiện thời gian thực qua `POST /api/v2/copilot/stream` để người dùng và Hội đồng chấm thi quan sát trực quan từng bước suy luận:
- `event: orchestrator_plan` $\rightarrow$ Hiển thị kế hoạch điều phối (*"Phát hiện yêu cầu tái cơ cấu danh mục $\rightarrow$ Kích hoạt phân tích XAI, hồi tưởng ký ức `T+20` và tranh biện Bull/Bear"*).
- `event: agent_step` (`agent = "MACRO_XAI" | "MEMORY" | "BULL" | "BEAR" | "QUANT"`) $\rightarrow$ Cập nhật từng thẻ lập luận thu gọn trên giao diện.
- `event: verifier_check` $\rightarrow$ Hiển thị huy hiệu xanh **`Đã kiểm chứng Zero-Trust (5/5 quy tắc số học & sàn HOSE)`**.
- `event: final_memo` $\rightarrow$ Nội dung tư vấn hoàn chỉnh + Thẻ `ActionProposal` để người dùng bấm **"Xác nhận ghi Sổ cái"** (gọi về `equifolio-core`).

---

## 8. Phương pháp Thực nghiệm & Bộ Chỉ số Đánh giá Bảo vệ Luận văn

Để bài báo cáo Luận văn có sức nặng học thuật cao và không bị đánh giá cảm tính, Chương Kiểm thử & Đánh giá sẽ thực hiện **Thí nghiệm Đối chứng Cắt lớp (`Ablation Study`)** giữa **04 cấu hình**:

1. **`C0 — Baseline Single-Prompt` (Hệ thống cũ ở Niên luận):** Nhồi ngữ cảnh vào 1 lần gọi Gemini API duy nhất như `CopilotService.java` hiện tại.
2. **`C1 — Tool-Calling Agent (Không Tranh biện, Không Ký ức)`:** Có `Orchestrator` gọi Tool định lượng nhưng không có cặp tranh biện `Bull/Bear` và không có `Episodic Memory`.
3. **`C2 — Multi-Agent Committee (Không Ký ức Phản tư T+20)`:** Có đủ `Orchestrator + XAI + Bull/Bear + Quant + Verifier`, nhưng tắt kho bài học `reflection_lessons`.
4. **`C3 — Full Proposed System`:** Đầy đủ toàn bộ kiến trúc đề xuất (nạp ký ức phản tư theo trình tự thời gian nhân quả trên tập đánh giá Walk-Forward).

### Bộ chỉ số định lượng cần đo đạc:

| Nhóm đánh giá | Chỉ số đo lường (Metrics) | Mục tiêu kỳ vọng chứng minh |
| :--- | :--- | :--- |
| **1. An toàn & Chống ảo giác (Zero-Trust Safety)** | • **Numerical Hallucination Rate (%)** trên 150 câu hỏi kiểm thử danh mục<br>• **HOSE Rule Violation Rate (%)** (sai lô 100, âm tiền mặt khả dụng)<br>• **Citation Precision (%)** | `C3` giảm tỷ lệ sai số tiền tệ và vi phạm luật sàn về **0,0%** (so với `C0` thường mắc lỗi làm tròn/nhẩm sai). |
| **2. Hiệu quả Nhận diện Rủi ro & Phân bổ (`Walk-Forward Replay 2023–2026`)** | • **Bear-Regime Recall (%)** (khả năng bật chế độ phòng thủ trước các đợt sập mạnh)<br>• **Max Drawdown (%)** và **Sharpe / Calmar Ratio** của danh mục sau trừ phí & thuế `0,1%` | Chứng minh cặp tranh biện `Bull/Bear` + `Ký ức Phản tư T+20` (`C3`) cải thiện rõ rệt khả năng phòng vệ nhịp giảm so với chỉ dùng nhãn `ONNX` thô hoặc `C0/C1`. |
| **3. Hiệu năng Kỹ thuật Phần mềm (System Performance)** | • Độ trễ **Latency P50 / P95** của `DIRECT_TOOL_MODE` vs `COMMITTEE_DEBATE_MODE`<br>• **Chi phí Token trung bình / truy vấn**<br>• Kiểm thử đồng thời (Concurrency Test) trên Sổ cái kép ACID | Chứng minh `Supervisor Orchestrator` tiết kiệm **60%–75% token & thời gian phản hồi** ở các câu hỏi tra cứu thường ngày mà vẫn đảm bảo chiều sâu cho các quyết định lớn. |

---

## 9. Lộ trình Triển khai 14 Tuần (Quy mô 01 Sinh viên)

| Giai đoạn | Thời lượng | Hạng mục công việc cụ thể | Đầu ra nghiệm thu (Deliverables) |
| :--- | :---: | :--- | :--- |
| **GĐ 1: Chuẩn hóa Nền tảng & Tách Schema** | Tuần 1 – 2 | • Dọn dẹp nhánh model phụ không dùng; đóng băng hợp đồng model `ONNX` + bộ 75 đặc trưng.<br>• Thiết lập migration Flyway cho schema `agent` và phân quyền DB riêng cho Java / Python.<br>• Dựng khung project `equifolio-agent` (`FastAPI + LangGraph`) vào `docker-compose.yml`. | 2 container `core` & `agent` giao tiếp nội bộ thành công; test phân quyền Zero-Trust DB pass 100%. |
| **GĐ 2: Pipeline XAI Trực tuyến & Tool Định lượng** | Tuần 3 – 4 | • Đóng gói script tính `TreeSHAP` hàng ngày + tra cứu Đồ thị nhân quả Tin tức thành service tự động ghi vào `agent.shap_daily_snapshots`.<br>• Chuẩn hóa các API chỉ-đọc và `Dry-Run Rebalance` bên Java để Python Agent gọi qua Tool. | API trả về giải thích `SHAP + Tin tức` của bất kỳ phiên nào dưới `200ms`. |
| **GĐ 3: Xây dựng Đồ thị `Orchestrator` & Hội đồng Agent** | Tuần 5 – 7 | • Cài đặt `Supervisor Orchestrator` (2 chế độ điều phối động) cùng 4 Sub-Agents (`Macro/XAI`, `Bull`, `Bear`, `Quant`).<br>• Cài đặt luồng `SSE Streaming` nối từ Python qua Gateway lên giao diện React. | Luồng chat trực tiếp hiển thị tiến trình họp Hội đồng theo thời gian thực. |
| **GĐ 4: Chốt chặn `Verifier` & Ký ức Phản tư `T+20`** | Tuần 8 – 10 | • Cài đặt 5 quy tắc `Deterministic Guardrail Verifier` (`V01`–`V05`) và vòng lặp tự sửa lỗi.<br>• Xây dựng `Post-Mortem Worker` tự kiểm điểm sau 20 phiên và tìm kiếm bài học qua `pgvector`. | Unit test & Integration test cho 5 chốt chặn + pipeline replay tạo ký ức lịch sử không rò rỉ tương lai. |
| **GĐ 5: Thực nghiệm Ablation & Hoàn thiện UI** | Tuần 11 – 12 | • Xây dựng bộ 150 kịch bản benchmark tiếng Việt và script chạy tự động đối chứng 4 cấu hình `C0`–`C3`.<br>• Chạy mô phỏng danh mục có tính phí/thuế/lô chẵn trên dữ liệu 2023–2026; xuất bảng số liệu & biểu đồ. | Đầy đủ bảng biểu thực nghiệm cho Chương Đánh giá của Luận văn. |
| **GĐ 6: Viết Luận văn & Đóng gói Bảo vệ** | Tuần 13 – 14 | • Viết cuốn báo cáo Luận văn tốt nghiệp, kiểm thử E2E trên môi trường Docker/VM, chuẩn bị kịch bản demo trực tiếp trước Hội đồng. | Cuốn Luận văn hoàn chỉnh + Slide bảo vệ + Bản demo ổn định. |

---

## Phụ lục Ngắn: Những File Hiện Hữu Sẽ Được Tái Sử Dụng Khi Bắt Tay Vào Code
- **Giữ nguyên & kế thừa trực tiếp:**
  - `backend/src/main/java/com/equifolio/ledger/*` (Sổ cái kép ACID, định giá NAV, tiết kiệm lãi kép).
  - `backend/src/main/java/com/equifolio/optimizer/PortfolioOptimizerService.java` & `ShockOnnxModel.java` (Mở rộng thêm endpoint `dry-run` cho Quant Agent và quy tắc `Verifier`).
  - `ml/build_news_feature_impact_graph.py` & `ml/experiment_boruta_mrmr_ranking.py` (Chuyển thành module cung cấp dữ liệu cho `Macro & XAI Analyst Agent`).
- **Sẽ nâng cấp / thay thế khi triển khai:**
  - `backend/src/main/java/com/equifolio/copilot/CopilotService.java` $\rightarrow$ Chuyển từ nhồi prompt đơn lẻ sang Gateway uỷ quyền sang `equifolio-agent` kèm kiểm chứng `ActionProposal`.
  - `frontend/src/components/copilot/*` $\rightarrow$ Bổ sung giao diện hiển thị luồng `SSE` từng bước của `Orchestrator`, thẻ tranh biện `Bull vs. Bear` và huy hiệu xác nhận `Zero-Trust Verified`.

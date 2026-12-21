# CẨM NANG ĐỌC HIỂU CẤP TỐC: MÔ HÌNH ENSEMBLE, BORUTA & mRMR

> **Mục đích:** Tài liệu tóm tắt dễ hiểu nhất (không rối công thức, không nhầm bảng số liệu) để đọc nắm trọn bản chất **cách chọn mô hình vào Ensemble** và **cách lọc đặc trưng `Boruta + mRMR`** trước khi lên báo cáo.

---

## 0. Bức tranh toàn cảnh 4 bước trên 1 dòng (Đọc để nắm mạch câu chuyện)

```text
[Bước 1: Mở rộng Data]        [Bước 2: Train Model Đơn]        [Bước 3: Ghép Ensemble]             [Bước 4: Lọc Đặc Trưng & XAI]
 D0 (32 biến) -> D6 (257 biến) ──► 14 model đơn bị Overfit  ──► Chọn 9 luồng từ 101 ứng viên    ──► Boruta (lọc rác) + mRMR (lọc trùng)
 Nhãn động T+20 (±1 sigma)         Chạm trần F1 = 46,13%        + Lọc mượt EMA-12 + Gate vĩ mô      Rút xuống K=50..75 biến -> F1 = 60,85%
 Purged Walk-Forward               (MLP dừng ở Epoch 1)         Đẩy F1 lên = 60,33%                 Ra Top 25 biến nối 15.665 bài tin tức
```

---

## PHẦN 1: Thuật toán nào được dùng để chọn Model vào Ensemble?

### 1.1. Tên thuật toán chuẩn quốc tế
- **Thuật toán chính:** **Forward Stepwise Ensemble Selection with Replacement** (*Lựa chọn Tổ hợp Tham lam Cộng dồn có Hoàn lại*) của **Rich Caruana và cộng sự (Hội nghị ICML 2004)** — đây chính là thuật toán ghép model lõi bên trong thư viện **AutoGluon** của Amazon.
- **Kết hợp nguyên lý phân bậc trọng số:** **Rank/Tier-based Forecast Combination** của **Aiolfi & Timmermann (*Journal of Econometrics*, 2006)** — dùng trọng số bậc thang rời rạc thay vì giải hồi quy trọng số liên tục để tránh bị quá khớp trọng số (*Forecast Combination Puzzle*).

### 1.2. Thuật toán này chạy cụ thể như thế nào? (Tuyệt đối KHÔNG phải người ngồi nhặt tay!)
Hãy hình dung như chọn cầu thủ từ kho **101 mô hình ứng viên** (đã train sẵn trên khắp các bộ dữ liệu từ `D0` đến `D6` bằng nhiều thuật toán: `LightGBM`, `XGBoost`, `Hồi quy Z-score`, `KNN Analog`, `MLP`, `LSTM`...):

1. **Khởi tạo:** Bắt đầu bằng một **cái giỏ rỗng**.
2. **Vòng lặp tham lam (26 bước phiếu bầu):**
   - Ở mỗi bước, máy tính thử bỏ lần lượt từng mô hình trong 101 mô hình vào giỏ, tính thử điểm `Macro-F1` trung bình của cả giỏ.
   - **Mô hình nào giúp điểm `Macro-F1` chung của giỏ tăng lên nhiều nhất** ở bước đó thì được **cộng thêm `1 phiếu`** vào giỏ *(cho phép bốc trùng lại: mô hình nào càng mạnh và càng phối hợp ăn ý thì được máy bốc lặp lại nhiều lần)*.
3. **Kết quả tự động sau 26 phiếu:**
   - **92 / 101 mô hình** nhận **`0 phiếu`** $\rightarrow$ tự động bị loại! *(Lý do máy không bốc: hoặc bản thân nó yếu như `D0`, hoặc nó bị **trùng ý kiến >90%** với con đã nằm sẵn trong giỏ — ví dụ khi giỏ đã có `LightGBM D5` rồi thì máy không thèm bốc `LightGBM phân loại D6` nữa vì hai bộ này trùng hơn 90% cột!).*
   - Chỉ còn đúng **9 mô hình** trụ lại, xếp thành **6 bậc số phiếu** (tổng cộng vừa tròn **`26 phiếu = 100%`**):

| Bậc | Số phiếu máy bốc | Tên luồng mô hình | Bộ dữ liệu & Nguyên lý | Tỷ trọng (`Phiếu / 26`) | Điểm F1 khi đứng lẻ |
| :---: | :---: | :--- | :--- | :---: | :---: |
| **1** | **6 phiếu** | `team_D2_lightgbm` | `D2` (Độ rộng 119 mã HOSE) – LightGBM 3 seed | **23,17%** | **46,13%** *(Hạng #1)* |
| **2** | **5 phiếu** | `lgb_base_D5_curated` | `D5` (Vĩ mô quốc tế đã lọc nhiễu) – LightGBM | **19,23%** | **45,24%** *(Hạng #3)* |
| **3** | **4 phiếu** | `lgb_base_D4_omnibus` | `D4` (Vĩ mô tổng hợp) – LightGBM | **15,45%** | **44,95%** *(Hạng #4)* |
| **4** | **3 phiếu** *(×2)* | `lgb_rec_D2`<br>`xgb_exp_D4_omnibus` | `D2` ưu tiên dữ liệu gần (LightGBM)<br>`D4` cây nông `depth=3` (XGBoost) | **11,58%**<br>**11,16%** | 43,39% *(48,85% Pooled)*<br>44,65% |
| **5** | **2 phiếu** *(×2)* | `lgb_base_D3_shock_cross`<br>`team_D1_lightgbm` | `D3` (Cú sốc thanh khoản & ngành)<br>`D1` (Tương quan VN-Index / VN30 / VN100) | **7,72%**<br>**7,72%** | 41,55%<br>40,55% |
| **6** | **0,5 phiếu** *(×2)* | `lgb_zreg_D6_ultra`<br>`analog_macro` | `D6` **Hồi quy lợi suất liên tục Z-score**<br>**KNN** tìm 110 phiên lịch sử giống nhất | **2,01%**<br>**1,96%** | *Khác hệ toán học*<br>*(Làm chất điều chuẩn)* |

> **Ý nghĩa cực hay để giải thích:** Khi nhìn vào 9 mô hình mà thuật toán Caruana tự giữ lại, ta thấy **mọi tầng thông tin từ `D1` đến `D6` đều có mặt** và có đủ **4 nguyên lý toán học khác nhau** (`LightGBM`, `XGBoost`, `Hồi quy liên tục`, `KNN khoảng cách`). Vì chúng nhìn ở các tầng dữ liệu khác nhau nên **ít sai giống nhau**, giúp bù trừ sai số giữa các năm!

### 1.3. Ba nấc thang kéo điểm từ `46,13%` lên `60,33%` (Ablation Study của Ensemble)
Đừng nói chỉ nhờ trộn 9 con mà nhảy vọt lên 60%! Phải đọc rõ **3 bước cộng dồn** này:
1. **Model đơn tốt nhất (`D2 LightGBM`):** `46,13%`.
2. **Nấc 1 — Trộn 9 luồng bằng trọng số 26 phần (`Raw Stacking`):** Lên **`50,75%`** (`+4,62%`) nhờ giảm phương sai sai số giữa các năm.
3. **Nấc 2 — Làm mượt trạng thái nhân quả (`Causal EMA-12`: 92% EMA quá khứ + 8% hôm nay):** Lên **`56,15%`** (`+5,40%`). *Lý do:* Nhãn dự báo là xu hướng **20 phiên tới (`T+20`)**, nên hôm nay và ngày mai chia sẻ chung tới **19/20 phiên tương lai** — chu kỳ vĩ mô không thể nhảy loạn xạ từng ngày (cơ sở: *Hamilton 1989*).
4. **Nấc 3 — Bộ lọc 3 quy luật cấu trúc – vĩ mô nhân quả tại ngày $t$ (`Macro-Structural Regime Gate`):** Lên **`60,33%`** (`+4,18%`), sửa điểm mù của cây quyết định tại 3 vùng cực trị (rũ bỏ chạm hỗ trợ `MA200` trong sóng tăng $\rightarrow$ cộng `Bull`; chỉnh nhẹ cạn cung `RSI < 40` $\rightarrow$ cộng `Sideway`; đỉnh căng cứng `P/E cao + US10Y cao + Tỷ giá USD/VND tăng nóng` $\rightarrow$ cộng `Bear`).

### 1.4. "Tấm khiên thép" nếu bị hỏi vặn: *"Lỡ 9 trọng số lẻ đó bị khớp vào tập đánh giá thì sao?"*
Trong Chương 4 (Mục 6.3), nhóm đã chạy sẵn **thí nghiệm đối chứng KHÔNG chọn 9 con lẻ tẻ**:
- **Bỏ hết 9 luồng cũ**, chỉ lấy đúng **3 họ mô hình kinh điển (`LightGBM + XGBoost + CatBoost`) chia đều cứng `1/3 : 1/3 : 1/3`** trên cùng bộ **75 đặc trưng `mRMR`** (`Compact_Eq3_d6_mrmr_K75`) $\rightarrow$ Vẫn đạt **`57,57%` Mean 5Y Macro-F1** (tương đương thống kê với bản 9 luồng qua kiểm định Bootstrap!).
- Thậm chí chỉ dùng **ĐÚNG 1 MODEL ĐƠN (`XGBoost` trên 75 biến `mRMR`)** cũng đạt **`56,76%`** (và `51,60%` / Accuracy `67,06%` khi chỉ dùng EMA thuần không cần Gate!).
$\Rightarrow$ Chứng tỏ sức mạnh cốt lõi là thật, không phải ăn may nhờ chia 26 phần!

---

## PHẦN 2: Feature Selection (`Boruta` + `mRMR`) hoạt động như thế nào?

### 2.1. Tại sao bộ 257 biến (`D6_ultra`) bắt buộc phải lọc bớt?
Bộ `D6_ultra` có **257 biến gốc**, khi thêm cờ báo thiếu dữ liệu (`Missing Mask`) thì phình thành **514 cột** trên ~4.000 phiên huấn luyện. Nó mắc **2 căn bệnh nặng**:
1. **Bệnh "Biến Rác" (Nhiễu):** Nhiều biến chế thêm (như toàn bộ 24 biến vận tốc `vel5_*`, `vel10_*` và nhân chéo `inter_*` ở `D6`) không có tín hiệu thật, làm model đơn học vẹt (mạng nơ-ron `MLP` bị dừng sớm ngay ở **Epoch số 1**!).
2. **Bệnh "Anh em song sinh" (Đa cộng tuyến):** Có trung bình **34 cặp biến trùng thông tin `> 90%`** (ví dụ: `stocks_return_count` trùng `100%` với `stocks_observed_count`; `idx_vol60` trùng `94,6%` với `shock_downside_hv60`; `S&P 500` trùng `93,7%` với `Nasdaq`). Các biến trùng nhau xé lẻ độ quan trọng của cây quyết định.

---

### 2.2. Thuật toán 1: `Boruta` dùng để **"Diệt Biến Rác"** như thế nào?
*(Tác giả: Kursa & Rudnicki, 2010 — Thuật toán tìm tập **All-Relevant**, tức giữ mọi biến tốt hơn nhiễu ngẫu nhiên)*

Cách `Boruta` chạy qua 4 bước cực trực quan:
1. **Tạo "Biến giả" (`Shadow Features`):** Nhân bản toàn bộ 257 biến thật, sau đó **xáo trộn ngẫu nhiên thứ tự ngày tháng** của bản sao để phá hủy mọi mối liên hệ với nhãn `T+20` (biến giả chắc chắn 100% là rác ngẫu nhiên).
2. **Cho đấu chung trên Rừng cây:** Ghép `[257 biến thật | 257 biến giả]` đưa vào `RandomForestClassifier` (300 cây, cân bằng lớp) để chấm điểm tầm quan trọng ($Z$-score) cho cả thật lẫn giả.
3. **Lấy "Đỉnh của đám biến giả" làm vạch chuẩn:** Lấy ngưỡng phân vị thứ 95 của nhóm biến giả ($\tau_{95\%}$) làm cột mốc. Biến thật nào có điểm cao hơn cột mốc này thì được tính là **1 lần thắng (*Hit*)**.
4. **Lặp 40 vòng & Kiểm định thống kê (`Benjamini–Hochberg FDR`, $\alpha = 0,01$):**
   - Thắng vượt trội $\rightarrow$ **`Confirmed` (Xác nhận có tín hiệu thật)**: Trung bình **`~222 / 257` biến**.
   - Lấp lửng $\rightarrow$ **`Tentative`**: ~20 biến.
   - Thua biến giả $\rightarrow$ **`Rejected` (Biến rác, loại bỏ)**: ~15 biến.

> **Nhận xét quan trọng bậc nhất về Boruta:** Vì mục tiêu của Boruta là *All-Relevant* (cứ tốt hơn rác là giữ), nên nếu 2 biến song sinh giống nhau `95%` mà cả hai cùng mạnh hơn biến giả thì **Boruta giữ lại cả hai**! Do đó còn tới `~222` biến — chưa giải quyết được bệnh trùng lặp. Phải có **`mRMR`** đi tiếp!

---

### 2.3. Thuật toán 2: `mRMR` dùng để **"Diệt Biến Trùng Lặp"** như thế nào?
*(Tác giả: Peng, Long & Ding, IEEE TPAMI 2005 — **Minimum Redundancy, Maximum Relevance**)*

`mRMR` nhặt lần lượt từng biến một cho đến khi đủ đúng $K$ biến ($K = 35, 50, 75$) bằng công thức chấm điểm hai vế:

$$\text{Điểm mRMR}(X_j) = \underbrace{\widetilde{I}(X_j; Y)}_{\text{Độ liên quan với nhãn T+20 (MI)}} - \underbrace{\frac{1}{|S|} \sum_{X_k \in S} |r(X_j, X_k)|}_{\text{Độ trùng lặp trung bình với tập S đã nhặt}}$$

- **Ví dụ thực tế ngay trong đồ án:**
  - Lượt 1: Máy nhặt biến hạng #1 là `shock_downside_hv60` (biến động giảm 60 phiên) đưa vào giỏ $S$ vì thông tin tương hỗ (`MI`) với nhãn `T+20` cao nhất.
  - Lượt tiếp: Xét tới `idx_vol60` — dù biến này cũng liên quan mạnh với nhãn, nhưng vì nó **tương quan tới `94,6%`** với `shock_downside_hv60` đã nằm trong giỏ $S$ nên bị vế phải **trừ điểm trùng lặp cực nặng** $\rightarrow$ bị đẩy lùi xuống!
  - Nhờ vậy, suất tiếp theo được nhường cho biến mang thông tin **vừa mạnh vừa hoàn toàn mới** như `ext_us10y_level` (lợi suất trái phiếu Mỹ 10 năm) hoặc `cs_put_through_share_ma20` (tỷ trọng giao dịch thỏa thuận)!

---

### 2.4. Phân biệt rạch ròi kết quả trong Chương 4 (Để không nói nhầm số liệu!)

| Ngữ cảnh thí nghiệm | Cấu hình chiến thắng & Con số cần nhớ | Giải thích ngắn gọn vì sao |
| :--- | :--- | :--- |
| **1. Ghép đôi `Boruta -> mRMR` trên Model đơn** | • Giúp **Random Forest đạt đỉnh cao nhất `40,53%`** (+5,26% so với 257 biến).<br>• Kéo **năm xấu nhất (Worst-Year F1) của LightGBM lên cao nhất `42,85%`** (+9,41%).<br>• Đạt **Pooled F1 cao nhất của XGBoost `54,70%`** tại `K = 50`. | Lọc sạch biến nhiễu bằng Boruta trước rồi mới khử trùng lặp bằng mRMR giúp cây rừng không bốc nhầm cột rác ở những năm thị trường nhiễu loạn. |
| **2. Chạy Filter (`MI` / `mRMR`) trực tiếp tại `K = 50` trên Model đơn** | • Cắt giảm **80,5% số biến** (`257 -> 50`).<br>• Tốc độ train **nhanh gấp ~6 lần** (`10,3s` xuống `1,6s`).<br>• LightGBM đạt **`47,81%`** (+4,66%), XGBoost đạt **`48,15%` Mean / `56,54%` Pooled**. | Model đơn lẻ đứng một mình dễ bị nhiễu nên cắt mạnh xuống `K = 50` là điểm rơi gọn và chống Overfit tốt nhất (độ ổn định Jaccard qua 5 năm rất cao `0,79 – 0,85`). |
| **3. Lắp vào `Ultra-Ensemble v3` (`A_filter_mrmr_K75`)** | • Thay cả 4 nhánh phình to (`D4, D5, D6` dài 233–257 cột) bằng **`mRMR K = 75` biến** (cắt bỏ **70,8%** cột thừa).<br>• Lập kỷ lục toàn đề tài: **`60,85%` Mean 5Y Macro-F1**, **`64,74%` Pooled**, năm thấp nhất nâng lên **`55,09%`**. | Với tổ hợp lớn có Bộ lọc vĩ mô (`Gate`), nới nhẹ lên `K = 75` (thay vì `K = 50` đạt `59,15%`) giúp giữ đủ các biến vĩ mô ngoại sinh hỗ trợ đa dạng hóa giữa các nhánh cây. |
| **4. Chống gian lận chọn $K$ (`Nested Walk-Forward`)** | • Máy tự tách 252 phiên *Inner-Validation* quá khứ để tự chọn mù cặp `(thuật toán lọc, số K)` trước khi chấm *Outer-Test*.<br>• Cả LightGBM (`46,52%`), XGBoost (`46,98%`), RF (`36,98%`) đều **thắng bản gốc 257 biến** trên mọi chỉ số! | Chứng minh việc giảm chiều hiệu quả thật sự chứ không phải nhờ con người nhìn trước điểm tập test để chọn số $K=50$ hay $K=75$. |
| **5. Tổng hợp XAI (`Boruta + mRMR + TreeSHAP`)** | • Xếp hạng **Top 25 đặc trưng cốt lõi** đồng thuận 5 năm (Số #1: `shock_downside_hv60`, cùng `vn30_vol20`, `VIX`, `US10Y`, `giao dịch thỏa thuận`, `DXY`, `sắc thái tin tức`...).<br>• Nối với **15.665 bài báo VNDirect** ra **41 cạnh nhân quả Granger** ($p < 0,05$). | Biến mô hình hộp đen thành đồ thị giải thích nhân quả 3 tầng: **`Chủ đề Tin tức -> Đặc trưng cốt lõi -> Xu hướng VN-Index`**. |

---

## PHẦN 3: 5 Câu Hỏi "Sát Thủ" Của Thầy & Văn Mẫu Trả Lời Ngay

1. **Thầy hỏi:** *"Làm sao em chọn ra đúng 9 mô hình với mấy con số lẻ `23,17%`, `19,23%` trong Ensemble? Tự chọn tay à?"*
   > **Trả lời:** *"Dạ không phải chọn tay ạ. Nhóm đưa toàn bộ 101 luồng mô hình trên các bộ `D0..D6` vào thuật toán **Forward Stepwise Ensemble Selection của Caruana (ICML 2004)**. Từ giỏ rỗng ban đầu, máy lặp 26 bước, mỗi bước tự động cộng 1 phiếu cho mô hình nào giúp `Macro-F1` của tổ hợp tăng mạnh nhất. Sau 26 bước, 92 mô hình yếu hoặc trùng thông tin nhận 0 phiếu tự bị loại, chỉ còn 9 mô hình bổ trợ nhau tốt nhất với số phiếu `6, 5, 4, 3, 3, 2, 2, 0.5, 0.5` trên tổng 26 phiếu. Ngoài ra ở Chương 4 nhóm cũng kiểm chứng bản không dùng trọng số lẻ — trộn đều `1/3 : 1/3 : 1/3` ba mô hình `LightGBM + XGBoost + CatBoost` trên 75 biến `mRMR` — điểm vẫn đạt `57,57%` ạ."*

2. **Thầy hỏi:** *"Tại sao có Boruta rồi mà còn phải chạy thêm mRMR làm gì?"*
   > **Trả lời:** *"Dạ vì **Boruta** là thuật toán *All-Relevant* — nó chỉ so biến thật với biến giả xáo trộn ngẫu nhiên để loại biến rác, nên vẫn giữ lại tới `~222/257` biến, trong đó còn nguyên khoảng 34 cặp biến đa cộng tuyến tương quan trên `90%`. Còn **mRMR** trừ trực tiếp độ tương quan trùng lặp giữa các biến đã chọn, giúp gọt từ `~222` biến xuống đúng `50–75` biến vừa dự báo mạnh nhất vừa không trùng ý nhau ạ."*

3. **Thầy hỏi:** *"Em chạy Feature Selection trên toàn bộ dữ liệu rồi mới chia train/test hay sao? Có bị Data Leakage không?"*
   > **Trả lời:** *"Dạ tuyệt đối không ạ. Tại từng fold năm 2022, 2023, 2024, 2025, 2026, cả bước chuẩn hóa, Boruta lẫn mRMR đều **chỉ được `fit` trên tập mẫu quá khứ đã trưởng thành nhãn (`label_end_date < ngày bắt đầu test`)**. Nhóm còn chạy thêm **Nested Walk-Forward** tách tiếp 252 phiên validation nội bộ trong quá khứ để máy tự chọn số lượng biến $K$ hoàn toàn mù với tập test mà vẫn vượt bản 257 biến ạ."*

4. **Thầy hỏi:** *"Sao trên Model đơn thì `K=50` cao nhất mà đưa vào Ensemble lại dùng `K=75`?"*
   > **Trả lời:** *"Dạ một model cây đứng đơn lẻ rất nhạy với nhiễu nên cắt sâu xuống `K=50` (giảm `80,5%` biến) cho điểm chống Overfit tốt nhất. Còn trong tổ hợp `Ultra-Ensemble v3` có nhiều nhánh phối hợp và có tầng lọc cấu trúc vĩ mô, giữ `K=75` (vẫn bỏ được `70,8%` biến thừa) giúp không làm rơi mất các biến vĩ mô ngoại sinh hỗ trợ giữa các nhánh, nhờ đó đẩy F1 lên đỉnh `60,85%` ạ."*

5. **Thầy hỏi:** *"Trên Web đang chạy trực tiếp cho người dùng là model nào?"*
   > **Trả lời:** *"Dạ trên hệ thống Web Docker hiện tại đang nhúng trực tiếp gói ONNX của nhánh ổn định **`shock_shrink` (45 đặc trưng nội sinh từ VN-Index & ETF, 100 model cây, Macro-F1 `51,37%`)** chạy trong RAM Java dưới `3ms` vì nguồn dữ liệu 45 biến này tự động đồng bộ live dễ dàng; còn nhánh mở rộng **257 biến rút gọn còn 75 biến (`Ultra-Ensemble v3`, Macro-F1 `60,85%`)** cùng **Đồ thị tác động 15.665 bài tin tức** là kết quả nghiên cứu chuyên sâu ở Chương 4 để chứng minh giới hạn cải thiện khi bổ sung vĩ mô quốc tế và chọn lọc đặc trưng ạ."*

# Từ điển khái niệm tài chính và công nghệ trong VNxCapital / EquiFolio

**Đối chiếu mã nguồn ngày 28/10/2026.** Tài liệu dành cho người mới đọc project, làm báo cáo niên luận hoặc chuẩn bị thuyết trình. Các con số ví dụ là giả định để giải thích phép tính, không phải dự báo giá hoặc kết quả đầu tư thực tế.

Mỗi nhóm giải thích **khái niệm là gì → ví dụ → project sử dụng ở đâu**. Khi mô tả triển khai, ưu tiên mã nguồn và cấu hình hiện tại thay vì mặc định mọi nội dung trong tài liệu thiết kế đều đã được xây dựng hoặc bật trên máy chạy.

## Mục lục

1. [Bức tranh tổng thể](#tong-the)
2. [Tài sản, cổ tức và giao dịch](#tai-san)
3. [Danh mục, Markowitz và quản trị rủi ro](#danh-muc)
4. [Tiết kiệm và đo lường hiệu quả](#hieu-qua)
5. [Dữ liệu thị trường và mô hình học máy](#mo-hinh)
6. [Frontend, backend và cơ sở dữ liệu](#ung-dung)
7. [Cron job, reverse proxy và triển khai](#van-hanh)
8. [Xác thực, bảo mật và độ ổn định](#bao-mat)
9. [AI Copilot, RAG và tìm kiếm tài liệu](#copilot)
10. [Kiểm thử và công cụ phát triển](#kiem-thu)
11. [Những khái niệm dễ nhầm](#de-nham)
12. [Bản đồ file và tài liệu tham khảo](#tham-khao)

<a id="tong-the"></a>

## 1. Bức tranh tổng thể

Project kết hợp ba công việc: **ghi nhận tài sản**, **phân tích/phân bổ danh mục** và **giải thích bằng AI**. Hệ thống có dữ liệu thị trường lấy từ bên ngoài, dữ liệu riêng của từng tài khoản và các phần mô phỏng.

```mermaid
flowchart LR
    U[Người dùng] --> FE[React / TypeScript]
    FE --> NX[Nginx reverse proxy]
    NX --> BE[Spring Boot / Java]
    BE --> DB[PostgreSQL / pgvector]
    BE --> ML[Mô hình ONNX hoặc worker tùy cấu hình]
    BE --> AI[Gemini / truy xuất tài liệu]
    JOB[systemd timer / Spring scheduler] --> DATA[Nguồn dữ liệu thị trường]
    DATA --> STORE[Database / kho CSV / JSON]
    STORE --> BE
    STORE --> FE
```

Đây là sơ đồ chức năng rút gọn. Một phần dữ liệu so sánh được trình duyệt đọc từ file JSON, không đi qua cùng đường với API giá thị trường.

### Robo-advisor và portfolio tracker

- **Portfolio tracker:** công cụ ghi nhận và theo dõi tài sản, giao dịch, số dư, lãi/lỗ, lịch sử giá trị danh mục.
- **Robo-advisor:** công cụ dùng quy tắc, mô hình và dữ liệu để hỗ trợ đề xuất phân bổ.
- **Trong project:** sổ cái theo dõi trạng thái tài sản; optimizer lập kế hoạch phân bổ; Copilot diễn giải. Việc có đề xuất không đồng nghĩa hệ thống đã đặt lệnh trên tài khoản chứng khoán thật.

<a id="tai-san"></a>

## 2. Tài sản, cổ tức và giao dịch

### 2.1. Tài sản và nhóm tài sản — asset / asset class

Tài sản là thứ có giá trị mà người dùng nắm giữ; nhóm tài sản gom các loại có đặc điểm tương tự.

Project phân biệt `STOCK` — cổ phiếu/ETF, `GOLD` — vàng, `SAVINGS` — tiết kiệm và `CASH` — tiền mặt. `CASH_SAVINGS` là nhóm tổng hợp tiền mặt cộng tiết kiệm trong một số phép tính, **không phải một khoản tiền thứ năm để cộng thêm vào NAV**.

**Ví dụ:** 40 triệu cổ phiếu + 20 triệu vàng + 30 triệu tiết kiệm + 10 triệu tiền mặt = 100 triệu; `CASH_SAVINGS` bằng 40 triệu nhưng không cộng thêm lần nữa.

### 2.2. Cổ phiếu — stock

Cổ phiếu thể hiện phần sở hữu trong doanh nghiệp. Người nắm giữ có thể có thu nhập từ biến động giá và cổ tức, đồng thời chịu rủi ro giảm giá.

Trong project, mã như `FPT` hoặc `HPG` xác định tài sản để tra giá và ghi nhận số lượng. [Investor.gov giải thích cổ phiếu](https://www.investor.gov/introduction-investing/investing-basics/investment-products/stocks).

### 2.3. Mã tài sản — ticker

Ticker là mã nhận diện một chứng khoán hoặc tài sản. Không phải ticker nào trong project cũng là một cổ phiếu có thể mua trực tiếp: `VNINDEX` là mã tham chiếu chỉ số, `VND` là tiền mặt, còn `GOLD_SJC` là quy ước nội bộ cho sản phẩm vàng.

### 2.4. Cổ tức — dividend

Cổ tức là khoản phân phối của doanh nghiệp cho cổ đông. Không phải doanh nghiệp nào cũng trả cổ tức và khoản này không được bảo đảm chỉ vì năm trước đã có. [Định nghĩa của Investor.gov](https://www.investor.gov/introduction-investing/investing-basics/glossary/dividend).

**Cổ tức tiền mặt:** nhận tiền theo số cổ phiếu đủ điều kiện.

```text
Cổ tức trước thuế = số cổ phiếu × tiền cổ tức trên mỗi cổ phiếu
Ví dụ: 1.000 cổ phiếu × 1.000 đồng = 1.000.000 đồng trước thuế.
Tiền thực nhận = cổ tức trước thuế − khoản khấu trừ được áp dụng.
```

**Cổ tức bằng cổ phiếu:** nhận thêm cổ phiếu. Ví dụ tỷ lệ 10% tương ứng thêm 100 cổ phiếu cho 1.000 cổ phiếu, bỏ qua xử lý phần lẻ.

**Dễ nhầm:** thêm 10% số cổ phiếu không có nghĩa tài sản tự tăng 10% ngay lập tức; phải xét điều chỉnh giá, giá vốn và điều kiện giao dịch. Nếu thông báo tỷ lệ cổ tức tiền mặt tính trên mệnh giá, không được lấy tỷ lệ đó nhân với giá thị trường.

**Trong project:** `LedgerService.recordDividend` xử lý `CASH` và `STOCK`; `DividendRequest` chứa tổng tiền/số lượng, tiền trên mỗi cổ phiếu và tỷ lệ khấu trừ. Thuế mặc định trong code là tham số ứng dụng, không phải căn cứ để khẳng định nghĩa vụ thuế của mọi trường hợp. Đây là ghi nhận do người dùng nhập, không phải xác nhận tiền thực tế đã về từ công ty chứng khoán.

### 2.5. ETF — exchange-traded fund

ETF là quỹ có chứng chỉ được giao dịch trên sàn. ETF theo chỉ số cố gắng bám một chỉ số tham chiếu; mức độ đa dạng hóa còn phụ thuộc danh mục của quỹ. [Investor.gov về ETF](https://www.investor.gov/introduction-investing/investing-basics/investment-products/mutual-funds-and-exchange-traded-2).

**Trong project:** `E1VFVN30` được dùng cho lựa chọn ETF và mô phỏng so sánh. ETF không đồng nhất với VNINDEX, cũng không phải khoản đầu tư được bảo đảm không lỗ.

### 2.6. VNINDEX / VN-Index

VN-Index là chỉ số phản ánh biến động giá của các cổ phiếu niêm yết, giao dịch trên HOSE. Đơn vị là **điểm**, không phải đồng/cổ phiếu. Có thể dùng làm thước đo thị trường hoặc benchmark. [Hướng dẫn bảng giá của Vietcap](https://www.vietcap.com.vn/san-pham-tai-chinh/huong-dan-chung-khoan-co-so/xem-bang-gia).

**Ví dụ:** chỉ số từ 1.000 lên 1.050 điểm có lợi suất giá `1.050 / 1.000 − 1 = 5%`. Điều đó không có nghĩa mọi cổ phiếu đều tăng 5%.

**Trong project:** dùng để vẽ biểu đồ, tạo đặc trưng thị trường, dự báo chế độ và so sánh hiệu suất. Không thể đặt lệnh mua trực tiếp một đơn vị VNINDEX như mua một cổ phiếu.

### 2.7. VN30, VN100 và VN30F1

- **VN30:** chỉ số của nhóm 30 doanh nghiệp được lựa chọn theo quy tắc HOSE, trong đó có tiêu chí vốn hóa và thanh khoản. Không đơn giản là tùy ý lấy 30 mã đắt nhất.
- **VN100:** kết hợp các cổ phiếu thành phần của VN30 và VNMidcap. Kho project lưu một snapshot danh sách thành viên để tải dữ liệu.
- **VN30F1:** cách gọi thông dụng của hợp đồng tương lai VN30 kỳ hạn gần; là sản phẩm khác với chỉ số cơ sở và ETF.

Thành viên chỉ số có thể thay đổi. Xem [factsheet VN30 của HOSE](https://staticfile.hsx.vn/Uploads/UploadDocuments/2438018/Form_Factsheet_MCIndices_VN_T02.2026.pdf) và [factsheet VN100 của HOSE](https://staticfile.hsx.vn/Uploads/UploadDocuments/2487402/Form_Factsheet_MCIndices_VN_T08.2026.pdf). Tài liệu này không cố định danh sách thành viên hiện tại.

### 2.8. Giá vốn bình quân — weighted average cost, WAC

Giá vốn bình quân là tổng giá vốn còn phân bổ cho vị thế chia cho số lượng đang nắm giữ.

```text
Mua 100 cổ phiếu giá 20.000 và 100 cổ phiếu giá 24.000:
Giá vốn bình quân, bỏ qua phí = 4.400.000 / 200 = 22.000 đồng/cổ phiếu.
```

Trong project, `LedgerService.analyzeCostBasis` phân tích lịch sử để tính giá vốn và lãi/lỗ. Cách đưa phí hoặc điều chỉnh cổ tức vào giá vốn phải theo chính logic ghi nhận, không mặc định mọi con số trên giao diện đều là giá mua ban đầu.

### 2.9. Lãi/lỗ chưa thực hiện và đã thực hiện

- **Unrealized P&L:** chênh lệch giá trị thị trường và giá vốn của phần vẫn đang giữ.
- **Realized P&L:** kết quả ghi nhận từ phần đã bán hoặc giao dịch đã thực hiện.

**Ví dụ:** giữ 100 cổ phiếu có giá vốn 20.000, thị giá 22.000 thì lãi chưa thực hiện là 200.000 đồng trước chi phí. Chưa bán thì đây chưa phải tiền mặt đã thu được.

### 2.10. Phí, thuế và trượt giá — slippage

Phí là chi phí giao dịch; thuế là khoản khấu trừ theo giả định/quy định áp dụng; trượt giá là chênh lệch giữa giá kỳ vọng và giá thực thi.

Project có tham số chi phí trong mô phỏng và xử lý phí/khấu trừ trong sổ cái. Số cấu hình trong code không tự thay thế biểu phí hoặc quy định hiện hành của đơn vị thực tế.

### 2.11. Giá mua vào / bán ra và spread vàng

Từ góc nhìn đơn vị báo giá: **mua vào** là giá họ mua vàng của khách; **bán ra** là giá họ bán vàng cho khách.

**Ví dụ giả định:** mua vào 8 triệu, bán ra 8,2 triệu đồng/chỉ. Người dùng mua 1 chỉ rồi bán ngay, giá thị trường không đổi, vẫn hụt 200.000 đồng do spread.

Trong mô phỏng `investmentComparison.ts`, vàng mua theo `goldSell`, bán/định giá thanh lý theo `goldBuy`; không dùng một giá cho cả hai chiều.

### 2.12. Lô giao dịch và làm tròn số lượng

Lô giao dịch là quy cách số lượng khi đặt lệnh. Project có logic quy đổi kế hoạch tiền thành số lượng cổ phiếu/ETF, trong đó một số luồng dùng lô 100.

Ví dụ có 2,5 triệu đồng, giá 20.000 đồng/cổ phiếu, mua 125 cổ phiếu về mặt số học; nếu luồng chỉ cho lô 100 thì đề xuất 100 và còn tiền dư. Đây là ràng buộc của luồng ứng dụng, không mô tả đầy đủ mọi hình thức lô lẻ trên thị trường.

<a id="danh-muc"></a>

## 3. Danh mục, Markowitz và quản trị rủi ro

### 3.1. Danh mục — portfolio; tỷ trọng — weight

Danh mục là tập hợp tài sản. Tỷ trọng là phần giá trị một tài sản/nhóm tài sản trong tổng danh mục.

```text
Tỷ trọng cổ phiếu = giá trị cổ phiếu / tổng giá trị danh mục.
40 triệu / 100 triệu = 0,40 = 40%.
```

Tỷ trọng tính bằng **giá trị**, không phải đếm số mã hoặc số lượng đơn vị. Project dùng tỷ trọng hiện tại và mục tiêu để quyết định mức lệch cần xử lý.

### 3.2. Đa dạng hóa — diversification

Phân tán đầu tư giữa các tài sản có đặc điểm khác nhau để giảm phụ thuộc vào một nguồn rủi ro. Nhiều mã cùng ngành và biến động giống nhau chưa chắc tạo đa dạng hóa tốt. Xem [Investor.gov về phân bổ và đa dạng hóa](https://www.investor.gov/introduction-investing/getting-started/asset-allocation).

Trong project, danh mục có cổ phiếu/ETF, vàng, tiền gửi và tiền mặt. Markowitz xem xét cả quan hệ biến động giữa tài sản, không chỉ lợi suất riêng từng mã.

### 3.3. Lợi suất kỳ vọng — expected return, μ

Là mức sinh lời được ước lượng cho một kỳ tương lai. Trong một số bộ giải của project, kỳ vọng được **ước lượng bằng trung bình lợi suất lịch sử**, không phải cam kết tương lai.

Dễ nhầm: điểm dự báo tăng 70/100 không có nghĩa lợi suất kỳ vọng là 70%.

### 3.4. Phương sai và độ biến động — variance / volatility, σ

Phương sai đo mức phân tán lợi suất quanh trung bình; độ biến động là căn bậc hai của phương sai. Hai danh mục cùng lợi suất trung bình có thể biến động khác nhau.

Trong project, độ biến động là một thước đo rủi ro dùng trong tối ưu và báo cáo. Nó không bao quát hết rủi ro thanh khoản, mất khả năng thanh toán hoặc sự kiện cực đoan.

### 3.5. Hiệp phương sai và tương quan — covariance / correlation

Hiệp phương sai cho biết hai chuỗi lợi suất có xu hướng biến động cùng chiều hay ngược chiều. Tương quan chuẩn hóa quan hệ đó về khoảng từ −1 đến 1 khi phương sai dương.

**Ví dụ:** nếu cổ phiếu và vàng không luôn giảm cùng lúc, phối hợp hai loại có thể giảm biến động hơn so với chỉ xét riêng rủi ro mỗi loại. Quan hệ này có thể thay đổi theo giai đoạn.

### 3.6. Lý thuyết danh mục Markowitz — mean-variance optimization, MVO

Tên đúng là **Markowitz**. Ý tưởng là lựa chọn tỷ trọng dựa trên **lợi suất kỳ vọng và rủi ro của cả danh mục**, có xét hiệp phương sai. Xem nền tảng tại [Nobel Prize về đóng góp của Markowitz](https://www.nobelprize.org/prizes/economic-sciences/1990/press-release/).

Một dạng mục tiêu khớp với bộ giải lịch sử của project:

```text
Tối đa hóa:       μᵀw − (λ/2) × wᵀΣw
Với:             tổng wᵢ = 1; wᵢ ≥ 0

w: tỷ trọng; μ: vector lợi suất kỳ vọng;
Σ: ma trận hiệp phương sai; λ: mức ngại rủi ro.
```

**Ví dụ:** không đơn giản chọn mã có lợi suất lịch sử cao nhất. Một mã lợi suất thấp hơn nhưng ít đồng biến với các mã còn lại có thể làm danh mục tốt hơn theo hàm mục tiêu.

**Trong project có hai phạm vi cần phân biệt:**

| Phần | Cách dùng Markowitz trong mã |
|---|---|
| `HistoricalOptimizer.java` | Nhận 2–8 mã khác nhau; cần ít nhất 61 ngày giá chung; lấy tối đa 253 ngày giá để tạo tối đa 252 lợi suất; ước lượng μ, Σ; giải projected gradient với tỷ trọng không âm và tổng bằng 1 |
| `investmentComparison.ts` | Mô phỏng bốn nhóm ETF, vàng, tiết kiệm, tiền mặt; dùng cửa sổ 126 dòng quan sát trước ngày thực thi; có trần tỷ trọng và giả định riêng cho lãi suất tiền gửi |

Hai nơi cùng họ tối ưu mean-variance nhưng **không phải cùng một bộ tham số, tập tài sản hoặc cửa sổ dữ liệu**. Project không chứng minh một chiến lược luôn tốt hơn mọi chiến lược khác chỉ vì mang tên Markowitz.

### 3.7. Hệ số ngại rủi ro — λ, lambda

Lambda càng lớn thì hàm mục tiêu càng phạt biến động mạnh; nhỏ hơn thì cho phép ưu tiên lợi suất nhiều hơn, trong các ràng buộc hiện có.

`ProfileService` ánh xạ điểm khảo sát bằng `λ = 10 − 0,09 × riskScore`. Ví dụ điểm 60 cho λ = 4,6. Đây là quy tắc thiết kế của ứng dụng, không phải hằng số tài chính phổ quát.

### 3.8. Biên hiệu quả — efficient frontier

Là tập danh mục không bị một danh mục khác vượt trội đồng thời về lợi suất kỳ vọng và rủi ro trong cùng mô hình/ràng buộc.

Trong `HistoricalOptimizer`, trường `frontier` lấy mẫu các nghiệm khi thay λ từ 1 đến 10, bước 0,5. Cần hiểu đó là tập điểm tính được từ bộ giải, không tự khẳng định là toàn bộ biên hiệu quả liên tục và chính xác của mọi danh mục có thể có.

### 3.9. Long-only, fully invested và projected gradient

- **Long-only:** không có tỷ trọng âm; bộ giải không dùng vị thế bán khống.
- **Fully invested:** tổng tỷ trọng bằng 100% trong tập tài sản mô hình; tập đó có thể bao gồm tiền mặt.
- **Projected gradient:** cập nhật tỷ trọng theo hướng cải thiện mục tiêu rồi chiếu về miền hợp lệ, như không âm và tổng bằng 1.

`HistoricalOptimizer.solve/project` thực hiện ý tưởng này. Không được nhầm đây là mô hình ML học ra giá cổ phiếu.

### 3.10. SAA — strategic asset allocation

Phân bổ chiến lược: tỷ trọng dài hạn làm mốc, dựa trên mục tiêu và mức chấp nhận rủi ro.

Ví dụ minh họa: 40% cổ phiếu, 20% vàng, 30% tiết kiệm, 10% tiền mặt. Trong project, khảo sát hoặc cấu hình người dùng tạo các tỷ trọng mục tiêu được lưu trong `portfolio_targets`.

### 3.11. TAA — tactical asset allocation

Điều chỉnh tỷ trọng quanh mốc SAA theo tín hiệu hoặc điều kiện thị trường. `PortfolioOptimizerService` kết hợp lựa chọn của người dùng và kết quả dự báo để tạo mục tiêu.

**Ví dụ đúng cho nhánh `DirectionalTaaPolicy`:** mốc cổ phiếu 35%, tín hiệu tăng +1 thì cộng 10 **điểm phần trăm**, thành 45%, nếu TAA được chọn và dữ liệu khả dụng. Đây không phải tăng tương đối 10% để thành 38,5%.

Project còn có nhánh chính sách khác như `NetTaaPolicy`; phải xem cấu hình/nhánh chạy. TAA có thể bị tắt hoặc giữ SAA khi không đủ dữ liệu; không mặc định mọi tài khoản đều đang dùng TAA.

### 3.12. Tái cân bằng — rebalance; độ lệch — drift

Tái cân bằng là mua/bán hoặc điều chuyển phần tài sản để tiến về tỷ trọng mục tiêu. Drift là chênh lệch tỷ trọng hiện tại và mục tiêu.

Ví dụ mục tiêu cổ phiếu 40% nhưng tăng giá khiến hiện tại thành 50%: lệch +10 điểm phần trăm. Mua thêm bằng tiền mới cũng có thể là cách tái cân bằng, không nhất thiết luôn phải bán.

Trong project, kế hoạch phụ thuộc số dư, lô giao dịch, phí, tiền gửi đang khóa và dữ liệu giá. Khi xác nhận, backend dựng lại/kiểm tra kế hoạch hiện tại; đề xuất cũ không phải lệnh được phép dùng mãi.

<a id="hieu-qua"></a>

## 4. Tiết kiệm và đo lường hiệu quả

### 4.1. Tiền gốc, kỳ hạn, đáo hạn, tất toán và tái tục

| Thuật ngữ | Giải thích | Ví dụ |
|---|---|---|
| Tiền gốc — principal | Khoản tiền ban đầu gửi/đầu tư | Gửi 100 triệu |
| Kỳ hạn — term | Thời gian thỏa thuận giữ khoản gửi | 6 tháng |
| Đáo hạn — maturity | Ngày kết thúc kỳ hạn | Sổ đến ngày được xác định khi mở |
| Tất toán — settlement | Đóng sổ, nhận lại gốc và lãi theo cách tính áp dụng | Rút khi đáo hạn hoặc trước hạn |
| Tái tục — renewal | Mở tiếp kỳ mới sau khi kỳ cũ kết thúc | Có thể nhập lãi vào gốc, tùy chế độ |

Trong project, trạng thái sổ và quy tắc tất toán nằm trong `LedgerService`, `SavingsDeposit`, `SavingsInterest`. Tái tục khác với việc cứ giữ nguyên một ngày đáo hạn đã qua.

### 4.2. Lãi đơn và lãi kép — simple / compound interest

**Lãi đơn** tính trên tiền gốc của kỳ. **Lãi kép** xuất hiện khi lãi được nhập vào vốn và tiếp tục sinh lãi. [Investor.gov về lãi kép](https://www.investor.gov/introduction-investing/investing-basics/glossary/compound-interest).

```text
Giả định lãi cố định 6%/năm và nhập lãi mỗi năm:
100 triệu × (1 + 0,06)² = 112,36 triệu sau 2 năm.
Lãi đơn 2 năm: 100 triệu × (1 + 0,06 × 2) = 112 triệu.
```

Không dùng công thức ghép lãi hàng năm để mô tả mọi sổ trong app. `SavingsInterest.accrued` tính lãi theo số ngày và mức lãi suất phần trăm năm, với mẫu số `36500`; hiệu ứng lãi kép xuất hiện khi khoản đáo hạn được tái tục với gốc mới. Các màn mô phỏng có giả định riêng cần đọc kèm.

### 4.3. Tất toán trước hạn và chi phí cơ hội

Rút trước hạn có thể áp dụng lãi suất khác với giữ đến đáo hạn. Trong project, `savings.early-withdrawal-rate` là tham số dùng cho quy tắc đó.

**Chi phí cơ hội** là lợi ích bị bỏ lỡ của phương án không chọn; ví dụ phần lãi có thể nhận thêm nếu giữ sổ đến hạn. Nó không nhất thiết là một khoản phí tiền mặt được ngân hàng thu.

### 4.4. NAV và giá trị danh mục

NAV nói chung là giá trị tài sản ròng sau khi trừ nghĩa vụ liên quan. Trong project, `totalNAV`/`totalNetWorth` được dùng cho giá trị danh mục theo phạm vi các tài sản và định giá đang được ghi nhận; không suy diễn ứng dụng đã biết mọi khoản nợ ngoài hệ thống của người dùng.

Ví dụ 100 cổ phiếu × 20.000 đồng + 3 triệu tiền mặt = 5 triệu đồng, nếu chưa có thành phần khác. Không lấy số dư 100 cổ phiếu cộng trực tiếp với 3 triệu đồng.

### 4.5. Lợi nhuận tuyệt đối và tỷ suất sinh lời — profit / return

Lợi nhuận tuyệt đối tính bằng tiền; tỷ suất sinh lời là tỷ lệ so với vốn theo phương pháp đo được chọn.

Không có dòng tiền, bỏ qua phí: mua 100 triệu, bán 110 triệu thì lãi 10 triệu, lợi suất 10%. Tăng 10% rồi giảm 10% cho kết quả `1,1 × 0,9 − 1 = −1%`, không phải 0%.

Nếu tài khoản từ 100 lên 150 triệu do nạp thêm 50 triệu, đó không phải lợi nhuận đầu tư 50%.

### 4.6. Dòng tiền ngoài — external cash flow

Tiền nạp thêm/rút ra khỏi phạm vi danh mục. Chuyển tiền từ ví sang sổ tiết kiệm **bên trong** danh mục không giống nạp vốn mới từ bên ngoài.

Trong `PerformanceService`, vốn nạp/rút được tách khỏi biến động đầu tư để tránh tính nhầm hiệu suất. Cổ tức là thu nhập của khoản đầu tư, khác với người dùng tự nạp vốn.

### 4.7. Modified Dietz, TWR và XIRR

- **Modified Dietz:** ước lượng lợi suất của kỳ, có xét quy mô và thời điểm dòng tiền ngoài.
- **TWR — time-weighted return:** liên kết lợi suất các kỳ con được chia theo dòng tiền, nhằm giảm ảnh hưởng quyết định nạp/rút vốn.
- **XIRR:** tìm tỷ suất năm cân bằng giá trị chiết khấu của các dòng tiền tại ngày thực tế; nhạy với thời điểm và quy mô đầu tư.

```text
Modified Dietz của một kỳ:
R = (V_cuối − V_đầu − tổng CF) / (V_đầu + tổng trọng_số_thời_gian × CF)
```

Project liên kết các kỳ Modified Dietz và ghi rõ **không phải TWR nội ngày chính xác**; có hàm XIRR riêng. Nếu không tìm được nghiệm phù hợp hoặc thiếu dữ liệu, không được đọc `null` như lợi suất 0%.

### 4.8. Quy đổi theo năm — annualization

Chuyển thước đo từ ngày/kỳ quan sát sang cơ sở năm theo một quy ước. Không phải lời hứa rằng kết quả ngắn hạn sẽ lặp lại cả năm.

Project dùng `252` trong ước lượng lợi suất/hiệp phương sai của `HistoricalOptimizer`, nhưng `365.25` cho một số báo cáo dựa trên ngày lịch trong `PerformanceService`. Phải giữ nhất quán chuỗi dữ liệu và quy ước trước khi so sánh.

### 4.9. Sharpe ratio và lãi suất phi rủi ro — risk-free rate, Rf

Sharpe so sánh lợi suất vượt mức tham chiếu phi rủi ro với độ biến động, trên cùng cơ sở thời gian.

```text
Cách nhìn đơn giản: Sharpe ≈ (R_danh_mục − Rf) / độ_biến_động
Ví dụ giả định: (10% − 4%) / 15% = 0,4.
```

Project tính từ chuỗi lợi suất và tham số Rf. Mức Rf đại diện và dữ liệu thưa ảnh hưởng kết quả; không áp một ngưỡng Sharpe để khẳng định danh mục chắc chắn tốt.

### 4.10. Drawdown và maximum drawdown — MDD

Drawdown là mức giảm từ một đỉnh đã đạt; MDD là mức giảm lớn nhất trong kỳ xét.

Ví dụ đường giá trị đã điều chỉnh dòng tiền đi từ 100 lên 120 rồi xuống 90: sụt giảm từ đỉnh là `(120 − 90) / 120 = 25%`. Khác với lỗ 10% so với vốn 100 ban đầu.

Trong project, báo cáo dùng đường tăng trưởng điều chỉnh vốn nạp/rút, tránh coi việc người dùng rút tiền là sụt giảm do đầu tư.

### 4.11. Benchmark, alpha và beta

- **Benchmark:** thước đo so sánh, như VNINDEX.
- **Alpha:** thuật ngữ thường dùng cho hiệu quả vượt mức mô hình/tham chiếu; định nghĩa phải ghi rõ.
- **Beta:** độ nhạy lợi suất đối với thị trường trong một mô hình thống kê cụ thể.

Project đang hiển thị `alphaPercent` từ chênh lệch lợi suất danh mục với benchmark trong các hàm hiệu suất đã đọc; **không phải Jensen alpha**. `beta` có nhánh trả `null`; không được nói rằng hệ thống luôn tính beta nếu chưa có ước lượng đó.

<a id="mo-hinh"></a>

## 5. Dữ liệu thị trường và mô hình học máy

### 5.1. OHLCV, phiên và horizon T+N

**OHLCV** gồm Open — mở cửa, High — cao nhất, Low — thấp nhất, Close — đóng cửa, Volume — khối lượng của kỳ quan sát.

**Phiên** là một kỳ giao dịch; **horizon** là khoảng dự báo. `T+20` trong project là 20 phiên tương lai theo hợp đồng mô hình, không mặc định 20 ngày lịch hoặc quy định thanh toán chứng khoán.

### 5.2. MA, RSI, momentum và đặc trưng — feature

- **MA20/MA50/MA200:** trung bình giá của 20/50/200 phiên theo quy tắc tính.
- **Momentum:** mức/xu hướng thay đổi giá trong một cửa sổ.
- **RSI:** chỉ báo động lượng thường biểu diễn từ 0 đến 100.
- **Feature:** một đại lượng đưa vào mô hình, như `ret20`, `vol20`, độ lệch so với MA hoặc lợi suất tương đối với VNINDEX.

`UniversalStockFeatures` tạo bộ đặc trưng cố định. Một số giá trị nội bộ có thể là tỷ lệ 0–1, dù cách hiển thị RSI quen thuộc là 0–100. Không đọc trực tiếp số đã chuẩn hóa như giá gốc.

### 5.3. Training và inference

**Training — huấn luyện:** dùng dữ liệu và thuật toán để học tham số. **Inference — suy luận:** dùng mô hình đã có để tính đầu ra cho dữ liệu mới.

Trong project, thư mục `ml/` chứa công việc dữ liệu/nghiên cứu/huấn luyện; Java có thể chạy mô hình ONNX để suy luận. Mỗi lần người dùng mở dự báo không đồng nghĩa huấn luyện lại toàn bộ mô hình.

### 5.4. Logistic Regression, CatBoost và RBF

| Mô hình | Giải thích ngắn | Liên hệ project |
|---|---|---|
| Logistic Regression | Mô hình phân loại dùng hàm logistic trên tổ hợp đặc trưng | Một model ID của luồng dự báo cổ phiếu |
| CatBoost | Một thuật toán gradient boosting trên cây quyết định | Luồng dự báo có model ID `catboost` |
| RBF | Hàm cơ sở xuyên tâm, mô tả quan hệ phi tuyến theo khoảng cách đặc trưng | Giao diện hiện ghi “RBF xấp xỉ”; không tự đồng nhất mọi model RBF với cùng một SVM/kernel |

`ProStockForecastService` nhận ba ID `logistic`, `catboost`, `rbf`, đọc metadata và model từ bundle. Có đường phục vụ trong code không bảo đảm model luôn sẵn sàng nếu bundle lỗi hoặc thiếu dữ liệu.

### 5.5. RNN, LSTM và GRU

RNN xử lý chuỗi theo trạng thái; LSTM và GRU dùng cơ chế cổng để kiểm soát thông tin theo thời gian. Trong project có nghiên cứu/thử nghiệm các họ mô hình chuỗi này trong `ml/` và tài liệu kết quả.

Không lấy tên một thử nghiệm thành kết luận rằng mọi dự báo trên web hiện được tạo bởi LSTM/GRU. Cần đối chiếu service, cấu hình và bundle đang được chọn.

### 5.6. Regime — chế độ thị trường; score và probability

Regime là cách mô hình phân loại bối cảnh như tăng/giảm/trung tính hoặc các trạng thái được định nghĩa trong hợp đồng.

Score là đầu ra của mô hình; probability là xác suất theo diễn giải và kiểm định phù hợp. Điểm 0,7 không tự chứng minh “70% cơ hội có lãi”. Các luồng dự báo hiện có cảnh báo điểm chưa được hiệu chuẩn thành xác suất.

### 5.7. Backtest, out-of-sample và walk-forward

- **Backtest:** mô phỏng chiến lược trên lịch sử theo các giả định về giao dịch, chi phí và dữ liệu.
- **Out-of-sample — OOS:** đánh giá trên dữ liệu không dùng để chọn/học mô hình theo quy trình đã xác định.
- **Walk-forward:** tại mỗi thời điểm, chỉ học/chọn từ phần quá khứ rồi đánh giá ở đoạn sau.

Bộ so sánh có cửa sổ Markowitz chỉ lấy dữ liệu **trước** ngày thực thi. Kết quả lịch sử tốt vẫn phụ thuộc giả định và không bảo đảm kết quả tương lai.

### 5.8. Data leakage, look-ahead bias và survivorship bias

| Khái niệm | Ví dụ dễ hiểu |
|---|---|
| Data leakage | Thông tin của tập kiểm thử lọt vào quá trình học/chọn mô hình |
| Look-ahead bias | Quyết định mua sáng nay dùng giá đóng cửa chiều nay |
| Survivorship bias | Dùng danh sách doanh nghiệp còn trong rổ hiện tại để đánh giá quá khứ, bỏ qua mã đã rời rổ |

Kho VN100 của project ghi rõ snapshot thành viên hiện tại không phải lịch sử thành phần point-in-time. Đủ nhiều năm dữ liệu không tự loại bỏ các sai lệch này.

### 5.9. Accuracy, balanced accuracy và AUC

Accuracy là tỷ lệ dự đoán đúng; balanced accuracy trung bình hóa mức nhận diện giữa các lớp; ROC-AUC đo khả năng xếp hạng phân biệt lớp trong bài toán phù hợp.

Ví dụ nếu 80% mẫu là tăng, mô hình luôn đoán tăng có thể đạt accuracy 80% nhưng không hữu ích khi thị trường giảm. Cần xem baseline, thời gian đánh giá và phân bố nhãn; AUC không phải tỷ suất lợi nhuận.

### 5.10. ONNX, ONNX Runtime và model contract

**ONNX** là định dạng biểu diễn mô hình; **ONNX Runtime** là bộ thực thi mô hình. Project dùng thư viện Java để chạy bundle ONNX trong backend. [Tài liệu ONNX Runtime](https://onnxruntime.ai/docs/).

**Model contract** là hợp đồng về tên/thứ tự đặc trưng, kích thước tensor, kỳ dự báo, ngữ nghĩa đầu ra và phiên bản/hash. Sai thứ tự feature vẫn có thể cho ra một số, nhưng số đó không còn đúng nghĩa. Các service kiểm tra contract/hash trước khi dùng bundle.

### 5.11. `asOf`, `updatedAt`, `generatedAt` và dữ liệu cũ

- `asOf`/`latestDate`: ngày quan sát/phiên cuối nằm trong bộ dữ liệu hoặc kết quả.
- `updatedAt`: thời điểm một bản ghi/cache được cập nhật, theo ngữ nghĩa endpoint.
- `generatedAt`: thời điểm tạo artifact như JSON so sánh.
- **Stale data:** dữ liệu đã cũ so với yêu cầu sử dụng.

Một file vừa tạo hôm nay vẫn có thể chỉ chứa phiên hôm qua. Cron chạy thành công không tự chứng minh provider có phiên mới. Không thay `asOf` bằng ngày máy chủ để tạo cảm giác cập nhật.

<a id="ung-dung"></a>

## 6. Frontend, backend và cơ sở dữ liệu

### 6.1. Bảng công nghệ được đối chiếu trong mã

| Thành phần | Công nghệ / cơ chế thấy trong project | Vai trò |
|---|---|---|
| Frontend | React 18, TypeScript, Vite, Tailwind CSS, Recharts, Lucide | Giao diện, build, định kiểu, biểu đồ, icon |
| Backend | Java 21, Spring Boot 3.5.16, Spring MVC, Spring Security | API và nghiệp vụ |
| Truy cập dữ liệu | Spring Data JPA/Hibernate và `JdbcTemplate` | Mapping entity và SQL trực tiếp |
| Database | PostgreSQL; Compose dùng image họ pgvector PostgreSQL 16 | Dữ liệu tài khoản, sổ cái, giá và truy xuất tài liệu |
| Migration | Flyway; entrypoint migration riêng trong Compose | Quản lý phiên bản schema |
| Giới hạn API | Bucket4j, limiter trong Java, nginx `limit_req`/`limit_conn` | Hạn mức và số kết nối |
| Suy luận ML | ONNX Runtime Java; nhánh worker Python tùy cấu hình | Tính dự báo |
| Copilot | Gọi Gemini/Vertex AI bằng HTTP và Google auth; có chế độ local/fallback | Sinh/diễn giải câu trả lời |
| Tìm tài liệu | PostgreSQL full-text, pgvector, RRF | Truy xuất theo từ khóa/ngữ nghĩa |
| Triển khai | Docker, Docker Compose, Nginx; có lớp Cloudflare trong kiểm tra web thực tế | Đóng gói, phục vụ và chuyển tiếp request |
| Tác vụ nền | Spring scheduler và systemd service/timer | Đồng bộ, backup, theo dõi vận hành |
| Kiểm thử | JUnit 5, Mockito, Node test runner; script browser Playwright | Kiểm thử các lớp và luồng |

Phiên bản trên mô tả manifest/cấu hình đã đọc, không tuyên bố mọi container đang chạy đã được rebuild từ HEAD mới nhất. Embedding, native worker và một số nhánh TAA là **tùy cấu hình**.

### 6.2. React, component, state và hook

React xây giao diện từ các component. **State** lưu trạng thái khiến giao diện thay đổi; **hook** như `useState`, `useEffect`, `useRef` quản lý state, tác vụ phụ hoặc tham chiếu.

Ví dụ `KnowledgeLibrary` giữ trạng thái mở form, nội dung, lỗi và kết quả tìm. `AuthContext` chia sẻ danh tính đăng nhập cho các component; nó không thay thế việc kiểm tra quyền ở backend.

### 6.3. TypeScript, Vite, Tailwind và Recharts

- **TypeScript:** bổ sung kiểm tra kiểu cho JavaScript; không tự kiểm tra an toàn mọi JSON từ mạng lúc chạy.
- **Vite:** chạy môi trường phát triển và tạo bản build frontend.
- **Tailwind CSS:** bộ utility class cho giao diện; token màu và theme nằm trong CSS/cấu hình.
- **Recharts:** dựng biểu đồ React; **Lucide** cung cấp icon.

Production phục vụ file đã build bằng Nginx, không mặc định chạy Vite dev server để phục vụ người dùng.

### 6.4. Web Worker và polling

**Web Worker** chạy tác vụ tính toán tách khỏi luồng giao diện; project dùng worker cho mô phỏng so sánh để giảm việc chặn thao tác người dùng.

**Polling** là định kỳ hỏi lại dữ liệu, như mỗi phút gọi lại API/JSON. Polling của trình duyệt chỉ lấy dữ liệu đang được phục vụ; **không phải cron tải dữ liệu thị trường vào server**.

### 6.5. API, endpoint, HTTP và JSON

API là giao diện giữa các thành phần; endpoint là địa chỉ/thao tác cụ thể. Project dùng HTTP và JSON cho nhiều endpoint `/api/v1/...`.

Ví dụ `GET /api/v1/market/vnindex` đọc tóm tắt; `POST /api/v1/knowledge/documents` gửi tài liệu. HTTP có method, header, body và status. Các mã thường gặp: `400` đầu vào không hợp lệ, `401` chưa xác thực, `403` bị từ chối quyền/bảo vệ, `429` vượt hạn mức, `500` lỗi server.

### 6.6. Controller, service, repository và DTO

| Thành phần | Câu hỏi nó giải quyết | Ví dụ |
|---|---|---|
| Controller | Request nào gọi thao tác nào, nhận/trả dữ liệu gì? | `KnowledgeController` |
| Service | Quy tắc nghiệp vụ và cách phối hợp xử lý? | `KnowledgeService`, `LedgerService` |
| Repository | Đọc/ghi dữ liệu bền vững như thế nào? | `AccountRepository` |
| DTO | Dữ liệu nào được trao đổi qua lớp/API? | `RebalancePlanDTO` |

Project là ứng dụng backend có nhiều module nghiệp vụ trong cùng chương trình triển khai. Có các container phụ trợ không tự biến backend thành kiến trúc microservices đầy đủ.

### 6.7. Dependency injection — DI

Đối tượng nhận các phụ thuộc cần dùng từ framework thay vì tự tạo tất cả. Ví dụ constructor của `KnowledgeService` nhận `JdbcTemplate` và `ObjectMapper`.

Spring quản lý các bean/service, giúp thay phụ thuộc bằng mock khi kiểm thử. Annotation không tự bảo đảm đúng nghiệp vụ; phương thức vẫn cần validation và phân quyền thích hợp.

### 6.8. ORM, JPA/Hibernate, JDBC và SQL

ORM ánh xạ đối tượng sang bảng; JPA là API/đặc tả Java liên quan và Hibernate là implementation được dùng qua starter. `JdbcTemplate` hỗ trợ chạy SQL trực tiếp.

Project dùng cả hai: repository/entity cho nhiều tài khoản/giao dịch; SQL trực tiếp cho báo cáo, mục tiêu, RAG và dữ liệu chuẩn bị sẵn. Giá trị tham số cần được bind, không ghép thẳng vào cấu trúc SQL.

### 6.9. PostgreSQL, khóa và index

PostgreSQL là hệ quản trị cơ sở dữ liệu quan hệ.

- **Primary key:** định danh duy nhất của dòng.
- **Foreign key:** ràng buộc tham chiếu giữa các bảng.
- **Unique constraint:** ngăn trùng theo khóa được quy định.
- **Index:** cấu trúc giúp truy vấn hiệu quả hơn, có chi phí lưu trữ/cập nhật.

Ví dụ dữ liệu giá có khóa theo mã và ngày để không tạo vô số dòng trùng cùng phiên. Index không thay thế kiểm tra quyền người sở hữu.

### 6.10. Transaction, ACID, commit và rollback

Transaction gom nhiều thao tác thành đơn vị xử lý. **Commit** xác nhận thay đổi; **rollback** hủy phần chưa commit khi xử lý thất bại theo cơ chế transaction.

ACID gồm tính nguyên tử, nhất quán, cô lập và bền vững. Ví dụ ghi giao dịch mua cần cập nhật ví, số lượng và bút toán liên quan cùng nhau, tránh chỉ trừ tiền mà không tăng tài sản. [PostgreSQL giải thích transaction](https://www.postgresql.org/docs/16/tutorial-transactions.html).

Project dùng `@Transactional` và transaction của database. Đánh dấu annotation không tự làm cho mọi lời gọi mạng bên ngoài có thể rollback; tác dụng còn phụ thuộc cách gọi và ranh giới transaction.

### 6.11. Sổ cái kép — double-entry ledger

Một nghiệp vụ được ghi thành các bút toán đối ứng để theo dõi tiền/tài sản đi đâu và đến từ đâu.

**Ví dụ mua 100 cổ phiếu giá 20.000, phí 3.000:** ví giảm 2.003.000 đồng; vị thế tăng 100 cổ phiếu, giá trị giao dịch 2.000.000; chi phí 3.000. Phải xét giá trị tiền quy đổi để cân bằng, không cộng trực tiếp 100 cổ phiếu với số đồng.

Trong project, `transactions`, `entries`, `accounts` và `monetaryValue` phục vụ việc đó. Sổ cái ứng dụng ghi nhận/mô phỏng, không phải chứng từ khớp lệnh của sàn.

### 6.12. Optimistic locking, row lock và xử lý đồng thời

**Optimistic locking:** dùng version để phát hiện trạng thái đã bị cập nhật kể từ lúc đọc. **Row lock:** khóa dòng trong transaction cho thao tác cần tuần tự hóa, ví dụ `SELECT ... FOR UPDATE`.

Project có `@Version` ở entity tài khoản và khóa dòng trong một số bộ đếm/quy trình quản trị. Chúng xử lý các xung đột cụ thể, không phải lời khẳng định mọi race condition trong hệ thống đều đã được loại bỏ.

### 6.13. Flyway, migration và connection pool

**Migration** là thay đổi schema có phiên bản như `V17__...sql`; **Flyway** quản lý việc áp dụng. Compose có tiến trình migration riêng trước khi backend khởi động; cấu hình Hibernate kiểm tra schema thay vì tự tùy ý sửa toàn bộ cấu trúc.

**Connection pool** tái sử dụng một nhóm kết nối database. HikariCP trong cấu hình giới hạn pool 15 kết nối; không phải mỗi request được tạo vô hạn kết nối mới.

<a id="van-hanh"></a>

## 7. Cron job, reverse proxy và triển khai

### 7.1. Cron job là gì?

Cron job là tác vụ được chạy theo lịch. Với cron truyền thống, biểu thức có 5 trường thường được hiểu là phút, giờ, ngày tháng, tháng và ngày tuần.

```cron
*/15 * * * * command
```

Ví dụ này chỉ minh họa cron truyền thống chạy mỗi 15 phút. **Các job VN100/so sánh của project đang được cài bằng systemd timer**, không phải chỉ cần tìm một dòng như trên trong `crontab`.

### 7.2. systemd service và timer

**Service** mô tả công việc/cách chạy; **timer** mô tả khi nào kích hoạt. Một timer có thể gọi service tương ứng. [Tài liệu systemd.timer](https://www.freedesktop.org/software/systemd/man/latest/systemd.timer.html).

Cấu hình project sau bản sửa lịch ngày 28/10/2026:

```ini
[Timer]
OnCalendar=*-*-* *:00/15:00 Asia/Ho_Chi_Minh
Persistent=true
AccuracySec=1s
Unit=equifolio-vn100-sync.service
```

Các mốc dự kiến là phút 00, 15, 30, 45 theo UTC+7. `Persistent=true` hỗ trợ kích hoạt bù một mốc bị lỡ; không có nghĩa phát lại từng lần của mọi mốc đã lỡ. Cũng không biến dữ liệu nguồn cũ thành mới.

### 7.3. `ExecStart`, `After`, `Requires`, `RestartSec` và oneshot

| Cấu hình | Ý nghĩa trong project |
|---|---|
| `ExecStart` | Lệnh thực thi, ví dụ gọi Python đồng bộ kho |
| `ExecStartPost` | Bước sau xử lý chính, như seed hoặc xuất file |
| `After` | Quy định thứ tự khi các unit được khởi động cùng đợt |
| `Requires` | Tạo dependency bắt buộc; kết hợp `After` để chờ đồng bộ trước khi tạo JSON |
| `RestartSec` | Khoảng chờ khi có cơ chế restart sau lỗi; không phải lịch chạy định kỳ thành công |
| `Type=oneshot` | Chạy công việc rồi kết thúc; timer không tạo thêm instance chồng lên service cùng unit đang chạy |

Đây là giải thích gắn với các unit đang có trong `ops/systemd`; chi tiết dependency còn theo cơ chế systemd unit/service.

### 7.4. Spring scheduler và khác biệt với cron truyền thống

Trong Java, `@Scheduled` cho phép lập lịch ngay trong tiến trình backend. Spring thường dùng biểu thức cron **6 trường, có giây đầu tiên**.

```java
@Scheduled(cron = "0 */15 9-16 * * MON-FRI", zone = "Asia/Bangkok")
```

Đoạn hiện có nghĩa là giây 0, mỗi 15 phút trong các giờ 09–16, từ thứ Hai đến thứ Sáu. `Asia/Bangkok` và `Asia/Ho_Chi_Minh` cùng UTC+7 trong phạm vi này. Không sao chép nguyên biểu thức 6 trường sang crontab 5 trường.

**`fixedDelay`:** chờ một khoảng từ khi lượt trước kết thúc. **`fixedRate`:** nhắm các mốc cách nhau từ lịch bắt đầu, việc thực thi còn phụ thuộc executor. Project có cả lịch cron và fixed-delay cho các job khác nhau.

### 7.5. Pipeline đồng bộ, retry và `--refresh`

Pipeline là chuỗi bước có quan hệ dữ liệu: tải → kiểm tra → lưu → tạo dữ liệu dẫn xuất → xuất ra nơi web phục vụ.

Trong project: VN100 sync → seed lịch sử → tạo JSON so sánh → copy file tạm → rename sang file phục vụ. `--refresh` buộc script tải lại dù ngày yêu cầu trùng với lần trước; `retry` thử lại khi xử lý thất bại.

Chi tiết sự cố thực tế nằm trong [báo cáo sửa lịch cập nhật](BAO_CAO_SUA_LOI_LICH_CAP_NHAT_DU_LIEU_2026-10-28.md).

### 7.6. Reverse proxy là gì?

Reverse proxy là máy chủ đứng trước ứng dụng, nhận request từ client và chuyển tiếp tới server phía sau. [Hướng dẫn Nginx Reverse Proxy](https://docs.nginx.com/nginx/admin-guide/web-server/reverse-proxy/).

**Trong project:** trình duyệt gọi cùng tên miền; Nginx trả file frontend hoặc chuyển `/api/...` tới backend. Ví dụ rút gọn theo cấu hình hiện tại:

```nginx
location /api/ {
    proxy_pass http://backend:8080;
}
```

Các giới hạn, header và include thật còn nằm trong `frontend/nginx.conf` và `frontend/api-proxy.conf`. `backend` là tên service trong mạng Docker, không phải tên miền công khai.

**Phân biệt:** forward proxy thường đại diện cho phía client khi đi ra Internet; reverse proxy đại diện cho phía server khi nhận truy cập.

### 7.7. Nginx và static file

Nginx vừa là web server phục vụ HTML/JS/CSS/ảnh đã build, vừa là reverse proxy cho API. Các tác vụ tính toán nghiệp vụ vẫn do backend/worker đảm nhiệm.

Ví dụ `/assets/...js` đọc file; `/api/v1/market/vnindex` được chuyển tới Java. Build lại file trong máy làm việc chưa có nghĩa file trong container frontend đã thay đổi.

### 7.8. DNS, tên miền, IP và port

**DNS** phân giải tên miền sang thông tin định tuyến; **IP** xác định địa chỉ mạng; **port** xác định cổng dịch vụ.

Project có frontend container cổng 80, backend cổng 8080 và PostgreSQL cổng 5432. Trong Compose, backend không được khai báo host port công khai; Postgres/pgweb bind loopback trong cấu hình đã đọc.

`localhost` bên trong một container chỉ container đó, không tự trỏ tới container khác. Vì thế Nginx dùng `backend:8080` theo service name.

### 7.9. HTTP, HTTPS/TLS và Cloudflare

HTTPS dùng TLS để bảo vệ truyền thông trên kết nối được thiết lập. Cloudflare có thể làm lớp biên trước origin, cung cấp chức năng proxy/CDN và các kiểm soát tùy cấu hình.

Trong các lần kiểm tra web của project có header Cloudflare; Nginx repo đang lắng nghe cổng 80. Không vì trình duyệt hiện HTTPS mà tự khẳng định mọi đoạn từ Cloudflare tới origin đều dùng cùng chế độ TLS; cần xem cấu hình triển khai thực tế.

```text
Trình duyệt → lớp biên Cloudflare → Nginx → backend:8080 → PostgreSQL
```

### 7.10. Cache, TTL, CDN và invalidation

- **Cache:** giữ bản kết quả để tái sử dụng.
- **TTL:** thời gian một bản cache được xem là còn hạn theo chính sách.
- **CDN:** mạng phân phối nội dung gần người dùng; không phải mọi response đều được cache.
- **Invalidation:** làm mất hiệu lực bản cũ khi trạng thái thay đổi.

Project có nhiều loại cache: VNINDEX trong RAM backend, cache quote giới hạn số phần tử, dữ liệu lịch sử trong DB/CSV, file JSON và cache static asset. [Cloudflare giải thích caching](https://www.cloudflare.com/learning/cdn/what-is-caching/).

Ví dụ xóa cache trình duyệt không buộc script Python tải lại CSV. Ngược lại, DB đã có phiên mới không tự làm đổi một JSON chưa được tạo/xuất lại.

### 7.11. Docker image, container, Dockerfile và Compose

- **Image:** gói khuôn mẫu gồm môi trường và file cần thiết.
- **Container:** instance đang chạy từ image.
- **Dockerfile:** mô tả cách tạo image.
- **Docker Compose:** mô tả các service, mạng, volume và phụ thuộc để chạy cùng nhau.

Compose của project có backend, frontend, postgres, migrate và pgweb. Đổi code trên host không tự sửa image đã build; restart container cùng image cũng không tự biên dịch code mới.

### 7.12. Multi-stage build, volume, environment variable và secret

**Multi-stage build:** build ở một stage rồi chỉ đưa artifact cần chạy sang stage cuối; frontend dùng Node để build nhưng runtime là Nginx, backend build bằng Maven rồi chạy JRE.

**Volume:** nơi lưu dữ liệu tách khỏi vòng đời container, như volume database. **Environment variable:** cấu hình truyền vào tiến trình; **secret:** giá trị cần bảo vệ như mật khẩu hoặc khóa ký JWT. Không phải mọi biến môi trường đều là secret.

Project nhận cấu hình database/JWT/provider qua môi trường; tài liệu này không liệt kê giá trị khóa hoặc nội dung `.env`.

### 7.13. Log, monitoring, health check, backup và restore

**Log** ghi sự kiện; **monitoring** theo dõi tình trạng; **health check** kiểm tra một số điều kiện sống/khỏe. **Backup** tạo bản sao phục hồi; **restore** khôi phục và kiểm chứng khả năng dùng bản sao.

Project có journal của systemd, log backend, health-check timer và các job backup/restore-check trong `ops/`. Một container “Up” không chứng minh dữ liệu đã mới; một file backup tồn tại cũng không chứng minh đã restore được.

### 7.14. Atomic write / atomic publish và checksum

**Atomic write/publish:** viết bản mới ra file tạm rồi đổi tên để người đọc không thấy file đang ghi dở. **Checksum/hash SHA-256:** dấu vân tay nội dung để phát hiện thay đổi/sai khác.

Project dùng file tạm + rename khi tạo/xuất JSON, dùng hash cho kho dữ liệu và model. Hash đúng chứng minh nội dung khớp bản tham chiếu, **không chứng minh dữ liệu còn mới, thị trường đúng hay mô hình dự báo tốt**.

<a id="bao-mat"></a>

## 8. Xác thực, bảo mật và độ ổn định

### 8.1. Authentication, authorization và phân quyền theo chủ sở hữu

**Authentication:** xác định bạn là ai. **Authorization:** xác định bạn được làm gì trên tài nguyên nào.

Project có vai trò người dùng/quản trị và các truy vấn theo `user_id`. Đăng nhập thành công không cho phép xem tài liệu hoặc sổ tiết kiệm của người khác chỉ bằng cách biết ID của họ.

### 8.2. JWT và credential version

JWT mang các claim như ID người dùng, hạn dùng và chữ ký theo cơ chế ứng dụng. **Ký không đồng nghĩa mã hóa nội dung**; không nhét mật khẩu vào payload vì nghĩ người khác không đọc được. [RFC 7519](https://www.rfc-editor.org/rfc/rfc7519).

Project kiểm tra chữ ký, hạn dùng và phiên bản thông tin xác thực so với tài khoản hiện tại. `credentialVersion` thay đổi khi thực hiện một số thao tác như đổi mật khẩu/đăng xuất, giúp token cũ không tiếp tục được chấp nhận theo cơ chế này.

### 8.3. Cookie, HttpOnly, Secure và SameSite

Cookie là dữ liệu trình duyệt lưu và có thể tự gửi theo request phù hợp.

- `HttpOnly`: JavaScript phía trang không đọc cookie đó qua API cookie thông thường.
- `Secure`: cookie chỉ được gửi qua kết nối an toàn theo quy tắc trình duyệt.
- `SameSite`: hạn chế gửi cookie trong các ngữ cảnh khác site theo giá trị cấu hình.

Project dùng cookie `access_token`; chính sách cờ được tạo trong `BrowserCookiePolicy`. Các cờ này hỗ trợ bảo vệ, không thay thế mọi kiểm tra khác. [MDN về cookie](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Cookies).

### 8.4. CSRF và CORS

**CSRF:** một trang khác gây request không mong muốn trong khi trình duyệt có thể tự đính kèm danh tính của nạn nhân. Project dùng token bảo vệ cho các thao tác thay đổi trạng thái.

**CORS:** chính sách trình duyệt về việc JavaScript từ origin khác được đọc phản hồi trong các trường hợp nào. Origin gồm scheme, host và port. CORS không phải cơ chế thay thế đăng nhập hoặc phân quyền API.

Nginx production và proxy của Vite dev giúp frontend gọi `/api` cùng origin theo từng môi trường; cấu hình CORS vẫn cần đối chiếu các origin được cho phép.

### 8.5. XSS, React escaping và Markdown

XSS là chạy mã script ngoài ý muốn trong ngữ cảnh trang của người dùng. Hiển thị text khác với chèn HTML có thể thực thi.

Trong project, `MessageMarkdown` bỏ HTML, không hiển thị ảnh và biến link trong câu trả lời thành text; các link nguồn được kiểm tra riêng. Không coi mọi Markdown renderer hoặc mọi `innerHTML` trong một dự án bất kỳ đều an toàn chỉ vì dùng React.

### 8.6. BCrypt và password hashing

BCrypt tạo hash mật khẩu một chiều có salt và tham số chi phí. Hệ thống so khớp mật khẩu người dùng nhập với hash; không cần giải mã ngược để đọc mật khẩu gốc.

Project dùng BCrypt qua Spring Security và có chính sách độ dài. Hash mật khẩu khác với JWT, khóa API và mã hóa dữ liệu có thể giải mã.

### 8.7. Rate limit, token bucket, quota và concurrency limit

| Cơ chế | Hạn chế cái gì? | Ví dụ trong project |
|---|---|---|
| Rate limit | Tần suất request theo thời gian | IP/tài khoản/phân loại API |
| Token bucket | Mô hình có sức chứa và tốc độ nạp lại, cho burst hữu hạn | Bucket4j trong `ApiTokenBuckets` |
| Quota | Tổng lượng sử dụng được phép trong kỳ | Bộ đếm AI theo ngày |
| Concurrency limit | Số công việc đang chạy đồng thời | Chat hoặc loader quote |

`429` thể hiện hạn mức ở một lớp; frontend nên đọc thông báo/`Retry-After` thay vì tự lặp request vô hạn. Một request cũng có thể tạo nhiều lời gọi provider, nên đếm request và đếm công việc không luôn tương đương.

### 8.8. Timeout, retry và circuit breaker

**Timeout:** không chờ một thao tác mãi. **Retry:** thử lại theo điều kiện/giới hạn. **Circuit breaker:** tạm ngừng gọi một dependency đang lỗi để giảm việc tiếp tục dồn tải, rồi cho phép thử phục hồi.

Project có timeout HTTP, retry một số job và `ForecastCircuitBreaker`. Retry phải xét việc thao tác cũ đã có tác dụng chưa; gửi lại lệnh ghi tiền không giống gửi lại request đọc giá.

### 8.9. Idempotency, UPSERT và coalescing

- **Idempotency:** lặp lại cùng thao tác vẫn có tác dụng tương đương một lần theo hợp đồng được định nghĩa.
- **UPSERT:** thêm mới hoặc cập nhật khi trùng khóa; hữu ích khi đồng bộ lại cùng mã/ngày.
- **Coalescing:** nhiều người cùng yêu cầu một dữ liệu dùng chung một công việc tải đang chạy.

`LiveQuoteCache` gộp các request cùng mã và giới hạn loader; script import giá dùng khóa/`ON CONFLICT`. Có UPSERT không tự chứng minh mọi tác dụng phụ của toàn bộ job đều idempotent.

<a id="copilot"></a>

## 9. AI Copilot, RAG và tìm kiếm tài liệu

### 9.1. LLM, prompt, context và hallucination

LLM là mô hình ngôn ngữ sinh/biến đổi văn bản. **Prompt** là đầu vào hướng dẫn/nội dung; **context** là thông tin được đưa vào lần xử lý; **hallucination** là nội dung có vẻ hợp lý nhưng không có căn cứ đúng.

Project đưa thông tin danh mục, tín hiệu và tài liệu truy xuất vào ngữ cảnh Copilot. Mô hình không tự biết số dư mới nhất nếu ứng dụng không cung cấp; câu trả lời trôi chảy không thay thế kiểm tra dữ liệu gốc.

### 9.2. Gemini, Vertex AI, API key và service account

Gemini là họ mô hình/dịch vụ được cấu hình cho Copilot; Vertex AI là một đường truy cập qua nền tảng Google Cloud. **API key** và **service account** là hai hình thức thông tin xác thực khác nhau.

`CopilotService` dùng Google auth và HTTP, có nhánh service account, API key hoặc local/fallback theo cấu hình. Không khẳng định mọi request đều gọi dịch vụ cloud khi ứng dụng chưa có cấu hình hợp lệ.

### 9.3. RAG — retrieval-augmented generation

RAG kết hợp **tìm thông tin liên quan** với **tạo câu trả lời**. Có thể hình dung:

```text
Câu hỏi → tìm tài liệu được phép đọc → chọn đoạn liên quan
       → ghép với dữ liệu danh mục → mô hình/logic trả lời → hiển thị kèm nguồn.
```

Project có `KnowledgeService` cho tài liệu và `CopilotService` cho phần ngữ cảnh/câu trả lời. RAG không phải tự huấn luyện lại mô hình nền bằng toàn bộ tài liệu mỗi khi người dùng thêm một ghi chú.

### 9.4. Chunk, embedding và vector

**Chunk:** đoạn nhỏ được tách từ tài liệu. **Embedding:** dãy số biểu diễn nội dung theo một mô hình. **Vector:** đối tượng lưu dãy số đó để so sánh/tìm kiếm.

`KnowledgeService` có nhánh embedding 1.536 chiều khi endpoint được cấu hình; URL rỗng thì dùng full-text. Số chiều 1.536 là hợp đồng của nhánh này, không phải mọi mô hình embedding trên thế giới đều có cùng chiều.

### 9.5. Full-text search, semantic search và hybrid search

- **Full-text:** tìm theo token/từ khóa được xử lý, sử dụng `tsvector`, truy vấn và xếp hạng PostgreSQL.
- **Semantic search:** tìm theo độ gần của vector, nhằm nhận diện liên quan về nghĩa.
- **Hybrid search:** phối hợp các phương thức tìm kiếm.

Project dùng full-text và có thể thêm semantic khi embedding khả dụng; các truy vấn cần lọc tài liệu chung hoặc đúng chủ sở hữu trước khi đưa sang ngữ cảnh người dùng.

### 9.6. pgvector, cosine distance, HNSW và GIN

`pgvector` bổ sung kiểu vector và truy vấn độ tương tự cho PostgreSQL. **Cosine distance** đo mức khác hướng; **HNSW** là một kiểu index tìm láng giềng gần đúng; **GIN** là index phù hợp với nhiều truy vấn token/full-text.

Migration của project có cột `VECTOR(1536)`, index HNSW và GIN. Có khai báo index không có nghĩa mọi truy vấn chắc chắn dùng index đó; kế hoạch thực thi và dữ liệu thực tế còn quyết định. [Tài liệu pgvector](https://github.com/pgvector/pgvector).

### 9.7. RRF — reciprocal rank fusion và citation

RRF gộp thứ hạng từ nhiều danh sách kết quả. Trong `KnowledgeService`, đóng góp theo dạng `1 / (60 + rank)` rồi cộng giữa các nhánh, thay vì cộng thẳng điểm raw vốn có thang khác nhau.

**Citation** là chỉ dấu nguồn hỗ trợ câu trả lời. Project kiểm tra ID nguồn và hiển thị đoạn tham chiếu; có citation giúp kiểm chứng nhưng không tự chứng minh mọi kết luận suy ra đều đúng.

<a id="kiem-thu"></a>

## 10. Kiểm thử và công cụ phát triển

### 10.1. Unit test, integration test và E2E/browser test

- **Unit test:** kiểm tra một đơn vị logic với phụ thuộc được kiểm soát.
- **Integration test:** kiểm tra sự phối hợp giữa các thành phần, như truy vấn PostgreSQL thực.
- **E2E/browser test:** thao tác qua giao diện/trình duyệt để kiểm tra luồng người dùng.

Project có cả test thuần, test opt-in với database riêng và script browser. Một test bị bỏ qua vì thiếu biến môi trường không được tính là đã kiểm chứng tích hợp thành công.

### 10.2. JUnit, Mockito, Node test runner và Playwright

JUnit tổ chức test Java; Mockito tạo mock/phụ thuộc giả. Node test runner chạy test JavaScript; Playwright điều khiển trình duyệt cho các script kiểm tra giao diện.

Ví dụ kiểm tra policy tài liệu bằng unit test không gọi provider thật; test form xác minh dữ liệu sai bị chặn trước request. Test bằng mock không tương đương kiểm tra đầy đủ TLS, cookie thật hoặc database production.

### 10.3. Maven, npm và lockfile

Maven quản lý build/dependency Java qua `pom.xml`. npm quản lý package frontend; `package-lock.json` ghi cây dependency đã resolve, `npm ci` dựa vào lockfile.

Build thành công khác với test đã chạy: Dockerfile backend hiện có `-DskipTests` ở bước package. Cần chạy test riêng, không nhìn thấy file JAR rồi khẳng định test đã đạt.

### 10.4. Git, commit, worktree và GitNexus

**Git** quản lý phiên bản; **commit** là snapshot đã ghi; **worktree** là nội dung file đang làm việc, có thể chứa thay đổi chưa commit.

**GitNexus** tạo index về symbol, quan hệ gọi và luồng thực thi để hỗ trợ đọc code/phân tích ảnh hưởng. Đây là công cụ phát triển, không phải thành phần tính giá hoặc phục vụ API cho khách. Index phải được cập nhật khi mã thay đổi; kết quả graph vẫn cần đối chiếu mã nguồn.

<a id="de-nham"></a>

## 11. Những khái niệm dễ nhầm khi giải thích project

| Không nên đồng nhất | Cách hiểu đúng |
|---|---|
| VNINDEX = cổ phiếu có thể mua trực tiếp | Chỉ số là thước đo; mua ETF/cổ phiếu là thao tác với công cụ cụ thể |
| VN30 = VNINDEX = E1VFVN30 | Hai chỉ số và một ETF có liên hệ nhưng khác đối tượng |
| Cổ tức 10% = giá trị tài sản tăng 10% ngay | Phải xét loại cổ tức, cơ sở tỷ lệ, điều chỉnh giá và chi phí |
| Markowitz = mô hình dự báo giá | Markowitz tối ưu tỷ trọng theo μ, Σ và ràng buộc |
| Score cao = xác suất thắng = lợi nhuận cao | Cần diễn giải/calibration và đánh giá riêng từng thước đo |
| NAV tăng = đầu tư có lãi | NAV có thể tăng do nạp thêm vốn |
| Alpha trong UI = Jensen alpha | Luồng hiệu suất hiện dùng chênh lệch với benchmark |
| Mỗi 15 phút chạy job = cứ 15 phút có phiên mới | Còn phụ thuộc dữ liệu nguồn, phiên/ngày nghỉ và kết quả pipeline |
| `RestartSec=15min` = lịch chạy 15 phút | Đó là khoảng chờ restart theo chính sách lỗi |
| `After` = tự chạy dependency | Cần xét `Requires`/`Wants` và các job cùng được kích hoạt |
| Polling trình duyệt = đồng bộ dữ liệu nguồn | Polling đọc API/file; job server mới tải/ghi dữ liệu nguồn |
| Frontend build mới = container đã dùng bản mới | Cần xuất/cập nhật artifact hoặc triển khai image phù hợp |
| Docker restart = rebuild từ code mới | Restart cùng image không tự compile source |
| JWT = mật khẩu đã mã hóa | JWT mang claim; hash mật khẩu là cơ chế khác |
| CORS = phân quyền | Phân quyền vẫn phải do backend kiểm tra |
| Hash đúng = nguồn đúng và mới | Hash chỉ xác nhận khớp nội dung tham chiếu |
| Có dependency/có trong README = chắc đang bật | Cần xem code gọi, cấu hình và runtime |

README/thiết kế có nhắc Spring AI, Spring Batch hoặc các ứng viên ML. Không mô tả chúng như toàn bộ luồng runtime hiện tại nếu không có bằng chứng tương ứng. `pom.xml` đã đọc cho thấy Copilot tự gọi HTTP/Google auth, không có starter Spring AI; Compose đã đọc không có service Redis, Kafka hoặc Kubernetes. Tài liệu này không gán các công nghệ đó vào stack chỉ để làm danh sách dài hơn.

<a id="tham-khao"></a>

## 12. Bản đồ mã nguồn và tài liệu tham khảo

### 12.1. Đọc khái niệm nào thì xem file nào?

| Nhóm khái niệm | File nên đọc |
|---|---|
| Cổ tức, giá vốn, giao dịch, NAV | [LedgerService.java](../backend/src/main/java/com/equifolio/ledger/LedgerService.java), [DividendRequest.java](../backend/src/main/java/com/equifolio/ledger/DividendRequest.java) |
| Lãi sổ tiết kiệm | [SavingsInterest.java](../backend/src/main/java/com/equifolio/ledger/SavingsInterest.java) |
| Markowitz nhiều mã | [HistoricalOptimizer.java](../backend/src/main/java/com/equifolio/optimizer/HistoricalOptimizer.java) |
| Markowitz và mô phỏng so sánh | [investmentComparison.ts](../frontend/src/utils/investmentComparison.ts) |
| Khẩu vị rủi ro, lambda | [ProfileService.java](../backend/src/main/java/com/equifolio/profile/ProfileService.java) |
| SAA/TAA, kế hoạch cân bằng | [PortfolioOptimizerService.java](../backend/src/main/java/com/equifolio/optimizer/PortfolioOptimizerService.java), [DirectionalTaaPolicy.java](../backend/src/main/java/com/equifolio/optimizer/DirectionalTaaPolicy.java) |
| Modified Dietz, XIRR, Sharpe, MDD | [PerformanceService.java](../backend/src/main/java/com/equifolio/ledger/PerformanceService.java), [PreparedPerformanceMath.java](../backend/src/main/java/com/equifolio/ledger/PreparedPerformanceMath.java) |
| Dữ liệu VNINDEX và lịch Spring | [DnseMarketDataService.java](../backend/src/main/java/com/equifolio/market/DnseMarketDataService.java) |
| Feature, ONNX dự báo cổ phiếu | [UniversalStockFeatures.java](../backend/src/main/java/com/equifolio/forecast/UniversalStockFeatures.java), [ProStockForecastService.java](../backend/src/main/java/com/equifolio/forecast/ProStockForecastService.java) |
| Cron/timer và job so sánh | [ops/systemd](../ops/systemd), [ops/README.md](../ops/README.md) |
| Nginx, reverse proxy | [nginx.conf](../frontend/nginx.conf), [api-proxy.conf](../frontend/api-proxy.conf) |
| Docker và các service | [docker-compose.yml](../docker-compose.yml), [backend Dockerfile](../backend/Dockerfile), [frontend Dockerfile](../frontend/Dockerfile) |
| Backend dependencies và cấu hình | [pom.xml](../backend/pom.xml), [application.yml](../backend/src/main/resources/application.yml) |
| Frontend dependencies và dev proxy | [package.json](../frontend/package.json), [vite.config.ts](../frontend/vite.config.ts) |
| JWT, CSRF, rate limit | [SecurityConfig.java](../backend/src/main/java/com/equifolio/auth/SecurityConfig.java), [ApiTokenBuckets.java](../backend/src/main/java/com/equifolio/auth/ApiTokenBuckets.java) |
| Copilot và tài liệu | [CopilotService.java](../backend/src/main/java/com/equifolio/copilot/CopilotService.java), [KnowledgeService.java](../backend/src/main/java/com/equifolio/copilot/KnowledgeService.java) |
| pgvector và full-text index | [V1__init_schema.sql](../backend/src/main/resources/db/migration/V1__init_schema.sql), [V6__goals_and_knowledge_search.sql](../backend/src/main/resources/db/migration/V6__goals_and_knowledge_search.sql) |

### 12.2. Nguồn tham khảo bên ngoài

Các liên kết được đặt ngay tại các mục có sử dụng. Ưu tiên tài liệu của HOSE, đơn vị chứng khoán cho sản phẩm thị trường của họ, Investor.gov, Nobel Prize và tài liệu chính thức của Nginx, systemd, PostgreSQL, pgvector, ONNX Runtime, RFC và MDN. Các đoạn mô tả “trong project” được đối chiếu với file mã nguồn liên quan, không lấy từ một bài giới thiệu công nghệ chung.

### 12.3. Ghi chú đối chiếu phiên bản

Tài liệu dựa trên worktree tại commit `c642162a` và các thay đổi hiện có ngày 28/10/2026. Index GitNexus được cập nhật lại khi phát hiện chậm một commit; đối chiếu cuối cùng bằng mã nguồn. Không chạy test ứng dụng hoặc thay đổi nghiệp vụ để tạo tài liệu này. Khi đổi chính sách phân bổ, model contract, stack hoặc cách triển khai, cần cập nhật lại các mục tương ứng.

# Báo cáo kiến trúc và hoạt động hệ thống VNxCapital

Ngày đối chiếu: 02/11/2026; trình bày dự kiến: 03/11/2026.


## VNxCapital

BÁO CÁO KIẾN TRÚC VÀ HOẠT ĐỘNG HỆ THỐNG

Niên luận chuyên ngành Kỹ thuật phần mềm — CT250H

Nền tảng theo dõi tài sản và cố vấn đầu tư cá nhân tích hợp sổ cái kép, học máy và trợ lý AI.

| Thông tin | Nội dung |
| --- | --- |
| Sinh viên | [Điền họ tên] |
| MSSV / lớp | [Điền MSSV và lớp] |
| Giảng viên hướng dẫn | [Điền họ tên giảng viên] |
| Ngày trình bày dự kiến | 03/11/2026 |
| Mốc đối chiếu hệ thống | 02/11/2026 — code và cấu hình triển khai hiện tại |


### Phạm vi tài liệu

Mô tả hệ thống đã triển khai, giải thích các luồng nghiệp vụ và chỉ rõ giới hạn. Nội dung không xem dữ liệu mô phỏng là kết quả đầu tư thực tế và không đồng nhất đề xuất thiết kế cũ với phần đã thực hiện.


### Bộ tài liệu đi kèm

- Bản PDF để trình chiếu hoặc in.
- Bản Word để điền thông tin sinh viên và chỉnh theo mẫu của đơn vị.
- Bản Markdown, HTML và sơ đồ SVG để lưu trữ, cập nhật.
- Kịch bản thuyết trình 7 phút và gợi ý trả lời phản biện.


## 01. Tổng quan đề tài

Bài toán, mục tiêu và phạm vi


### Bài toán cần giải quyết

Người dùng thường quản lý cổ phiếu, vàng, tiền gửi và tiền mặt ở nhiều nơi. Chỉ nhìn tổng số dư dễ nhầm tiền nạp thêm với lợi nhuận; tỷ trọng tài sản cũng có thể lệch khỏi mục tiêu. Hệ thống tập trung dữ liệu này, ghi nhận giao dịch nhất quán, theo dõi hiệu suất và hỗ trợ giải thích quyết định.


### Mục tiêu triển khai

- Theo dõi bốn nhóm tài sản: cổ phiếu/ETF, vàng SJC, tiết kiệm và tiền mặt.
- Khai báo tài sản, ghi giao dịch mô phỏng, theo dõi tiền gửi và lịch sử thay đổi.
- Khảo sát khẩu vị rủi ro; lưu phân bổ dài hạn và cho phép lựa chọn điều chỉnh theo tín hiệu thị trường.
- Hiển thị giá, nến OHLC, chỉ báo kỹ thuật và dự báo xu hướng.
- Hỏi đáp dựa trên dữ liệu danh mục và thông tin cá nhân đã lưu, có truy xuất nguồn.


### Các vai trò và giới hạn quyền

| Vai trò | Phạm vi chính |
| --- | --- |
| Người dùng | Quản lý dữ liệu và thông tin thuộc tài khoản; xem kế hoạch và xác nhận thao tác. |
| Quản trị viên | Các chức năng quản trị/dự báo được phân quyền trong backend. |
| Tác vụ nền | Đồng bộ dữ liệu, chuẩn bị hiệu suất và duy trì trạng thái dự báo. |


### Phạm vi nghiệp vụ

Đây là ứng dụng hỗ trợ nghiên cứu, quản lý và mô phỏng danh mục. Hệ thống không tích hợp đặt lệnh trực tiếp tại công ty chứng khoán. Chatbot là thành phần đọc dữ liệu và giải thích, không có quyền tự đặt lệnh. Chế độ thanh toán/gói demo là mô phỏng, không phải cổng thu tiền thực tế.

Nguồn đối chiếu: App.tsx; các package auth, ledger, optimizer, copilot, subscription. [S1–S5]


## 02. Kiến trúc tổng thể

Client–server, backend modular monolith

![Hình 1. Kiến trúc logic và các phụ thuộc ngoài hệ thống.](kien-truc.svg)


### Cách tổ chức

Frontend là ứng dụng React gọi REST API. Nginx phục vụ tài nguyên tĩnh và chuyển tiếp API đến một ứng dụng Spring Boot. Backend được chia theo nhóm nghiệp vụ, tổ chức chủ yếu theo Controller → Service → Repository/JDBC. Các module dùng chung PostgreSQL và được triển khai cùng một tiến trình.


### Lý do lựa chọn

- Một backend giúp giảm chi phí triển khai và thuận lợi cho giao dịch ACID giữa sổ cái, số dư và tiền gửi.
- Phân module theo nghiệp vụ giúp dễ kiểm thử và định vị lỗi dù chưa tách thành microservice.
- Tách tác vụ nền và dữ liệu đọc đã chuẩn bị để giảm việc tính lại lịch sử trên mỗi lần mở trang.


### Mức độ kiến trúc thực tế

Có thể gọi là modular monolith phân lớp. Không nên khẳng định đã hiện thực đầy đủ Hexagonal Architecture: service hiện còn phụ thuộc trực tiếp JPA, JDBC và các dịch vụ tích hợp. Các mô tả Hexagonal trong tài liệu cũ phản ánh định hướng, không phải bằng chứng triển khai hoàn chỉnh.

Đường mô hình đang chọn có thể chạy ONNX trong JVM. Các nhánh nghiên cứu/native vẫn tồn tại trong repository; không nên khẳng định toàn bộ dự án hoàn toàn không có thành phần Python. [S1, S2, S6]


## 03. Công nghệ và các module

Phân chia trách nhiệm

| Lớp / thành phần | Công nghệ được xác nhận | Vai trò |
| --- | --- | --- |
| Frontend | React 18; TypeScript; Vite; Tailwind; Recharts | Trang chức năng, biểu đồ, form và trạng thái. |
| Đa ngôn ngữ | i18next / react-i18next | Tiếng Việt và tiếng Anh theo lựa chọn. |
| Backend | Java 21; Spring Boot 3.5.16 | REST, bảo mật, nghiệp vụ, transaction và jobs. |
| Lưu trữ | PostgreSQL 16; pgvector; JSONB; full-text | Dữ liệu quan hệ và truy xuất tri thức. |
| Suy luận | ONNX Runtime Java | Nạp artifact, tính dự báo không gọi Python ở đường ONNX. |
| AI ngoài hệ thống | Gemini generation và Gemini embedding | Sinh câu trả lời và biểu diễn ngữ nghĩa. |
| Vận hành | Docker Compose; Nginx; systemd timers | Đóng gói, định tuyến và lịch cập nhật. |

| Nhóm module | Trách nhiệm |
| --- | --- |
| auth / account / profile | Đăng nhập, tài khoản, khảo sát và tỷ trọng mục tiêu. |
| ledger | Giao dịch, entry, số dư, tiết kiệm và hiệu suất. |
| market | Giá, lịch sử OHLC, VN-Index, đồng bộ và benchmark. |
| optimizer | SAA/TAA, dự báo, tối ưu theo lịch sử và kế hoạch tái cân bằng. |
| copilot | Thông tin cá nhân, embedding, hybrid retrieval và trả lời có nguồn. |
| forecast / adminforecast | Chức năng dự báo cổ phiếu và giao diện quản trị liên quan. |
| goals / subscription | Mục tiêu tài chính và quyền sử dụng theo gói. |

Chưa có cơ sở để mô tả Spring Batch hoặc Spring AI là thành phần triển khai chính: pom.xml hiện không khai báo các dependency này. Tác vụ nền và truy xuất AI được hiện thực bằng cơ chế Spring/JDBC/HTTP trong code. [S1, S2]


## 04. Thiết kế dữ liệu và sổ cái

Dữ liệu gốc, quan hệ và tính nhất quán

![Hình 2. Các nhóm dữ liệu cốt lõi. Nét đứt: quyền sở hữu logic trong metadata, không phải khóa ngoại vật lý.](du-lieu.svg)


### Mô hình dữ liệu giao dịch

users là gốc sở hữu. accounts lưu ví và vị thế; transactions mô tả giao dịch; entries chứa các bút toán liên kết giao dịch với tài khoản. Mỗi entry có amount theo đơn vị tài sản và monetary_value quy đổi tiền. Không cộng trực tiếp số lượng cổ phiếu với tiền mặt để kiểm tra cân bằng.


### Nguyên tắc sổ cái kép

Tổng giá trị tiền của các bút toán trong một giao dịch phải cân bằng theo quy ước dấu. Ví dụ nạp vốn làm tăng ví và ghi đối ứng vốn; mua tài sản làm tăng lượng nắm giữ, giảm tiền và ghi phí. Các thao tác liên quan được thực hiện trong transaction để tránh cập nhật dở dang.


### Nhóm dữ liệu đọc và tri thức

portfolio_snapshots cùng performance_* lưu quan sát và kết quả chuẩn bị để phục vụ biểu đồ. benchmark_* lưu lịch sử VN-Index theo thế hệ. vector_store lưu đoạn văn, vector, chỉ mục full-text và metadata; owner được lọc trong truy vấn tri thức.

Sơ đồ đã lược bỏ cột phụ, bảng mục tiêu tài chính, giới hạn AI và gói sử dụng để tập trung vào quan hệ chính. [S3, S4, S7]


## 05. Luồng giao dịch và tái cân bằng

Đề xuất khác với thực thi


### Luồng khai báo và ghi nhận

- Người dùng chọn Khai báo tài sản; form chung hỗ trợ tiền mặt, chứng khoán, vàng hoặc điều hướng sang tiết kiệm.
- Frontend gửi API kèm định danh phiên và CSRF token. Backend xác định người dùng từ phiên xác thực.
- Service kiểm tra dữ liệu, giá trị giao dịch và số dư; ghi transaction/entries, cập nhật số dư trong transaction.
- Cơ chế đánh dấu dirty yêu cầu tác vụ nền chuẩn bị lại phần hiệu suất bị ảnh hưởng.
- Frontend tải lại số dư, danh mục, kế hoạch và biểu đồ.


### Luồng tạo và xác nhận kế hoạch

PortfolioOptimizerService đọc danh mục, mục tiêu và lựa chọn phân bổ, sau đó tạo danh sách hành động. Người dùng xem kế hoạch trước khi xác nhận. Backend tạo lại kế hoạch khi thực thi và đối chiếu planToken; nếu nội dung đã đổi, thao tác bị từ chối để tránh thực thi đề xuất cũ.

| Ràng buộc | Ý nghĩa |
| --- | --- |
| Khả năng chi trả | Không tạo lệnh mua vượt tiền khả dụng theo kiểm tra nghiệp vụ. |
| Lô giao dịch | Quy đổi về đơn vị thực thi, ví dụ 100 cổ phiếu hoặc 1 chỉ vàng. |
| Tiền gửi đang khóa | Xem xét tất toán và tác động lãi suất trước khi phân bổ lại. |
| Trình tự xử lý | Ưu tiên xử lý nguồn tiền trước các lệnh cần tiền. |
| Xác nhận người dùng | AI và dự báo không tự thay đổi sổ cái. |


### Điểm cần trình bày rõ

Tên màn hình “Đặt lệnh” trong ứng dụng là thao tác trên danh mục mô phỏng/sổ cái nội bộ, không có nghĩa lệnh đã được gửi ra sàn. Bảo đảm số dư và kế hoạch là mục tiêu kỹ thuật; không phải cam kết tỷ trọng luôn bằng tuyệt đối do lô chẵn, phí và biến động giá. [S3, S5]


## 06. Dữ liệu thị trường và hiệu suất

Nguồn, lịch giao dịch và dữ liệu đã chuẩn bị


### Luồng dữ liệu thị trường

Các tác vụ nền lấy dữ liệu chứng khoán/VN-Index từ DNSE và giá vàng từ các nguồn cấu hình. Dữ liệu được kiểm tra ngày, tính hợp lệ và nguồn. OHLC hợp lệ phục vụ nến; thiếu OHLC thì giữ đường đóng cửa thay vì dựng nến giả. Ngày yêu cầu cập nhật không được xem là ngày có giao dịch thực tế.


### Chuẩn bị hiệu suất ở nền

- Thay đổi giao dịch, tài khoản, giá hoặc lịch sử đánh dấu performance_dirty.
- PreparedPerformanceWorker đọc dữ liệu bị ảnh hưởng và chuẩn bị performance_daily/performance_head theo thế hệ.
- PreparedPerformanceReader đọc dữ liệu đã chuẩn bị để trả về kỳ người dùng chọn.
- Lợi suất được điều chỉnh dòng tiền bằng Linked Modified Dietz; tiền nạp/rút không tự trở thành lợi nhuận.


### Đối chiếu VN-Index

BenchmarkStore dùng cơ chế thế hệ và advisory lock để công bố lịch sử. Bản sửa ngày 02/11 giữ lịch sử cũ khi nhận cửa sổ dữ liệu mới, tránh mất mốc từ 2020. Khi thật sự thiếu benchmark cùng kỳ, giao diện báo thiếu thay vì vẽ một đường so sánh không có căn cứ.


### Các chỉ số được hiển thị

| Chỉ số | Cách hiểu |
| --- | --- |
| Tăng trưởng trong kỳ | Lấy trên chuỗi lợi suất đã điều chỉnh dòng tiền và quy về mốc bắt đầu kỳ. |
| Tăng trưởng bình quân năm | Quy đổi theo thời gian thực tế; kỳ quá ngắn không quy đổi. |
| Mức sụt giảm lớn nhất | Mức giảm từ đỉnh trước đó trong kỳ, không phải tổng thua lỗ. |
| Lãi/lỗ tạm tính | Chênh lệch định giá vị thế; không đồng nhất với hiệu suất đã điều chỉnh dòng tiền. |

Kỳ 1N cho phép khoảng trống lịch giao dịch tối đa 7 ngày ở mỗi biên khi kiểm tra độ phủ; số ngày quan sát thực tế vẫn dùng trong công thức quy đổi. [S4, S7]


## 07. Học máy và ONNX

Tách đánh giá mô hình khỏi lợi nhuận đầu tư


### Vai trò của mô hình

Mô hình tạo tín hiệu trạng thái VN-Index cho các kỳ 20, 60 và 120 phiên. Luồng đang cấu hình mặc định là shock-onnx: đặc trưng và trạng thái được đưa vào bundle ONNX; đầu ra phục vụ giải thích xu hướng và chính sách phân bổ. Đây không phải dự báo chắc chắn một mức giá tương lai.


### Đặc trưng, artifact và trạng thái

contract.json hiện mô tả 45 đặc trưng gồm RSI, MACD, Bollinger, vị trí so với MA, động lượng, biến động, khối lượng, drawdown và nhóm shock. Ba lớp là bearish, sideway và bullish. class_scores là điểm quyết định cân bằng lớp, không phải xác suất đã được hiệu chỉnh. Trạng thái EMA và chuỗi phiên được quản lý để tránh cập nhật sai thứ tự hoặc dùng lại dự báo với đầu vào khác.


### Bằng chứng định lượng cần giải thích đúng

| Nguồn / phép đo | Kết quả ghi trong artifact / tài liệu | Giới hạn diễn giải |
| --- | --- | --- |
| Parity Python–ONNX | 1.537/1.537 nhãn khớp; tolerance 1e-5 | Chứng minh chuyển đổi tương đương, không chứng minh dự báo đúng thị trường. |
| Benchmark ONNX CPU | Median khoảng 24,56 ms; p95 khoảng 32,70 ms | Đo trong artifact, 20 lượt; không gồm tạo đặc trưng, không phải SLA live. |
| Nghiên cứu walk-forward 19/10 | Mean fold macro F1 51,37%; accuracy 63,72% | Thuộc quy trình nghiên cứu đã báo cáo; không phải accuracy của snapshot live hôm nay. |


### Cách đánh giá nên dùng

- Chia theo thời gian; train chỉ dùng dữ liệu có trước thời điểm dự báo và nhãn đã trưởng thành.
- Báo cáo macro F1/MCC và kết quả từng lớp vì phân bố lớp không cân bằng.
- Đánh giá prospective và backtest có phí riêng; không suy ra lợi nhuận từ điểm phân loại.

Không khẳng định LSTM/GRU là mô hình đang chạy chỉ vì có script thử nghiệm. Không dùng tuyên bố “suy luận dưới 3 ms” trong README cũ. [S6, S8]


## 08. Phân bổ và tối ưu danh mục

SAA, TAA và bài toán mean–variance


### Phân bổ chiến lược — SAA

Khảo sát rủi ro tạo điểm 0–100 và mức ngại rủi ro λ. ProfileService hiện ánh xạ λ = 10 − 0,09 × điểm. Tỷ trọng dài hạn được lưu theo tài khoản và làm mỏ neo. Người dùng cũng có thể chỉnh mục tiêu theo khả năng tài chính.


### Điều chỉnh theo thị trường — TAA

Với nhánh lựa chọn phân bổ hiện tại, DirectionalTaaPolicy điều chỉnh phần cổ phiếu tối đa 10 điểm phần trăm theo tín hiệu −1/0/+1, có chặn trong [0,1]. Phần còn lại được chia lại cho tiết kiệm và tiền mặt theo tỷ lệ gốc; vàng được giữ theo mỏ neo ở nhánh này. Khi tắt TAA hoặc dự báo không khả dụng, quay về SAA.

Code còn có chính sách/nhánh cũ với biên độ khác. Khi trình bày giao diện hiện tại, dùng đúng chính sách của nhánh đang được lựa chọn, không lấy hằng số 15% của nhánh cũ để mô tả tất cả trường hợp.


### Tối ưu theo dữ liệu lịch sử

HistoricalOptimizer xử lý 2–8 mã khác nhau, cần ít nhất 61 ngày giá chung, sử dụng tối đa 253 mốc giá gần nhất. Lợi suất và ma trận hiệp phương sai được ước lượng từ giá quan sát, quy năm theo 252 phiên. Nghiệm là long-only, tổng tỷ trọng bằng 1; λ nằm trong [1,10].

Dạng mục tiêu: cực đại μᵀw − (λ/2)wᵀΣw, với wᵢ ≥ 0 và Σwᵢ = 1. Tối ưu tỷ trọng là bước khác với quy đổi thành số lượng thực thi, nơi còn chịu phí, đơn vị giao dịch và ngân sách.


### Giới hạn tài chính

Ước lượng μ và Σ từ quá khứ có sai số. Không có cơ sở mặc định TAA hoặc danh mục tối ưu luôn tốt hơn SAA, ETF hoặc tiền gửi. Giao diện so sánh là công cụ mô phỏng theo giả định, không phải khuyến nghị chắc chắn. [S5, S9]


## 09. Kiến trúc RAG của Cố vấn

Tìm theo ngữ nghĩa và trả lời có bằng chứng

![Hình 3. Luồng RAG đã bật ở bản triển khai hiện tại; truy vấn và tài liệu dùng task embedding khác nhau.](rag.svg)


### Luồng lưu và truy xuất

Người dùng chỉ nhập tên và nội dung. Backend kiểm tra văn bản thuần, giới hạn 5.000 ký tự; chia đoạn tối đa 1.100 ký tự, bước 900. Tên được đưa vào chỉ mục và đầu vào embedding. Vector Gemini 1.536 chiều được kiểm tra, chuẩn hóa và lưu cùng metadata của chủ sở hữu.

Khi hỏi, hệ thống tạo embedding RETRIEVAL_QUERY, tìm bằng cosine trong pgvector và bằng full-text. Mỗi nhánh lấy tối đa 30 ứng viên; RRF kết hợp thứ hạng với điểm 1/(60 + rank), rồi chọn tối đa 5 đoạn. Điều kiện owner được áp dụng trong cả hai nhánh; tài liệu hệ thống có thể được dùng chung.


### Sinh câu trả lời

Các đoạn tìm được được kết hợp với dữ liệu danh mục, phân bổ và dự báo hiện tại thành prompt cho Gemini. Câu trả lời có nguồn để mở đoạn đối chiếu. Nếu embedding lỗi, truy xuất chuyển sang full-text có trạng thái; nếu AI sinh câu trả lời không sẵn sàng, có chế độ trả dữ liệu tìm được.

Kiểm tra live ngày 02/11: trạng thái HYBRID_RRF; câu “Lỡ bị sa thải thì sao?” tìm được ghi chú ví dụ về khoản đệm, dù PostgreSQL xác nhận ghi chú không khớp tập từ khóa của câu hỏi. AI trả lời và dẫn nguồn ghi chú. Đây là kiểm thử chức năng, chưa phải benchmark chất lượng RAG diện rộng. [S10]


## 10. Bảo mật và cô lập dữ liệu

Kiểm tra ở backend, không dựa vào giao diện

| Cơ chế | Mục đích và cách áp dụng |
| --- | --- |
| Xác thực | Spring Security và JWT qua cookie; backend xác định user hiện tại cho thao tác tài khoản. |
| Cookie / CSRF | Cookie theo chính sách Secure, HttpOnly, SameSite; token bảo vệ các request thay đổi trạng thái. |
| Phân quyền | Giới hạn API theo vai trò; từ chối endpoint ghi dữ liệu thị trường qua API công khai. |
| Quyền sở hữu | Lọc user_id/owner cho dữ liệu cá nhân; kiểm tra trong SQL và service. |
| Mật khẩu | Lưu dạng hash; không đưa mật khẩu hoặc khóa API vào báo cáo/log. |
| Giới hạn truy cập | Token bucket/rate limit và quota AI để hạn chế spam và chi phí. |
| Nội dung hiển thị | Markdown được render qua thành phần kiểm soát; form tri thức kiểm tra nội dung thuần. |
| Nhất quán nghiệp vụ | Transaction, kiểm tra cân bằng bút toán và planToken trước thực thi. |


### Biên tin cậy của chatbot

Thông tin truy xuất là dữ liệu tham khảo, không phải chỉ thị có quyền ghi hệ thống. Chatbot không có công cụ thực thi lệnh trong luồng hỏi đáp. Người dùng phải mở kế hoạch và xác nhận tại chức năng nghiệp vụ. Trích dẫn giúp kiểm tra nguồn nhưng không bảo đảm mọi câu trả lời luôn đúng.


### Quản lý bí mật và nhà cung cấp

Khóa API và mật khẩu được cấu hình ngoài mã nguồn. Nội dung embedding và câu hỏi gửi đến dịch vụ AI theo chức năng đã bật; vì vậy cần chính sách dữ liệu phù hợp khi vận hành với người dùng thật. Báo cáo không chứa giá trị bí mật hoặc bản dump dữ liệu người dùng.


### Giới hạn của kết luận

Có các kiểm thử bảo mật không đồng nghĩa hệ thống đã được chứng nhận an toàn tuyệt đối. Cần tiếp tục kiểm thử quyền sở hữu, prompt injection, tải, sao lưu và khôi phục trong điều kiện vận hành thực tế. [S11]


## 11. Triển khai và vận hành

Một môi trường Compose và các job có lịch

| Thành phần triển khai | Vai trò |
| --- | --- |
| equifolio-frontend | Nginx phục vụ React và chuyển tiếp /api. |
| equifolio-backend | Spring Boot API, tác vụ nền và ONNX Runtime. |
| equifolio-postgres | PostgreSQL 16 cùng pgvector; volume lưu dữ liệu. |
| equifolio-pgweb | Công cụ hỗ trợ quản trị dữ liệu; không phải module nghiệp vụ chính. |
| systemd timers | Đồng bộ kho VN100 và xuất dữ liệu so sánh theo lịch phụ thuộc. |


### Luồng triển khai

Source frontend được kiểm tra TypeScript và build thành tài nguyên tĩnh. Backend được biên dịch Java, kiểm thử và đóng gói. Compose quản lý service và cấu hình môi trường. Flyway/migration runner là bước quản lý schema riêng; không đồng nhất restart backend với chạy lại toàn bộ migration.


### Trạng thái bản triển khai đang báo cáo

Frontend hiện dùng image candles-info-20261102. Backend dùng image semantic-rag-20261102. Các hotfix gần nhất được đóng gói thành những jar overlay nhỏ trên runtime, giữ nguyên backend.jar và cấu hình loader.path. Đây là cách triển khai thực tế, không phải kiến trúc nghiệp vụ; một lần build sạch cần gộp các thay đổi từ source và kiểm thử lại.


### Độ tin cậy dữ liệu

- Dữ liệu mới chỉ thay thế bản cũ sau khi qua kiểm tra; lỗi nguồn giữ lại bản thành công trước đó và trạng thái ngày dữ liệu.
- Job xuất dữ liệu so sánh phụ thuộc vào đồng bộ nguồn; systemd oneshot tránh tự chồng cùng một service.
- Bản sửa benchmark giữ dữ liệu từ 2020 khi đồng bộ cửa sổ mới.
- Có image rollback cho các đợt cập nhật; cần thực hành khôi phục volume/database và giám sát lỗi cho môi trường thật.

Website triển khai: https://caotuonghung.id.vn/app/ . Sơ đồ logic chưa khẳng định có HA, autoscaling hay zero-downtime deployment. Những phần này chưa được kiểm chứng trong phạm vi báo cáo. [S12]


## 12. Kiểm thử và giới hạn

Nêu bằng chứng vừa đủ, không phóng đại

| Phạm vi đã kiểm tra gần nhất | Bằng chứng ghi nhận |
| --- | --- |
| Frontend | 25 kiểm thử bảo mật, 38 UI, 8 i18n ở đợt cập nhật giao diện gần nhất. |
| Nến / thông tin / RAG | 17 kiểm thử backend nhắm đúng thay đổi của đợt triển khai. |
| Embedding | 9 kiểm thử mục tiêu; HTTP contract, task, số chiều, norm, lưu và trả lời. |
| Benchmark | 8 kiểm thử mục tiêu và 1 integration test PostgreSQL trong schema riêng. |
| Trình duyệt | Các mốc 390, 1440, 2560 px; đổi nến/đường; form hai trường; ô chat không tràn. |
| Kiểm tra live | Lưu–truy xuất–trả lời có nguồn; embedding 24/24 đoạn tại mốc kiểm tra; VN-Index ALL từ 2020 hiện lại. |

Các con số trên là bằng chứng của những đợt kiểm tra cụ thể, không phải tổng số test duy nhất của toàn dự án và không được cộng với nhau để quảng bá độ bao phủ. Log và tài liệu triển khai là nguồn truy vết.


### Những giới hạn cần tự nêu

- Dữ liệu thị trường phụ thuộc nguồn ngoài, có thể trễ, nghỉ giao dịch hoặc có sai khác.
- Dữ liệu demo được mô phỏng; cổ tức, lãi suất, phí và cách tái cân bằng phải gắn với giả định cụ thể.
- Chưa có đánh giá prospective đủ dài để khẳng định hiệu quả đầu tư của snapshot ML hiện tại.
- RAG vẫn có thể tìm nhầm đoạn hoặc sinh câu chưa chính xác; cần bộ câu hỏi đánh giá lớn hơn, metric retrieval và faithfulness.
- Chưa trình bày như một hệ thống kết nối giao dịch thật, HA hoặc đạt chuẩn chứng nhận bảo mật.


### Hướng phát triển

Ưu tiên đánh giá prospective và backtest có phí, bộ benchmark RAG và kiểm tra quyền sở hữu, quan sát vận hành/backup–restore, sau đó mới xem xét tách service khi quy mô sử dụng chứng minh được nhu cầu. [S8, S10–S12]


## 13. Kịch bản demo và phản biện

Gợi ý trình bày trong 7 phút

| Thời lượng | Nội dung nên nói / thao tác |
| --- | --- |
| 0:00–0:45 | Nêu bài toán theo dõi đa tài sản và phân biệt nạp vốn với lợi nhuận. |
| 0:45–1:45 | Trình bày sơ đồ client–server, backend modular monolith và PostgreSQL. |
| 1:45–2:45 | Mở Tổng quan → Tất cả ở tài khoản demo_balanced_extended; chỉ lịch sử từ 2020 và VN-Index. |
| 2:45–3:45 | Mở Phân bổ; giải thích SAA/TAA và kế hoạch cần xác nhận. Không xác nhận lệnh khi demo. |
| 3:45–4:45 | Mở Thị trường; đổi Nến Nhật/Đường giá, nhắc OHLC thật và chỉ báo. |
| 4:45–6:15 | Mở Cố vấn; chỉ ghi chú đã lưu và hỏi một câu khác cách diễn đạt; mở nguồn trích dẫn. |
| 6:15–7:00 | Nêu kết quả kiểm thử, giới hạn ML/RAG và hướng cải tiến. |


### Các câu hỏi thường gặp

| Câu hỏi | Ý trả lời ngắn |
| --- | --- |
| Vì sao không dùng microservice? | Quy mô niên luận và giao dịch liên quan chặt; modular monolith giảm độ phức tạp vận hành. |
| RAG khác gọi API chatbot thế nào? | Có lưu/chia đoạn, embedding, truy xuất theo quyền, bổ sung bằng chứng vào prompt và dẫn nguồn. |
| F1 51,37% có thấp không? | Cần so baseline và từng lớp theo thời gian; không dùng accuracy hay F1 để suy ra lợi nhuận. |
| ONNX parity 100% có phải dự báo đúng 100%? | Không; chỉ là khớp nhãn giữa hai runtime trên fixture chuyển đổi. |
| TAA có luôn hơn SAA? | Không. Là lựa chọn có giới hạn và cần đánh giá giao dịch có phí. |
| Vì sao ALL từng mất VN-Index? | Kho benchmark bị cửa sổ đồng bộ ghi đè; đã đổi sang merge lịch sử và backfill từ 2020. |

Chuẩn bị ảnh/PDF dự phòng nếu mạng hoặc API ngoài bị chậm. Không chỉnh dữ liệu hay tạo giao dịch không cần thiết trong buổi báo cáo.


## 14. Tài liệu đối chiếu

Danh mục nguồn nội bộ và thuật ngữ

| Mã | Nguồn chính trong repository |
| --- | --- |
| S1 | frontend/package.json; frontend/src/App.tsx; frontend/src/navigation/useTabRoute.ts |
| S2 | backend/pom.xml; backend/src/main/java/com/equifolio/ |
| S3 | ledger/LedgerService.java; migrations V1, V3, V14 |
| S4 | ledger/PreparedPerformanceWorker.java; PreparedPerformanceReader.java; PreparedPerformanceMath.java |
| S5 | optimizer/PortfolioOptimizerService.java; DirectionalTaaPolicy.java; RebalancePlanFingerprint.java |
| S6 | optimizer/NativeRegimeService.java; EmbeddedRegimeService.java; ShockOnnxModel.java; models/shock/contract.json |
| S7 | market/BenchmarkStore.java; scripts/backfill_vnindex_benchmark.py |
| S8 | docs/MODEL_VNINDEX_PHUONG_PHAP_VA_METRICS.md; models/shock/contract.json |
| S9 | optimizer/HistoricalOptimizer.java; frontend/src/utils/investmentComparison.ts |
| S10 | copilot/KnowledgeService.java; CopilotService.java; scripts/reembed_knowledge.py; docs/deployments/semantic-rag-2026-11-02.md |
| S11 | auth/SecurityConfig.java; BrowserCsrfRepository.java; ApiRateLimitFilter.java; KnowledgeDocumentPolicy.java |
| S12 | docker-compose.yml; backend/Dockerfile; ops/README.md; docs/deployments/*2026-11-02.md |

| Thuật ngữ | Diễn giải |
| --- | --- |
| NAV | Giá trị tài sản ròng của danh mục tại thời điểm định giá. |
| SAA / TAA | Phân bổ dài hạn / điều chỉnh phân bổ theo tín hiệu. |
| OHLC / ONNX | Giá mở–cao–thấp–đóng / định dạng và runtime suy luận mô hình. |
| RAG / RRF | Sinh trả lời có truy xuất / kết hợp thứ hạng của nhiều nhánh tìm kiếm. |
| ACID / CSRF | Tính chất giao dịch dữ liệu / bảo vệ request thay đổi trạng thái từ trình duyệt. |

Các đường dẫn Java rút gọn ở bảng trên được hiểu tương đối từ backend/src/main/java/com/equifolio/. Thông số trong báo cáo gắn với mốc đối chiếu 02/11/2026; số dư demo và ngày thị trường có thể tiếp tục thay đổi theo tác vụ nền.

Đã dùng GitNexus để định vị luồng ở repository VNxCapital, làm mới chỉ mục trước khi tra cứu. Chỉ mục có giới hạn với một số lời gọi động; nội dung quan trọng được đối chiếu trực tiếp source. Không chỉnh mã nghiệp vụ hoặc cấu hình live để tạo báo cáo này.

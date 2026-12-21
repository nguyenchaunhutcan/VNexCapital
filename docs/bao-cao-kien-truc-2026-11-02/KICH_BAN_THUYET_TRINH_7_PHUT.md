# Kịch bản thuyết trình khoảng 7 phút — VNxCapital

Ngày trình bày dự kiến: **03/11/2026**. Điền họ tên/MSSV/GVHD trên trang bìa trước khi dùng. Thời lượng phụ thuộc tốc độ nói; tập thử một lần và bỏ ví dụ phụ nếu quá giờ.

## 0:00–0:45 · Giới thiệu bài toán

“Kính thưa thầy cô, em trình bày đề tài VNxCapital: nền tảng theo dõi tài sản và cố vấn đầu tư cá nhân.

Người dùng có thể giữ cổ phiếu, vàng, tiền gửi và tiền mặt ở nhiều nơi. Nếu chỉ nhìn tổng số dư, chúng ta dễ nhầm tiền nạp vào với lợi nhuận, hoặc không nhận ra tỷ trọng đã lệch mục tiêu. Đề tài của em tập trung vào ba việc: ghi nhận tài sản nhất quán, theo dõi hiệu suất và hỗ trợ giải thích thông tin đầu tư bằng học máy cùng trợ lý AI.

Hệ thống phục vụ quản lý và mô phỏng; chưa gửi lệnh giao dịch trực tiếp ra sàn.”

## 0:45–1:45 · Kiến trúc tổng thể

**Mở Hình 1 của báo cáo.**

“Frontend được xây dựng bằng React và TypeScript. Nginx phục vụ giao diện và chuyển tiếp REST API đến backend Spring Boot chạy Java 21. Backend là một ứng dụng, nhưng chia thành các nhóm nghiệp vụ như xác thực, sổ cái, thị trường, phân bổ và cố vấn AI. Dữ liệu lưu trong PostgreSQL; pgvector hỗ trợ tìm theo ngữ nghĩa.

Em chọn modular monolith vì phạm vi niên luận chưa cần độ phức tạp của microservice. Một backend cũng thuận lợi cho transaction khi giao dịch cần đồng thời cập nhật sổ cái, số dư và tiền gửi.

Điểm cần phân biệt là dữ liệu gốc của giao dịch với dữ liệu đọc đã chuẩn bị. Dữ liệu giao dịch được lưu có kiểm soát, còn biểu đồ hiệu suất được tác vụ nền chuẩn bị để không phải tính lại toàn bộ lịch sử mỗi lần mở trang.”

## 1:45–2:45 · Sổ cái và hiệu suất

**Mở Tổng quan → Tất cả trong tài khoản `demo_balanced_extended`.**

“Demo này bắt đầu từ tháng 01/2020 với vốn đầu kỳ 2 tỷ đồng. Đây là dữ liệu mô phỏng, không phải kết quả đầu tư của một khách hàng thật. Tỷ trọng mục tiêu là 35% cổ phiếu qua ETF, 35% vàng, 20% tiết kiệm và 10% tiền mặt.

Giao dịch được tổ chức thành transaction và các entry. Entry có số lượng tài sản và giá trị quy đổi tiền để kiểm tra cân bằng. Các cập nhật liên quan nằm trong transaction của cơ sở dữ liệu.

Ở biểu đồ này, lợi suất đã điều chỉnh dòng tiền bằng Linked Modified Dietz. Vì vậy tiền nạp thêm không tự được tính là lợi nhuận. Hệ thống còn đối chiếu với VN-Index cùng kỳ, và báo thiếu khi chưa có dữ liệu phù hợp thay vì dựng một đường so sánh giả.”

**Không đọc số dư cố định từ kịch bản: số liệu live có thể thay đổi.**

## 2:45–3:45 · Phân bổ và dự báo

**Mở Phân bổ danh mục, chỉ hai chế độ. Không xác nhận thực thi lệnh.**

“Phân bổ chiến lược, hay SAA, là tỷ trọng dài hạn được lưu từ khảo sát hoặc lựa chọn của người dùng. TAA là lựa chọn điều chỉnh theo tín hiệu thị trường. Ở nhánh hiện tại, phần cổ phiếu có thể dịch chuyển tối đa 10 điểm phần trăm theo trạng thái tăng, đi ngang hoặc giảm; nếu dữ liệu dự báo không khả dụng thì giữ mỏ neo.

Mô hình ONNX chạy trong Java, nhưng dự báo chỉ là tín hiệu tham khảo. Các điểm lớp không phải xác suất đã được hiệu chỉnh. Hệ thống tạo kế hoạch để người dùng xem trước. Khi xác nhận, backend tạo lại và kiểm tra planToken để tránh thực hiện một kế hoạch đã thay đổi.

Một mô hình phân loại có F1 tốt hơn không có nghĩa chiến lược giao dịch chắc chắn sinh lời. Đó là hai bài toán đánh giá khác nhau.”

## 3:45–4:30 · Thị trường và dữ liệu

**Mở Thị trường → VN-Index; đổi Nến Nhật / Đường giá.**

“Biểu đồ nến sử dụng giá mở cửa, cao nhất, thấp nhất và đóng cửa quan sát từ nguồn. Nếu thiếu OHLC, hệ thống chỉ vẽ đường đóng cửa, không tự tạo nến.

Các chỉ báo MA và RSI được tính từ lịch sử trước khi lọc khoảng thời gian. Dữ liệu có ngày phiên và trạng thái; ngày hôm nay không mặc nhiên có nghĩa là phiên mới nhất đã hoàn tất.

Huấn luyện và nghiên cứu được thực hiện bằng Python. Với đường triển khai đang chọn, artifact ONNX được backend nạp để suy luận. Điều này tách quá trình nghiên cứu mô hình khỏi phục vụ API.”

## 4:30–6:15 · RAG của Cố vấn

**Mở Cố vấn → Thông tin của bạn, chỉ ghi chú đã lưu. Sau đó quay lại Trò chuyện.**

“Điểm khác với một chatbot gọi API thông thường là ở đây có bước truy xuất thông tin trước khi sinh câu trả lời.

Người dùng chỉ nhập tên và nội dung. Hệ thống chia thành các đoạn có chồng lấp, tạo embedding 1.536 chiều bằng Gemini và lưu trong pgvector cùng metadata của chủ sở hữu. Khi hỏi, câu hỏi cũng được tạo embedding. Hệ thống kết hợp tìm theo ngữ nghĩa với tìm theo từ khóa bằng RRF, lấy các đoạn phù hợp rồi bổ sung dữ liệu danh mục hiện tại vào prompt.

Điều kiện chủ sở hữu nằm trong cả hai nhánh tìm kiếm, vì vậy không chỉ ẩn thông tin trên giao diện. Câu trả lời có nguồn để người dùng mở và đối chiếu.”

**Câu hỏi demo ngữ nghĩa:** `Lỡ bị sa thải thì sao?`

**Ghi chú ví dụ đã có:** `Ví dụ demo về khoản đệm` — mô tả khoản dự trữ đủ sinh hoạt sáu tháng, dễ rút. Đây là ví dụ minh họa trong tài khoản demo.

“Trong kiểm tra live, ghi chú này không khớp từ khóa của câu hỏi nhưng vẫn được tìm bằng vector. Chatbot trả lời có dẫn nguồn. Đây là bằng chứng luồng ngữ nghĩa chạy thật, không chỉ là cấu hình bật trên giao diện.

Tuy nhiên, trích dẫn không bảo đảm câu trả lời luôn đúng. Nếu dịch vụ embedding lỗi thì hệ thống dự phòng bằng full-text; nếu phần sinh AI không sẵn sàng thì hiển thị dữ liệu tìm được. Chatbot không có quyền tự đặt lệnh.”

## 6:15–7:00 · Kiểm thử và kết luận

“Em đã kiểm tra các luồng nghiệp vụ, chuẩn bị hiệu suất, truy xuất thông tin, hợp đồng embedding và giao diện ở nhiều kích thước. Riêng ONNX còn có kiểm tra parity với pipeline gốc để xác nhận chuyển đổi tương đương. Parity không phải độ chính xác dự báo thị trường.

Giới hạn hiện tại là dữ liệu phụ thuộc nguồn ngoài, lịch sử demo có giả định và mô hình chưa có đánh giá prospective đủ dài để cam kết hiệu quả đầu tư. Hướng tiếp theo là bổ sung bộ đánh giá RAG, theo dõi chất lượng dự báo theo thời gian, backtest có phí và kiểm tra khôi phục dữ liệu.

Kết quả chính của đề tài là tích hợp được sổ cái, dữ liệu thị trường, phân bổ và RAG trong một hệ thống có thể triển khai và truy vết. Em xin cảm ơn thầy cô.”

## Trả lời nhanh khi được hỏi

- **Có phải microservice không?** Không. Backend là modular monolith phân lớp, triển khai một tiến trình.
- **Có phải Hexagonal hoàn chỉnh không?** Chưa. Service còn phụ thuộc trực tiếp JPA/JDBC và dịch vụ tích hợp.
- **Có phải Spring AI/Spring Batch không?** Không trình bày như vậy cho bản hiện tại; luồng AI dùng HTTP/JDBC, jobs dùng cơ chế tác vụ của Spring và systemd.
- **Embedding đang chạy thật không?** Có. Live báo HYBRID_RRF và đã kiểm tra truy xuất không trùng từ khóa.
- **Dùng model nào?** Suy luận VN-Index mặc định shock-onnx; embedding dùng gemini-embedding-001; mô hình sinh câu trả lời cấu hình riêng. Không gộp ba vai trò này.
- **F1 bao nhiêu?** Báo cáo nghiên cứu 19/10 ghi mean-fold macro F1 khoảng 51,37%; đó không phải kết quả prospective của snapshot live hôm nay.
- **ONNX khớp 1.537 nhãn có nghĩa chính xác 100% không?** Không, đó là sự khớp giữa hai runtime trên fixture.
- **TAA có luôn tốt hơn SAA không?** Không; cần đánh giá theo thời gian, baseline và chi phí giao dịch.
- **Cần Internet không?** Giao diện và dữ liệu đã lưu có thể đọc khi các dịch vụ nội bộ hoạt động; dữ liệu mới và AI ngoài hệ thống cần kết nối. Mang PDF/ảnh dự phòng.

## Trước giờ báo cáo

1. Điền thông tin trang bìa và mở sẵn PDF.
2. Đăng nhập tài khoản demo; không đưa mật khẩu hoặc `.env` lên màn hình.
3. Mở sẵn Tổng quan → Tất cả, Thị trường và Cố vấn.
4. Thử một câu hỏi trước giờ trình bày để kiểm tra API ngoài và quota.
5. Không bấm xác nhận tái cân bằng khi chỉ muốn trình diễn kế hoạch.

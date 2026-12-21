# Thị trường gọn hơn và hướng dẫn tài khoản mới — 08/11/2026

## Thay đổi

- Thu gọn biến động đáng chú ý thành hàng mã và phần trăm. Giữ biểu đồ làm nội dung chính, đặt dự báo ngay dưới biểu đồ. RSI vẫn bật được qua nút chỉ báo, không mặc định chiếm thêm một biểu đồ phụ trên trang thị trường.
- Có mục chọn và ghim riêng cho VNINDEX, VN30, VN100 và ETF VN30 (`E1VFVN30`). ETF không còn bị loại bởi bộ lọc cổ phiếu thành phần VN100. Danh sách đã theo dõi không bị mất mã chỉ vì đang chọn rổ chỉ số khác.
- VN30/VN100 đọc chuỗi OHLCV chỉ số từ DNSE, giữ đơn vị điểm. Không tính trung bình giá các cổ phiếu để giả làm chỉ số. API mới chỉ đọc, giới hạn đúng hai mã, cache 15 phút, giới hạn phản hồi và thời gian yêu cầu, có cache lỗi và bản thành công gần nhất khi nguồn lỗi.
- VN30/VN100 chưa có mô hình dự báo riêng: giao diện nói rõ điều đó. VNINDEX dùng phần dự báo thị trường hiện có; ETF dùng phần dự báo theo mã và quyền gói hiện có.
- Trên điện thoại, danh sách chọn mã thu gọn để nhường chỗ cho biểu đồ; chọn mã sẽ mở đúng biểu đồ.

## Hướng dẫn bắt đầu

Luồng cũ bắt đầu bằng khảo sát, sau đó đưa người dùng sang phân bổ mà không kiểm tra đã có vốn/tài sản. Nút xem kế hoạch có thể bị vô hiệu khi không có lệnh, khiến người mới không biết làm gì tiếp.

Luồng mới:

1. **Khai báo tài sản:** mở trực tiếp form trong Sổ giao dịch. Hướng dẫn nêu đúng trường tiền mặt và nút **Ghi nhận tiền mặt**. Bước chỉ hoàn thành khi danh mục có giá trị dương.
2. **Khảo sát rủi ro:** lưu khảo sát thành công rồi mới sang bước phân bổ; lỗi lưu giữ nguyên bước.
3. **Chọn phân bổ:** chọn SAA/TAA, lưu và tiếp tục.
4. **Xem kế hoạch:** xem tóm tắt tỷ trọng và hoàn tất hướng dẫn. Kế hoạch không có lệnh vẫn hoàn tất hướng dẫn được. Xác nhận thực hiện giao dịch là thao tác riêng.

Tiến độ vẫn dùng giao thức bit hiện có trên server; bước tài sản lấy từ định giá thực tế, không cần migration hay sửa dữ liệu tài khoản cũ. Tài khoản từng hoàn tất hướng dẫn nhưng hiện trống vẫn nhận đường dẫn khai báo tài sản. Banner chào mừng cũ không cạnh tranh với hướng dẫn của tài khoản đã đăng nhập.

## Kiểm tra

- 13 backend tests: parse OHLCV/đơn vị điểm, mã hợp lệ, cache thành công/lỗi, API đọc công khai và chặn ghi; các route lịch sử và rổ chỉ số hiện có.
- 14 frontend tests: điều kiện vốn và thứ tự bước, dữ liệu theo dõi, nến, ngôn ngữ.
- TypeScript và Vite production build thành công.
- Playwright chạy trên bản phát triển và bản build Nginx: khai báo tiền mặt, chặn nhảy bước, lưu khảo sát thất bại/thành công, hoàn tất không giao dịch, ghim và tải lại VN30/VN100/ETF, lỗi chỉ số/thử lại, mobile 390px, tài khoản cũ trống và tài khoản có vốn vẫn mở được xác nhận kế hoạch.
- Các thao tác tài khoản trong bài kiểm tra đều bị chặn và trả phản hồi giả lập trong trình duyệt; không ghi dữ liệu người dùng thật.
- [Kết quả trình duyệt](../ui/market-journey-2026-11-08/result.json), [desktop](../ui/market-journey-2026-11-08/market-desktop.png), [mobile](../ui/market-journey-2026-11-08/market-mobile.png), [hướng dẫn mobile](../ui/market-journey-2026-11-08/journey-mobile.png).

## Phạm vi mã nguồn

GitNexus: repo `VNxCapital`, checkout `/home/caotuonghungfb/CT250H_NienLuanChuyenNganh`, index cập nhật tại `fc06c595` trước sửa. Impact từng component trực tiếp LOW; các import React `lazy()` được kiểm tra thêm tại App/main vì đồ thị không nối đầy đủ.

`detect_changes` toàn working tree nhận 34 symbol và 29 flow, đánh dấu CRITICAL do App đi qua nhánh giao dịch/xác thực. Danh sách còn gắn nhãn touched cho một số hàm bị dịch số dòng. Đã đối chiếu AST: thân hàm `handleExecuteActualRebalance` giống hoàn toàn HEAD; không đổi API thực thi. Kiểm thử xác nhận hướng dẫn không gọi thực thi và tài khoản có vốn vẫn mở kế hoạch được. Các file mới được kiểm tra trực tiếp và bằng tests, bổ sung cho phạm vi diff/index.

Không tạo commit. File manifest thị trường đang được job cập nhật là thay đổi có sẵn/độc lập với tác vụ này.

## Triển khai

- Frontend: `equifolio-frontend:market-journey-20261108`.
- Backend: `equifolio-backend:market-journey-v3-20261108`; thêm `/app/market-index.jar` chứa controller/service và các record mới, giữ các lớp bổ sung đang chạy trước đó.
- Rollback: `equifolio-frontend:before-market-journey-20261108`, `equifolio-backend:before-market-journey-20261108`.
- Giữ dữ liệu JSON đang được web phục vụ khi đóng gói frontend, tránh ghi đè bằng bản tĩnh cũ trong checkout.
- Chỉ cập nhật container ứng dụng; không restart database hoặc chạy migration.

Kiểm tra sau triển khai trên `https://caotuonghung.id.vn`:

- Bootstrap công khai trỏ tới `/assets/app-UETG7b7y.js`, đúng bản build mới.
- VN30 trả HTTP 200, 615 phiên OHLCV, giá trị 1.846,39 điểm; VN100 trả HTTP 200, 298 phiên, giá trị 1.764,30 điểm. Cả hai có phiên mới nhất 06/11/2026, `stale=false`; 08/11 là Chủ nhật.
- Playwright trên tên miền công khai vượt qua đủ 8 nhóm kiểm tra, không có lỗi JavaScript. Các thao tác tài khoản vẫn được chặn và giả lập trong trình duyệt.
- Bản overlay đầu tiên thiếu entry thư mục package trong JAR nên Spring không tìm thấy controller mới. Bản `v3` đóng gói cả cây thư mục bằng `jar ... -C <staging> .`; đã xác nhận API thật trả dữ liệu sau sửa. Bản thử có component index không được triển khai.
- Database vẫn giữ container đang chạy; không tạo giao dịch hoặc thay đổi hồ sơ người dùng thật trong quá trình kiểm tra.

[Kiểm tra trên tên miền công khai](../ui/market-journey-2026-11-08/live-browser-result.json).

Kiểm tra chỉ đọc dùng dữ liệu thị trường thật: [kết quả và tọa độ](../ui/market-journey-2026-11-08/live-readonly-result.json), [VN100](../ui/market-journey-2026-11-08/live-vn100.png), [ETF VN30](../ui/market-journey-2026-11-08/live-etf.png). Ở viewport 1440×900, biểu đồ chính bắt đầu tại y=378, tiêu đề dự báo VNINDEX tại y=691,5 và dự báo ETF tại y=765. Không có request ghi dữ liệu thật.

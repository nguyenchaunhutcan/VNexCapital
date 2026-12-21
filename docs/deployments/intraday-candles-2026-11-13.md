# Bổ sung nến phiên hiện tại ngày 13/11/2026

## Lỗi và nguyên nhân

Giá SJS hiển thị phiên 13/11 nhưng biểu đồ nến thiếu phiên này, báo một phiên không đủ OHLC. Nguồn lấy giá toàn sàn đã lưu đủ mở/cao/thấp/giá hiện tại/khối lượng trong `market_equity_quotes`; API `/api/v1/market/stock-history` trước đó chỉ hợp nhất DNSE và các nguồn giá đóng cửa. Vì vậy phiên mới đi vào biểu đồ dưới dạng `CLOSE_ONLY` và không thể vẽ nến thật.

## Thay đổi

- API lịch sử đọc thêm OHLCV thật từ `market_equity_quotes`, cùng nguồn với giá hiện tại của bảng giá. Không dựng OHLC giả từ một giá đóng cửa.
- Trả một dòng duy nhất mỗi phiên, tăng dần theo ngày, tối đa 800 phiên. Trong ngày hiện tại ưu tiên snapshot sàn; các phiên trước ưu tiên nến DNSE khi có. Nếu chỉ có giá đóng cửa, vẫn để OHLC trống.
- Thêm thuộc tính nullable `isFinal`: `false` khi snapshot sàn còn trong phiên, `true` cho nến đã chốt, không kết luận với nguồn chỉ có giá đóng cửa. Chữ ký constructor cũ của DTO được giữ tương thích.
- Biểu đồ hiển thị nhãn nến phiên đang giao dịch và dùng “Giá hiện tại” trong tooltip khi `isFinal=false`.
- Khi ngày/giá/thời điểm cập nhật của mã thay đổi qua lần làm mới bảng giá, màn hình tải lại lịch sử nến. Tải nền không xóa biểu đồ hoặc làm mất khoảng thời gian người dùng đang chọn.
- API chỉ đọc, công khai như trước; không thay pipeline huấn luyện, model, giao dịch, giá tiền mặt VND hoặc dữ liệu nến DNSE.

Dữ liệu giá vẫn được lấy theo lịch 15 phút hiện có; nến hiện tại không được mô tả là luồng giá cập nhật từng tick. Thời điểm chốt phiên do feed hiện có quyết định, giao diện chỉ phản ánh cờ trạng thái đó.

## Kiểm tra

- 119 kiểm thử Java, không lỗi, 5 trường hợp phụ thuộc môi trường được bỏ qua. Ba kiểm thử SQL mới chạy trên PostgreSQL tạm, schema tách riêng: OHLC phiên hiện tại và ưu tiên nguồn, khử trùng ngày, giữ thiếu OHLC thật, cách ly cổ phiếu VND khỏi tiền mặt, giới hạn 800 phiên và trạng thái chốt.
- 45 kiểm thử UI, 8 kiểm thử i18n và build TypeScript/Vite thành công.
- Kiểm tra browser mới: `frontend/tests/intraday-candles.browser.cjs`, so OHLCV cuối với snapshot sàn trong DB, kiểm tra cây nến hôm nay/tooltip, giả lập một lần cập nhật bảng giá để xác nhận tải lại lịch sử mà không mất khoảng xem. Dữ liệu giả lập chỉ nằm trong browser context, không ghi tài khoản hoặc DB.
- Biểu đồ dùng chung nên đã kiểm tra phạm vi bằng GitNexus trước sửa; đồ thị đánh dấu HIGH/CRITICAL cho đường biểu đồ/tooltip/controller. Giữ nguyên công thức MA/RSI và hình học nến; chạy lại bộ kiểm thử thị trường, dự báo, phân bổ và model độc lập.

## Triển khai

Backend/frontend dùng tag `intraday-candles-20261113`; không có migration DB. Image quay lui tương ứng là `equifolio-backend:before-intraday-candles-20261113` và `equifolio-frontend:before-intraday-candles-20261113`. Chỉ cần đổi image và tạo lại hai service; không xóa hoặc hoàn nguyên dữ liệu.

Đã triển khai và kiểm tra browser thành công trên production. OHLCV cuối của SJS, FPT, VND, E1VFVN30 khớp snapshot sàn đã lưu; nến 13/11 của SJS hiện đúng và không còn cảnh báo thiếu OHLC. Kiểm thử tự làm mới giữ khoảng 1M, mobile và tiếng Anh đều qua; không có yêu cầu ghi tài khoản/giao dịch. API lịch sử công khai; shell `/app` vẫn yêu cầu đăng nhập như trước. Log `/tmp/ct250h-intraday-browser-verified.log`, ảnh desktop/mobile `/tmp/ct250h-intraday-candles-*.png` trên máy triển khai.

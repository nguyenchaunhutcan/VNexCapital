# Sửa mục Đáng chú ý ngày 13/11/2026

## Nguyên nhân

Sau khi mở rộng nguồn giá toàn sàn, `StockResearchPanel` vẫn lấy ba mã có biến động phần trăm tuyệt đối lớn nhất từ toàn bộ danh sách giá. Bộ lọc VN100/VN30 chỉ áp dụng cho danh sách bên trái. Vì vậy CAD, LO5, PXM có thể đứng đầu dải Đáng chú ý dù người dùng đang chọn VN100 và các mã này chưa có lịch sử biểu đồ trong hệ thống. Đây là lỗi chọn mã nổi bật, không phải đầu ra của model dự báo.

## Hành vi sau sửa

- Đáng chú ý mặc định chỉ chọn thành viên VN100; khi chọn VN30 thì chỉ chọn thành viên VN30. Hiển thị tên rổ ngay cạnh tiêu đề.
- Đồng thời áp dụng tìm kiếm, ngành và danh sách theo dõi hiện tại; không bổ sung mã ngoài bộ lọc khi thiếu kết quả.
- Chỉ chọn mã được API danh mục xác nhận có lịch sử giá, có giá dương hữu hạn, thay đổi giá hữu hạn khác 0 và thuộc phiên giá mới nhất. Không dùng snapshot cũ để lấp dải nổi bật.
- Vẫn xếp tối đa ba mã theo độ lớn thay đổi %, thứ tự ticker dùng để xử lý hòa điểm. Không hardcode danh sách cấm CAD/LO5/PXM hoặc thay giá nguồn.
- Chế độ Toàn bộ mã vẫn cho phép chủ động tra cứu các mã ngoài VN100, nhưng dải nổi bật tiếp tục giới hạn VN100 và hiển thị rõ rổ.
- Khi đổi từ toàn sàn về VN100/VN30, nếu mã đang xem nằm ngoài rổ thì quay về VN-Index. Các chỉ số/ETF chuẩn vẫn xem được.
- Không đổi model, dữ liệu huấn luyện, API giá, lịch lấy giá toàn sàn hay trạng thái tài khoản.

Có lịch sử ở đây là đã có dữ liệu lịch sử trong hệ thống theo API danh mục, không phải tuyên bố đủ 61 phiên để dự báo hoặc đã qua bộ lọc giao dịch của trang Tín hiệu & xếp hạng. Mục Đáng chú ý không áp dụng ngưỡng thanh khoản 5 tỷ của model nghiên cứu.

## Kiểm tra

- 45 kiểm thử UI và 8 kiểm thử ngôn ngữ qua, TypeScript/build production thành công.
- Bốn kiểm thử hồi quy mới trong `frontend/tests/stock-research.test.mjs`: loại outlier ngoài rổ/mã chưa có lịch sử; tôn trọng bộ lọc; loại giá cũ/không hợp lệ; thứ tự ổn định và không sửa nguồn giá.
- `frontend/tests/market-movers.browser.cjs`: VN100/VN30 đúng thành phần, CAD/LO5/PXM không tự xuất hiện, mã nổi bật mở được biểu đồ, tra cứu ngoài rổ chỉ khi chủ động, chuyển về VN100 bỏ lựa chọn ngoài rổ, danh sách theo dõi trống không thêm mã khác, mobile 390px và tiếng Anh hoạt động. Chỉ gửi yêu cầu đọc, không ghi tài khoản hoặc danh mục.
- GitNexus impact trước khi sửa `StockResearchPanel`: LOW, một nơi gọi trực tiếp, một luồng sử dụng (Thị trường). Báo cáo detect-changes toàn workspace còn gồm các thay đổi giá/model của những công việc trước; không commit chung các thay đổi đó.

## Triển khai

Frontend dùng image `equifolio-frontend:market-movers-20261113`, build từ source frontend hiện tại, giữ cấu hình nginx trước đó. Backend giữ nguyên image đang chạy. Chỉ tạo lại service frontend với `docker compose up -d --no-deps --no-build frontend`.

Đã triển khai và chạy lại toàn bộ kiểm tra browser nêu trên thành công qua frontend production. Route công khai `/app/thi-truong` trả HTTP 200. Log kiểm tra trên máy triển khai: `/tmp/ct250h-market-movers-browser-production.log`.

Image quay lui: `equifolio-frontend:before-market-movers-20261113`. Muốn quay lui, đổi riêng image frontend về tag này và tạo lại service frontend, không cần thay dữ liệu hoặc restart backend.

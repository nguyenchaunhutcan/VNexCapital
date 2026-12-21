# Bổ sung nến Nhật cho ETF — 08/11/2026

Nguyên nhân: `sync_vn100_data.py` chỉ nhập OHLCV của 100 cổ phiếu thành phần.
ETF E1VFVN30 nằm ngoài danh sách đó nên `market_stock_daily_bars` không có dữ liệu
ETF, dù `market_prices` có giá đóng cửa. API lịch sử trả `open/high/low=null`;
biểu đồ chuyển sang đường giá và khóa nút Nến Nhật theo đúng điều kiện dữ liệu.

Đã thêm `ml/sync_etf_candles.py` và job độc lập
`equifolio-etf-candles.{service,timer}` cho E1VFVN30, FUEVFVND và FUEVN100.
Job chạy tại phút 00/15/30/45 theo Asia/Ho_Chi_Minh; không chờ job VN100.
Dùng nguồn OHLCV DNSE, quy đổi tất cả giá từ nghìn đồng sang đồng, kiểm tra biên
OHLC và ngày, cách ly dữ liệu lỗi, giữ URL/hash/raw/audit ở
`ml/data/live/etf-candles` và dùng importer hiện có để upsert tối đa 800 phiên/mã.
Một mã lỗi không hủy các mã đã nhập thành công; dữ liệu cũ vẫn được giữ.

Đã nạp bù và chạy thành công bằng service được cài trên máy, exit status 0.
Timer đã enabled/active. Không thay backend/frontend container hoặc mã vẽ biểu đồ.
Không sửa giao dịch, số dư, tài khoản hay mô hình.

Kiểm tra:

- 5 kiểm thử mới và 4 kiểm thử bộ chuẩn hóa hiện có đều qua.
- API công khai đã trả OHLCV thật cho cả ba ETF; phiên mới nhất 06/11/2026.
- E1VFVN30: mở 33.290, cao 33.470, thấp 32.890, đóng 33.470 đồng; khối lượng 546.300.
- Playwright xác nhận E1VFVN30 mặc định là nến Nhật, nút được bật, có nến tăng/giảm,
  tooltip OHLC, chuyển Nến/Đường giá và mobile 390px không tràn ngang; không request ghi dữ liệu thật.
- API vẫn giữ một số mốc cũ chỉ có giá đóng cửa. Những mốc thiếu OHLC không được
  tạo nến; giao diện tiếp tục thông báo dữ liệu thiếu đúng như trước.
- GitNexus repo VNxCapital tại commit fc06c595; `import_market` có một caller trực tiếp
  là `run` trong script VN100, risk LOW. Không sửa các hàm hiện có, chỉ dùng lại importer.

[Kết quả trình duyệt](../ui/etf-candles-2026-11-08/result.json),
[desktop](../ui/etf-candles-2026-11-08/desktop.png),
[mobile](../ui/etf-candles-2026-11-08/mobile.png).

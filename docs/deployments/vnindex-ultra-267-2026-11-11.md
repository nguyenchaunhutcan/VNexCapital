# Tích hợp bộ VNINDEX 267 đặc trưng

Backend nạp trực tiếp ba graph ONNX gốc T+20/T+60/T+120 trong Java. API hiện có
`POST /api/v1/research/native-regime/prediction?horizon=20|60|120` và màn hình chọn
1/3/6 tháng sử dụng chúng khi bật `REGIME_ULTRA_ENABLED=true`.

Nguồn là repo riêng `Hungcb123/CT250H_NienLuanChuyenNganh`, commit
`4ef6118b041a36c27e56f94861d49b57e2d038d2`. Không merge cả repo vào VNxCapital.
Không dùng các bản `java_dropin` 16/45 đặc trưng hoặc các gói `robust`/`v2`.

| Kỳ hạn | Artifact gốc | SHA256 |
| --- | --- | --- |
| T+20 | `ml/artifacts/vnindex_ultra_v3_onnx_20261108_deploy/model.onnx` | `b2789e006f3af880974c0b1de0acf0ab708a6e92b54937e9af8853e111d6c305` |
| T+60 | `ml/artifacts/vnindex_t60_t120_onnx_20261111_deploy/model_t60.onnx` | `13f8e6656e081bf6505e38316e49ed9e6caafb65a453a931851489779272ad87` |
| T+120 | `ml/artifacts/vnindex_t60_t120_onnx_20261111_deploy/model_t120.onnx` | `af87dff1a6f5417eb6204722476d3834aa7b8f9be9e326a57b78dc10769c5805` |

Các file triển khai nằm trong `backend/src/main/resources/models/vnindex-ultra/`.
`source-t*.json` giữ nguyên contract gốc. `t*.json` bổ sung metadata chung cho Java.
`checksums.json` kiểm tra cả model và contract khi khởi động. Đổi model hoặc contract
sẽ tạo khóa stream mới; không tái sử dụng EMA của model cũ.

Điểm F1 trong ảnh thuộc cấu hình champion lịch sử. Script export dùng thành phần
và một số quy tắc khác, nên tích hợp này không gắn các điểm F1 đó cho các file ONNX.
Đối chiếu Python/Java kiểm tra phép tính, không phải đo độ chính xác ngoài mẫu.

## Triển khai thực tế ngày 12/11/2026

Backend production chạy image `equifolio-backend:vnindex-ultra-267-20261112`.
Compose chính đã bật Ultra và mount thư mục đầu vào chỉ đọc. API ba kỳ hạn trả
HTTP 200, `available=true`, `status=READY`, `session=2026-11-12` (đã kiểm tra lại sau giờ đóng cửa).

Đã phát lại 12 phiên thật từ 28/10 đến 12/11 cho từng kỳ hạn để khởi tạo EMA;
36 dự báo được lưu trong ledger. Scores, raw scores và EMA của toàn bộ 36 bản ghi
khớp Python ONNX Runtime 1.17.1 với sai số tuyệt đối tối đa 1e-9 khi cùng cấu hình
hai luồng intra-op. Mỗi kỳ hạn có stream riêng; phát lại cùng phiên là idempotent.

Đầu vào phiên 12/11 giữ đủ 267 khóa, có 265 giá trị quan sát; hai chỉ tiêu tập
trung vốn hóa còn thiếu là `null` và được impute bằng median bên trong graph gốc. Bộ thu thập giữ nguyên công thức
pipeline gốc, không huấn luyện lại và không sửa trọng số. Mã công thức gốc được
đóng băng trong `ml/upstream/vnindex_ultra/` từ commit nguồn nêu trên.

## Sửa lỗi thiếu dự báo sau đóng cửa ngày 12/11

Lúc đầu, collector yêu cầu vốn hóa và toàn bộ tỷ lệ định giá của đúng phiên hiện
tại. Đến 19 giờ, VNDIRECT vẫn chỉ có vốn hóa/PE/PB ngày 11/11; job trả lỗi
`Latest VNINDEX capital is unavailable`, không xuất file 12/11. API/màn hình phân
bổ vì vậy không có dự báo hiện tại, dù bản ONNX đã chạy đúng vào buổi sáng.

Đã sửa collector theo đặc tả dữ liệu gốc:

- Các chỉ tiêu breadth theo vốn hóa vẫn bắt buộc có vốn hóa phiên trước.
  Hai chỉ tiêu tập trung vốn hóa hiện tại được để thiếu nếu nguồn chưa công bố,
  đúng cơ chế imputation có sẵn của graph; không ước lượng vốn hóa hoặc điền 0.
- Định giá dùng snapshot **đầy đủ** gần nhất, trong giới hạn 7 ngày của
  `merge_asof` gốc. Một dòng mới chỉ có chỉ tiêu thanh khoản không được che mất
  snapshot PE/PB đầy đủ ngày trước. Phiên 12/11 dùng snapshot đầy đủ ngày 11/11.
- Vốn hóa đến muộn chỉ bổ sung metadata nguồn để tính các độ trễ của phiên kế
  tiếp; không sửa giá, prefix train hoặc file đặc trưng/dự báo đã công bố.
- Chỉ xuất các phiên chưa tồn tại; thay đổi dữ liệu nhận muộn không viết lại EMA
  hoặc dự báo lịch sử. Ngưỡng chất lượng tối thiểu 250/267 không bị hạ.

Data image đã đổi thành `equifolio-vnindex-ultra-data:20261112`; unit production
đã cài lại, chạy thành công và tiếp tục lịch 15 phút. Cả ba API dự báo trả READY
phiên 12/11; API kế hoạch của `demo_balanced_extended` nhận đúng model T+120.
Bốn test hồi quy cho nguồn đến muộn và bốn test refresh hiện có đều thành công.

## Feed 267 đặc trưng và lịch tự động

`ml/refresh_vnindex_ultra.py` cập nhật giá/chỉ số nội địa, vốn hóa, ETF, chỉ số quy
mô, 15 chuỗi quốc tế, định giá và tin tức; sau đó chạy đúng feature builder gốc.
Nó giữ nguyên nhóm cổ phiếu có vốn hóa của tập train và quy tắc trễ dữ liệu.
Trường hợp nguồn DNSE đổi cơ sở điều chỉnh quanh corporate action, giá thô
VNDIRECT được đối chiếu với phần giao nhau trước khi nối; không tự nhân hệ số.

Dữ liệu runtime nằm trong các thư mục được gitignore:

- `ml/data/live/vnindex-ultra-refresh/seed/`: snapshot nguồn bất biến và hash.
- `ml/data/live/vnindex-ultra-refresh/current/`: nguồn đang cập nhật và parquet.
- `ml/data/live/vnindex-ultra-refresh/receipts/`: URL, SHA256 và phản hồi nguồn nén.
- `ml/data/live/vnindex-ultra-refresh/latest.json`: kết quả thu thập gần nhất.
- `ml/data/live/vnindex-ultra-features/YYYY-MM-DD.json`: đầu vào bất biến cho Java.

Đã kiểm chứng 250 phiên cuối snapshot gốc khớp công thức trước khi nối dữ liệu mới.
Mỗi file phiên chứa đúng 267 khóa, schema SHA256, ngày phiên trước và
`daily_sigma = horizon_sigma_T20 / sqrt(20)`. Java dùng `daily_sigma * sqrt(H)`.
Không xuất nhãn hoặc lợi suất tương lai. Công bố file nguyên tử; từ chối sửa
đặc trưng đã công bố. Thiếu hợp lệ là `null`, được impute trong graph.

Timer `equifolio-vnindex-ultra-refresh.timer` chạy tại :00/:15/:30/:45 mỗi giờ,
kể cả sau reboot. Job chỉ tạo đầu vào cho phiên đã đóng (mốc 15:30 giờ Việt Nam),
và kết thúc ngay nếu phiên đó đã công bố. Backend đọc lại file mỗi request và
thử công bố cả ba kỳ hạn khi khởi động, sau đó mỗi 15 phút trong 15–18 giờ ngày
thường. Nếu job thu thập chưa xong, backend trả trạng thái thiếu đầu vào thay vì
lấy phiên cũ làm dự báo hiện tại.

Khởi tạo trên máy mới, tại thư mục project:

```bash
git fetch --no-tags https://github.com/Hungcb123/CT250H_NienLuanChuyenNganh.git main
python3 ml/package_vnindex_ultra.py
python3 ml/refresh_vnindex_ultra.py --bootstrap-only \
  --cache ml/data/live/vnindex-ultra-refresh
mkdir -p ml/data/live/vnindex-ultra-features
docker build -f ops/Dockerfile.vnindex-ultra-data \
  -t equifolio-vnindex-ultra-data:20261112 .
sudo install -m 644 ops/systemd/equifolio-vnindex-ultra-refresh.{service,timer} /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now equifolio-vnindex-ultra-refresh.timer
sudo systemctl start equifolio-vnindex-ultra-refresh.service
```

Điều chỉnh đường dẫn project và UID/GID trong unit khi chuyển host. Cần quyền
đọc repo nguồn ở bước bootstrap; credential không được chép vào image.

Backend dùng `REGIME_ULTRA_ENABLED=true`,
`REGIME_ULTRA_FEATURE_DIRECTORY=file:/app/vnindex-ultra-features/` và
`ML_STOCK_MODEL=shock-onnx` (mặc định). Cờ cho phép dùng TAA giữ nguyên; việc
triển khai model không tự đặt lệnh hay đổi phân bổ danh mục.

Không chạy `ml/prepare_onnx_deployment.py` để cập nhật bộ này: script đó tạo
bundle baseline cũ. Model quá 90 ngày lịch sau cutoff trả `REFIT_REQUIRED`.

## Giá mới nhất toàn thị trường mỗi 15 phút

`ml/sync_all_stock_prices.py` lấy danh mục đang niêm yết và giá theo lô từ
VNDIRECT cho **toàn bộ cổ phiếu và ETF HOSE/HNX/UPCoM**, không giới hạn VN100.
Phiên kiểm chứng ngày 12/11 có **1.518 cổ phiếu + 21 ETF = 1.539 mã**, đủ 1.539
mã có giá trong phiên; không thiếu hoặc bị loại. Danh mục được tải lại mỗi lần,
không đóng cứng số lượng mã. Không bao gồm chứng quyền, trái phiếu hoặc phái sinh.

Job đổi đơn vị nghìn đồng sang đồng, dùng giá thô `close` và `basicPrice`,
kiểm tra timestamp, OHLC, phân trang và trùng mã. Giá trong phiên có timestamp
quan sát thực; `is_final` chỉ đúng với phiên đã đóng. Cuối tuần/ngày không có
quan sát mới giữ nguyên ngày giá thực, không tự gán ngày hiện tại. Không có giao
dịch gần đây thì thử lấy quan sát cuối của từng mã; mã thiếu được báo trong receipt.

Migration V23 thêm `market_equity_catalogue` và `market_equity_quotes`, độc lập
với nến DNSE dùng cho mô hình. Dữ liệu trước trong ngày không ghi đè quan sát mới
hơn hoặc nến đã đóng. Chỉ cập nhật `market_prices` cho tài sản STOCK/ETF đã tồn
tại; **mã cổ phiếu VND không ghi đè tài sản tiền mặt VND**. Không tạo tài sản mô
phỏng cho toàn bộ danh mục. `/api/v1/market/stock-prices` đọc giá mới này và giữ
fallback đã xác minh nếu mới hơn. Trên màn hình chọn **Toàn bộ mã** để xem ngoài VN100.

Timer `equifolio-all-stock-prices.timer` chạy :00/:15/:30/:45, Asia/Ho_Chi_Minh,
24/7, persistent và không chạy chồng. Job giữ snapshot nén cùng receipt/hash ở
`ml/data/live/all-stock-prices/`, không tích lũy snapshot sau mỗi 15 phút.

```bash
# Build backend, chạy migration trước khi cài timer giá.
docker compose build backend
docker compose run --rm --no-deps migrate
docker compose up -d --no-deps backend
docker exec equifolio-frontend nginx -s reload
sudo install -m 644 ops/systemd/equifolio-all-stock-prices.{service,timer} /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now equifolio-all-stock-prices.timer
sudo systemctl start equifolio-all-stock-prices.service
```

Job VN100 lịch sử vẫn chạy cho nến, dự báo từng cổ phiếu và công cụ so sánh.
Nguồn nmquan đang trả 403: lỗi nguồn đối chiếu này được ghi trong audit, dùng
cache cũ của chính nguồn đó nếu có. DNSE vẫn được tải mới và nhập riêng; không
trộn giá DNSE vào dữ liệu nmquan hay ghi receipt giả thành công cho nguồn lỗi.

## Theo dõi và rollback

```bash
systemctl list-timers equifolio-all-stock-prices.timer equifolio-vnindex-ultra-refresh.timer
journalctl -u equifolio-all-stock-prices.service -n 20 --no-pager
journalctl -u equifolio-vnindex-ultra-refresh.service -n 20 --no-pager
cat ml/data/live/all-stock-prices/latest.json
cat ml/data/live/vnindex-ultra-refresh/latest.json
```

Tắt Ultra và quay về cơ chế dự báo cũ trong cùng image:

```bash
REGIME_ULTRA_ENABLED=false docker compose up -d --no-deps backend
docker exec equifolio-frontend nginx -s reload
```

Nếu cần rollback toàn bộ binary, image trước triển khai được giữ ở
`equifolio-backend:before-ultra-267-20261112`; override image backend bằng tag đó
và đặt `REGIME_ULTRA_ENABLED=false` khi chạy Compose. Migration V23 chỉ thêm bảng,
không cần xóa dữ liệu khi rollback. Tắt timer riêng bằng
`sudo systemctl disable --now equifolio-all-stock-prices.timer` hoặc timer Ultra.

## Kiểm chứng

- Java: 97 test, 92 chạy thành công, 5 bỏ qua do điều kiện môi trường.
  Bao gồm toàn bộ optimizer, market và CopilotForecastConsistency.
- Python: 5 test collector toàn thị trường, 4 test collector VN100, 1 test lỗi
  nguồn phụ, 4 test refresh đặc trưng; đều thành công. Ba test exporter đã qua
  trong đợt tích hợp trước.
- PostgreSQL riêng: kiểm tra import thực, tiền mặt VND, idempotency, từ chối ghi
  đè giá mới/nến đóng; kiểm tra merge API toàn thị trường, ngày và phép tính đổi giá.
- Production: API bảng giá HTTP 200 đủ 1.539 mã; cả ba API dự báo HTTP 200 READY
  phiên 12/11; 36 bản ghi scores/raw/EMA khớp Python ORT ở sai số 1e-9.

Các test DB chỉ dùng container kiểm thử riêng, không ghi test vào production.
`EQUIFOLIO_ULTRA_TEST_URL` trỏ PostgreSQL riêng với user `postgres`, password
`ultra-test`; các test Java tự tạo/xóa schema ngẫu nhiên.

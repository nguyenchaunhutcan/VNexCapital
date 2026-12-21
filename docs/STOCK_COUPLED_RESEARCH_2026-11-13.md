# Khu vực nghiên cứu Tín hiệu & xếp hạng

Triển khai ngày 13/11/2026 tại `/app/tin-hieu-xep-hang`, menu **Phân tích → Tín hiệu & xếp hạng**. Đây là khu vực độc lập, chỉ đọc; không thay model VN-Index, ba model cổ phiếu cũ, trang phân bổ, tùy chọn tài khoản hoặc lệnh giao dịch. Không có migration cơ sở dữ liệu cho phần này.

## Nguồn và kiến trúc

- Repo nguồn: `https://github.com/Hungcb123/CT250H_NienLuanChuyenNganh`, commit `8ec5d31f5a990d4ad7c2dadedcc7d656261fe291`.
- Bản sao script nguồn và SHA-256: `ml/upstream/stock_coupled/provenance.json`. Không sửa nội dung các script nguồn.
- Model độc lập: `backend/src/main/resources/models/stock-coupled/model.onnx`, SHA-256 `6845da2b51ce51d7f9eb2edfcb0bfbb9edb0f9b1e4ecb9972ddce33dcc91c612`. Java kiểm tra model, hợp đồng và checksum lúc khởi động.
- Đầu vào ONNX: `stock_features [N,61]`, `vnindex_scores [N,3]` theo thứ tự Bear/Sideway/Bull. Đầu ra được đọc theo tên: `probabilities`, `alpha_score`, `coupled_rank_score`.
- Gói Java mới: `com.equifolio.topdown`. Chỉ đọc dự báo T20/T60 từ `NativeRegimeService`, không ghi vào danh mục hoặc hệ thống khớp lệnh.
- API yêu cầu đăng nhập: `GET /api/v1/research/top-down/signals` và `/ranking`, `Cache-Control: no-store`. POST/PUT/PATCH/DELETE trả 405.
- Frontend riêng: `TopDownSignalsTab.tsx`, API client `services/topDown.ts`. Chỉ thêm mục điều hướng và route vào giao diện cũ.

Model dùng nguyên graph ONNX đã xuất, không có EMA. Bản backtest gốc có làm mượt theo thời gian, vì vậy không thể gán kết quả backtest đó cho bản ONNX đang phục vụ. Các score chưa được hiệu chuẩn thành xác suất thắng; giao diện hiển thị **điểm**, không hứa tỷ lệ thắng.

## Dữ liệu và lịch chạy

`ml/export_stock_coupled_features.py` tái sử dụng builder 61 biến của nguồn, nhưng chỉ xuất đặc trưng đang có ở ngày dự báo và thanh khoản; không xuất nhãn hoặc lợi suất tương lai. Bảy biến bối cảnh lấy từ file đầu vào VN-Index bất biến của cùng phiên. Model chỉ phục vụ khi dữ liệu thị trường và cổ phiếu cùng phiên, schema/checksum hợp lệ và còn trong giới hạn 90 ngày từ cutoff model 28/10/2026.

Mỗi phiên được ghi nguyên tử thành `ml/data/live/stock-coupled-features/YYYY-MM-DD.json`, không ghi đè snapshot đã công bố. File có hash model/schema/dữ liệu nguồn. Backend chỉ mount thư mục này ở chế độ đọc.

Kiểm tra production ngày triển khai: phiên **12/11/2026**, **112/119 mã** đủ dữ liệu. Các mã bị loại: FLC, HVG, ITA, PGD, PVF, ROS, TCB. Đây là nhóm nghiên cứu cố định của model; tác vụ lấy giá toàn sàn vẫn chạy riêng, không mở rộng tùy tiện universe của model.

Timer riêng `equifolio-stock-coupled-refresh.timer` chạy các phút **03, 18, 33, 48** theo `Asia/Ho_Chi_Minh`, sau các tác vụ lấy giá/đặc trưng hiện có. Đã cài và bật trên máy triển khai. Lịch lấy giá toàn sàn mỗi 15 phút vẫn giữ nguyên. Dữ liệu model là dữ liệu phiên hoàn tất, không phải suy luận từ giá trực tiếp mỗi 15 phút.

```bash
docker build -f ops/Dockerfile.stock-coupled-data -t equifolio-stock-coupled-data:20261113 .
sudo install -m 644 ops/systemd/equifolio-stock-coupled-refresh.service /etc/systemd/system/
sudo install -m 644 ops/systemd/equifolio-stock-coupled-refresh.timer /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now equifolio-stock-coupled-refresh.timer
sudo systemctl start equifolio-stock-coupled-refresh.service
systemctl status equifolio-stock-coupled-refresh.timer --no-pager
journalctl -u equifolio-stock-coupled-refresh.service -n 30 --no-pager
```

Worker image kế thừa `equifolio-vnindex-ultra-data:20261112`; cần chuẩn bị image nguồn này và pipeline dữ liệu VN-Index trước trên máy mới. Unit systemd hiện ghi đường dẫn/user của máy triển khai, cần đổi khi chuyển máy. Backend chỉ cần thư mục snapshot có quyền đọc.

## Bộ lọc phục vụ

Policy `topdown-selective-v1` đọc score T20/T60 và tính margin, entropy, độ đồng thuận; ba trạng thái là quan sát, chọn lọc và thận trọng. Thiếu dữ liệu là trạng thái riêng, không giả thành tín hiệu quan sát.

Khi thị trường cho phép chọn lọc, chỉ giữ mã có thanh khoản trung vị 20 phiên từ **5 tỷ đồng**, điểm tăng từ **0,52** khi Bull hoặc **0,57** khi Sideway. Sideway cần độ rộng thị trường xác nhận. Chọn tối đa năm mã và cần ít nhất ba mã qua toàn bộ điều kiện. Nếu không đủ, chuyển sang quan sát. Bảng vẫn hiển thị các mã có dữ liệu để tham khảo, nhưng không ép tạo nhóm mua.

Tại lần kiểm tra production, thị trường báo **Ưu tiên thận trọng**, không có nhóm mã qua bộ lọc. Đây là kết quả của policy, không phải lỗi thiếu dự đoán. Giao diện không đặt lệnh hoặc thay tỷ trọng.

## Kiểm chứng

- 120 kiểm thử Java: không lỗi, 8 trường hợp phụ thuộc môi trường bị bỏ qua. Bao gồm model mới, quyền truy cập API, giới hạn chỉ đọc và các bộ kiểm thử dự báo/phân bổ hiện có.
- 41 kiểm thử UI, 8 kiểm thử i18n, TypeScript và build production thành công.
- Sáu kiểm thử Python cho snapshot bất biến, không đưa nhãn tương lai vào phục vụ, lựa chọn độc lập với lợi suất tương lai, recipe stateless và drawdown giữa chu kỳ.
- ONNX Java so với Python trên **toàn bộ 112 mã production**: sai số tuyệt đối tối đa **0**.
- Browser production: desktop, tiếng Anh, mobile 390px, đổi Top 5/10, route riêng; không có lỗi browser/server 5xx. Trang phân bổ cũ vẫn có dự báo.
- Tài khoản demo trước/sau: 255 giao dịch, chế độ TAA và kỳ hạn 20 phiên không đổi. Không có ghi giao dịch từ phần mới.

## Đánh giá hiệu quả tách biệt

`ml/audit_stock_coupled.py` chạy walk-forward 2022–2026 với điều kiện purge `label_end_date < boundary`, giữ nguyên recipe cổ phiếu stateless và bỏ bước điền median bối cảnh trên toàn bộ lịch sử của builder gốc. Chọn mã chỉ dùng dữ liệu biết tại ngày chọn, không lọc trước theo việc có lợi suất tương lai hay không. Giao dịch mô phỏng ở Open phiên kế tiếp, ghi NAV mỗi ngày để thấy drawdown giữa chu kỳ.

Chi phí giả định: mua 0,1%, bán 0,1%, thuế bán 0,1%, trượt giá mỗi chiều 0,075%. Lệnh không có giá/khối lượng đầu vào để lại tiền mặt; thiếu giá thoát dùng kịch bản stress thu hồi bằng 0 và ghi issue. Thiếu giá đánh dấu hoặc đường giá có biến động trên 20% được ghi issue, không âm thầm xóa mã sau khi biết kết quả.

**Đây vẫn là nghiên cứu proxy, chưa phải kiểm định chiến lược production**: score VN-Index lịch sử dùng champion OOS của nguồn, chưa phải replay ngoài mẫu của đúng graph thị trường đang triển khai. Không mô phỏng đầy đủ thanh toán tiền/chứng khoán, hàng chờ khớp lệnh hoặc cổ tức; các ngưỡng đã được đề xuất sau khi xem lịch sử. Báo cáo đặt `verified_live_metrics: null`, cần giai đoạn forward chưa dùng để chọn ngưỡng. Không đưa các con số F1 81% / lợi nhuận 104% của nguồn lên trang như kết quả đã xác nhận.

Kết quả lần chạy hoàn tất ngày 13/11, với policy thận trọng mới (khác policy backtest nguồn):

| Chỉ tiêu nghiên cứu proxy | Kết quả |
| --- | ---: |
| Tổng chu kỳ / chu kỳ có khớp | 57 / 6 |
| Chu kỳ lời | 5/6 |
| Tổng lợi nhuận sau chi phí giả định | +14,29% |
| CAGR | +2,96% |
| Drawdown theo NAV ngày | -26,93% |
| Sharpe theo lợi suất ngày | 0,36 |
| Issue giá được phát hiện trong các vị thế đã chọn | 0 |

Sáu chu kỳ có giao dịch là mẫu rất nhỏ, không đủ xác lập tỷ lệ thắng ổn định. Đây không phải phép tái lập cùng chiến lược của nguồn hoặc hiệu quả đã kiểm chứng của hệ thống live. Việc chưa phát hiện issue giá cũng không chứng minh dữ liệu không còn bias. Bản tóm tắt có hash báo cáo và NAV tại [stock-coupled-audit-20261113.json](stock-coupled-audit-20261113.json).

Output chi tiết ở `ml/reports/stock_coupled_audit_20261113/` (gitignored). Có thể chạy lại bằng image `ops/Dockerfile.stock-coupled-audit`; input thị trường lấy từ đúng commit nguồn, không backfill lịch sử bằng model đã train trên tương lai.

## Triển khai và quay lui

`docker-compose.yml` dùng image backend/frontend `top-down-research-20261113`, bật `STOCK_COUPLED_ENABLED` và mount riêng snapshot chỉ đọc. `application.yml` mặc định tắt module khi chạy ngoài Compose. Build từ source bằng Dockerfile hiện có của backend/frontend; worker build riêng như trên. Không đổi migration đã triển khai của phần giá toàn sàn.

Nếu chỉ tắt API nghiên cứu, đặt `STOCK_COUPLED_ENABLED=false` rồi tạo lại backend; trang mới sẽ không nhận dữ liệu. Nếu quay lui đầy đủ giao diện/API, dùng hai image đã giữ:

- `equifolio-backend:before-top-down-research-20261113`
- `equifolio-frontend:before-top-down-research-20261113`

Tạo file Compose override hai trường `image` của `backend`/`frontend`, sau đó chạy `docker compose -f docker-compose.yml -f <override.yml> up -d --no-build --no-deps backend frontend`. Có thể dừng riêng timer `equifolio-stock-coupled-refresh.timer`; không dừng timer VN-Index hoặc lấy giá toàn sàn. Snapshot mới giữ riêng nên không cần khôi phục dữ liệu cũ.

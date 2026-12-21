# Báo cáo nguyên nhân và khắc phục dữ liệu cập nhật chậm — 28/10/2026

## 1. Kết quả và phạm vi

**Nguyên nhân trực tiếp là lịch systemd của kho VN100 và dữ liệu so sánh chưa được cấu hình chạy mỗi 15 phút.** Backend có một bộ lịch Spring riêng vẫn chạy; không thể lấy việc backend chạy đúng để kết luận tệp dữ liệu so sánh đã được cập nhật.

Bản sửa đã được áp dụng vào cả tệp trong repository và `/etc/systemd/system`, reload systemd, bật lại hai timer và chạy bù pipeline. Lượt chạy bù hoàn tất lúc **15:09:43 ngày 28/10/2026 (UTC+7)**. Tệp so sánh tăng từ **1.663** lên **1.664** dòng; ngày dữ liệu cuối chuyển từ **27/10** sang **28/10**. API VNINDEX và lịch sử FPT cũng đã được kiểm tra có phiên 28/10.

Báo cáo này chỉ giải thích sự cố lịch cập nhật dữ liệu thị trường/so sánh. Các thay đổi giới hạn tài liệu người dùng thuộc công việc riêng, không phải nguyên nhân hoặc biện pháp sửa sự cố này.

## 2. Vì sao cùng một website có nơi cập nhật, nơi vẫn cũ?

```mermaid
flowchart TD
    S[Spring scheduler trong backend] --> D[API DNSE]
    D --> M[Giá thị trường trong database]
    D --> C[Cache VNINDEX trong backend]
    C --> A[API /api/v1/market/vnindex]
    T[Timer VN100 trên máy chủ] --> V[Kho CSV và manifest VN100]
    V --> I[Import dữ liệu thị trường và seed lịch sử dự báo]
    V --> B[Job tạo dữ liệu so sánh]
    E[ETF và giá vàng từ nguồn dữ liệu] --> B
    B --> J[investment-comparison-v1.json]
    J --> N[File được phục vụ trong container frontend]
    N --> W[Giao diện so sánh đầu tư]
```

Hai đường cập nhật độc lập. `ml/build_investment_comparison_data.py` đọc VNINDEX từ **kho CSV cục bộ**, không lấy trực tiếp cache VNINDEX của backend. Vì vậy, backend vừa đồng bộ không tự làm mới JSON so sánh.

Vị trí cần đối chiếu:

- `backend/src/main/java/com/equifolio/market/DnseMarketDataService.java`: lịch Spring, `syncAll`, `syncVNIndex` và cache trả qua API.
- `ml/sync_vn100_data.py`: tải kho dữ liệu, kiểm tra và import thị trường.
- `ml/build_investment_comparison_data.py:26`: đọc manifest và CSV VNINDEX từ kho cục bộ.
- `ops/systemd/equifolio-comparison-refresh.service`: tạo JSON rồi copy/rename vào container frontend.

## 3. Nguyên nhân trực tiếp: lịch cũ không đáp ứng chu kỳ 15 phút

### 3.1. Kho VN100 chỉ chạy một lần mỗi ngày làm việc

Cấu hình cũ trong `equifolio-vn100-sync.timer`:

```ini
OnCalendar=Mon..Fri *-*-* 16:20:00 Asia/Ho_Chi_Minh
Persistent=true
RandomizedDelaySec=60
```

Ý nghĩa: thứ Hai đến thứ Sáu, chạy lúc 16:20, có thể trễ thêm tối đa khoảng 60 giây do jitter. Đây là lịch **một lần/ngày**, không phải mỗi 15 phút. `Persistent=true` chỉ hỗ trợ chạy bù mốc đã lỡ khi timer hoạt động lại; nó không đổi tần suất thành 15 phút.

Khi kiểm tra khoảng 15:04 ngày 28/10, systemd ghi lần chạy trước là 16:21 ngày 27/10 và lần tới vào khoảng 16:20 ngày 28/10. Manifest kho vẫn có `requested_end=2026-10-27`. Đó là bằng chứng lịch thực tế chưa chạy kho ngày 28/10 trong thời điểm người dùng phản ánh.

Cấu hình mới:

```ini
OnCalendar=*-*-* *:00/15:00 Asia/Ho_Chi_Minh
Persistent=true
AccuracySec=1s
```

Lịch mới có các mốc **:00, :15, :30, :45 mỗi giờ**, kể cả cuối tuần. Bỏ `RandomizedDelaySec=60` và đặt độ chính xác lịch 1 giây. Đây là yêu cầu lập lịch, không phải cam kết tiến trình luôn được CPU chạy đúng tuyệt đối vào giây đó.

### 3.2. Job so sánh chỉ bắt đầu từ 16:00

Cấu hình cũ trong `equifolio-comparison-refresh.timer`:

```ini
OnCalendar=Mon..Fri *-*-* 16..18:00/5:00 Asia/Ho_Chi_Minh
OnCalendar=Mon..Fri *-*-* 19..23:00/15:00 Asia/Ho_Chi_Minh
```

Nghĩa là 16:00–18:55 chạy mỗi 5 phút; 19:00–23:45 chạy mỗi 15 phút; các giờ trước 16:00 không có lần chạy theo lịch này. Vì thế lúc 15:04, JSON còn kết thúc ngày 27/10 là phù hợp với cấu hình cũ, nhưng không phù hợp với yêu cầu cập nhật 15 phút/lần.

Thêm nữa, job so sánh có thể chạy lúc 16:00 trong khi kho VN100 phải đến 16:20 mới chạy. Hai lịch không tạo thành một pipeline dữ liệu mới nhất.

Cấu hình mới dùng cùng lịch 15 phút với kho VN100:

```ini
OnCalendar=*-*-* *:00/15:00 Asia/Ho_Chi_Minh
Persistent=true
AccuracySec=1s
```

## 4. Cache theo ngày: vì sao chỉ đổi timer vẫn chưa đủ?

Đoạn Python hiện có tại `ml/sync_vn100_data.py:78`:

```python
if not refresh and old and old.get('requested_end') == end and all(
    (folder / p).exists() and digest(folder / p) == old.get('sha256', {}).get(p)
    for p in paths
):
    return old
```

Đoạn trên được xuống dòng để dễ đọc; logic giữ nguyên. Nó cho phép tiếp tục công việc bằng dữ liệu đã tải nếu ngày yêu cầu trùng nhau và hash các file cục bộ không đổi.

**Vấn đề:** `requested_end` là ngày yêu cầu tải, không phải bằng chứng nguồn đã có đủ dữ liệu của ngày đó. Hash không đổi chỉ chứng minh file cục bộ còn nguyên, không chứng minh provider chưa có bản mới.

Ví dụ tái diễn có thể xảy ra nếu chỉ sửa timer:

1. Lúc 09:00 ngày 28/10, tải với `end=2026-10-28` nhưng nguồn mới có dữ liệu đến 27/10.
2. Lượt 09:15 cũng yêu cầu `end=2026-10-28`.
3. Không bật `refresh`, file vẫn đúng hash nên hàm trả `old`, không gửi yêu cầu lấy dữ liệu mới.
4. Các lượt sau trong ngày có thể tiếp tục dùng cùng snapshot, kể cả khi provider đã có phiên 28/10.

Đây là một đường gây chậm dữ liệu được xác định từ code. **Không có bằng chứng nó đã xảy ra trong ngày 28/10 trước bản sửa**, vì manifest lúc kiểm tra vẫn mang ngày yêu cầu 27/10. Nguyên nhân trực tiếp đã quan sát là lịch chạy muộn; cache theo ngày là điểm phải xử lý khi chuyển sang nhiều lần/ngày.

Lệnh cũ trong service:

```ini
ExecStart=/usr/bin/python3 ml/sync_vn100_data.py --import-market-container equifolio-postgres --database equifolio
```

Lệnh mới:

```ini
ExecStart=/usr/bin/python3 ml/sync_vn100_data.py --refresh --import-market-container equifolio-postgres --database equifolio
```

**Không viết lại hàm Python.** Bản sửa sử dụng tùy chọn `--refresh` đã tồn tại. Khi `refresh=True`, điều kiện `not refresh` không thỏa, nên job đi tiếp tới bước tải và kiểm tra dữ liệu nguồn. Vẫn giữ kiểm tra OHLCV, hash, tính đầy đủ của kho và cơ chế từ chối import khi kho chưa hoàn chỉnh.

## 5. Quan hệ phụ thuộc: chạy đúng thứ tự và không xuất trên kho cập nhật thất bại

Cấu hình cũ của service so sánh:

```ini
After=docker.service network-online.target equifolio-vn100-sync.service
Wants=network-online.target
```

`After=` chỉ quy định thứ tự khi các job liên quan cùng được đưa vào hàng đợi. Nó không tự khởi động VN100 sync chỉ vì comparison được chạy, và riêng nó không bắt comparison phải có một lần kích hoạt dependency thành công.

Cấu hình mới thêm dependency bắt buộc:

```ini
After=docker.service network-online.target equifolio-vn100-sync.service
Requires=equifolio-vn100-sync.service
Wants=network-online.target
```

Khi comparison được kích hoạt, systemd kéo theo VN100 sync và dùng `After=` để chờ dependency khởi động xong. Vì VN100 là `Type=oneshot`, thời gian chờ gồm cả đồng bộ và `ExecStartPost` seed dữ liệu. Nếu dependency thất bại trong lượt khởi động, comparison không tiếp tục khởi động như một lượt xuất dữ liệu thành công.

Lượt chạy bù đã cho thấy đúng thứ tự: VN100 hoàn tất lúc **15:09:42**, comparison bắt đầu cùng thời điểm đó và hoàn tất lúc **15:09:43**.

Cơ chế xuất dữ liệu đang có được giữ nguyên:

```ini
ExecStartPost=/usr/bin/docker cp frontend/public/data/investment-comparison-v1.json equifolio-frontend:/usr/share/nginx/html/data/.investment-comparison-next.json
ExecStartPost=/usr/bin/docker exec equifolio-frontend mv /usr/share/nginx/html/data/.investment-comparison-next.json /usr/share/nginx/html/data/investment-comparison-v1.json
```

File mới được copy dưới tên tạm rồi rename sang tên phục vụ. Job tạo dữ liệu lỗi thì không chạy tiếp các bước xuất này; file phục vụ thành công trước đó được giữ lại.

## 6. Điều chỉnh giới hạn khởi động service

Cũ:

```ini
StartLimitIntervalSec=1h
StartLimitBurst=3
```

Mới:

```ini
StartLimitIntervalSec=1h
StartLimitBurst=8
```

Lịch 15 phút cần khoảng 4 lần khởi động/giờ. Giữ mức 3 trong một giờ sẽ không phù hợp với lịch mới và có thể chặn những lần khởi động tiếp theo. Mức 8 tạo thêm khoảng trống cho lượt chạy bù hoặc retry, nhưng vẫn giữ giới hạn. Đây là điều chỉnh để lịch mới vận hành được; không ghi nhận bằng chứng start-limit đã gây ra sự cố ban đầu.

`RestartSec=15min` vốn đã có chỉ là khoảng chờ **sau lỗi**, không phải lịch chạy định kỳ khi service hoạt động thành công. Không được nhầm dòng này với yêu cầu chạy mỗi 15 phút.

## 7. Backend có bị ngừng cron không?

Không có bằng chứng backend bị ngừng lịch Spring. Code đang có:

```java
@Scheduled(cron = "0 */15 9-16 * * MON-FRI", zone = "Asia/Bangkok")
public void scheduledTradingHoursSync() {
    syncAll();
}
```

Đây là trích lược phần liên quan, bỏ dòng log. Lịch này chạy mỗi 15 phút trong các giờ 09–16, thứ Hai đến thứ Sáu; ngoài ra có job catch-up riêng. Log ngày 28/10 đã có các lần chạy 13:15, 13:30, 13:45, 14:00, 14:15… và thông báo đồng bộ hoàn tất.

Ở lần quan sát đầu, API VNINDEX có `updatedAt=2026-10-28T08:00:00.298413271Z` (**15:00 UTC+7**) nhưng `latestDate=2026-10-27`. Hai trường khác nghĩa:

- `updatedAt`: thời điểm ứng dụng cập nhật snapshot/cache.
- `latestDate`: ngày phiên cuối có trong snapshot đó.

Không thể chỉ dựa vào hai trường để kết luận chính xác provider đã phát hành dữ liệu mới vào giây nào. Lần kiểm tra trực tiếp nguồn sau đó đã thấy phiên 28/10. API ứng dụng tiếp theo có `latestDate=2026-10-28`, `updatedAt=2026-10-28T08:05:16.139367867Z` (**15:05:16 UTC+7**). Không chỉnh lịch Spring hoặc khởi động lại backend trong bản sửa này.

Frontend có cơ chế lấy lại dữ liệu định kỳ: store VNINDEX và phần so sánh kiểm tra khoảng mỗi phút; phần so sánh còn lấy lại khi focus/hiển thị trở lại. Vì vậy không sửa giao diện chỉ để thay nhãn ngày. Việc tải lại giao diện không thể tạo ra phiên chưa có trong API hoặc file được phục vụ.

## 8. Bằng chứng trước và sau

| Hạng mục | Trước sửa | Sau lượt chạy bù |
|---|---|---|
| Lịch kho VN100 | Một lần lúc 16:20 ngày làm việc, jitter tối đa 60 giây | Mỗi 15 phút, UTC+7 |
| Lịch so sánh | Chỉ hoạt động từ 16:00 ngày làm việc | Mỗi 15 phút, UTC+7 |
| Ngày yêu cầu trong manifest kho lúc chẩn đoán | 2026-10-27 | Lượt sync đã tải các mã và VNINDEX đến 2026-10-28 |
| JSON so sánh được phục vụ | `asOf=2026-10-27`, 1.663 dòng | `asOf=2026-10-28`, 1.664 dòng |
| JSON `generatedAt` | `2026-10-27T16:54:20.168738+00:00` | `2026-10-28T08:09:43.572803+00:00` |
| API VNINDEX | Snapshot 15:00 vẫn có phiên cuối 27/10 | Phiên cuối 28/10, snapshot 15:05:16 |
| Trạng thái hai service sau chạy bù | Lần chạy thành công trước đó thuộc 27/10 | `Result=success`, `ExecMainStatus=0` |

Log xác minh, đã rút gọn tiền tố hostname:

```text
15:07:33 VN100 sync started
15:09:36 VNINDEX ... 2026-10-28
15:09:42 {"rows_staged":59833,"symbols":102,"financial_tables_modified":false}
15:09:42 Finished equifolio-vn100-sync.service
15:09:42 Starting equifolio-comparison-refresh.service
15:09:43 {"rows":1664,"toDate":"2026-10-28"}
15:09:43 Finished equifolio-comparison-refresh.service
```

Đã kiểm tra cả địa chỉ local và tên miền thật `https://caotuonghung.id.vn`:

- `/api/v1/market/vnindex` trả phiên 28/10.
- `/data/investment-comparison-v1.json` trả `asOf=2026-10-28` và thời gian tạo mới ở trên.
- Lượt HTTP công khai thành công trả `CF-Cache-Status: DYNAMIC`, không có `Age`. Không có bằng chứng trong lượt đó rằng CDN đang phục vụ snapshot cũ. Kết quả này không bao quát mọi cache hoặc mọi trình duyệt.

Tại lần kiểm tra sau áp dụng, systemd hiển thị mốc kế tiếp của cả hai timer là **15:15:00 ngày 28/10**. Sau đó đã quan sát thêm lần tự động khởi chạy đúng **15:15:00**: VN100 hoàn tất lúc **15:17:09**, comparison hoàn tất lúc **15:17:10**, vẫn có 1.664 dòng đến 28/10. Như vậy đã kiểm chứng một lượt chạy bù và một lượt theo timer; chưa phải theo dõi dài hạn qua nhiều chu kỳ.

## 9. Những kiểm tra đã thực hiện

1. So sánh cấu hình cũ từ bản sao lưu với bốn unit mới.
2. `systemd-analyze verify` cho cả bốn unit: không báo lỗi.
3. `systemd-analyze calendar --iterations=4`: các mốc 15:15, 15:30, 15:45, 16:00 theo UTC+7.
4. Xác minh bốn file đang cài ở `/etc/systemd/system` trùng byte với file trong `ops/systemd`.
5. Hai timer ở trạng thái `enabled`; cả lượt chạy bù và lượt tự động 15:15 đều đồng bộ rồi xuất dữ liệu thành công theo đúng thứ tự.
6. Kiểm tra ngày dữ liệu qua HTTP local và tên miền công khai, không dựa riêng vào file trong repository.
7. `git diff --check` cho các thay đổi cấu hình/tài liệu liên quan: đạt.

Không dùng kết quả test giới hạn tài liệu để làm bằng chứng cho việc cron chạy đúng: đó là hai phạm vi kiểm tra khác nhau.

## 10. Giới hạn và cách theo dõi

- Lịch chạy 15 phút không bảo đảm provider phát hành phiên mới mỗi 15 phút. Cuối tuần, ngày nghỉ hoặc khi nguồn chậm, ngày phiên cuối có thể giữ nguyên.
- `asOf` vẫn lấy từ dòng quan sát thực tế cuối cùng; không thay bằng ngày máy chủ. Script tiếp tục từ chối ghi đè dữ liệu mới bằng phiên cũ hơn.
- `--refresh` làm tăng số lượt tải lại nguồn so với dùng cache theo ngày. Lượt chạy bù đo được khoảng 2 phút 9 giây; service giữ giới hạn CPU/bộ nhớ và timeout. Không suy diễn thời gian này đúng cho mọi lần chạy.
- Các oneshot service không chạy chồng lên chính mình. Nếu một lượt kéo dài hơn 15 phút, không thể cam kết mỗi tick đều tạo thêm một lượt hoàn chỉnh; cần theo dõi thời gian chạy và lỗi nguồn.
- Phần dự báo có thể áp dụng quy tắc phiên đã chốt riêng; việc sửa timer không tự đổi chính sách cutoff của model.

Lệnh kiểm tra vận hành:

```bash
systemctl list-timers --all 'equifolio-*'
systemctl show equifolio-vn100-sync.service equifolio-comparison-refresh.service \
  --property=Result,ExecMainStatus,ExecMainStartTimestamp,ExecMainExitTimestamp
journalctl -u equifolio-vn100-sync.service -u equifolio-comparison-refresh.service --since today
```

## 11. File sửa và khôi phục

Bốn file cấu hình đã sửa và áp dụng:

- `ops/systemd/equifolio-vn100-sync.timer`
- `ops/systemd/equifolio-vn100-sync.service`
- `ops/systemd/equifolio-comparison-refresh.timer`
- `ops/systemd/equifolio-comparison-refresh.service`

`ops/README.md` được cập nhật để phản ánh lịch và dependency mới. Không sửa thuật toán mô hình, công thức mô phỏng hoặc hàm Python trong bản sửa lịch này. Job import và seed chỉ tác động dữ liệu thị trường liên quan, không chỉnh giao dịch/sổ cái người dùng.

Cấu hình đã cài trước sửa được sao lưu tại:

```text
/home/caotuonghungfb/.local/state/equifolio/operations/timer-fix-20261028T150732/
```

Nếu cần rollback, phục hồi đúng bốn unit từ bản sao lưu, chạy `systemctl daemon-reload` và restart hai timer. Việc đó đưa lịch về cách chạy cũ, không đáp ứng yêu cầu mỗi 15 phút; không cần xóa dữ liệu đã tải để rollback lịch. Bản sửa chưa được commit.

## Phụ lục: diff chính xác giữa cấu hình đã cài cũ và cấu hình mới

Diff dưới đây bỏ các dòng ngữ cảnh không đổi, chỉ giữ chính xác các dòng sửa.

### equifolio-vn100-sync.timer

```diff
--- old/equifolio-vn100-sync.timer
+++ new/equifolio-vn100-sync.timer
@@ -2 +2 @@
-Description=Daily VN100 archive refresh after the Vietnam market session
+Description=Refresh the VN100 archive every fifteen minutes
@@ -5 +5 @@
-OnCalendar=Mon..Fri *-*-* 16:20:00 Asia/Ho_Chi_Minh
+OnCalendar=*-*-* *:00/15:00 Asia/Ho_Chi_Minh
@@ -7 +7 @@
-RandomizedDelaySec=60
+AccuracySec=1s
```

### equifolio-vn100-sync.service

```diff
--- old/equifolio-vn100-sync.service
+++ new/equifolio-vn100-sync.service
@@ -6 +6 @@
-StartLimitBurst=3
+StartLimitBurst=8
@@ -13 +13 @@
-ExecStart=/usr/bin/python3 ml/sync_vn100_data.py --import-market-container equifolio-postgres --database equifolio
+ExecStart=/usr/bin/python3 ml/sync_vn100_data.py --refresh --import-market-container equifolio-postgres --database equifolio
```

### equifolio-comparison-refresh.timer

```diff
--- old/equifolio-comparison-refresh.timer
+++ new/equifolio-comparison-refresh.timer
@@ -2 +2 @@
-Description=Keep investment comparisons current after the Vietnam market close
+Description=Refresh investment comparisons every fifteen minutes
@@ -5,2 +5 @@
-OnCalendar=Mon..Fri *-*-* 16..18:00/5:00 Asia/Ho_Chi_Minh
-OnCalendar=Mon..Fri *-*-* 19..23:00/15:00 Asia/Ho_Chi_Minh
+OnCalendar=*-*-* *:00/15:00 Asia/Ho_Chi_Minh
@@ -7,0 +7 @@
+AccuracySec=1s
```

### equifolio-comparison-refresh.service

```diff
--- old/equifolio-comparison-refresh.service
+++ new/equifolio-comparison-refresh.service
@@ -3,0 +4 @@
+Requires=equifolio-vn100-sync.service
```

Thời điểm hoàn tất báo cáo: 2026-10-28T15:17:52+07:00.

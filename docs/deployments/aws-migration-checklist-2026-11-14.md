# Chuyển VNxCapital sang AWS

Checklist theo máy hiện tại ngày 14/11/2026. Chưa chuyển traffic hoặc dữ liệu sang AWS.

## Những gì cần mang

- Clone repo `https://github.com/Hungcb123/VNxCapital.git`, nhánh `main`. Model ONNX phục vụ backend nằm trong `backend/src/main/resources/models/`, đã đi cùng Git.
- PostgreSQL: xuất dump mới từ `equifolio-postgres` bằng `pg_dump -U postgres -d equifolio -Fc`; restore vào PostgreSQL 16 có pgvector. Database chứa tài khoản, danh mục, giao dịch và dữ liệu thị trường; clone Git không khôi phục các dữ liệu này. Dừng ghi trong đợt chuyển cuối, lấy dump cuối rồi restore trước khi đổi traffic.
- `.env` ở thư mục gốc và file service-account Gemini nếu đang sử dụng (`GEMINI_SA_KEY_PATH`). Chuyển qua kênh riêng, giữ quyền truy cập hạn chế. Không đưa vào Git. Giữ JWT_SECRET nếu muốn giữ tính tương thích token; chỉnh DB credentials, CORS và đường dẫn khóa theo máy mới.
- Toàn bộ `ml/data/live/` (hiện khoảng 404 MB): đặc biệt `vnindex-ultra-features`, `stock-coupled-features`, cache `vnindex-ultra-refresh` và dữ liệu ETF. Các đường dẫn này bị Git ignore. Sao chép khi job refresh không đang ghi.
- `ml/data/raw/`, `ml/data/research/` và artifact nghiên cứu ngoài Git nếu cần giữ lịch sử/khả năng tái lập. Không bắt buộc để chỉ phục vụ model ONNX đã đóng gói.
- Cấu hình vận hành riêng `~/.config/equifolio/ops.json`, bản dump trong `~/.local/state/equifolio/backups/automatic/` và cấu hình reverse proxy/TLS/DNS hoặc tunnel đang dùng. Cập nhật đích backup cho máy mới.

## Build và cấu hình máy mới

1. Cài Git, Docker và Compose; clone repo rồi chuyển các file riêng/dữ liệu vào đúng chỗ.
2. Build app: `docker compose build backend frontend`.
3. Build image cho lịch dữ liệu theo thứ tự:

   ```bash
   docker build -f ops/Dockerfile.vnindex-ultra-data -t equifolio-vnindex-ultra-data:20261112 .
   docker build -f ops/Dockerfile.stock-coupled-data -t equifolio-stock-coupled-data:20261113 .
   ```

4. Khởi động PostgreSQL, restore dump và chạy migration bằng service `migrate` trước backend. Backend tắt Flyway tự động; dump cũ cần được nâng schema (có V23). Service migrate dùng cùng image với backend trong Compose chính.
5. Chạy app rồi kiểm tra đăng nhập, danh mục, biểu đồ intraday, giá toàn thị trường và tab Top Down. Kiểm tra feature feed có dữ liệu thực và log không lỗi.
6. Copy các `.service`/`.timer` trong `ops/systemd/`. Sửa `User`, `WorkingDirectory`, đường dẫn tuyệt đối và UID:GID của `docker run --user` theo máy mới; hiện đang gắn cứng user/path của máy cũ. Giữ timezone lịch theo Việt Nam.
7. Cài lại lịch all-stock-prices, ETF, VNINDEX ultra, stock-coupled, VN100/comparison và backup/restore-check/health-check. Xem `ops/README.md` và các tài liệu deployment tương ứng để biết lệnh từng job. Chạy thử từng service trước khi bật timer.
8. Cấu hình HTTPS/reverse proxy và DNS cho IP/đích AWS. Compose hiện chỉ publish frontend cổng 80; database và pgweb chỉ bind localhost. Nếu đổi domain, chỉnh `APP_CORS_ALLOWED_ORIGINS`.
9. Chỉ đổi traffic sau khi restore và kiểm tra thành công. Giữ máy cũ để rollback; tránh để hai máy cùng nhận ghi sau cutover. Kiểm tra backup và restore trên máy mới trước khi bỏ máy cũ.

Không cần sao chép `node_modules`, Maven `target`, cache build hay volume PostgreSQL đang chạy. Dùng dump/restore cho database. Nếu không muốn build lại, có thể chuyển các Docker image đang sử dụng bằng save/load; image local không tự đi theo Git.

Lưu ý: `ops/docker-compose.vnindex-ultra.yml` là override dành cho đợt triển khai trước và còn tag riêng. Khi triển khai bản mới, dùng Compose chính; nếu dùng override thì phải đồng bộ tag backend và cấu hình thư mục feature.

# Bảo mật

## Cấu hình khi chạy

- Sao chép `.env.example` thành `.env` trên máy chạy và điền các giá trị riêng. Giữ mật khẩu, JWT secret, khóa API và tệp service account ngoài Git.
- Dùng dữ liệu mô phỏng khi demo. Giữ thông tin tài khoản, bản sao PostgreSQL và log ứng dụng ngoài repo.
- Nếu đưa bản cài đặt lên Internet, cấu hình HTTPS và giới hạn các origin CORS theo tên miền triển khai. Dùng tài khoản cơ sở dữ liệu có quyền tối thiểu theo cấu hình Compose.

## Báo cáo lỗi bảo mật

Ưu tiên chức năng **Report a vulnerability** ở trang [Security](https://github.com/nguyenchaunhutcan/VNexCapital/security) khi chức năng này khả dụng. Nếu chưa có mục báo cáo riêng, liên hệ riêng với chủ repo và mô tả phiên bản, tác động và các bước quan sát hiện tượng với dữ liệu giả lập. Tránh đưa khóa, thông tin tài khoản hoặc dữ liệu người dùng vào issue công khai.

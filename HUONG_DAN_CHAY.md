# Chạy và chỉnh sửa EquiFolio trên Windows

Mở thư mục `Code` trong Antigravity IDE đã có trên máy. Các extension Java,
Maven, Python, Jupyter và Prettier đã có sẵn.

## Khởi động

Mở PowerShell tại thư mục `Code` và chạy:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\start-local.ps1
```

- Giao diện: http://127.0.0.1:5173
- Backend: http://localhost:8080
- PostgreSQL: `127.0.0.1:5432`, database `equifolio`, user/password `postgres`.
- Log frontend/backend nằm trong `.local/`; dữ liệu PostgreSQL nằm tại đường
  dẫn `postgresData` trong `.local/tools.json` và được giữ lại sau khi dừng.
  Log PostgreSQL là `postgres.log` trong thư mục cha của `postgresData`.

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\stop-local.ps1
```

Frontend tự cập nhật khi sửa React/TypeScript/CSS. Sau khi sửa Java, chạy lệnh
dừng rồi khởi động lại; script sẽ build lại backend. Nếu cổng đã được sử dụng,
script không tạo thêm tiến trình cho dịch vụ tương ứng. Script dừng chỉ dừng
frontend/backend do script khởi động và cụm PostgreSQL đã cấu hình.

## Công cụ đã chuẩn bị

- Node.js và npm: dùng bản đã có trên máy, thư viện frontend cài bằng `npm ci`.
- Eclipse Temurin JDK 21 và Apache Maven 3.9.16: cài riêng cho dự án;
  cấu hình trong `.local/tools.json`, không thay Java mặc định của máy.
- PostgreSQL 16 và pgvector: cài bằng micromamba từ conda-forge,
  chạy trực tiếp trên Windows. Không cần Docker cho cách chạy này.
- Python 3.11: môi trường riêng `.venv`, cài từ `ml/requirements.txt`.

`.local/tools.json` chứa các đường dẫn riêng của máy hiện tại. Nếu chuyển máy,
cần cài lại công cụ và tạo file này với các trường `javaHome`, `mavenHome`,
`postgresHome`, `postgresData`, `node`. PostgreSQL cần được khởi tạo bằng
`initdb`, có user `postgres`, database `equifolio` và extension `vector`.
Docker Compose có sẵn trong dự án là một phương án chạy database khác;
không chạy đồng thời hai database trên cổng 5432.

## Lệnh khi phát triển

```powershell
# Đưa Java 21 và Maven của dự án vào terminal hiện tại
. .\scripts\local-env.ps1

# Chạy kiểm thử backend
Push-Location backend
mvn test
Pop-Location

# Build frontend
Push-Location frontend
npm run build
Pop-Location

# Kiểm tra thư viện Python, không cần activate
.\.venv\Scripts\python.exe -m pip check

# Chạy phần ML từ thư mục Code (chỉ khi cần huấn luyện/xuất model)
.\.venv\Scripts\python.exe ml\train_regime_model.py
```

Code giao diện nằm trong `frontend/src`, Java trong `backend/src/main/java`,
cấu hình backend trong `backend/src/main/resources/application.yml`,
migration database trong `backend/src/main/resources/db/migration`.
Chương trình Java dùng Flyway để tạo bảng khi khởi động lần đầu.

Tính năng Gemini Copilot cần thông tin API hoặc service account riêng.
Đặt `GEMINI_API_KEY`, hoặc `GEMINI_SA_KEY_PATH` cùng `GEMINI_PROJECT_ID`,
trong terminal trước khi chạy script. Script kế thừa biến môi trường;
Spring Boot hiện không tự đọc file `.env`. Các phần có API thị trường bên
ngoài cũng phụ thuộc kết nối mạng và thông tin truy cập của nhà cung cấp.

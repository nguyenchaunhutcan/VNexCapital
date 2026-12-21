<p align="center">
  <img src="docs/showcase/banner.svg" alt="VNexCapital — Theo dõi tài sản, phân tích thị trường và tối ưu danh mục" width="100%" />
</p>

<h1 align="center">VNexCapital</h1>

<p align="center">
  Nền tảng theo dõi tài sản, phân tích thị trường và tối ưu danh mục đầu tư cá nhân.<br>
  Niên luận chuyên ngành Kỹ thuật phần mềm · CT250H · Đại học Cần Thơ
</p>

<p align="center">
  <a href="#giao-diện-sản-phẩm">Giao diện</a> ·
  <a href="#kiến-trúc">Kiến trúc</a> ·
  <a href="#chạy-trên-máy">Chạy trên máy</a> ·
  <a href="#tài-liệu">Tài liệu</a>
</p>

## Giao diện sản phẩm

![Tổng quan danh mục với biểu đồ hiệu suất, tài sản đang nắm giữ và tỷ trọng từng nhóm tài sản](docs/showcase/tong-quan.webp)

*Tổng quan tài sản trên tài khoản demo, sử dụng danh mục mô phỏng.*

| Thị trường | So sánh đầu tư |
| --- | --- |
| ![Biểu đồ VN-Index và danh sách theo dõi cổ phiếu](docs/showcase/thi-truong.webp) | ![Biểu đồ so sánh gửi tiết kiệm, ETF và danh mục tối ưu](docs/showcase/so-sanh.webp) |
| Theo dõi VN-Index, ETF, cổ phiếu và dữ liệu thị trường. | Đối chiếu các cách phân bổ vốn theo dữ liệu lịch sử. |

## Tính năng

| Chức năng | Cách hệ thống xử lý |
| --- | --- |
| **Theo dõi tài sản** | Ghi nhận tiền mặt, cổ phiếu, vàng và tiết kiệm. Sổ cái kép lưu các bút toán và hỗ trợ kiểm toán giao dịch. |
| **Phân bổ danh mục** | Khảo sát khẩu vị rủi ro để đề xuất tỷ trọng chiến lược (SAA). Phân bổ chiến thuật (TAA) phụ thuộc tín hiệu và cấu hình đang chạy. |
| **Tối ưu phần vốn cổ phiếu** | Dùng Markowitz để đề xuất tỷ trọng từng mã. Người dùng xem phương án rồi xác nhận các giao dịch mô phỏng. |
| **Thị trường và dự báo** | Cập nhật giá thị trường và tích hợp mô hình ONNX để suy luận trong Java. Các mô hình Ultra hỗ trợ kỳ hạn T+20, T+60 và T+120 khi có dữ liệu đặc trưng tương ứng. |
| **Cố vấn AI** | Tra cứu dữ liệu và tài liệu bằng tìm kiếm kết hợp qua PostgreSQL và pgvector. Tính năng sinh câu trả lời cần cấu hình nhà cung cấp AI. |

## Kiến trúc

```mermaid
flowchart LR
  UI["React · TypeScript"] --> API["REST API · Spring Boot"]
  API --> LEDGER["Sổ cái kép và danh mục"]
  API --> MARKET["Dữ liệu thị trường và tối ưu"]
  API --> AI["Cố vấn AI"]
  LEDGER --> DB[("PostgreSQL · pgvector")]
  MARKET --> DB
  AI --> DB
  MARKET --> ONNX["ONNX Runtime trong JVM"]
  ML["Python · huấn luyện và đánh giá"] -->|Xuất mô hình| ONNX
```

| Thư mục | Nội dung |
| --- | --- |
| [`frontend/`](frontend/) | Giao diện React, TypeScript và Vite. |
| [`backend/`](backend/) | Java 21, Spring Boot, API, logic nghiệp vụ, migration và mô hình ONNX nhúng. |
| [`ml/`](ml/) | Huấn luyện, đánh giá, dữ liệu đã chọn lọc và gói ONNX. |
| [`scripts/`](scripts/) | Nạp danh mục demo và các tác vụ hỗ trợ. |
| [`ops/`](ops/) | Tài liệu và cấu hình vận hành. |

## Chạy trên máy

**Với Docker Compose**

```sh
git clone https://github.com/nguyenchaunhutcan/VNexCapital.git
cd VNexCapital
```

1. Sao chép [`.env.example`](.env.example) thành `.env`. Đặt mật khẩu riêng cho PostgreSQL và tài khoản ứng dụng. Tạo khóa JWT ngẫu nhiên ít nhất 32 byte.
2. Dựng hai image rồi khởi động dịch vụ:

   ```sh
   docker compose build backend frontend
   docker compose up -d
   ```

3. Mở [http://localhost](http://localhost).

Xem [hướng dẫn Windows](HUONG_DAN_CHAY.md) nếu chạy Java, Vite và PostgreSQL trực tiếp. Bản repo này dùng cấu hình ví dụ dành cho local. Các tính năng dựa trên đặc trưng cập nhật theo phiên cần thêm dữ liệu đầu vào và cấu hình tương ứng. Xem [hướng dẫn vận hành](ops/README.md).

## Tài liệu

| Tài liệu | Nội dung |
| --- | --- |
| [Đặc tả hệ thống](SRS.md) | Yêu cầu, kiến trúc và luồng người dùng. |
| [Đặc tả học máy](dac_ta_mo_hinh_may_hoc.md) | Đặc trưng, gắn nhãn, đánh giá và xuất ONNX. |
| [Khảo sát khẩu vị rủi ro](bo_cau_hoi_khao_sat_khau_vi_rui_ro.md) | Cách chấm điểm và đề xuất tỷ trọng. |
| [Đánh giá các kỳ hạn](ml/BANG_TONG_HOP_T20_T60_T120.md) | Tổng hợp kết quả dự báo trên dữ liệu lịch sử. |
| [Bảo mật](SECURITY.md) | Cấu hình bí mật và cách báo cáo lỗ hổng. |

> Các số liệu trong ảnh là ví dụ mô phỏng hoặc kết quả đối chứng lịch sử. Mô hình và ứng dụng phục vụ mục đích học tập, nghiên cứu.

Phát triển trong khuôn khổ CT250H tại Đại học Cần Thơ. [Kho mã nguồn của nhóm](https://github.com/Hungcb123/CT250H_NienLuanChuyenNganh).

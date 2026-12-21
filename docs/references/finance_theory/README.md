# THƯ MỤC BÀI BÁO GỐC: CƠ SỞ LÝ THUYẾT TÀI CHÍNH (SLIDE 5 & SLIDE 6)

> Dùng để mở đối chứng trực tiếp khi báo cáo Niên luận `CT250H` nếu giảng viên hỏi cơ sở khoa học của **Khảo sát rủi ro MiFID II**, **Phân bổ tài sản `SAA / TAA`** và **Tối ưu danh mục `Markowitz (Long-Only)`**.

---

## 1. Bảng Ánh xạ Nhanh: Thầy Hỏi Chỗ Nào $\rightarrow$ Mở File PDF Nào?

| Nội dung trên Slide / Code | File PDF đã tải sẵn trong `PDFs/` | Tác giả & Nguồn gốc | Điểm cốt lõi dùng để bảo vệ |
| :--- | :--- | :--- | :--- |
| **Slide 6 — Mô hình Tối ưu Danh mục Markowitz (`Mean-Variance MVO`)** | `PDFs/Markowitz_1952_Portfolio_Selection_Journal_of_Finance.pdf` | **Harry Markowitz (1952)**, *"Portfolio Selection"*, *The Journal of Finance*, Vol. 7, No. 1, pp. 77–91 (`DOI: 10.1111/j.1540-6261.1952.tb01525.x`) | Bài báo khai sinh Lý thuyết Danh mục Hiện đại (MPT): đánh đổi kỳ vọng lợi suất $\mu$ và phương sai hiệp phương sai $w^T \Sigma w$, xây dựng Đường biên hiệu quả (*Efficient Frontier*). |
| **Slide 6 — Hàm Thỏa dụng Bậc hai $U(w) = w^T\mu - \frac{1}{2}\lambda w^T\Sigma w$** | `PDFs/Markowitz_1990_Nobel_Lecture_Foundations_of_Portfolio_Theory.pdf` | **Harry M. Markowitz (1990)**, *Bài diễn văn nhận Giải Nobel Kinh tế* (`nobelprize.org`) | Giải thích cơ sở xấp xỉ bậc hai của hàm hữu dụng kỳ vọng theo hệ số ngại rủi ro $\lambda$. |
| **Slide 6 — Ràng buộc Không Bán Khống (`w_i >= 0`, Long-Only ở Việt Nam)** | `PDFs/Sharpe_1990_Nobel_Lecture_Capital_Asset_Prices_Without_Negative_Holdings.pdf` | **William F. Sharpe (1990)**, *Bài diễn văn nhận Giải Nobel Kinh tế* (`nobelprize.org`) | Tối ưu danh mục khi thị trường cấm bán khống (*without negative holdings* $w_i \ge 0$), đúng với cài đặt `HistoricalOptimizer.java` cho chứng khoán cơ sở Việt Nam. |
| **Slide 5 & 6 — Phân bổ Tài sản theo Hữu dụng Kỳ vọng & Hệ số Chịu Rủi ro (`SAA / TAA`)** | `PDFs/Sharpe_Stanford_Expected_Utility_Asset_Allocation.pdf` | **William F. Sharpe**, *Stanford Graduate School of Business* (`stanford.edu/~wfsharpe`) | Tối ưu hóa tỷ trọng phân bổ giữa các lớp tài sản lớn dựa trên khẩu vị rủi ro của nhà đầu tư và biên ràng buộc tỷ trọng. |
| **Slide 5 — Bộ 5 Câu hỏi Khảo sát tách 2 trục `Risk Capacity` & `Risk Tolerance`** | `PDFs/ESMA35_43_3172_MiFID_II_Suitability_Guidelines.pdf` | **ESMA (2023)**, *Guidelines on certain aspects of the MiFID II suitability requirements* (`ESMA35-43-3172`, `esma.europa.eu`) | Quy chuẩn chính thức của Châu Âu (MiFID II, Điều 25) bắt buộc hệ thống tư vấn đầu tư phải đánh giá tách biệt *khả năng chịu lỗ tài chính khách quan* (Câu 1–2) và *mức độ chấp nhận rủi ro chủ quan* (Câu 3–5). |
| **Slide 5 — Câu hỏi Stress-Test sụt giảm `-15%` & Ác cảm thua lỗ (`Loss Aversion`)** | `PDFs/Kahneman_Tversky_1979_Prospect_Theory_Econometrica.pdf`<br>`PDFs/Kahneman_2002_Nobel_Lecture_Prospect_Theory_Bounded_Rationality.pdf` | **Daniel Kahneman & Amos Tversky (1979)**, *"Prospect Theory: An Analysis of Decision under Risk"*, *Econometrica*, 47(2), 263–291 (`DOI: 10.2307/1914185`) & *Nobel Lecture 2002* | Chứng minh hàm giá trị tâm lý con người bất đối xứng: nỗi đau thua lỗ lớn gấp ~2,25–2,5 lần niềm vui có lời tương ứng $\rightarrow$ lý giải tại sao cần áp hệ số phạt rủi ro $\lambda \in [1, 10]$ và biên an toàn `±15%`. |

---

## 2. Trích dẫn Chuẩn cho 2 Bài báo Nền tảng `SAA` & `TAA` trên *Financial Analysts Journal* (Bản thương mại đóng của CFA Institute)

Hai bài báo gốc đặt tên thuật ngữ `SAA` và `TAA` dưới đây thuộc bản quyền trả phí của *CFA Institute / Taylor & Francis* (`status: oa_not_found` khi quét Open Access hợp pháp), dùng thông tin trích dẫn chuẩn sau trong danh mục Tài liệu tham khảo:

1. **Nền tảng `SAA` (Strategic Asset Allocation):**  
   G. P. Brinson, L. R. Hood, and G. L. Beebower, *"Determinants of Portfolio Performance,"* **Financial Analysts Journal**, vol. 42, no. 4, pp. 39–44, Jul.–Aug. 1986. DOI: `10.2469/faj.v42.n4.39`.  
   *(Kết luận cốt lõi: Chính sách phân bổ tỷ trọng chiến lược dài hạn SAA giải thích trung bình 93,6% phương sai lợi suất danh mục qua thời gian).*

2. **Nền tảng tích hợp `SAA + TAA` (Integrated / Tactical Asset Allocation):**  
   W. F. Sharpe, *"Integrated Asset Allocation,"* **Financial Analysts Journal**, vol. 43, no. 5, pp. 25–32, Sep.–Oct. 1987. DOI: `10.2469/faj.v43.n5.25`.  
   *(Kết luận cốt lõi: Thống nhất phân bổ chiến lược cố định SAA và điều chỉnh chiến thuật theo điều kiện thị trường TAA thông qua hàm thỏa dụng rủi ro của nhà đầu tư).*

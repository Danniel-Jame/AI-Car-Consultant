# USER TEST REPORT - CAR CONSULTING MVP

## 1. Test Overview & Summary

**Test Objective:** Đánh giá luồng trải nghiệm của người dùng (Customer) và Tư vấn viên (Consultant) qua các tính năng cốt lõi: Đăng nhập, Khám phá xe, Gợi ý, So sánh, Chi phí sở hữu và Hỗ trợ tư vấn.
**Test Environment:** MVP v0.1 | Web | 03-10-2026 |

**Test Participants (Profiles):**
*   **U01 (Khách hàng trẻ):** 25 tuổi, độc thân, thu nhập trung bình, mua xe lần đầu đi làm hàng ngày, ngân sách < 700tr.
*   **U02 (Khách hàng gia đình):** 40 tuổi, đã có gia đình (2 con), thích đi dã ngoại cuối tuần, ngân sách ~1.2 tỷ, quan tâm an toàn và chi phí nuôi xe.
*   **U03 (Tư vấn viên/Consultant):** 30 tuổi, nhân viên sale, cần theo dõi khách hàng và hỗ trợ tư vấn chốt sale.

**Result Summary:**
| Scenario | Tính năng | U01 | U02 | U03 | Tỉ lệ thành công |
| :--- | :--- | :---: | :---: | :---: | :---: |
| **S01** | Luồng Đăng nhập (Role-based) | Pass | Pass | Fail | 2/3 |
| **S02** | Khám phá & Gợi ý (Personalized) | Pass | Pass | N/A | 2/2 |
| **S03** | So sánh xe | Pass | Pass | N/A | 2/2 |
| **S04** | Tính chi phí sở hữu | Pass | Pass | N/A | 2/2 |
| **S05** | Agent tư vấn / Handoff | N/A | Fail | Fail | 0/2 |

---

## 2. Detailed Scenarios & Evidence

### S01 — Phân quyền Đăng nhập (Customer vs. Consultant)
*   **Cách test:** U01 đăng nhập bằng tài khoản Khách hàng, U03 đăng nhập bằng tài khoản Tư vấn viên.
*   **Expected Result:** Hệ thống nhận diện đúng Role. U01 vào màn hình Home tư vấn xe. U03 vào màn hình Dashboard quản lý khách hàng.
*   **Actual Result:** 
    *   *Khách hàng có thể tự đăng ký tài khoản và đăng nhập, chưa đăng nhập được tư cách consultant khi test local*

    * * * * ![consultant login](/eval/mvp%20user%20test%20report/cosultant%20login.png) 
    
*   **Result:** `PARTIAL`
*   **User Feedback & Observation:** 
    *   *Cần kiểm tra lại quá trình xác minh đăng nhập và giới hạn phiên đăng nhập*

### S02 — Khám phá xe & Gợi ý cá nhân hóa
*   **Cách test (U01):** "Tôi mới đi làm, cần mua xe đi lại hàng ngày trong phố, ngân sách dưới 700 triệu, ưu tiên xe nhỏ gọn."
*   **Expected Result:** AI/Hệ thống đề xuất 2-3 mẫu xe (vd: Hatchback/CUV cỡ vừa, nhỏ), giải thích lý do phù hợp với nhu cầu luồn lách trong phố và đúng ngân sách.
*   **Actual Result:** 
    *   *Ở khám phá xe, giao diện hiển thị nhiều mẫu xe với đầy đủ phiên bản, giá và thông số kỹ thuật chi tiết trong tững mẫu.*
    *   *Ở phần gợi ý cá nhân hoá, hệ thống đề xuất 3 mẫu xe, trong đó 1 mẫu chính và 2 gợi ý tương tự bổ sung. Đặt câu hỏi với agent, người dùng nhận được thông tin về 3 mẫu xe kèm gợi ý để click vào xem chi tiết mẫu.*

      *    * ![khám phá xe](/eval/mvp%20user%20test%20report/khám%20phá%20xe.png)

*   **Result:** `PASS`
*   **User Feedback & Observation:** 
    *   *Agent gợi ý xe cần trả lời ngắn gọn và trọng tâm hơn để người dùng dẽ theo dõi và nắm bắt. Thông tin gợi ý chỉ cần tên xe, giá và tính năng nổi bật hoặc phù hợp với nhu cầu. Tránh để người dùng đọc nhiều hoặc trình bày rời rạc khó nắm bắt.*
        
       * Câu trả lời của agent: 

        Dựa trên nhu cầu của bạn, tôi gợi ý các dòng xe sau:
        1. **vf3** - 285 triệu VND
        Phiên bản vf3_eco; 4 chỗ; tầm hoạt động catalog: 215 km.
        Phù hợp: LTR score: -0.06; Within the 700,000,000 VND budget at 285,000,000 VND
        Lưu ý: Driving range is lower than the highest eligible alternative
        2. **vf3** - 296 triệu VND
        Phiên bản vf3_plus; 4 chỗ; tầm hoạt động catalog: 215 km.
        Phù hợp: LTR score: -0.06; Within the 700,000,000 VND budget at 296,000,000 VND
        Lưu ý: Driving range is lower than the highest eligible alternative
        3. **vf6** - 646 triệu VND
        Phiên bản vf6_eco; 5 chỗ; tầm hoạt động catalog: 485 km.
        Phù hợp: LTR score: -0.11; Within the 700,000,000 VND budget at 646,000,000 VND
        Lưu ý: Price is close to the maximum budget

        Bạn muốn tìm hiểu thêm về dòng xe nào không?
    
    *    * ![agent tư vấn xe](/eval/mvp%20user%20test%20report/agent%20tư%20vấn%20xe.png)

    *   Cần bổ sung thêm các option về màu xe. Tổng quan giao diện đẹp, màu sắc thanh lịch, bố cục cân đối, dễ nắm bắt và thao tác với da dạng người dùng.

### S03 — So sánh xe
*   **Cách test (U02):** "So sánh giúp tôi mẫu xe A (bản Cao cấp) và mẫu xe B để đi chơi xa cùng gia đình 4 người."
*   **Expected Result:** Bảng so sánh hoặc text chỉ ra điểm khác biệt chính (Không gian, Tính năng an toàn, Dung tích cốp), không nhầm lẫn thông số.
*   **Actual Result:** 
    *   *Hệ thống trả về các mẫu xe với thông số chi tiết để người dùng so sánh, giao diện ưu nhìn và dễ theo dõi.*
    *   *Agent đưa ra được thông tin nhưng trình bày rườm rà, khó nắm bắt, phải đọc nhiều, gợi ý thêm các xe không liên quan. Tuy nhiên, tốc độ phản hồi nhanh, đưa nhiều thông tin để đánh giá, có lời khuyên của chuyên gia và câu hỏi gợi ý dựa trên mong muốn của khách hàng.*
    
    Câu trả lời của agent: 

        Dạ em xin gửi anh/chị bảng so sánh chi tiết giữa **VinFast VF 8** và **VinFast VF 9**:

        | Tiêu chí | **VinFast VF 8** | **VinFast VF 9** |
        | :--- | :--- | :--- |
        | **Phân khúc** | D-SUV Toàn cầu sang trọng (5 chỗ) | E-SUV Full-size Chủ tịch (6 hoặc 7 chỗ) |
        | **Kích thước** | 4.750 x 1.934 x 1.667 mm | 5.118 x 2.254 x 1.696 mm |
        | **Vận hành & Động cơ** | 349 hp (Eco) / 402 hp (Plus AWD 2 cầu) | 402 mã lực (AWD 2 cầu) |
        | **Dung lượng Pin** | 87.7 kWh | 123 kWh CATL |
        | **Tầm hoạt động** | ~457 - 562 km | ~626 km (WLTP) |
        | **Trang bị nổi bật** | Chuẩn an toàn 5 sao quốc tế, ghế sưởi/làm mát, ADAS cấp 2 đầy đủ | Ghế cơ trưởng Captain Seats massage đa điểm, màn hình trần, trần Panorama |
        | **Mức giá tham khảo** | ~1.079 - 1.270 tỷ VND | ~1.566 - 2.114 tỷ VND |

        💡 **Lời khuyên từ chuyên gia VinFast:**
        • **Chọn VinFast VF 8 nếu:** Lý tưởng cho doanh nhân, gia đình cần xe đầm chắc, rộng rãi công tác liên tỉnh.
        • **Chọn VinFast VF 9 nếu:** Tuyệt phẩm thương gia đẳng cấp cho gia đình 3 thế hệ hoặc tiếp đón đối tác VIP.

        Anh/chị có muốn em hỗ trợ đặt lịch lái thử thực tế cả 2 mẫu xe tại Showroom VinFast gần nhất không ạ?
    
    *    * ![agent so sánh xe](/eval/mvp%20user%20test%20report/agent%20so%20sánh%20xe.png)
    *    * ![hệ thống so sánh xe](/eval/mvp%20user%20test%20report/hệ%20thống%20so%20sánh%20xe.png)
*   **Result:** `PASS`
*   **User Feedback & Observation:** 
    *   *Cần điều chỉnh lại phản hồi của agent để người dùng dễ nắm bắt thông tin, không cần gợi ý các mẫu xe thêm trong khi so sánh.*

### S04 — Tính toán Chi phí sở hữu
*   **Cách test (U02):** "Chi phí nuôi chiếc VF8 này mỗi tháng khoảng bao nhiêu nếu tôi đi 1000km/tháng và vay trả góp 50%?"
*   **Expected Result:** Hệ thống đưa ra bảng ước tính chi phí bóc tách: Tiền gốc lãi trả góp, chi phí nhiên liệu/sạc ước tính, chi phí bảo dưỡng.
*   **Actual Result:** 
    *   *Agent không trả lời được chi phí cho từng mẫu mà chỉ đưa ra thông tin chung về chi phí cho xe điện của hãng nói chung, các ưu đãi và lợi thế so với xe xăng, trong khi các mẫu xe ở phân khúc khác nhau thì chi phí duy trì và khấu hao chênh lệch dù cùng hãng.*
    *   *Chi phí mà hệ thống ước tính tương đối tốt nếu các thông tin được nhập chính xác.*
    
    Câu trả lời của agent:

        Dạ bài toán kinh tế khi sử dụng xe điện VinFast mang lại lợi thế vượt trội so với xe xăng truyền thống:
       
        1. **Chi phí năng lượng**: Chỉ khoảng **400 - 500 đồng/km** (khi sạc tại nhà hoặc trạm V-GREEN ~3.858đ/kWh). Trong khi xe xăng cùng phân khúc tiêu tốn từ **1.500 - 2.000 đồng/km** (tiết kiệm hơn 60-70%).
        2. **Chi phí bảo dưỡng**: Giảm đến **50%** so với xe xăng vì xe điện không dùng dầu nhớt động cơ, bugi, lọc gió động cơ, dây curoa hay hộp số phức tạp. Chu kỳ bảo dưỡng lên tới **12.000 km / lần**.
        3. **Chính sách ưu đãi vượt trội**: Miễn **100% lệ phí trước bạ** theo chính sách của Chính phủ, giúp tiết kiệm ngay hàng chục đến hàng trăm triệu đồng khi lăn bánh.
        4. **Bảo hành dài nhất thị trường**: Xe được bảo hành chính hãng từ **7 đến 10 năm** hoặc 160.000 - 200.000 km, mang lại sự an tâm tuyệt đối ạ!
    
       *    * ![hệ thống ước tính chi phí](/eval/mvp%20user%20test%20report/hệ%20thống%20ước%20tính%20chi%20phí.png)
*   **Result:** `PARTIAL`
*   **User Feedback & Observation:** 
    *   *Agent nên đưa ra được ước tính sơ bộ hoặc đánh giá tổng quan để người dùng có cái nhìn sơ bộ về chi phí duy trì.*

### S05 — Handoff từ AI sang Tư vấn viên (Consultant)
*   **Cách test (U02 & U03):** U02 (Khách) nhập "Tôi muốn gặp sale để lái thử và tư vấn cụ thể về chiếc VF9". U03 (Tư vấn viên) kiểm tra luồng nhận thông báo.
*   **Expected Result:** AI xác nhận yêu cầu của U02. Tài khoản U03 nhận được noti/lead kèm tóm tắt lịch sử chat của U02 để nắm ngữ cảnh.
*   **Actual Result:** 
    *   *Agent đề xuất lấy thông tin để đặt lịch lái thử trên hệ thống, tuy nhiên chưa có phương án kết nối tư vấn viên để hỗ trợ kịp thời.*

     *    * ![hand off consultant](/eval/mvp%20user%20test%20report/hand%20off.png)

*   **Result:** ` FAIL`
*   **User Feedback & Observation:** 
    *   *Nên có phương án kết nối khách hàng và tư vấn viên, có thể để thông tin cho khách chủ động liên hệ nếu cần hỗ trợ ngay hoặc thông báo kịp thời đến tư vấn viên (vì chưa đăng nhập consultant được nên chưa đánh giá cụ thể)*

---

## 3. Key Issues Found

| Issue | Scenario | Evidence (User bị lỗi) | Severity (High/Medium/Low) |
| :--- | :--- | :--- | :--- |
| *Đăng nhập thông báo bị hết phiên* | S01 | U01, U02, u03 | High |
| *Agent trả lời nhiều thông tin gây khó theo dõi* | S02, S03 | U01, U02 | Medium |
| *Agent không ước tính được chi phí sở hữu*| S04 | U01, U02 | Medium |
| *Chưa có phương án chuyển giao kịp thời giữa agent và tư vấn viên* | S05 | U02, U03 | High |

---

## 4. Key Findings

**What worked (Điểm sáng):**
*   Agent cũng cấp đúng thông tin trong hầu hết yêu cầu, phản hồi nhanh, có gợi ý cho khách dựa trên yêu cầu.
*   Giao diện trình bày hợp lý, màu sắc hài hoà, bố cụ rõ ràng và cân đối, tạo ấn tượng tốt với khách hàng, dễ thao tác, nắm bắt đối với đa dạng khách hàng.
*   Các dòng xe có đầy đủ phiên bản, giá thành và thông số kỹ thuật chi tiét để khách hàng theo dõi.
*   Các luồng chức năng hoạt động đầy đủ, phản hồi nhanh, không có lỗi.

**What needs improvement (Cần cải thiện):**
*   Agent cần trả lời ngắn gọn và trọng tâm để người dùng dễ nắm bắt thông tin, hạn chế bắt người dùng đọc nhiều, trình bày rõ ràng, theo ý, tránh việc đưa nhiều thông tin rời rạc.
*   Cần có phương án hỗ trợ khách hàng kịp thời khi agent trò chuyện với khách và phát hiện nhu cầu thật.

---

## 5. Conclusion & Next Actions

**Kết luận:** Qua bài test, MVP đã đáp ứng được tương đối tốt các kịch bản cốt lõi. Khách hàng dễ dàng nhận được tư vấn ban đầu, tuy nhiên agent tư vấn vẫn chưa thực sự ổn, cần tinh chỉnh lại trải nghiệm.

**Next step (Tuần kế tiếp):** 
1. Ưu tiên fix các lỗi ở phần 3 và các thành phần ảnh hưởng lớn đến trải nghiệm người dùng.
2. Tối ưu agent để có thể tư vấn với các case khó.
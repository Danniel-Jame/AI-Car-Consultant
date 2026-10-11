# Báo cáo cập nhật catalog — 06/10/2026

## Kết quả task 9

Đã bổ sung **62 trường thông số** vào dữ liệu chuẩn hóa và nạp lại PostgreSQL.
API xác nhận **47 trường mới** trên các phiên bản có giá; **15 trường VF e34**
chỉ nằm trong dữ liệu chuẩn hóa vì bộ nạp bỏ qua phiên bản không có giá.
Catalog đang chạy có **20 mẫu xe / 27 phiên bản**. Không tạo giá giả để đưa xe
tham khảo vào danh sách bán hàng.

| Nhóm bổ sung | Số trường | Nguồn và phạm vi |
| --- | ---: | --- |
| Hệ dẫn động, số túi khí | 40 | Snapshot so sánh chính hãng, đúng mã phiên bản; bỏ qua ô có nhiều tùy chọn |
| VF 5, VF 8 All-New, VF MPV 7, EC Van | 7 | Trang sản phẩm chính hãng vừa tải; dung lượng pin khả dụng, số chỗ, túi khí, thể tích khoang hàng |
| VF e34 | 15 | Brochure bản pin LFP; dữ liệu lịch sử, chưa được API phục vụ |

Không đồng nhất dung lượng pin khả dụng với dung lượng tổng. Không gộp VF 8
All-New vào VF 8 đời trước. Giữ nguyên 11 ô xung đột; không lấy một giá trị
đầu tiên từ thông số có nhiều cấu hình.

## Nguồn đã đối chiếu

- [VF 5](https://vinfastauto.com/vn_vi/dat-coc-xe-dien-vf5).
- [VF 8 All-New](https://vinfastauto.com/vn_vi/dat-coc-xe-vf8-the-all-new-2026).
- [VF MPV 7](https://vinfastauto.com/vn_vi/dat-coc-xe-vf-mpv7).
- [EC Van](https://vinfastauto.com/vn_vi/vinfast-ecvan).
- [Brochure VF e34, trang 5](https://reserve.vinfastauto.com/on/demandware.static/-/Sites-app_vinfast_vn-Library/vi_VN/dw149c4ab6/Document/VF.e34.Brochure_ver.pdf).
- [So sánh chính hãng](https://shop.vinfastauto.com/vn_vi/so-sanh-xe-vinfast):
  dùng snapshot đã lưu ngày 01/10, không tuyên bố đây là lần tải mới.
- [Ảnh màu VF e34 chính hãng](https://vinfastauto.com/vn_vi/bang-8-mau-xe-vinfast-vf-e34-hien-dai-va-tinh-te).

Các trích đoạn, phiên bản áp dụng, đường dẫn bản gốc và SHA-256 nằm trong
`data/raw/vinfast/general/reviewed_refresh_20261006.json`.
Lệnh nhập kiểm tra bản gốc và trích đoạn trước khi ghi. Chạy lại không tạo
thêm trường; giá trị tranh chấp giữ cả hai nguồn.

## Hình ảnh

Đã xem trực tiếp **20 ảnh đại diện**, kiểm tra **87 bản ghi ảnh** và đường dẫn
cục bộ: không phát hiện đường dẫn hỏng hay tham chiếu sai trong bộ kiểm tra.
Điểm phù hợp theo từng mẫu nằm trong `data/quality/media_review_20261006.json`.
Điểm là đánh giá biên tập cho vai trò card, không phải phép đo độ chính xác
của mọi chi tiết trang bị trong ảnh.

VF e34 thay ảnh đường phố bằng ảnh studio chính hãng, thấy trọn xe, nền trắng,
900 × 506 px. Ảnh gốc được giữ lại. Ảnh mới phù hợp card; chưa phải tài sản
cho hero 4K hoặc cảnh bật đèn. Nền trắng và hướng quay chưa hoàn toàn đồng
nhất với các ảnh tách nền khác.

VF 5 có mép tách nền thô và chỉ 890 × 440 px. Các ảnh Lạc Hồng/VinBus vẫn có
nền ngoại cảnh hoặc trang trí; ảnh VF Wild là hình giới thiệu. Đây là các mục
cần chuẩn hóa tiếp khi dựng giao diện showroom. Không dùng ảnh tạo sinh làm
bằng chứng hình dáng hay trang bị kỹ thuật thực tế của xe.

## Kiểm chứng

- Kiểm tra cấu trúc dữ liệu và xây catalog: đạt.
- Kiểm tra ngữ nghĩa nguồn của 62 trường mới: 62/62 đạt.
- Kiểm tra nguồn toàn bộ dữ liệu chuẩn hóa: 0 lỗi.
- Kiểm thử nhập dữ liệu và dịch vụ catalog: 17/17 đạt.
- PostgreSQL chạy thử rollback và nạp thật: thành công.
- API: 47/47 trường mới đủ điều kiện phục vụ khớp giá trị và nguồn.
- Build frontend và Docker frontend: đạt; còn cảnh báo bundle lớn hơn 500 kB.
- Frontend đang chạy trả HTTP 200 cho ảnh VF e34 mới; SHA-256 khớp file đã duyệt.
- Chưa chạy toàn bộ bộ kiểm thử ứng dụng hoặc kiểm thử giao diện đầu cuối.

Chỉ số bao phủ trên cùng 2.666 ô áp dụng: **737 → 799 ô xác minh**,
**27,64% → 29,97%**. Còn **1.844 ô thiếu nguồn**, **12 ô chưa chuẩn hóa** và
**11 ô xung đột**. Đây là dữ liệu được cải thiện, chưa phải catalog đầy đủ.

## Giới hạn và khôi phục

VF e34, ba mẫu Lạc Hồng và VF 7 Plus AWD chưa có giá đủ điều kiện phục vụ.
VinBus chưa có phiên bản chuẩn hóa. Đưa thông số của xe không có giá lên API
cần một thay đổi riêng ở hợp đồng dữ liệu; không giải quyết bằng giá 0 hoặc
giá lịch sử giả làm giá hiện tại.

Sao lưu trước khi nạp: `data/p088-before-refresh-20261006.dump` (PostgreSQL
custom format; đã đọc được danh mục archive). Chưa diễn tập restore. Không
đưa bản sao lưu DB vào Git. Các capture HTML/PDF hiện nằm trong thư mục raw
bị Git ignore; phải bảo quản chúng cùng bản trích xuất nếu chuyển workspace.

Các task giao diện 1–8 chưa thực hiện trong đợt dữ liệu này.

## Lưu thay đổi bằng Git — người dùng tự thực hiện

Không stage, commit hoặc push đã được thực thi. Các thay đổi có sẵn trong
`frontend/.gitignore`, `docs/web-enrichment-report.md`, `scripts/export_all_data.py`
và `scripts/generate_markdown_tables.py` được giữ nguyên.

Sau khi xem diff, có thể tự chạy các lệnh sau. Bản sao lưu DB được loại khỏi
danh sách. Capture gốc cần giữ cùng dữ liệu để kiểm chứng nguồn có thể chạy lại.

```powershell
git add -- data/catalog/catalog_normalized.json data/normalized/assets.json data/normalized/facts.json data/normalized/sources.json data/normalized/variants.json data/processed/sources.json frontend/src/lib/media.ts frontend/public/vehicles/crawl/vfe34/vfe34_official_studio.png scripts/data_pipeline/import_reviewed_refresh.py tests/data_pipeline/test_reviewed_refresh.py docs/catalog-refresh-2026-10-06.md data/quality/media_review_20261006.json data/quality/refresh_20261006_before.json data/quality/refresh_20261006_after.json data/quality/refresh_20261006_api.json data/quality/refresh_20261006_evidence_audit.json
git add -f -- data/raw/vinfast/general/reviewed_refresh_20261006.json data/raw/vinfast/refresh_20261006/vf5.html data/raw/vinfast/refresh_20261006/vf8_all_new.html data/raw/vinfast/refresh_20261006/vf_mpv7.html data/raw/vinfast/refresh_20261006/ecvan.html data/raw/vinfast/refresh_20261006/e34_pdf.pdf data/raw/vinfast/refresh_20261006/e34_colors.html data/raw/vinfast/refresh_20261006/e34_white.png
git diff --staged --stat
git commit -m "Enrich verified vehicle catalog and refresh VF e34 imagery"
git push
```

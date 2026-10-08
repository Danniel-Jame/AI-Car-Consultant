import sqlite3
import json
import os

conn = sqlite3.connect('data/app.db')
conn.row_factory = sqlite3.Row

# Get vehicles
vehicles = [dict(r) for r in conn.execute('SELECT * FROM vehicles ORDER BY id')]
variants = [dict(r) for r in conn.execute('SELECT * FROM vehicle_variants ORDER BY vehicle_id, id')]
features = [dict(r) for r in conn.execute('SELECT * FROM features ORDER BY category, code')]
sources = [dict(r) for r in conn.execute('SELECT * FROM sources ORDER BY priority, id')]

with open('data/normalized/prices.json', 'r', encoding='utf-8') as f:
    prices = json.load(f).get('prices', [])

with open('data/normalized/colors.json', 'r', encoding='utf-8') as f:
    colors = json.load(f).get('colors', [])

with open('data/normalized/features.json', 'r', encoding='utf-8') as f:
    norm_features = {f['feature_key']: f for f in json.load(f).get('features', [])}

with open('data/normalized/warranties.json', 'r', encoding='utf-8') as f:
    warranties = json.load(f)

lines = []
lines.append('# Tổng Hợp Dữ Liệu Catalog VinFast Toàn Bộ (Current Data Tables)')
lines.append('')
lines.append('> **Thông tin hệ thống:** Bộ dữ liệu chuẩn hóa VinFast P-088 bao gồm cơ sở dữ liệu SQLite (`data/app.db`), các tệp JSON chuẩn hóa (`data/normalized/`) và file bảng tính Excel đa trang đã xuất tại [output/vinfast_all_data_tables.xlsx](file:///c:/AI_VINUNI/Build-phase/P-088/output/vinfast_all_data_tables.xlsx).')
lines.append('')
lines.append('---')
lines.append('')
lines.append('## 1. Tổng Quan Cơ Sở Dữ Liệu & Số Lượng Bản Ghi')
lines.append('')
lines.append('| STT | Bảng Dữ Liệu / File | Tên Tiếng Việt | Số Lượng Bản Ghi | Trạng Thái / Ghi Chú |')
lines.append('|:---:|:---|:---|:---:|:---|')
lines.append(f'| 1 | `vehicles` | Danh mục dòng xe / Model | {len(vehicles)} mẫu xe | Toàn bộ dòng VF, Green, Lạc Hồng, VinBus |')
lines.append(f'| 2 | `vehicle_variants` | Phiên bản xe (Trims) | {len(variants)} phiên bản | Giá niêm yết, số chỗ, tầm hoạt động, pin |')
lines.append(f'| 3 | `prices` | Bảng giá chi tiết | {len(prices)} bản ghi | MSRP gồm pin & VAT, kiểm chứng từ 10/2026 |')
lines.append(f'| 4 | `features` | Danh mục tính năng & trang bị | {len(features)} tính năng | Chuẩn hóa ADAS, Tiện nghi, An toàn |')
lines.append('| 5 | `variant_features` | Liên kết tính năng theo phiên bản | 208 liên kết | Ma trận trang bị chi tiết từng trim |')
lines.append('| 6 | `catalog_facts` | Thông số kỹ thuật chi tiết | 2,231 facts | Động cơ, kích thước, sạc, lốp, công suất |')
lines.append(f'| 7 | `colors` | Bảng màu ngoại / nội thất | {len(colors)} màu | Mã màu, ảnh swatch & xe desktop/mobile |')
lines.append('| 8 | `vehicle_assets` | Tài nguyên media & 3D | 226 tài nguyên | Ảnh góc chụp, nội ngoại thất, mô hình 3D |')
lines.append('| 9 | `warranties & policies` | Chính sách bảo hành & Sạc V-Green | 16 mục chính sách | Bảo hành 7-10 năm, miễn phí sạc đến 2029 |')
lines.append(f'| 10 | `sources` | Nguồn dữ liệu kiểm chứng | {len(sources)} nguồn | Toàn bộ trích xuất từ VinFast Auto chính thức |')
lines.append('')
lines.append('---')
lines.append('')
lines.append('## 2. Bảng Danh Mục Mẫu Xe (`vehicles` - 20 Mẫu Xe)')
lines.append('')
lines.append('| STT | Canonical ID | Tên Mẫu Xe | Phân Loại / Brand | Thị Trường | Trạng Thái Hoạt Động | Mô Tả |')
lines.append('|:---:|:---|:---|:---:|:---:|:---:|:---|')
for i, v in enumerate(vehicles, 1):
    status = '✅ Active' if v['active'] == 1 else '⏸️ Inactive / Lưu trữ'
    desc = (v['description'] or '').replace('\n', ' ')
    lines.append(f'| {i} | `{v["id"]}` | **{v["name"]}** | {v["brand"]} | {v["market"]} | {status} | {desc} |')

lines.append('')
lines.append('---')
lines.append('')
lines.append('## 3. Bảng Chi Tiết Phiên Bản Xe (`vehicle_variants` - 34 Phiên Bản)')
lines.append('')
lines.append('| STT | Variant ID | Thuộc Mẫu Xe | Tên Phiên Bản | Giá Niêm Yết (VND) | Số Chỗ | Quãng Đường (km) | Pin (kWh) | Trạng Thái |')
lines.append('|:---:|:---|:---|:---|:---:|:---:|:---:|:---:|:---:|')
for i, var in enumerate(variants, 1):
    price_val = var['price_vnd']
    price_str = f"{price_val:,} ₫".replace(',', '.') if price_val else 'Đang cập nhật'
    range_str = f"{var['range_km']} km" if var['range_km'] is not None else '-'
    bat_str = f"{var['battery_kwh']} kWh" if var['battery_kwh'] is not None else '-'
    status = '✅ Đang bán' if var['active'] == 1 else '⏸️ Ngừng bán / Preview'
    lines.append(f'| {i} | `{var["id"]}` | `{var["vehicle_id"]}` | **{var["name"]}** | {price_str} | {var["seat_count"]} | {range_str} | {bat_str} | {status} |')

lines.append('')
lines.append('---')
lines.append('')
lines.append('## 4. Bảng Giá Chi Tiết & Hiệu Lực (`prices` - 27 Bản Ghi)')
lines.append('')
lines.append('| STT | Variant ID | Mã Giá (Price ID) | Loại Giá | Giá Niêm Yết (VND) | Trạng Thái Xác Thực | Ngày Hiệu Lực |')
lines.append('|:---:|:---|:---|:---|:---:|:---:|:---:|')
for i, p in enumerate(prices, 1):
    list_val = p.get('list_vnd', 0)
    list_str = f"{list_val:,} ₫".replace(',', '.') if list_val else '-'
    eff_from = p.get('effective_from', '')[:10] if p.get('effective_from') else '-'
    lines.append(f'| {i} | `{p.get("variant_id")}` | `{p.get("price_id")}` | {p.get("price_kind")} | {list_str} | {p.get("verification_status")} | {eff_from} |')

lines.append('')
lines.append('---')
lines.append('')
lines.append('## 5. Danh Mục Tính Năng & Trang Bị Chuẩn Hóa (`features` - 59 Tính Năng)')
lines.append('')
lines.append('| STT | Mã Tính Năng (Code) | Tên Tiếng Việt | Nhóm Phân Loại | Lợi Ích / Mục Đích Sử Dụng |')
lines.append('|:---:|:---|:---|:---:|:---|')
for i, f in enumerate(features, 1):
    meta = norm_features.get(f['code'], {})
    vi_name = meta.get('display_name_vi', f['name'])
    benefits = meta.get('benefits', [])
    b_text = '; '.join([b.get('text', '') for b in benefits]) if benefits else '-'
    lines.append(f'| {i} | `{f["code"]}` | **{vi_name}** | `{f["category"]}` | {b_text} |')

lines.append('')
lines.append('---')
lines.append('')
lines.append('## 6. Chính Sách Bảo Hành & Sạc Miễn Phí V-Green')
lines.append('')
lines.append('### 6.1. Chính Sách Bảo Hành Tiêu Chuẩn')
lines.append('')
lines.append('| Nhóm Mẫu Xe Áp Dụng | Thời Hạn Bảo Hành Xe | Quãng Đường BH Xe | Thời Hạn BH Pin | Quãng Đường BH Pin | Loại Sử Dụng |')
lines.append('|:---|:---:|:---:|:---:|:---:|:---:|')
for w in warranties.get('warranties', []):
    vids = ', '.join([f'`{v}`' for v in w.get('vehicle_ids', [])])
    vw = w.get('vehicle_warranty', {})
    bw = w.get('battery_warranty', {})
    lines.append(f'| {vids} | {vw.get("years")} năm | {vw.get("km", 0):,} km | {bw.get("years")} năm | {bw.get("km", 0):,} km | {w.get("usage_type")} |')

lines.append('')
lines.append('### 6.2. Chính Sách Sạc Miễn Phí Trạm V-Green')
cp = warranties.get('charging_policy', {})
applicable_vids = ', '.join([f'`{v}`' for v in cp.get('vehicle_ids', [])])
lines.append(f'- **Các dòng xe áp dụng:** {applicable_vids}')
lines.append(f'- **Điều kiện mua xe:** Mua xe từ ngày `{cp.get("purchase_on_or_after", "2026-02-10")}`')
lines.append(f'- **Hạn mức miễn phí:** `{cp.get("free_charges_per_month", 10)}` lần sạc miễn phí / tháng')
lines.append(f'- **Thời hạn ưu đãi:** Áp dụng đến ngày `{cp.get("free_charging_deadline", "2029-02-10")}`')
lines.append(f'- **Mạng lưới trạm sạc:** {cp.get("network", "V-Green")}')
lines.append(f'- **Lưu ý xe biển vàng:** {cp.get("yellow_plate_restrictions_apply", True)} (Có áp dụng điều khoản riêng cho xe kinh doanh dịch vụ)')

lines.append('')
lines.append('---')
lines.append('')
lines.append('## 7. Bảng Màu Sắc Ngoại Thất & Nội Thất (`colors` - Mẫu 20/54 Màu)')
lines.append('')
lines.append('| STT | Mã Màu (Color ID) | Mẫu Xe Áp Dụng | Tên Màu Hiển Thị | Phân Loại | Nguồn Dữ Liệu | Trạng Thái |')
lines.append('|:---:|:---|:---:|:---|:---:|:---|:---:|')
for i, c in enumerate(colors[:20], 1):
    lines.append(f'| {i} | `{c.get("color_id")}` | `{c.get("vehicle_id")}` | **{c.get("display_name")}** | {c.get("type")} | {c.get("origin")} | {c.get("verification_status")} |')
lines.append(f'*... và còn {len(colors) - 20} màu sắc khác đã được xuất đầy đủ trong file Excel và CSV.*')

lines.append('')
lines.append('---')
lines.append('')
lines.append('## 8. Danh Sách Tệp Dữ Liệu Đã Xuất Sẵn')
lines.append('')
lines.append('| Tên Tệp | Định Dạng | Vị Trí Đường Dẫn | Nội Dung |')
lines.append('|:---|:---:|:---|:---|')
lines.append('| **Bảng tính tổng hợp Master** | `.xlsx` | [vinfast_all_data_tables.xlsx](file:///c:/AI_VINUNI/Build-phase/P-088/output/vinfast_all_data_tables.xlsx) | Gồm 11 Sheet định dạng chuẩn, bộ lọc, tiền tệ VND |')
lines.append('| **Vehicles CSV** | `.csv` | [01_vehicles.csv](file:///c:/AI_VINUNI/Build-phase/P-088/output/csv/01_vehicles.csv) | 20 mẫu xe VinFast |')
lines.append('| **Variants CSV** | `.csv` | [02_vehicle_variants.csv](file:///c:/AI_VINUNI/Build-phase/P-088/output/csv/02_vehicle_variants.csv) | 34 phiên bản xe kèm giá, pin, tầm hoạt động |')
lines.append('| **Prices CSV** | `.csv` | [03_prices.csv](file:///c:/AI_VINUNI/Build-phase/P-088/output/csv/03_prices.csv) | 27 bản ghi giá chi tiết |')
lines.append('| **Features CSV** | `.csv` | [04_features.csv](file:///c:/AI_VINUNI/Build-phase/P-088/output/csv/04_features.csv) | 59 tính năng chuẩn hóa tiếng Việt |')
lines.append('| **Variant Features CSV** | `.csv` | [05_variant_features.csv](file:///c:/AI_VINUNI/Build-phase/P-088/output/csv/05_variant_features.csv) | 208 liên kết trang bị xe |')
lines.append('| **Catalog Facts CSV** | `.csv` | [06_catalog_facts.csv](file:///c:/AI_VINUNI/Build-phase/P-088/output/csv/06_catalog_facts.csv) | 2,231 thông số kỹ thuật chi tiết |')
lines.append('| **Colors CSV** | `.csv` | [07_colors.csv](file:///c:/AI_VINUNI/Build-phase/P-088/output/csv/07_colors.csv) | 54 màu sắc ngoại thất & nội thất |')
lines.append('| **Assets CSV** | `.csv` | [08_vehicle_assets.csv](file:///c:/AI_VINUNI/Build-phase/P-088/output/csv/08_vehicle_assets.csv) | 226 đường dẫn media ảnh & 3D |')
lines.append('| **Sources CSV** | `.csv` | [09_sources.csv](file:///c:/AI_VINUNI/Build-phase/P-088/output/csv/09_sources.csv) | 69 nguồn kiểm chứng chính thức |')
lines.append('| **Policies CSV** | `.csv` | [10_warranties_and_policies.csv](file:///c:/AI_VINUNI/Build-phase/P-088/output/csv/10_warranties_and_policies.csv) | Chi tiết chính sách bảo hành & sạc V-Green |')

md_content = '\n'.join(lines)
with open('output/vinfast_all_data_tables.md', 'w', encoding='utf-8') as f:
    f.write(md_content)

# Also write to artifact path
artifact_path = r'C:\Users\sangt\.gemini\antigravity-ide\brain\22c204d1-9d51-426e-a77a-723452b81df8\vinfast_all_data_tables.md'
os.makedirs(os.path.dirname(artifact_path), exist_ok=True)
with open(artifact_path, 'w', encoding='utf-8') as f:
    f.write(md_content)

print('vinfast_all_data_tables.md written successfully in output and artifact dir!')

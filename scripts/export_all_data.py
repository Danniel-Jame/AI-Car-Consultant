import os
import json
import sqlite3
import csv
import openpyxl
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.utils import get_column_letter

DB_PATH = 'data/app.db'
OUTPUT_DIR = 'output'
CSV_DIR = os.path.join(OUTPUT_DIR, 'csv')
XLSX_PATH = os.path.join(OUTPUT_DIR, 'vinfast_all_data_tables.xlsx')
MD_PATH = os.path.join(OUTPUT_DIR, 'vinfast_all_data_tables.md')

os.makedirs(CSV_DIR, exist_ok=True)

conn = sqlite3.connect(DB_PATH)
conn.row_factory = sqlite3.Row

# Load normalized extra files
with open('data/normalized/prices.json', 'r', encoding='utf-8') as f:
    prices_data = json.load(f).get('prices', [])

with open('data/normalized/colors.json', 'r', encoding='utf-8') as f:
    colors_data = json.load(f).get('colors', [])

with open('data/normalized/features.json', 'r', encoding='utf-8') as f:
    norm_features = json.load(f).get('features', [])
    feature_meta = {feat['feature_key']: feat for feat in norm_features}

with open('data/normalized/warranties.json', 'r', encoding='utf-8') as f:
    warranties_data = json.load(f)

# 1. Fetch DB tables
cursor = conn.cursor()

def fetch_table(table_name):
    cursor.execute(f"SELECT * FROM {table_name}")
    rows = cursor.fetchall()
    cols = [col[0] for col in cursor.description]
    return cols, [dict(r) for r in rows]

cols_vehicles, rows_vehicles = fetch_table('vehicles')
cols_variants, rows_variants = fetch_table('vehicle_variants')
cols_features, rows_features = fetch_table('features')
cols_var_feat, rows_var_feat = fetch_table('variant_features')
cols_facts, rows_facts = fetch_table('catalog_facts')
cols_assets, rows_assets = fetch_table('vehicle_assets')
cols_sources, rows_sources = fetch_table('sources')

# Helper: Export to CSV (utf-8-sig for Excel compatibility)
def export_csv(filename, headers, rows):
    path = os.path.join(CSV_DIR, filename)
    with open(path, 'w', encoding='utf-8-sig', newline='') as f:
        writer = csv.writer(f)
        writer.writerow(headers)
        for r in rows:
            if isinstance(r, dict):
                writer.writerow([r.get(h, '') for h in headers])
            else:
                writer.writerow(r)
    return path

# 1. Vehicles CSV
export_csv('01_vehicles.csv', cols_vehicles, rows_vehicles)

# 2. Variants CSV
export_csv('02_vehicle_variants.csv', cols_variants, rows_variants)

# 3. Prices CSV
price_headers = ['variant_id', 'price_id', 'price_kind', 'list_vnd', 'current_vnd', 'verification_status', 'effective_from', 'effective_to', 'source_id', 'captured_at']
export_csv('03_prices.csv', price_headers, prices_data)

# 4. Features CSV (Enriched with Vietnamese Name)
features_enriched = []
for f in rows_features:
    f_dict = dict(f)
    meta = feature_meta.get(f['code'], {})
    f_dict['display_name_vi'] = meta.get('display_name_vi', f['name'])
    benefits = meta.get('benefits', [])
    f_dict['benefit_text'] = '; '.join([b.get('text', '') for b in benefits]) if benefits else ''
    features_enriched.append(f_dict)
feat_headers = ['id', 'code', 'name', 'display_name_vi', 'category', 'benefit_text']
export_csv('04_features.csv', feat_headers, features_enriched)

# 5. Variant Features CSV
export_csv('05_variant_features.csv', cols_var_feat, rows_var_feat)

# 6. Catalog Facts CSV
export_csv('06_catalog_facts.csv', cols_facts, rows_facts)

# 7. Colors CSV
colors_flat = []
for c in colors_data:
    colors_flat.append({
        'color_id': c.get('color_id'),
        'vehicle_id': c.get('vehicle_id'),
        'available_variants': ', '.join(c.get('available_variants', [])),
        'display_name': c.get('display_name'),
        'type': c.get('type'),
        'approx_hex': c.get('approx_hex') or c.get('hex', ''),
        'origin': c.get('origin'),
        'desktop_image_url': c.get('source_locator', {}).get('desktop_image_url', ''),
        'alt_text': c.get('source_locator', {}).get('alt', ''),
        'verification_status': c.get('verification_status'),
        'source_id': c.get('source_id')
    })
color_headers = ['color_id', 'vehicle_id', 'available_variants', 'display_name', 'type', 'approx_hex', 'origin', 'desktop_image_url', 'alt_text', 'verification_status', 'source_id']
export_csv('07_colors.csv', color_headers, colors_flat)

# 8. Assets CSV
export_csv('08_vehicle_assets.csv', cols_assets, rows_assets)

# 9. Sources CSV
export_csv('09_sources.csv', cols_sources, rows_sources)

# 10. Warranties & Policies CSV
policies_flat = []
for w in warranties_data.get('warranties', []):
    for vid in w.get('vehicle_ids', []):
        vw = w.get('vehicle_warranty', {})
        bw = w.get('battery_warranty', {})
        policies_flat.append({
            'vehicle_id': vid,
            'policy_type': 'Bảo hành cá nhân',
            'vehicle_warranty_years': vw.get('years'),
            'vehicle_warranty_km': vw.get('km'),
            'battery_warranty_years': bw.get('years'),
            'battery_warranty_km': bw.get('km'),
            'source_id': w.get('source_id'),
            'status': w.get('verification_status')
        })
cp = warranties_data.get('charging_policy', {})
for vid in cp.get('vehicle_ids', []):
    policies_flat.append({
        'vehicle_id': vid,
        'policy_type': 'Chính sách sạc miễn phí V-Green',
        'vehicle_warranty_years': f"{cp.get('free_charges_per_month', 10)} lần sạc/tháng",
        'vehicle_warranty_km': f"Hạn đến: {cp.get('free_charging_deadline', '2029-02-10')}",
        'battery_warranty_years': f"Áp dụng mua từ: {cp.get('purchase_on_or_after', '2026-02-10')}",
        'battery_warranty_km': f"Biển vàng có điều kiện: {cp.get('yellow_plate_restrictions_apply', True)}",
        'source_id': cp.get('source_id'),
        'status': cp.get('verification_status')
    })
policy_headers = ['vehicle_id', 'policy_type', 'vehicle_warranty_years', 'vehicle_warranty_km', 'battery_warranty_years', 'battery_warranty_km', 'source_id', 'status']
export_csv('10_warranties_and_policies.csv', policy_headers, policies_flat)

print('All 10 CSV files exported successfully.')

# Build Styled Excel Workbook
wb = openpyxl.Workbook()
# Remove default sheet
wb.remove(wb.active)

header_fill = PatternFill(start_color="1F4E79", end_color="1F4E79", fill_type="solid") # Dark Navy Blue
subhead_fill = PatternFill(start_color="D9E1F2", end_color="D9E1F2", fill_type="solid") # Light Blue
zebra_fill = PatternFill(start_color="F2F5F9", end_color="F2F5F9", fill_type="solid")

header_font = Font(name="Segoe UI", size=11, bold=True, color="FFFFFF")
bold_font = Font(name="Segoe UI", size=10, bold=True)
regular_font = Font(name="Segoe UI", size=10)

thin_border = Border(
    left=Side(style='thin', color='D9D9D9'),
    right=Side(style='thin', color='D9D9D9'),
    top=Side(style='thin', color='D9D9D9'),
    bottom=Side(style='thin', color='D9D9D9')
)

def add_sheet_with_data(sheet_title, headers, rows, currency_cols=None, number_cols=None):
    ws = wb.create_sheet(title=sheet_title)
    ws.views.sheetView[0].showGridLines = True
    
    # Write headers
    ws.append(headers)
    for col_idx in range(1, len(headers) + 1):
        cell = ws.cell(row=1, column=col_idx)
        cell.fill = header_fill
        cell.font = header_font
        cell.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
    
    ws.row_dimensions[1].height = 26
    
    # Write data rows
    for r_idx, row in enumerate(rows, start=2):
        row_vals = []
        for h in headers:
            if isinstance(row, dict):
                row_vals.append(row.get(h, ''))
            else:
                row_vals.append(row[h] if isinstance(h, int) else '')
        ws.append(row_vals)
        
        # Styling row
        fill = zebra_fill if r_idx % 2 == 0 else PatternFill(fill_type=None)
        ws.row_dimensions[r_idx].height = 20
        
        for c_idx, val in enumerate(row_vals, start=1):
            cell = ws.cell(row=r_idx, column=c_idx)
            cell.font = regular_font
            cell.border = thin_border
            if fill.fill_type:
                cell.fill = fill
            
            # Format numbers/currency
            h_name = headers[c_idx - 1]
            if currency_cols and h_name in currency_cols and isinstance(val, (int, float)) and val is not None:
                cell.number_format = '#,##0" ₫"'
                cell.alignment = Alignment(horizontal="right", vertical="center")
            elif number_cols and h_name in number_cols and isinstance(val, (int, float)) and val is not None:
                cell.number_format = '#,##0.0' if isinstance(val, float) else '#,##0'
                cell.alignment = Alignment(horizontal="right", vertical="center")
            elif isinstance(val, (int, float)) and val is not None:
                cell.alignment = Alignment(horizontal="right", vertical="center")
            elif isinstance(val, str) and (val in ['1', '0', 'VN', 'VERIFIED', 'active', 'inactive', 'exterior', 'interior']):
                cell.alignment = Alignment(horizontal="center", vertical="center")
            else:
                cell.alignment = Alignment(horizontal="left", vertical="center")

    # Auto adjust column width
    for col in ws.columns:
        col_letter = get_column_letter(col[0].column)
        max_len = 0
        for cell in col:
            val_str = str(cell.value or '')
            max_len = max(max_len, len(val_str.split('\n')[0]))
        ws.column_dimensions[col_letter].width = min(max(max_len + 4, 12), 60)
        
    # Enable AutoFilter
    ws.auto_filter.ref = ws.dimensions
    return ws

# Overview Sheet
overview_rows = [
    {'Stt': 1, 'Bang_DuLieu': 'vehicles', 'Ten_Tieng_Viet': 'Danh sách Mẫu xe', 'So_Dong': len(rows_vehicles), 'Ghi_Chu': '20 mẫu xe VinFast gồm VF series, Green series, Lạc Hồng, VinBus'},
    {'Stt': 2, 'Bang_DuLieu': 'vehicle_variants', 'Ten_Tieng_Viet': 'Phiên bản xe (Trims)', 'So_Dong': len(rows_variants), 'Ghi_Chu': '34 phiên bản với giá niêm yết, số chỗ, tầm hoạt động, pin'},
    {'Stt': 3, 'Bang_DuLieu': 'prices', 'Ten_Tieng_Viet': 'Bảng giá chi tiết & chính sách', 'So_Dong': len(prices_data), 'Ghi_Chu': '27 bản ghi giá MSRP gồm pin VAT, hiệu lực từ 10/2026'},
    {'Stt': 4, 'Bang_DuLieu': 'features', 'Ten_Tieng_Viet': 'Danh mục tính năng & trang bị', 'So_Dong': len(features_enriched), 'Ghi_Chu': '59 tính năng chuẩn hóa (An toàn, ADAS, Tiện nghi, Vận hành)'},
    {'Stt': 5, 'Bang_DuLieu': 'variant_features', 'Ten_Tieng_Viet': 'Liên kết Tính năng theo Phiên bản', 'So_Dong': len(rows_var_feat), 'Ghi_Chu': '208 liên kết trang bị giữa các phiên bản xe và tính năng'},
    {'Stt': 6, 'Bang_DuLieu': 'catalog_facts', 'Ten_Tieng_Viet': 'Thông số kỹ thuật chi tiết (Facts)', 'So_Dong': len(rows_facts), 'Ghi_Chu': '2,231 thông số đã kiểm chứng (động cơ, kích thước, sạc, tải trọng)'},
    {'Stt': 7, 'Bang_DuLieu': 'colors', 'Ten_Tieng_Viet': 'Bảng màu ngoại thất & nội thất', 'So_Dong': len(colors_flat), 'Ghi_Chu': '54 cấu hình màu sắc chính hãng kèm link ảnh WebP desktop/mobile'},
    {'Stt': 8, 'Bang_DuLieu': 'vehicle_assets', 'Ten_Tieng_Viet': 'Tài nguyên hình ảnh & 3D media', 'So_Dong': len(rows_assets), 'Ghi_Chu': '226 hình ảnh góc chụp, nội thất, ngoại thất và model 3D'},
    {'Stt': 9, 'Bang_DuLieu': 'policies', 'Ten_Tieng_Viet': 'Chính sách bảo hành & Sạc pin V-Green', 'So_Dong': len(policies_flat), 'Ghi_Chu': 'Bảo hành 7-10 năm, 160.000-200.000 km, sạc V-Green miễn phí đến 2029'},
    {'Stt': 10, 'Bang_DuLieu': 'sources', 'Ten_Tieng_Viet': 'Nguồn kiểm chứng chính thức', 'So_Dong': len(rows_sources), 'Ghi_Chu': '69 nguồn dữ liệu chính hãng VinFast Auto đã xác thực'}
]
overview_headers = ['Stt', 'Bang_DuLieu', 'Ten_Tieng_Viet', 'So_Dong', 'Ghi_Chu']
add_sheet_with_data('01_TongQuan', overview_headers, overview_rows, number_cols=['So_Dong', 'Stt'])

# Add other sheets
add_sheet_with_data('02_Vehicles_MauXe', cols_vehicles, rows_vehicles)
add_sheet_with_data('03_Variants_PhienBan', cols_variants, rows_variants, currency_cols=['price_vnd'], number_cols=['seat_count', 'range_km', 'battery_kwh'])
add_sheet_with_data('04_Prices_BangGia', price_headers, prices_data, currency_cols=['list_vnd', 'current_vnd'])
add_sheet_with_data('05_Features_TinhNang', feat_headers, features_enriched)
add_sheet_with_data('06_VariantFeatures_TrangBi', cols_var_feat, rows_var_feat)
add_sheet_with_data('07_Colors_BangMau', color_headers, colors_flat)
add_sheet_with_data('08_Facts_ThongSoKyThuat', cols_facts, rows_facts, number_cols=['value_numeric'])
add_sheet_with_data('09_Assets_MediaHinhAnh', cols_assets, rows_assets)
add_sheet_with_data('10_Policies_ChinhSach', policy_headers, policies_flat)
add_sheet_with_data('11_Sources_NguonXacThuc', cols_sources, rows_sources)

wb.save(XLSX_PATH)
print(f'Excel file saved successfully at: {XLSX_PATH}')

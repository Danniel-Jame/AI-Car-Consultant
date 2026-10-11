import { MercedesAMGShowroom } from '../components/vehicle/showroom/MercedesAMGShowroom';
import { mercedesAMGGT43Manifest } from '../components/vehicle/showroom/mercedesAMGGT43Manifest';
import { fadeUp } from '../lib/motion';
import { motion } from 'framer-motion';

export function MercedesAMGDemo() {

  return (
    <motion.div className="mercedes-demo" variants={fadeUp} initial="hidden" whileInView="show" viewport={{ once: true, amount: 0.1 }}>
      <header className="mercedes-demo__header">
        <div className="mercedes-demo__badges">
          <span className="mercedes-demo__badge mercedes-demo__badge--amg">AMG</span>
          <span className="mercedes-demo__badge mercedes-demo__badge--configurator">CẤU HÌNH</span>
        </div>
        <h1 className="mercedes-demo__title">
          Mercedes-AMG GT 43 4MATIC+
        </h1>
        <p className="mercedes-demo__subtitle">
          Trải nghiệm cấu hình ngoại thất & nội thất tương tự Mercedes-Benz Configurator
        </p>
      </header>

      <main className="mercedes-demo__main">
        <MercedesAMGShowroom initialManifest={mercedesAMGGT43Manifest} />
      </main>

      <section className="mercedes-demo__features">
        <h2 className="mercedes-demo__section-title">Tính năng nổi bật</h2>
        <div className="mercedes-demo__features-grid">
          <div className="mercedes-demo__feature">
            <span className="mercedes-demo__feature-icon">🎨</span>
            <h3>Ngoại thất 360°</h3>
            <p>Xoay xe 360° bằng chuột/ngón tay, thay đổi màu sơn giữ nguyên góc nhìn, zoom/phóng to</p>
          </div>
          <div className="mercedes-demo__feature">
            <span className="mercedes-demo__feature-icon">🛋️</span>
            <h3>Nội thất tương tác</h3>
            <p>Chọn chất liệu ghế Nappa, MANUFAKTUR, xem trước phối màu 2 tông, đường may contrast</p>
          </div>
          <div className="mercedes-demo__feature">
            <span className="mercedes-demo__feature-icon">⌨️</span>
            <h3>Phím tắt & tiếp cận</h3>
            <p>Mũi tên xoay xe, Home/End góc đầu/cuối, Tab điều hướng, Escape thoát toàn màn hình</p>
          </div>
          <div className="mercedes-demo__feature">
            <span className="mercedes-demo__feature-icon">📱</span>
            <h3>Responsive & Touch</h3>
            <p>Kéo thả xoay xe trên mobile, layout xếp chồng, fullscreen tích hợp</p>
          </div>
        </div>
      </section>

      <section className="mercedes-demo__colors">
        <h2 className="mercedes-demo__section-title">Màu sơn có sẵn (Vietnam)</h2>
        <div className="mercedes-demo__color-groups">
          <div className="mercedes-demo__color-group">
            <h3>Tiêu chuẩn</h3>
            <div className="mercedes-demo__color-list">
              <div className="mercedes-demo__color-item">
                <span className="mercedes-demo__color-swatch" style={{ background: '#0d0d0d' }} />
                <span>Obsidian Black (Metallic)</span>
              </div>
              <div className="mercedes-demo__color-item">
                <span className="mercedes-demo__color-swatch" style={{ background: '#f5f5f0' }} />
                <span>Polar White (Solid)</span>
              </div>
              <div className="mercedes-demo__color-item">
                <span className="mercedes-demo__color-swatch" style={{ background: '#fafafa' }} />
                <span>Diamond White Bright (Metallic) +8.5M VND</span>
              </div>
              <div className="mercedes-demo__color-item">
                <span className="mercedes-demo__color-swatch" style={{ background: '#4a4e52' }} />
                <span>Graphite Grey Metallic +8.5M VND</span>
              </div>
              <div className="mercedes-demo__color-item">
                <span className="mercedes-demo__color-swatch" style={{ background: '#9a9ea3' }} />
                <span>Iridium Silver Metallic +8.5M VND</span>
              </div>
              <div className="mercedes-demo__color-item">
                <span className="mercedes-demo__color-swatch" style={{ background: '#8b1a1a' }} />
                <span>Patagonia Red Metallic +8.5M VND</span>
              </div>
              <div className="mercedes-demo__color-item">
                <span className="mercedes-demo__color-swatch" style={{ background: '#1a3a5c' }} />
                <span>Spectral Blue Metallic +8.5M VND</span>
              </div>
            </div>
          </div>
          <div className="mercedes-demo__color-group">
            <h3>Đặc biệt (MANUFAKTUR)</h3>
            <div className="mercedes-demo__color-list">
              <div className="mercedes-demo__color-item">
                <span className="mercedes-demo__color-swatch" style={{ background: '#7a7f83' }} />
                <span>Selenite Grey Magno (Matte) +12M VND</span>
              </div>
              <div className="mercedes-demo__color-item">
                <span className="mercedes-demo__color-swatch" style={{ background: '#f8f8f5' }} />
                <span>Opalite White Bright +25M VND</span>
              </div>
              <div className="mercedes-demo__color-item">
                <span className="mercedes-demo__color-swatch" style={{ background: '#1a3a5c' }} />
                <span>Spectral Blue Magno (Matte) +25M VND</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="mercedes-demo__upholsteries">
        <h2 className="mercedes-demo__section-title">Chất liệu nội thất có sẵn</h2>
        <div className="mercedes-demo__upholstery-grid">
          {[
            { id: 'black-nappa', label: 'Đen Nappa', price: 0 },
            { id: 'black-red-nappa', label: 'Đen/Đỏ Nappa', price: 12000000 },
            { id: 'black-grey-nappa', label: 'Đen/Xám Nappa', price: 12000000 },
            { id: 'macchiato-beige-nappa', label: 'Beige Macchiato/Đen Nappa', price: 18000000 },
            { id: 'classic-red-nappa', label: 'Đỏ Classic/Đen Nappa', price: 22000000 },
            { id: 'saddle-brown-nappa', label: 'Nâu Saddle/Đen Nappa', price: 18000000 },
            { id: 'titan-grey-nappa', label: 'Xám Titan/Đen Nappa', price: 12000000 },
            { id: 'pearl-white-nappa', label: 'Trắng Pearl/Đen Nappa', price: 22000000 },
            { id: 'manufaktur-black-exclusive', label: 'Đen Exclusive MANUFAKTUR', price: 45000000 },
            { id: 'manufaktur-two-tone', label: 'Hai Tông MANUFAKTUR', price: 52000000 },
          ].map((u) => (
            <div key={u.id} className="mercedes-demo__upholstery-item">
              <span className="mercedes-demo__upholstery-name">{u.label}</span>
              <span className="mercedes-demo__upholstery-price">
                {u.price === 0 ? 'Tiêu chuẩn' : '+' + new Intl.NumberFormat('vi-VN').format(u.price) + ' VND'}
              </span>
            </div>
          ))}
        </div>
      </section>

      <footer className="mercedes-demo__footer">
        <p>
          <strong>Lưu ý:</strong> Đây là bản demo kỹ thuật. Hình ảnh, màu sắc, giá chỉ mang tính tham khảo.
          Dữ liệu 360° hiện tại là placeholder — cần tài nguyên media chính thức từ Mercedes-Benz.
        </p>
        <p>
          <a href="https://www.mercedes-benz.com.vn/vi/passengercars/mercedes-benz-cars/car-configurator.html" target="_blank" rel="noreferrer">
            Xem cấu hình chính thức tại Mercedes-Benz Việt Nam →
          </a>
        </p>
      </footer>
    </motion.div>
  );
}
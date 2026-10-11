/** Same full-bleed studio frame as Turntable360, for models without a 3D/360° asset yet. */
import './turntable360.css';

export function TurntableComingSoon({ vehicleName }: { vehicleName: string }) {
  return <section className="turntable turntable--soon" aria-label={`Không gian 3D ${vehicleName} sắp ra mắt`}>
    <div className="turntable__studio" aria-hidden="true"><span className="turntable__ghost">{vehicleName}</span></div>

    <header className="turntable__top">
      <div>
        <h2 className="turntable__title">{vehicleName}</h2>
        <p className="turntable__caption">Không gian 3D đang được chuẩn bị</p>
      </div>
    </header>

    <div className="turntable__stage turntable__stage--soon">
      <span className="turntable__grid" aria-hidden="true" />
      <div className="turntable__soon">
        <span className="turntable__soon-badge">Sắp ra mắt</span>
        <p>Mô hình 3D của {vehicleName} sẽ xuất hiện tại đây.</p>
      </div>
    </div>

    <footer className="turntable__dock">
      <div className="turntable__orient">
        <div className="turntable__dial" aria-hidden="true">
          <span className="turntable__dial-ring" />
          <span className="turntable__dial-value">3D</span>
        </div>
        <p className="turntable__hint">Xem ảnh ngoại thất và nội thất ở đầu trang</p>
      </div>
      <span aria-hidden="true" />
      <span aria-hidden="true" />
    </footer>
  </section>;
}

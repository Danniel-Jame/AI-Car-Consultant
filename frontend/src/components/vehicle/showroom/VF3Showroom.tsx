import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react';
import { useAsyncRetry, useIntersection, useKey, useLockBodyScroll } from 'react-use';
import { dragFrame, nearestLoadedFrame, wrapFrame, type SpinManifest, type SpinColor } from './vf3Spin';
import './vf3Showroom.css';

const finishes: Record<string, { label: string; paint: string }> = {
  'rose-pink': { label: 'Hồng Rose Pink · nóc trắng', paint: '#cba3b7' },
  'solar-ruby': { label: 'Đỏ Solar Ruby', paint: '#a02029' },
  'infinity-blanc': { label: 'Trắng Infinity Blanc', paint: '#edeeeb' },
  'urban-mint': { label: 'Xanh Urban Mint', paint: '#a1c9b3' },
  'sky-blue': { label: 'Xanh Sky Blue · nóc trắng', paint: '#8bb7d2' },
  'zenith-grey': { label: 'Xám Zenith Grey', paint: '#666b70' },
};

function SpinCanvas({ color, frame, zoom, poster, onProgress }: { color: SpinColor; frame: number; zoom: number; poster: string; onProgress: (loaded: number, failed: number) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const images = useRef(new Map<number, HTMLImageElement>());
  const [revision, setRevision] = useState(0);
  const [hasDrawn, setHasDrawn] = useState(false);
  // Keep the current decoded canvas visible until the next colour has decoded.
  useEffect(() => {
    let active = true;
    let cursor = 0;
    let failures = 0;
    const decoded = new Map<number, HTMLImageElement>();
    images.current = decoded;
    onProgress(0, 0);
    const order = Array.from({ length: color.frames.length }, (_, i) => wrapFrame(frame + i, color.frames.length));
    async function worker() {
      while (active && cursor < order.length) {
        const index = order[cursor++];
        const image = new Image();
        image.src = color.frames[index];
        try {
          await image.decode();
          if (!active) return;
          decoded.set(index, image);
          setRevision(value => value + 1);
        } catch { failures++; }
        if (active) onProgress(decoded.size, failures);
      }
    }
    void Promise.all(Array.from({ length: 4 }, worker));
    return () => { active = false; decoded.clear(); };
    // The frame seeds the queue only when the colour changes; dragging must not restart downloads.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [color, onProgress]);

  useEffect(() => {
    const index = nearestLoadedFrame(frame, new Set(images.current.keys()), color.frames.length);
    const image = index === null ? null : images.current.get(index);
    const context = canvas.current?.getContext('2d');
    if (!image || !context) return;
    context.clearRect(0, 0, 1024, 576);
    context.drawImage(image, 0, 0, 1024, 576);
    setHasDrawn(true);
  }, [frame, revision, color]);
  return <>{!hasDrawn && <img className="vf3-studio__poster" src={poster} alt="VF 3 — đang tải góc nhìn" decoding="async" />}<canvas ref={canvas} width={1024} height={576} style={{ transform: `scale(${zoom})` }} aria-label="Ngoại thất VinFast VF 3" /></>;
}

export function VF3Showroom({ initialManifest, poster = '/vehicles/crawl/vf3/vf3_mau_trang.webp', cabin = '/vehicles/crawl/vf3/vf3_interior_cockpit.webp' }: { initialManifest?: SpinManifest; poster?: string; cabin?: string } = {}) {
  const root = useRef<HTMLDivElement>(null);
  const viewport = useIntersection(root as React.RefObject<HTMLElement>, { rootMargin: '400px' });
  const [activated, setActivated] = useState(false);
  const [mode, setMode] = useState<'exterior' | 'interior'>('exterior');
  const [colorId, setColorId] = useState('infinity-blanc');
  const [frame, setFrame] = useState(26);
  const [zoom, setZoom] = useState(1);
  const [expanded, setExpanded] = useState(false);
  const [progress, setProgress] = useState({ loaded: 0, failed: 0 });
  const [attempt, setAttempt] = useState(0);
  const drag = useRef<{ x: number; frame: number; width: number } | null>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  useLockBodyScroll(expanded);
  useKey('Escape', () => { if (expanded) close(); }, {}, [expanded]);
  useEffect(() => { if (viewport?.isIntersecting) setActivated(true); }, [viewport?.isIntersecting]);
  useEffect(() => { if (expanded) closeButton.current?.focus(); }, [expanded]);
  const manifest = useAsyncRetry(async () => {
    if (initialManifest) return initialManifest;
    if (!activated) return null;
    const response = await fetch('/data/showroom/vf3.spin.json');
    if (!response.ok) throw new Error('Không tải được bộ ảnh xe.');
    const data = await response.json() as SpinManifest;
    if (data.vehicleId !== 'vf3' || !data.colors?.length || data.colors.some(c => c.frames.length !== data.frameCount || c.frames.some(f => !f.startsWith('/vehicles/vf3-spin/')))) throw new Error('Bộ ảnh xe không hợp lệ.');
    return data;
  }, [activated, initialManifest]);
  const color = manifest.value?.colors.find(c => c.id === colorId) ?? manifest.value?.colors[0];
  const count = color?.frames.length ?? 36;
  // Stable callback prevents decoded image queues from restarting on every render.
  const report = useCallback((loaded: number, failed: number) => setProgress({ loaded, failed }), []);
  function close() { setExpanded(false); trigger.current?.focus(); }
  function move(event: PointerEvent<HTMLDivElement>) {
    if (drag.current) setFrame(dragFrame(drag.current.frame, event.clientX - drag.current.x, drag.current.width, count));
  }
  return <div ref={root} className={`vf3-studio${expanded ? ' vf3-studio--expanded' : ''}`} role={expanded ? 'dialog' : 'region'} aria-modal={expanded || undefined} aria-label="Showroom VF 3" onKeyDown={event => {
    if (!expanded || event.key !== 'Tab') return;
    const controls = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled), [tabindex="0"], a[href]'));
    const first = controls[0]; const last = controls[controls.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
  }}>
    <header className="vf3-studio__header">
      <div><h3>VinFast VF 3</h3><p>{mode === 'exterior' ? 'Ngoại thất · xoay 360°' : 'Không gian nội thất'}</p></div>
      <div className="vf3-studio__tabs" role="group" aria-label="Không gian xe">
        <button type="button" aria-pressed={mode === 'exterior'} onClick={() => { setMode('exterior'); setZoom(1); }}>Ngoại thất</button>
        <button type="button" aria-pressed={mode === 'interior'} onClick={() => { setMode('interior'); setZoom(1); }}>Nội thất</button>
      </div>
      <button type="button" ref={expanded ? closeButton : trigger} className="vf3-studio__expand" onClick={() => expanded ? close() : setExpanded(true)} aria-label={expanded ? 'Thu gọn khung xe' : 'Mở rộng khung xe'}>
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">{expanded ? <path d="m6 6 12 12M6 18 18 6" /> : <path d="M8 3H3v5m13-5h5v5M3 16v5h5m8 0h5v-5" />}</svg>
      </button>
    </header>
    <div className={`vf3-studio__stage${mode === 'interior' ? ' vf3-studio__stage--interior' : ''}`}>
      {mode === 'exterior' ? <div className="vf3-studio__orbit" role="slider" tabIndex={0} aria-label="Góc nhìn ngoại thất VF 3" aria-valuemin={0} aria-valuemax={350} aria-valuenow={frame * 10} aria-valuetext={`Góc ${frame * 10} độ. Dùng phím mũi tên để xoay xe.`}
        onPointerDown={event => { if (event.button !== 0) return; event.currentTarget.setPointerCapture(event.pointerId); drag.current = { x: event.clientX, frame, width: event.currentTarget.clientWidth }; }}
        onPointerMove={move} onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }} onLostPointerCapture={() => { drag.current = null; }}
        onKeyDown={event => { if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) { event.preventDefault(); setFrame(event.key === 'Home' ? 0 : event.key === 'End' ? count - 1 : wrapFrame(frame + (event.key === 'ArrowRight' ? 1 : -1), count)); } }}>
        {color ? <SpinCanvas key={attempt} color={color} frame={frame} zoom={zoom} poster={poster} onProgress={report} /> : <img src={poster} alt="VinFast VF 3 màu trắng" decoding="async" />}
        <span className="vf3-studio__drag">Kéo để xoay xe</span>
      </div> : <div className="vf3-studio__cabin"><img src={cabin} alt="Khoang lái VF 3 nhìn từ cửa bên hành khách" loading="lazy" decoding="async" style={{ transform: `scale(${zoom})` }} /><span className="vf3-studio__caption">Khoang lái · ảnh tham khảo, chưa có góc nhìn 360°</span></div>}
      <div className="vf3-studio__tools" role="group" aria-label="Điều khiển góc nhìn">
        {mode === 'exterior' && <><button type="button" onClick={() => setFrame(wrapFrame(frame - 1, count))} aria-label="Xoay sang trái">←</button><button type="button" onClick={() => setFrame(wrapFrame(frame + 1, count))} aria-label="Xoay sang phải">→</button></>}
        <button type="button" disabled={zoom <= 1} onClick={() => setZoom(z => Math.max(1, z - .15))} aria-label="Thu nhỏ">−</button>
        <button type="button" disabled={zoom >= 1.6} onClick={() => setZoom(z => Math.min(1.6, z + .15))} aria-label="Phóng to">+</button>
        <button type="button" onClick={() => { setFrame(26); setZoom(1); }}>Đặt lại</button>
      </div>
      {mode === 'exterior' && <div className="vf3-studio__load" role="status">{manifest.error ? <>{manifest.error.message} <button onClick={manifest.retry}>Thử lại</button></> : progress.failed ? <>Có {progress.failed} góc chưa tải được. <button onClick={() => setAttempt(a => a + 1)}>Tải lại</button></> : color && progress.loaded < count ? `Đang tải góc nhìn ${progress.loaded}/${count}` : ''}</div>}
    </div>
    <footer className="vf3-studio__footer">
      {mode === 'exterior' ? <><div><span>Màu ngoại thất</span><strong>{finishes[color?.id ?? colorId]?.label}</strong></div><div className="vf3-studio__swatches" role="group" aria-label="Chọn màu ngoại thất">{manifest.value?.colors.map(c => <button type="button" key={c.id} title={finishes[c.id]?.label ?? c.name} aria-label={finishes[c.id]?.label ?? c.name} aria-pressed={colorId === c.id} onClick={() => setColorId(c.id)} style={{ '--paint': finishes[c.id]?.paint ?? '#777' } as React.CSSProperties}><span /></button>)}</div></> : <div><span>Khoang hành khách</span><strong>Ghế, bảng điều khiển và không gian phía trước</strong></div>}
    </footer>
    <p className="vf3-studio__note">Hình ảnh tham khảo có thể khác phiên bản đang chọn. <a href="https://www.vinfastthinhvuong.vn/vinfast-vf-3" target="_blank" rel="noreferrer">Nguồn ảnh ngoại thất</a>.</p>
  </div>;
}

import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { useAsyncRetry, useKey, useLockBodyScroll } from 'react-use';
import { nearestLoadedFrame, wrapFrame } from './vf3Spin';
import './turntable360.css';

export interface TurntableColor { id: string; code: string; name: string; roof?: string | null; swatch: string; frames: string[] }
export interface TurntableMissing { id: string; name: string; swatch: string }
export interface TurntableManifest { vehicleId: string; frameCount: number; width: number; height: number; ground?: number; source: string; colors: TurntableColor[]; missing?: TurntableMissing[] }

const START_FRAME = 0;
const DRAG_PX_PER_FRAME = 14;

/** Decodes a colour's frames nearest-first and paints the requested angle on a canvas. */
function useFrameCanvas(color: TurntableColor | undefined, frame: number, aspect: number, ground: number) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const cache = useRef(new Map<number, HTMLImageElement>());
  const [loaded, setLoaded] = useState(0);
  const [failed, setFailed] = useState(0);
  const [ready, setReady] = useState(false);
  const frameRef = useRef(frame);
  useEffect(() => { frameRef.current = frame; }, [frame]);

  const paint = useCallback(() => {
    const element = canvas.current;
    const images = cache.current;
    if (!element || !color) return;
    const index = nearestLoadedFrame(frameRef.current, new Set(images.keys()), color.frames.length);
    const image = index === null ? undefined : images.get(index);
    if (!image) return;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const width = element.clientWidth * ratio;
    const height = element.clientHeight * ratio;
    if (element.width !== width || element.height !== height) { element.width = width; element.height = height; }
    const context = element.getContext('2d');
    if (!context) return;
    // Every model stands on the same floor line; `ground` is where its tyres meet the frame.
    const floor = height * 0.9;
    const scale = Math.min(width / image.naturalWidth, (floor * 0.96) / (image.naturalHeight * ground));
    const drawWidth = image.naturalWidth * scale;
    const drawHeight = image.naturalHeight * scale;
    const top = floor - drawHeight * ground;
    context.clearRect(0, 0, width, height);
    const radius = drawWidth * 0.46;
    context.save();
    context.translate(width / 2, floor);
    context.scale(1, 0.08);
    const shadow = context.createRadialGradient(0, 0, 0, 0, 0, radius);
    shadow.addColorStop(0, 'rgba(0,0,0,0.30)');
    shadow.addColorStop(0.55, 'rgba(0,0,0,0.11)');
    shadow.addColorStop(1, 'rgba(0,0,0,0)');
    context.fillStyle = shadow;
    context.fillRect(-radius, -radius, radius * 2, radius * 2);
    context.restore();
    context.drawImage(image, (width - drawWidth) / 2, top, drawWidth, drawHeight);
    setReady(true);
  }, [color, ground]);

  useEffect(() => {
    if (!color) return;
    let active = true;
    const images = new Map<number, HTMLImageElement>();
    const previous = cache.current;
    let cursor = 0;
    let failures = 0;
    queueMicrotask(() => { if (active) { setLoaded(0); setFailed(0); } });
    const order = Array.from({ length: color.frames.length }, (_, i) => {
      const step = Math.ceil(i / 2) * (i % 2 ? 1 : -1);
      return wrapFrame(frameRef.current + step, color.frames.length);
    });
    async function worker() {
      while (active && cursor < order.length) {
        const index = order[cursor++];
        const image = new Image();
        image.decoding = 'async';
        image.src = color!.frames[index];
        try {
          await image.decode();
          if (!active) return;
          images.set(index, image);
          // Swap caches only once the new colour can show the current angle.
          if (cache.current !== images && images.has(wrapFrame(frameRef.current, color!.frames.length))) cache.current = images;
          if (cache.current === images) paint();
        } catch { failures++; }
        if (active) { setLoaded(images.size); setFailed(failures); }
      }
      if (active && cache.current !== images && images.size) { cache.current = images; paint(); }
    }
    void Promise.all(Array.from({ length: 6 }, worker));
    return () => { active = false; if (cache.current === previous) previous.clear(); };
  }, [color, paint]);

  useEffect(() => { paint(); }, [frame, paint]);
  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    const observer = new ResizeObserver(() => paint());
    observer.observe(element);
    return () => observer.disconnect();
  }, [paint, aspect]);

  return { canvas, loaded, failed, ready };
}

export function Turntable360({ vehicleName, manifestUrl, caption }: { vehicleName: string; manifestUrl: string; caption?: string }) {
  const root = useRef<HTMLElement>(null);
  const [activated, setActivated] = useState(false);
  const [onStage, setOnStage] = useState(false);
  const [colorId, setColorId] = useState<string | null>(null);
  const [frame, setFrame] = useState(START_FRAME);
  const [spinning, setSpinning] = useState(false);
  const [touched, setTouched] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const introDone = useRef(false);
  const drag = useRef<{ x: number; frame: number; lastX: number; lastT: number; velocity: number } | null>(null);
  const inertia = useRef<number | null>(null);
  const reduceMotion = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  useLockBodyScroll(expanded);
  useKey('Escape', () => setExpanded(false), {}, []);
  useEffect(() => {
    const element = root.current;
    if (!element) return;
    const near = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) setActivated(true); }, { rootMargin: '400px 0px' });
    const centred = new IntersectionObserver(([entry]) => setOnStage(entry.isIntersecting), { threshold: 0.5 });
    near.observe(element); centred.observe(element);
    return () => { near.disconnect(); centred.disconnect(); };
  }, []);

  const manifest = useAsyncRetry(async () => {
    if (!activated) return null;
    const response = await fetch(manifestUrl);
    if (!response.ok) throw new Error('Không tải được bộ ảnh xoay 360°.');
    const data = await response.json() as TurntableManifest;
    if (!data.colors?.length || data.colors.some(c => c.frames.length !== data.frameCount)) throw new Error('Bộ ảnh xoay 360° không đầy đủ.');
    return data;
  }, [activated, manifestUrl, attempt]);

  const data = manifest.value;
  const color = data?.colors.find(c => c.id === colorId) ?? data?.colors[0];
  const count = data?.frameCount ?? 36;
  const aspect = data ? data.width / data.height : 16 / 9;
  const { canvas, loaded, failed, ready } = useFrameCanvas(color, frame, aspect, data?.ground ?? 1);

  const stopInertia = () => { if (inertia.current) cancelAnimationFrame(inertia.current); inertia.current = null; };

  // One orchestrated reveal: a single full turn the first time the stage is fully in view.
  useEffect(() => {
    if (introDone.current || reduceMotion || !onStage || !color || loaded < count) return;
    introDone.current = true;
    setSpinning(true);
    const timer = window.setTimeout(() => setSpinning(false), count * 70);
    return () => window.clearTimeout(timer);
  }, [onStage, color, loaded, count, reduceMotion]);

  useEffect(() => {
    if (!spinning) return;
    const timer = window.setInterval(() => setFrame(f => wrapFrame(f + 1, count)), 70);
    return () => window.clearInterval(timer);
  }, [spinning, count]);

  function onPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    stopInertia(); setSpinning(false); setTouched(true);
    drag.current = { x: event.clientX, frame, lastX: event.clientX, lastT: performance.now(), velocity: 0 };
  }
  function onPointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    const state = drag.current;
    if (!state) return;
    const now = performance.now();
    state.velocity = (event.clientX - state.lastX) / Math.max(now - state.lastT, 1);
    state.lastX = event.clientX; state.lastT = now;
    setFrame(wrapFrame(state.frame - (event.clientX - state.x) / DRAG_PX_PER_FRAME, count));
  }
  function onPointerUp() {
    const state = drag.current;
    drag.current = null;
    if (!state || reduceMotion || Math.abs(state.velocity) < 0.25) return;
    let velocity = state.velocity * 16 / DRAG_PX_PER_FRAME;
    let position = frame;
    const step = () => {
      velocity *= 0.92;
      position -= velocity;
      setFrame(wrapFrame(position, count));
      inertia.current = Math.abs(velocity) > 0.05 ? requestAnimationFrame(step) : null;
    };
    inertia.current = requestAnimationFrame(step);
  }
  useEffect(() => stopInertia, []);

  const degrees = Math.round(frame * 360 / count);
  const progress = color ? Math.round(loaded / count * 100) : 0;
  const paintName = color ? `${color.name}${color.roof ? ` · ${color.roof}` : ''}` : '';

  return <section ref={root} className={`turntable${expanded ? ' turntable--expanded' : ''}`} aria-label={`Xoay 360° ngoại thất ${vehicleName}`} role={expanded ? 'dialog' : undefined} aria-modal={expanded || undefined}>
    <div className="turntable__studio" aria-hidden="true"><span className="turntable__ghost">{vehicleName}</span></div>

    <header className="turntable__top">
      <div>
        <h2 className="turntable__title">{vehicleName}</h2>
        <p className="turntable__caption">{caption ?? 'Xoay 360° bằng ảnh chính hãng VinFast'}</p>
      </div>
      <div className="turntable__actions">
        <button type="button" className="turntable__icon" onClick={() => { stopInertia(); setSpinning(s => !s); }} aria-pressed={spinning} aria-label={spinning ? 'Dừng tự xoay' : 'Tự xoay xe'}>
          {spinning ? <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14M16 5v14" /></svg> : <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.3-5.7M20 4v5h-5" /></svg>}
        </button>
        <button type="button" className="turntable__icon" onClick={() => { stopInertia(); setSpinning(false); setFrame(START_FRAME); }} aria-label="Về góc nhìn ban đầu">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12a8 8 0 1 0 2.3-5.7M4 4v5h5" /></svg>
        </button>
        <button type="button" className="turntable__icon" onClick={() => setExpanded(e => !e)} aria-pressed={expanded} aria-label={expanded ? 'Thu nhỏ' : 'Xem toàn màn hình'}>
          {expanded ? <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" /></svg> : <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" /></svg>}
        </button>
      </div>
    </header>

    <div className="turntable__stage" role="slider" tabIndex={0} aria-label={`Góc nhìn ${vehicleName}`} aria-valuemin={0} aria-valuemax={359} aria-valuenow={degrees} aria-valuetext={`${degrees} độ. Kéo hoặc dùng phím mũi tên để xoay.`}
      style={{ '--aspect': aspect } as React.CSSProperties}
      onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}
      onKeyDown={event => {
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
        event.preventDefault(); stopInertia(); setSpinning(false); setTouched(true);
        setFrame(f => wrapFrame(f + (event.key === 'ArrowRight' ? 1 : -1), count));
      }}>
      <canvas ref={canvas} className={`turntable__canvas${ready ? ' is-ready' : ''}`} aria-hidden="true" />
      {!ready && !manifest.error && <span className="turntable__loading" role="status">Đang tải góc nhìn {progress}%</span>}
      {manifest.error && <div className="turntable__error" role="alert"><p>{manifest.error.message}</p><button type="button" onClick={() => setAttempt(a => a + 1)}>Tải lại</button></div>}
      {failed > 0 && <div className="turntable__error turntable__error--soft" role="status"><p>{failed} góc nhìn chưa tải được.</p><button type="button" onClick={() => setAttempt(a => a + 1)}>Tải lại</button></div>}
    </div>

    <footer className="turntable__dock">
      <div className="turntable__orient">
        <div className="turntable__dial" aria-hidden="true" style={{ '--angle': `${degrees}deg` } as React.CSSProperties}>
          <span className="turntable__dial-ring" />
          <span className="turntable__dial-value">{degrees}°</span>
        </div>
        <p className={`turntable__hint${touched ? ' is-hidden' : ''}`}>Kéo để xoay xe</p>
      </div>
      <div className="turntable__paint">
        <p className="turntable__paint-name" aria-live="polite">{paintName}</p>
        {data && (data.colors.length > 1 || !!data.missing?.length) && <div className="turntable__swatches" role="radiogroup" aria-label="Màu ngoại thất">
          {data.colors.map(c => <button key={c.id} type="button" role="radio" aria-checked={c.id === color?.id} aria-label={`${c.name}${c.roof ? `, ${c.roof.toLowerCase()}` : ''}`} title={c.name}
            className={`turntable__swatch${c.roof ? ' turntable__swatch--roof' : ''}`} style={{ '--paint': c.swatch } as React.CSSProperties}
            onMouseEnter={() => { const img = new Image(); img.src = c.frames[wrapFrame(frame, count)]; }}
            onClick={() => setColorId(c.id)} />)}
          {data.missing?.map(m => <button key={m.id} type="button" disabled aria-label={`${m.name}, chưa có ảnh 360°`} title={`${m.name} · chưa có ảnh 360°`}
            className="turntable__swatch turntable__swatch--missing" style={{ '--paint': m.swatch } as React.CSSProperties} />)}
        </div>}
      </div>
      <span aria-hidden="true" />
    </footer>
  </section>;
}

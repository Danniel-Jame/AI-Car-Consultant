import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react';
import { useIntersection, useKey, useLockBodyScroll, useAsyncRetry } from 'react-use';
import { dragFrame, nearestLoadedFrame, wrapFrame, type SpinManifest, type SpinColor } from './mercedesSpin';
import { getPaintById } from '../../../lib/mercedesPaints';
import { getUpholsteryById, getAllUpholsteries, formatPriceVND } from '../../../lib/mercedesUpholsteries';
import './mercedesShowroom.css';

function SpinCanvas({
  color,
  frame,
  zoom,
  poster,
  onProgress,
}: {
  color: SpinColor;
  frame: number;
  zoom: number;
  poster: string;
  onProgress: (loaded: number, failed: number) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const images = useRef(new Map<number, HTMLImageElement>());
  const [revision, setRevision] = useState(0);
  const [hasDrawn, setHasDrawn] = useState(false);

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
          setRevision((value) => value + 1);
        } catch {
          failures++;
        }
        if (active) onProgress(decoded.size, failures);
      }
    }

    void Promise.all(Array.from({ length: 4 }, worker));
    return () => {
      active = false;
      decoded.clear();
    };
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

  return (
    <>
      {!hasDrawn && <img className="mercedes-studio__poster" src={poster} alt={`Mercedes-AMG ${color.label}`} decoding="async" />}
      <canvas
        ref={canvas}
        width={1024}
        height={576}
        style={{ transform: `scale(${zoom})` }}
        aria-label={`Ngoại thất Mercedes-AMG màu ${color.label}`}
      />
    </>
  );
}

interface MercedesAMGShowroomProps {
  initialManifest?: SpinManifest;
  poster?: string;
  cabin?: string;
}

export function MercedesAMGShowroom({
  initialManifest,
  poster = '/vehicles/mercedes-amg-gt43/poster/obsidian-black.webp',
  cabin = '/vehicles/mercedes-amg-gt43/interior/cabin.webp',
}: MercedesAMGShowroomProps = {}) {
  const root = useRef<HTMLDivElement>(null);
  const viewport = useIntersection(root as React.RefObject<HTMLElement>, { rootMargin: '400px' });
  const [activated, setActivated] = useState(false);
  const [mode, setMode] = useState<'exterior' | 'interior'>('exterior');
  const [colorId, setColorId] = useState('obsidian-black');
  const [upholsteryId, setUpholsteryId] = useState('black-nappa');
  const [frame, setFrame] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [expanded, setExpanded] = useState(false);
  const [progress, setProgress] = useState({ loaded: 0, failed: 0 });
  const [attempt, setAttempt] = useState(0);
  const drag = useRef<{ x: number; frame: number; width: number } | null>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  useLockBodyScroll(expanded);
  useKey('Escape', () => { if (expanded) close(); }, {}, [expanded]);

  useEffect(() => {
    if (viewport?.isIntersecting) setActivated(true);
  }, [viewport?.isIntersecting]);

  useEffect(() => {
    if (expanded) closeButton.current?.focus();
  }, [expanded]);

  const manifest = useAsyncRetry(async () => {
    if (initialManifest) return initialManifest;
    if (!activated) return null;
    const response = await fetch('/data/showroom/mercedes-amg-gt43.spin.json');
    if (!response.ok) throw new Error('Không tải được bộ ảnh xe.');
    const data = await response.json() as SpinManifest;
    return data;
  }, [activated, initialManifest]);

  const color = manifest.value?.colors.find((c) => c.id === colorId) ?? manifest.value?.colors[0];
  const count = color?.frames.length ?? 36;
  const upholstery = getUpholsteryById(upholsteryId);
  const paint = getPaintById(colorId);

  const report = useCallback((loaded: number, failed: number) => setProgress({ loaded, failed }), []);

  function close() {
    setExpanded(false);
    trigger.current?.focus();
  }

  function move(event: PointerEvent<HTMLDivElement>) {
    if (drag.current) setFrame(dragFrame(drag.current.frame, event.clientX - drag.current.x, drag.current.width, count));
  }

  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (!expanded || event.key !== 'Tab') return;
    const controls = Array.from(
      event.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled), [tabindex="0"], a[href]')
    );
    const first = controls[0];
    const last = controls[controls.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last?.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first?.focus();
    }
  };

  const exteriorColors = manifest.value?.colors ?? [];
  const interiorUpholsteries = getAllUpholsteries();

  return (
    <div
      ref={root}
      className={`mercedes-studio${expanded ? ' mercedes-studio--expanded' : ''}`}
      role={expanded ? 'dialog' : 'region'}
      aria-modal={expanded || undefined}
      aria-label="Showroom Mercedes-AMG GT 43"
      onKeyDown={handleKeyDown}
    >
      <header className="mercedes-studio__header">
        <div>
          <h3>Mercedes-AMG GT 43 4MATIC+</h3>
          <p>{mode === 'exterior' ? 'Ngoại thất · xoay 360°' : 'Nội thất · chọn chất liệu ghế'}</p>
        </div>
        <div className="mercedes-studio__tabs" role="group" aria-label="Không gian xe">
          <button
            type="button"
            aria-pressed={mode === 'exterior'}
            onClick={() => {
              setMode('exterior');
              setZoom(1);
            }}
          >
            Ngoại thất
          </button>
          <button
            type="button"
            aria-pressed={mode === 'interior'}
            onClick={() => {
              setMode('interior');
              setZoom(1);
            }}
          >
            Nội thất
          </button>
        </div>
        <button
          type="button"
          ref={expanded ? closeButton : trigger}
          className="mercedes-studio__expand"
          onClick={() => (expanded ? close() : setExpanded(true))}
          aria-label={expanded ? 'Thu gọn khung xe' : 'Mở rộng khung xe'}
        >
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
            {expanded ? (
              <path d="m6 6 12 12M6 18 18 6" />
            ) : (
              <path d="M8 3H3v5m13-5h5v5M3 16v5h5m8 0h5v-5" />
            )}
          </svg>
        </button>
      </header>

      <div className={`mercedes-studio__stage${mode === 'interior' ? ' mercedes-studio__stage--interior' : ''}`}>
        {mode === 'exterior' ? (
          <div
            className="mercedes-studio__orbit"
            role="slider"
            tabIndex={0}
            aria-label="Góc nhìn ngoại thất Mercedes-AMG GT 43"
            aria-valuemin={0}
            aria-valuemax={350}
            aria-valuenow={frame * 10}
            aria-valuetext={`Góc ${frame * 10} độ. Dùng phím mũi tên để xoay xe.`}
            onPointerDown={(event) => {
              if (event.button !== 0) return;
              event.currentTarget.setPointerCapture(event.pointerId);
              drag.current = { x: event.clientX, frame, width: event.currentTarget.clientWidth };
            }}
            onPointerMove={move}
            onPointerUp={() => {
              drag.current = null;
            }}
            onPointerCancel={() => {
              drag.current = null;
            }}
            onLostPointerCapture={() => {
              drag.current = null;
            }}
            onKeyDown={(event) => {
              if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) {
                event.preventDefault();
                setFrame(
                  event.key === 'Home'
                    ? 0
                    : event.key === 'End'
                    ? count - 1
                    : wrapFrame(frame + (event.key === 'ArrowRight' ? 1 : -1), count)
                );
              }
            }}
          >
            {color ? (
              <SpinCanvas
                key={attempt}
                color={color}
                frame={frame}
                zoom={zoom}
                poster={poster}
                onProgress={report}
              />
            ) : (
              <img src={poster} alt="Mercedes-AMG GT 43 màu đen Obsidian" decoding="async" />
            )}
            <span className="mercedes-studio__drag">Kéo để xoay xe</span>
          </div>
        ) : (
          <div className="mercedes-studio__cabin">
            {upholstery && manifest.value?.interior.upholsteryImages[upholsteryId] ? (
              <img
                src={manifest.value.interior.upholsteryImages[upholsteryId]}
                alt={`Nội thất Mercedes-AMG GT 43 - ${upholstery.vietnamese}`}
                loading="lazy"
                decoding="async"
                style={{ transform: `scale(${zoom})` }}
              />
            ) : (
              <img src={cabin} alt="Khoang lái Mercedes-AMG GT 43" loading="lazy" decoding="async" style={{ transform: `scale(${zoom})` }} />
            )}
            <span className="mercedes-studio__caption">Khoang lái · ảnh tham khảo</span>
          </div>
        )}

        <div className="mercedes-studio__tools" role="group" aria-label="Điều khiển góc nhìn">
          {mode === 'exterior' && (
            <>
              <button
                type="button"
                onClick={() => setFrame(wrapFrame(frame - 1, count))}
                aria-label="Xoay sang trái"
              >
                ←
              </button>
              <button
                type="button"
                onClick={() => setFrame(wrapFrame(frame + 1, count))}
                aria-label="Xoay sang phải"
              >
                →
              </button>
            </>
          )}
          <button
            type="button"
            disabled={zoom <= 1}
            onClick={() => setZoom((z) => Math.max(1, z - 0.15))}
            aria-label="Thu nhỏ"
          >
            −
          </button>
          <button
            type="button"
            disabled={zoom >= 1.6}
            onClick={() => setZoom((z) => Math.min(1.6, z + 0.15))}
            aria-label="Phóng to"
          >
            +
          </button>
          <button type="button" onClick={() => { setFrame(0); setZoom(1); }}>
            Đặt lại
          </button>
        </div>

        {mode === 'exterior' && (
          <div className="mercedes-studio__load" role="status">
            {manifest.error ? (
              <>
                {manifest.error.message}
                <button onClick={manifest.retry}>Thử lại</button>
              </>
            ) : progress.failed ? (
              <>
                Có {progress.failed} góc chưa tải được.
                <button onClick={() => setAttempt((a) => a + 1)}>Tải lại</button>
              </>
            ) : color && progress.loaded < count ? (
              `Đang tải góc nhìn ${progress.loaded}/${count}`
            ) : (
              ''
            )}
          </div>
        )}
      </div>

      <footer className="mercedes-studio__footer">
        {mode === 'exterior' ? (
          <>
            <div>
              <span>Màu ngoại thất</span>
              <strong>{paint?.vietnamese ?? paint?.label}</strong>
              {paint && paint.price > 0 && <span className="mercedes-studio__price">+{formatPriceVND(paint.price)}</span>}
            </div>
            <div className="mercedes-studio__swatches" role="group" aria-label="Chọn màu ngoại thất">
              {exteriorColors.map((c) => {
                const paintInfo = getPaintById(c.id);
                return (
                  <button
                    key={c.id}
                    type="button"
                    title={paintInfo?.vietnamese ?? c.label}
                    aria-label={paintInfo?.vietnamese ?? c.label}
                    aria-pressed={colorId === c.id}
                    onClick={() => setColorId(c.id)}
                    style={{ '--paint': paintInfo?.hex ?? c.hex } as React.CSSProperties}
                  >
                    <span />
                  </button>
                );
              })}
            </div>
          </>
        ) : (
          <>
            <div>
              <span>Chất liệu ghế</span>
              <strong>{upholstery?.vietnamese ?? upholstery?.label}</strong>
              {upholstery && upholstery.price > 0 && <span className="mercedes-studio__price">+{formatPriceVND(upholstery.price)}</span>}
            </div>
            <div className="mercedes-studio__swatches mercedes-studio__swatches--upholstery" role="group" aria-label="Chọn chất liệu nội thất">
              {interiorUpholsteries.map((u) => (
                <button
                  key={u.id}
                  type="button"
                  title={u.vietnamese}
                  aria-label={`${u.vietnamese}${u.price > 0 ? `, ${formatPriceVND(u.price)}` : ''}`}
                  aria-pressed={upholsteryId === u.id}
                  onClick={() => setUpholsteryId(u.id)}
                  style={{
                    '--primary': u.primaryColor,
                    '--secondary': u.secondaryColor,
                    '--stitching': u.stitchingColor,
                  } as React.CSSProperties}
                >
                  <span className="upholstery-swatch">
                    <span className="upholstery-swatch__primary" />
                    <span className="upholstery-swatch__secondary" />
                    <span className="upholstery-swatch__stitching" />
                  </span>
                </button>
              ))}
            </div>
          </>
        )}
      </footer>

      <p className="mercedes-studio__note">
        Hình ảnh tham khảo có thể khác phiên bản thực tế. Giá trị chỉ mang tính định hướng.
        <a href="https://www.mercedes-benz.com.vn" target="_blank" rel="noreferrer">
          Xem cấu hình chính thức tại Mercedes-Benz Việt Nam
        </a>
        .
      </p>
    </div>
  );
}
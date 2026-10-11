import { Component, lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import { useIntersection } from 'react-use';
import type { Vehicle3DManifest, Vehicle3DProps } from './vehicle3DTypes';
import './vehicle3D.css';

class ExperienceBoundary extends Component<{ children: ReactNode; onError: () => void }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { this.props.onError(); }
  render() { return this.state.failed ? null : this.props.children; }
}

const Vehicle3DExperience = lazy(() => import('./Vehicle3DExperience'));
const VF3BrakeExperience = lazy(() => import('./VF3BrakeExperience'));

interface Props extends Omit<Vehicle3DProps, 'manifest' | 'onFallback' | 'onOpenBrake'> {
  fallback: ReactNode;
}

/** A deliberately gated mount: no model or failed WebGL means the existing semantic viewer. */
export function Vehicle3DGate({ fallback, vehicleId, vehicleName, variantId, variantName }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const intersection = useIntersection(ref as React.RefObject<HTMLElement>, { rootMargin: '350px' });
  const [manifest, setManifest] = useState<Vehicle3DManifest | null>(null);
  const [mode, setMode] = useState<'photos' | 'car' | 'brake'>('photos');
  const [failed, setFailed] = useState(false);

  function openMode(next: 'photos' | 'car' | 'brake') {
    if (next === 'photos') { setMode('photos'); return; }
    const probe = document.createElement('canvas');
    const context = probe.getContext('webgl2');
    if (!context) {
      setFailed(true);
      return;
    }
    context.getExtension('WEBGL_lose_context')?.loseContext();
    setFailed(false);
    setMode(next);
  }

  useEffect(() => {
    if (vehicleId !== 'vf3' || !intersection?.isIntersecting || manifest || failed) return;
    const controller = new AbortController();
    void (async () => {
      try {
        const response = await fetch('/data/showroom/vf3.3d.json', { signal: controller.signal });
        if (!response.ok) throw new Error('3D manifest unavailable');
        const config = await response.json() as Vehicle3DManifest;
        if (config.vehicle_id !== 'vf3' || !config.available || !config.model_url?.startsWith('/models/vf3/')) return;
        const model = await fetch(config.model_url, { method: 'HEAD', signal: controller.signal });
        if (!model.ok || model.headers.get('content-type')?.includes('text/html')) return;
        setManifest(config);
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      }
    })();
    return () => controller.abort();
  }, [vehicleId, intersection?.isIntersecting, manifest, failed]);

  return (
    <div ref={ref} className="v3d-gate">
      {vehicleId === 'vf3' && <div className="v3d-gate__switch" role="group" aria-label="Chọn trải nghiệm VF 3">
        <button type="button" className={`v-pillbtn${mode === 'photos' ? ' is-active' : ''}`} aria-pressed={mode === 'photos'} onClick={() => openMode('photos')}>Ảnh tương tác</button>
        {manifest && <button type="button" className={`v-pillbtn${mode === 'car' ? ' is-active' : ''}`} aria-pressed={mode === 'car'} onClick={() => openMode('car')}>Xe 3D · bản thử nghiệm</button>}
        <button type="button" className={`v-pillbtn${mode === 'brake' ? ' is-active' : ''}`} aria-pressed={mode === 'brake'} onClick={() => openMode('brake')}>Phanh trước 3D</button>
      </div>}
      {failed && <p role="status">3D chưa chạy được trên thiết bị này. Bạn vẫn có thể xem ảnh và thông tin xe bên dưới.</p>}
      <ExperienceBoundary key={`${mode}-${failed}`} onError={() => { setFailed(true); setMode('photos'); }}>
      {mode === 'car' && manifest && !failed ? (
        <Suspense fallback={<div className="v3d-gate__loading"><img src={manifest.poster} alt={vehicleName} /><span>Đang tải mô hình 3D…</span></div>}>
          <Vehicle3DExperience manifest={manifest} vehicleId={vehicleId} vehicleName={vehicleName} variantId={variantId} variantName={variantName} onFallback={() => { setFailed(true); setMode('photos'); }} onOpenBrake={() => setMode('brake')} />
        </Suspense>
      ) : mode === 'brake' && !failed ? <Suspense fallback={<div className="v3d-gate__loading"><span>Đang mở mô phỏng phanh 3D…</span></div>}><VF3BrakeExperience /></Suspense> : fallback}
      </ExperienceBoundary>
    </div>
  );
}

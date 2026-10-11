import { Component, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Bvh, Html, OrbitControls, useGLTF } from '@react-three/drei';
import { Box3, Vector3, PMREMGenerator } from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { useAsync, useEvent, useMedia } from 'react-use';
import { zoomPosition } from './vehicle3DCamera';
import { getVehicleParts } from '../../../api/catalogApi';
import { useVehicleExperience } from '../../../store/vehicleExperienceStore';
import { emitShowroomEvent } from '../../../lib/showroomEvents';
import { VehiclePartPanel } from '../showroom/VehiclePartPanel';
import type { Vehicle3DProps, Vehicle3DHotspot } from './vehicle3DTypes';
import './vehicle3D.css';

type CameraFocus = { target: Vector3; camera: Vector3 } | null;
type Measurement = { fps: number; p95: number; triangles: number; calls: number; seconds: number };

function Studio({ onFallback }: { onFallback: () => void }) {
  const { gl, scene } = useThree();
  useEffect(() => {
    const generator = new PMREMGenerator(gl);
    const room = new RoomEnvironment();
    const environment = generator.fromScene(room, 0.04);
    const previous = scene.environment;
    scene.environment = environment.texture;
    room.dispose(); generator.dispose();
    const lost = (event: Event) => { event.preventDefault(); onFallback(); };
    gl.domElement.addEventListener('webglcontextlost', lost);
    return () => {
      gl.domElement.removeEventListener('webglcontextlost', lost);
      scene.environment = previous;
      environment.dispose();
    };
  }, [gl, scene, onFallback]);
  return null;
}

function FrameMeasurement({ onComplete }: { onComplete: (value: Measurement) => void }) {
  const samples = useRef<number[]>([]);
  const elapsed = useRef(0);
  const warmup = useRef(0);
  const done = useRef(false);
  const first = useRef(true);
  useFrame(({ gl, invalidate }, delta) => {
    if (done.current) return;
    invalidate();
    if (first.current) { first.current = false; return; }
    if (document.visibilityState !== 'visible' || !document.hasFocus()) {
      samples.current = []; elapsed.current = 0; warmup.current = 0; return;
    }
    warmup.current += delta;
    if (warmup.current < 1) return;
    samples.current.push(delta * 1000); elapsed.current += delta;
    if (elapsed.current < 10) return;
    done.current = true;
    const sorted = [...samples.current].sort((a, b) => a - b);
    onComplete({ fps: samples.current.length / elapsed.current, p95: sorted[Math.floor(sorted.length * .95)], triangles: gl.info.render.triangles, calls: gl.info.render.calls, seconds: elapsed.current });
  });
  return null;
}

class ViewerErrorBoundary extends Component<{ children: ReactNode; onError: () => void }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error: Error) {
    console.error('VF3 3D viewer failed; restoring image experience', error);
    this.props.onError();
  }
  render() { return this.state.failed ? null : this.props.children; }
}

function VF3Model({ url, hotspots, selectedPartId, showHotspots, onSelect, onFirstFrame, onFocusComplete, controlsRef, focus, reducedMotion }: {
  url: string;
  hotspots: Vehicle3DHotspot[];
  selectedPartId: string | null;
  showHotspots: boolean;
  onSelect: (partId: string) => void;
  onFirstFrame: () => void;
  onFocusComplete: (partId: string) => void;
  controlsRef: React.RefObject<React.ComponentRef<typeof OrbitControls> | null>;
  focus: React.RefObject<CameraFocus>;
  reducedMotion: boolean;
}) {
  const { scene } = useGLTF(url);
  const { camera, invalidate } = useThree();
  const initialized = useRef(false);
  const transform = useMemo(() => {
    const box = new Box3().setFromObject(scene);
    const center = box.getCenter(new Vector3());
    const size = box.getSize(new Vector3());
    const longest = Math.max(size.x, size.y, size.z, 0.1);
    const scale = 4 / longest;
    return { scale, offset: center.multiplyScalar(-scale) };
  }, [scene]);
  useEffect(() => {
    const marker = hotspots.find((item) => item.part_id === selectedPartId);
    if (!marker) { focus.current = null; return; }
    const target = new Vector3(...marker.position).multiplyScalar(transform.scale).add(transform.offset);
    const rear = marker.part_id === 'rear_light' || marker.part_id === 'rear_wheel';
    const direction = new Vector3(1.8, 1, rear ? -2.4 : 2.1).normalize().multiplyScalar(2.5);
    focus.current = { target, camera: target.clone().add(direction) };
    invalidate();
  }, [selectedPartId, hotspots, transform, focus, invalidate]);
  useFrame((_, delta) => {
    if (!initialized.current) {
      initialized.current = true;
      onFirstFrame();
    }
    const desired = focus.current;
    const controls = controlsRef.current;
    if (desired && controls) {
      const factor = reducedMotion ? 1 : 1 - Math.exp(-5 * delta);
      controls.target.lerp(desired.target, factor);
      camera.position.lerp(desired.camera, factor);
      controls.update();
      invalidate();
      if (camera.position.distanceTo(desired.camera) < 0.015 && controls.target.distanceTo(desired.target) < 0.015) {
        focus.current = null;
        if (selectedPartId) onFocusComplete(selectedPartId);
      }
    }
  });
  return (
    <Bvh firstHitOnly indirect scale={transform.scale} position={transform.offset}>
      <primitive object={scene} />
      {showHotspots && hotspots.map((hotspot) => (
        <Html key={hotspot.part_id} position={hotspot.position} center distanceFactor={2.5} occlude>
          <button
            type="button"
            className={`v3d-hotspot${selectedPartId === hotspot.part_id ? ' is-selected' : ''}`}
            aria-label={`Xem ${hotspot.label ?? hotspot.part_id}`}
            aria-pressed={selectedPartId === hotspot.part_id}
            onClick={() => onSelect(hotspot.part_id)}
          ><span /></button>
        </Html>
      ))}
    </Bvh>
  );
}

export default function Vehicle3DExperience({ manifest, vehicleId, vehicleName, variantId, variantName, onFallback, onOpenBrake }: Vehicle3DProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const controlsRef = useRef<React.ComponentRef<typeof OrbitControls>>(null);
  const pendingBrake = useRef(false);
  const focus = useRef<CameraFocus>(null);
  const reducedMotion = useMedia('(prefers-reduced-motion: reduce)', false);
  const [ready, setReady] = useState(false);
  const [showHotspots, setShowHotspots] = useState(true);
  const [expanded, setExpanded] = useState(false);
  const [rotating, setRotating] = useState(false);
  const [lightweight, setLightweight] = useState(false);
  const [measuring, setMeasuring] = useState(false);
  const [measurement, setMeasurement] = useState<Measurement | null>(null);
  useEvent('keydown', (event: KeyboardEvent) => {
    if (event.key === 'Escape') setExpanded(false);
  });
  useEvent('fullscreenchange', () => {
    if (!document.fullscreenElement) setExpanded(false);
  }, document);
  const selectedPartId = useVehicleExperience((state) => state.selectedPartId);
  const selectPart = useVehicleExperience((state) => state.selectPart);
  const parts = useAsync(() => getVehicleParts(vehicleId, variantId), [vehicleId, variantId]);
  const knownParts = parts.value?.parts ?? [];
  const validHotspots = useMemo(() => {
    const knownIds = new Set((parts.value?.parts ?? []).map((part) => part.id));
    return manifest.hotspots.filter((hotspot) => knownIds.has(hotspot.part_id)).map((hotspot) => ({ ...hotspot, label: parts.value?.parts.find((part) => part.id === hotspot.part_id)?.name }));
  }, [manifest.hotspots, parts.value?.parts]);

  function choosePart(partId: string) {
    const part = knownParts.find((item) => item.id === partId);
    if (!part) return;
    setRotating(false);
    if (partId !== 'front_wheel') pendingBrake.current = false;
    selectPart(partId, part.category);
    emitShowroomEvent('vehicle_part_click', {
      vehicle_id: vehicleId,
      variant_id: variantId,
      part_id: partId,
      experience_mode: 'explore',
      metadata: { interaction_origin: 'true_3d' },
    });
  }

  function exploreBrake() {
    if (selectedPartId === 'front_wheel') { onOpenBrake(); return; }
    pendingBrake.current = true;
    choosePart('front_wheel');
  }

  function finishFocus(partId: string) {
    if (partId === 'front_wheel' && pendingBrake.current) {
      pendingBrake.current = false;
      onOpenBrake();
    }
  }

  function zoom(factor: number) {
    const controls = controlsRef.current;
    if (!controls) return;
    focus.current = null;
    pendingBrake.current = false;
    controls.object.position.copy(zoomPosition(controls.object.position, controls.target, factor, controls.minDistance, controls.maxDistance));
    controls.update();
  }

  function view(position: [number, number, number]) {
    const controls = controlsRef.current;
    if (!controls) return;
    focus.current = null; pendingBrake.current = false; setRotating(false);
    selectPart(null);
    controls.target.set(0, 0, 0);
    controls.object.position.set(...position);
    controls.update();
  }

  async function toggleFullscreen() {
    if (document.fullscreenElement) {
      await document.exitFullscreen();
      setExpanded(false);
    } else if (expanded) {
      setExpanded(false);
    } else {
      try { await stageRef.current?.requestFullscreen(); }
      catch { /* Embedded browsers can deny the Fullscreen API; use an expanded stage. */ }
      setExpanded(true);
    }
  }

  if (!manifest.model_url) return null;
  return (
    <div className="v3d-experience">
      <aside className="v3d-experience__side" aria-label="Thông tin bộ phận">
        {selectedPartId ? (
          <VehiclePartPanel vehicleId={vehicleId} vehicleName={vehicleName} variantId={variantId} variantName={variantName} partId={selectedPartId} experienceMode="explore" onClose={() => selectPart(null)} />
        ) : <div className="v3d-experience__prompt"><span>VF 3 · STUDIO</span><h3>Mỗi góc nhìn, một khám phá.</h3><p>Kéo để xoay xe. Chọn điểm trên mô hình hoặc tên bộ phận để xem thông tin theo phiên bản {variantName}.</p><p>Bản dựng cộng đồng đang thử nghiệm; ngoại hình và màu vật liệu chưa đại diện chính xác xe thương mại.</p></div>}
      </aside>
      <div className="v3d-experience__main">
        <div ref={stageRef} className={`v3d-stage${expanded ? ' is-expanded' : ''}`} aria-label={`Mô hình 3D ${vehicleName}`}>
          {expanded && <button type="button" className="v3d-stage__exit" onClick={() => void toggleFullscreen()}>Thu nhỏ</button>}
          <div className={`v3d-stage__poster${ready ? ' is-hidden' : ''}`}>
            <img src={manifest.poster} alt={vehicleName} />
            {!ready && <span>Đang chuẩn bị mô hình 3D…</span>}
          </div>
          <ViewerErrorBoundary onError={onFallback}>
            <Canvas frameloop="demand" camera={{ position: [3.5, 1.5, 4.7], fov: 35, near: 0.1, far: 100 }} dpr={lightweight ? 1 : [1, 1.5]} gl={{ antialias: true, powerPreference: 'high-performance' }} shadows={false}>
              <color attach="background" args={['#e9eef5']} />
              <Studio onFallback={onFallback} />
              <hemisphereLight args={['#ffffff', '#8b97aa', 1]} />
              <directionalLight position={[5, 8, 6]} intensity={2} />
              <VF3Model url={manifest.model_url} hotspots={validHotspots} selectedPartId={selectedPartId} showHotspots={showHotspots} onSelect={choosePart} onFirstFrame={() => setReady(true)} onFocusComplete={finishFocus} controlsRef={controlsRef} focus={focus} reducedMotion={reducedMotion} />
              <OrbitControls ref={controlsRef} enablePan={false} autoRotate={rotating && !reducedMotion} autoRotateSpeed={0.8} minDistance={2.2} maxDistance={10} minPolarAngle={0.35} maxPolarAngle={Math.PI / 2} onStart={() => { focus.current = null; pendingBrake.current = false; setRotating(false); }} />
              {measuring && ready && <FrameMeasurement onComplete={(value) => { setMeasurement(value); setMeasuring(false); setRotating(false); }} />}
            </Canvas>
          </ViewerErrorBoundary>
        </div>
        <div className="v3d-controls" role="group" aria-label="Điều khiển mô hình 3D">
          <span>Kéo để xoay · cuộn để phóng to</span>
          <button type="button" onClick={() => zoom(0.82)} aria-label="Phóng to xe">＋</button>
          <button type="button" onClick={() => zoom(1.22)} aria-label="Thu nhỏ xe">−</button>
          <button type="button" onClick={() => view([3.5, 1.5, 4.7])}>Đặt lại</button>
          <button type="button" disabled={reducedMotion} aria-pressed={rotating} onClick={() => { focus.current = null; setRotating((value) => !value); }}>{rotating ? 'Dừng xoay' : 'Tự xoay'}</button>
          <button type="button" onClick={() => void toggleFullscreen()}>Toàn màn hình</button>
          <button type="button" aria-pressed={showHotspots} onClick={() => setShowHotspots((value) => !value)}>{showHotspots ? 'Ẩn điểm xem' : 'Hiện điểm xem'}</button>
        </div>
        <div className="v3d-views" role="group" aria-label="Góc nhìn xe">
          <button type="button" onClick={() => view([0, 0.5, 7])}>Chính diện</button>
          <button type="button" onClick={() => view([7, 0.6, 0])}>Bên hông</button>
          <button type="button" onClick={() => view([0, 0.5, -7])}>Phía sau</button>
          <button type="button" aria-pressed={lightweight} onClick={() => { setLightweight((value) => !value); setMeasurement(null); }}>{lightweight ? 'Chất lượng tiêu chuẩn' : 'Chế độ nhẹ'}</button>
        </div>
        <div className="v3d-parts" role="group" aria-label="Chọn bộ phận xe">
          <button type="button" className="v-pillbtn v3d-parts__brake" disabled={!knownParts.some((part) => part.id === 'front_wheel')} onClick={exploreBrake}>Phanh trước · xem cấu tạo</button>
          {validHotspots.map((marker) => {
            const part = knownParts.find((item) => item.id === marker.part_id);
            return <button key={marker.part_id} type="button" className={`v-pillbtn${selectedPartId === marker.part_id ? ' is-active' : ''}`} aria-pressed={selectedPartId === marker.part_id} onClick={() => choosePart(marker.part_id)}>{part?.name ?? marker.part_id}</button>;
          })}
        </div>
        {manifest.source_url && manifest.author && <small className="v3d-attribution">Mô hình cộng đồng mang tính minh họa: <a href={manifest.source_url} target="_blank" rel="noreferrer">{manifest.author}</a> · {manifest.license}. Hình học bộ phận có thể khác xe thực tế.</small>}
        <details className="v3d-diagnostics"><summary>Thông tin bản thử nghiệm</summary><p>Chuẩn hóa chiều dài 3,190 m. Chiều rộng/cao và vị trí chi tiết chưa đạt kiểm định để dùng AR 1:1. Màu studio độc lập với màu cấu hình xe.</p><button type="button" disabled={measuring || !ready} onClick={() => { setMeasurement(null); setMeasuring(true); setRotating(!reducedMotion); }}>{measuring ? 'Đang đo · giữ cửa sổ này ở phía trước…' : 'Đo hiệu năng 10 giây'}</button>{measurement && <output data-testid="v3d-measurement">{measurement.fps.toFixed(1)} FPS · P95 {measurement.p95.toFixed(1)} ms · {measurement.triangles.toLocaleString('vi-VN')} tam giác · {measurement.calls} lượt vẽ · {measurement.seconds.toFixed(1)} giây. Kết quả chỉ áp dụng cho thiết bị và chế độ hiện tại.</output>}</details>
      </div>
    </div>
  );
}

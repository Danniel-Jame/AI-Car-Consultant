import { useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { MathUtils, type Group } from 'three';
import './vehicle3D.css';

type BrakePart = 'disc' | 'caliper' | 'pads' | 'wheel';

const layers: { id: BrakePart; name: string; detail: string }[] = [
  { id: 'wheel', name: 'Bánh xe', detail: 'Lớp bánh và mâm chuyển sang trong suốt để quan sát hệ thống bên trong.' },
  { id: 'disc', name: 'Đĩa phanh', detail: 'Đĩa quay cùng bánh. Lực ma sát tại hai mặt đĩa làm giảm tốc độ quay.' },
  { id: 'caliper', name: 'Cùm phanh', detail: 'Cùm phanh giữ má phanh và tạo lực ép lên đĩa khi người lái phanh.' },
  { id: 'pads', name: 'Má phanh', detail: 'Hai má phanh tiếp xúc hai phía đĩa trong quá trình giảm tốc.' },
];

function BrakeModel({ selected, exploded, xray, onSelect }: {
  selected: BrakePart; exploded: boolean; xray: boolean; onSelect: (part: BrakePart) => void;
}) {
  const moving = useRef<Group>(null);
  const caliperLayer = useRef<Group>(null);
  const padLayer = useRef<Group>(null);
  useFrame((_, delta) => {
    if (moving.current) moving.current.position.z = MathUtils.damp(moving.current.position.z, exploded ? 0.35 : 0, 5, delta);
    if (caliperLayer.current) caliperLayer.current.position.z = MathUtils.damp(caliperLayer.current.position.z, exploded ? 0.38 : 0, 5, delta);
    if (padLayer.current) padLayer.current.position.z = MathUtils.damp(padLayer.current.position.z, exploded ? 0.75 : 0, 5, delta);
  });
  const pick = (part: BrakePart) => (event: { stopPropagation: () => void }) => { event.stopPropagation(); onSelect(part); };
  const shine = (part: BrakePart, base: string) => selected === part && part !== 'disc' ? '#376de0' : base;

  return <group rotation={[-0.16, 0.52, 0]}>
    <group onClick={pick('wheel')}>
      <mesh rotation={[0, 0, 0]}>
        <torusGeometry args={[1.53, 0.28, 14, 72]} />
        <meshStandardMaterial color={shine('wheel', '#202730')} roughness={0.87} transparent opacity={xray ? 0.08 : 0.95} depthWrite={!xray} />
      </mesh>
      <mesh position={[0, 0, 0.28]}>
        <torusGeometry args={[1.11, 0.085, 10, 64]} />
        <meshStandardMaterial color={shine('wheel', '#687482')} metalness={0.8} roughness={0.3} transparent opacity={xray ? 0.14 : 1} depthWrite={!xray} />
      </mesh>
      {Array.from({ length: 6 }, (_, index) => <mesh key={index} position={[0, 0, 0.3]} rotation={[0, 0, index * Math.PI / 3]}>
        <boxGeometry args={[0.13, 2.06, 0.07]} />
        <meshStandardMaterial color={shine('wheel', '#596573')} metalness={0.8} roughness={0.3} transparent opacity={xray ? 0.12 : 1} depthWrite={!xray} />
      </mesh>)}
    </group>
    <group ref={moving}>
      <mesh onClick={pick('disc')} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[1.02, 1.02, 0.13, 64]} />
        <meshStandardMaterial color="#a4adb8" emissive={selected === 'disc' ? '#163e8b' : '#000000'} emissiveIntensity={0.18} metalness={0.85} roughness={0.32} />
      </mesh>
      <mesh position={[0, 0, 0.12]} rotation={[Math.PI / 2, 0, 0]} onClick={pick('disc')}>
        <cylinderGeometry args={[0.28, 0.28, 0.18, 32]} />
        <meshStandardMaterial color="#636d79" metalness={0.85} roughness={0.35} />
      </mesh>
      {Array.from({ length: 8 }, (_, index) => {
        const angle = index * Math.PI / 4;
        return <mesh key={index} position={[Math.cos(angle) * 0.17, Math.sin(angle) * 0.17, 0.23]} onClick={pick('disc')}>
          <cylinderGeometry args={[0.027, 0.027, 0.025, 10]} />
          <meshStandardMaterial color="#d5d9e0" metalness={0.9} roughness={0.22} />
        </mesh>;
      })}
      <group ref={caliperLayer}><group position={[0.77, 0.2, 0]} onClick={pick('caliper')}>
        <mesh position={[0, 0, 0.26]}><boxGeometry args={[0.42, 0.7, 0.22]} /><meshStandardMaterial color={shine('caliper', '#bd2e39')} metalness={0.62} roughness={0.38} /></mesh>
        <mesh position={[0, 0, -0.23]}><boxGeometry args={[0.42, 0.7, 0.2]} /><meshStandardMaterial color={shine('caliper', '#872632')} metalness={0.6} roughness={0.42} /></mesh>
        <mesh position={[0.02, 0.32, 0]}><boxGeometry args={[0.45, 0.12, 0.58]} /><meshStandardMaterial color={shine('caliper', '#bd2e39')} metalness={0.62} roughness={0.38} /></mesh>
      </group></group>
      <group ref={padLayer} onClick={pick('pads')}>
        {[-0.13, 0.13].map((z) => <mesh key={z} position={[0.76, 0.2, z]}><boxGeometry args={[0.23, 0.52, 0.045]} /><meshStandardMaterial color={shine('pads', '#d8ad76')} roughness={0.82} /></mesh>)}
      </group>
    </group>
  </group>;
}

export default function VF3BrakeExperience() {
  const controls = useRef<React.ComponentRef<typeof OrbitControls>>(null);
  const [selected, setSelected] = useState<BrakePart>('disc');
  const [xray, setXray] = useState(true);
  const [exploded, setExploded] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const current = layers.find((layer) => layer.id === selected)!;
  return <div className="v3d-brake">
    <aside className="v3d-brake__information">
      <h3>Khám phá phanh trước</h3>
      <p className="v3d-brake__lead">Chạm vào từng bộ phận hoặc xoay mô hình để xem cách phanh đĩa hoạt động.</p>
      <dl className="v3d-brake__fact"><dt>Trang bị VF 3</dt><dd>Phanh đĩa, calip nổi</dd></dl>
      <div className="v3d-brake__layers" role="group" aria-label="Các bộ phận phanh">
        {layers.map((layer) => <button key={layer.id} type="button" aria-pressed={selected === layer.id} onClick={() => setSelected(layer.id)}>{layer.name}</button>)}
      </div>
      <div className="v3d-brake__detail" aria-live="polite"><strong>{current.name}</strong><p>{current.detail}</p></div>
      <p className="v3d-brake__disclaimer">Hình học và kích thước bộ phận là minh họa, không phải bản vẽ kỹ thuật của VinFast. Loại phanh theo <a href="https://shop.vinfastauto.com/on/demandware.static/-/Sites-app_vinfast_vn-Library/default/dwf19bf2a1/Document/VF3_Brochure_RGB_T42025.pdf" target="_blank" rel="noreferrer">brochure VF 3 chính thức</a>.</p>
    </aside>
    <div className={`v3d-brake__viewer${expanded ? ' is-expanded' : ''}`}>
      <div className="v3d-brake__canvas" aria-label="Mô hình ba chiều mô phỏng cụm phanh trước VF 3">
        <Canvas camera={{ position: [2.2, 1.4, 5.6], fov: 42 }} dpr={[1, 1.5]} gl={{ antialias: true, powerPreference: 'high-performance' }}>
          <color attach="background" args={['#e7ecf2']} />
          <ambientLight intensity={1.7} />
          <directionalLight position={[3, 5, 7]} intensity={2.2} />
          <directionalLight position={[-4, 2, -3]} intensity={0.7} />
          <BrakeModel selected={selected} exploded={exploded} xray={xray} onSelect={setSelected} />
          <OrbitControls ref={controls} enablePan={false} minDistance={3} maxDistance={9} minPolarAngle={0.15} maxPolarAngle={Math.PI - 0.15} />
        </Canvas>
      </div>
      <div className="v3d-brake__tools" role="group" aria-label="Điều khiển mô hình phanh">
        <button type="button" aria-pressed={xray} onClick={() => setXray((value) => !value)}>{xray ? 'Hiện bánh' : 'Xuyên thấu bánh'}</button>
        <button type="button" aria-pressed={exploded} onClick={() => setExploded((value) => !value)}>{exploded ? 'Ghép bộ phận' : 'Tách lớp'}</button>
        <button type="button" onClick={() => controls.current?.reset()}>Đặt lại góc</button>
        <button type="button" onClick={() => setExpanded((value) => !value)}>{expanded ? 'Thu nhỏ' : 'Toàn màn hình'}</button>
      </div>
    </div>
  </div>;
}

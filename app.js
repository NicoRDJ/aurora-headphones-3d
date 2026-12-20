import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const canvas = document.getElementById('stage');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
const scene = new THREE.Scene();
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 100);
camera.position.set(0, 0, 13);

const shell = new THREE.MeshPhysicalMaterial({ color: '#1d2330', metalness: 0.55, roughness: 0.32, clearcoat: 1 });
const foam = new THREE.MeshStandardMaterial({ color: '#15171d', roughness: 0.9 });
const chrome = new THREE.MeshStandardMaterial({ color: '#cfd6e4', metalness: 1, roughness: 0.18 });

const model = new THREE.Group();
const band = new THREE.Mesh(new THREE.TorusGeometry(2.15, 0.16, 24, 120, Math.PI), shell);
const pad = new THREE.Mesh(new THREE.TorusGeometry(2.0, 0.2, 24, 80, Math.PI * 0.55), foam);
pad.rotation.z = Math.PI * 0.225;
model.add(band, pad);

for (const side of [-1, 1]) {
  const cup = new THREE.Group();
  const profile = [[0, -0.45], [0.8, -0.45], [1.05, -0.32], [1.12, 0], [1.05, 0.3], [0.85, 0.42], [0, 0.46]].map(p => new THREE.Vector2(p[0], p[1]));
  const body = new THREE.Mesh(new THREE.LatheGeometry(profile, 72), shell);
  body.rotation.z = -side * Math.PI / 2;
  const cushion = new THREE.Mesh(new THREE.TorusGeometry(0.78, 0.3, 32, 72), foam);
  cushion.rotation.y = Math.PI / 2; cushion.position.x = -side * 0.55;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.035, 16, 72), chrome);
  ring.rotation.y = Math.PI / 2; ring.position.x = side * 0.47;
  cup.add(body, cushion, ring);
  cup.scale.set(1, 1.15, 0.95);
  cup.position.set(side * 2.15, -0.95, 0);
  const arm = new THREE.Mesh(new RoundedBoxGeometry(0.14, 1.1, 0.34, 4, 0.06), chrome);
  arm.position.set(side * 2.15, -0.1, 0);
  model.add(cup, arm);
}
model.position.y = -0.2;
const pivot = new THREE.Group(); pivot.add(model); scene.add(pivot);
const key = new THREE.DirectionalLight('#9db8ff', 2); key.position.set(-4, 5, 6); scene.add(key);

const tint = new THREE.Color('#1d2330');
const rings = [0, 1, 2].map(i => { const r = new THREE.Mesh(new THREE.TorusGeometry(2.6, 0.012, 8, 160), new THREE.MeshBasicMaterial({ color: '#8fb4ff', transparent: true })); r.userData.offset = i / 3; pivot.add(r); r.position.z = -1.4; return r; });
document.querySelectorAll('.swatches button').forEach(b => {
  b.style.background = b.dataset.c;
  b.onclick = () => {
    tint.set(b.dataset.c);
    document.querySelector('.swatches .on').classList.remove('on'); b.classList.add('on');
    document.getElementById('cname').textContent = b.dataset.n;
  };
});
document.getElementById('add').onclick = e => { e.target.textContent = 'Added to bag ✓'; };

let base = 1;
function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  const wide = innerWidth > 700;
  pivot.position.set(wide ? 2.6 : 0, wide ? 0 : 1.4, 0);
  base = wide ? 1 : 0.6;
}
addEventListener('resize', resize); resize();

renderer.setAnimationLoop(t => {
  const p = scrollY / Math.max(1, document.body.scrollHeight - innerHeight);
  const e = 1 - Math.pow(1 - Math.min(1, Math.max(0, (t - 500) / 1800)), 3);
  pivot.scale.setScalar(base * (0.45 + 0.55 * e));
  shell.color.lerp(tint, 0.08);
  rings.forEach(r => { const k = (t / 3600 + r.userData.offset) % 1; r.scale.setScalar(0.7 + k * 0.9); r.material.opacity = (1 - k) * 0.35 * e; });
  pivot.rotation.y = (1 - e) * -3 - 0.55 + p * Math.PI * 2 + Math.sin(t / 2400) * 0.12;
  pivot.rotation.x = 0.1 + Math.sin(p * Math.PI) * 0.35;
  renderer.render(scene, camera);
});

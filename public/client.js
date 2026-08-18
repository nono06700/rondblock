// ============================================================
// RondCraft - Client de jeu (Three.js + Socket.io)
// ============================================================

import * as THREE from 'three';
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js';

// --- Doit rester identique a heightAt() dans server.js --------
const WORLD_HALF = 16;
function heightAt(x, z) {
  const h = 3 + Math.sin(x * 0.3) * 1.5 + Math.cos(z * 0.3) * 1.5 + Math.sin((x + z) * 0.15);
  return Math.max(1, Math.round(h));
}

// --- Scene / camera / rendu ------------------------------------
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x87ceeb);
scene.fog = new THREE.Fog(0x87ceeb, 25, 70);

const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
document.body.appendChild(renderer.domElement);

scene.add(new THREE.HemisphereLight(0xffffff, 0x445544, 1.1));
const sun = new THREE.DirectionalLight(0xffffff, 1);
sun.position.set(30, 50, 20);
sun.castShadow = true;
scene.add(sun);

// --- Controles FPS -----------------------------------------------
const controls = new PointerLockControls(camera, document.body);
scene.add(controls.getObject());
controls.getObject().position.set(0, 12, 0);

document.addEventListener('click', () => {
  if (document.getElementById('chatinput').style.display !== 'block') {
    controls.lock();
  }
});

// --- Blocs : des rondins (spheres) a la place des cubes ----------
const blockGeo = new THREE.IcosahedronGeometry(0.5, 1);
const materials = [
  new THREE.MeshStandardMaterial({ color: 0x4caf50 }), // 0 = herbe
  new THREE.MeshStandardMaterial({ color: 0x8d6e63 }), // 1 = terre
  new THREE.MeshStandardMaterial({ color: 0x9e9e9e })  // 2 = pierre
];

const blocks = new Map(); // "x,y,z" -> mesh
const keyOf = (x, y, z) => `${x},${y},${z}`;

function addBlock(x, y, z, type) {
  const k = keyOf(x, y, z);
  if (blocks.has(k)) return;
  const mesh = new THREE.Mesh(blockGeo, materials[type] ?? materials[0]);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.userData = { x, y, z };
  scene.add(mesh);
  blocks.set(k, mesh);
}

function removeBlock(x, y, z) {
  const k = keyOf(x, y, z);
  const mesh = blocks.get(k);
  if (mesh) {
    scene.remove(mesh);
    blocks.delete(k);
  }
}

function generateTerrain(modificationsMap) {
  for (let x = -WORLD_HALF; x < WORLD_HALF; x++) {
    for (let z = -WORLD_HALF; z < WORLD_HALF; z++) {
      const h = heightAt(x, z);
      for (let y = 0; y <= h; y++) {
        const mod = modificationsMap.get(keyOf(x, y, z));
        if (mod && mod.action === 'removed') continue;
        const type = y === h ? 0 : y > h - 2 ? 1 : 2;
        addBlock(x, y, z, type);
      }
    }
  }
  // blocs poses par des joueurs en plus du terrain de base
  for (const [k, mod] of modificationsMap.entries()) {
    if (mod.action === 'placed' && !blocks.has(k)) {
      const [x, y, z] = k.split(',').map(Number);
      addBlock(x, y, z, mod.blockType ?? 0);
    }
  }
}

// --- Autres joueurs ------------------------------------------------
const otherPlayers = new Map(); // id -> { mesh, health, name }

function makePlayerMesh(color) {
  const group = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.35, 1, 4, 8),
    new THREE.MeshStandardMaterial({ color })
  );
  body.position.y = 0.9;
  body.castShadow = true;
  group.add(body);
  return group;
}

function spawnOtherPlayer(p) {
  const mesh = makePlayerMesh(p.color);
  mesh.position.set(p.x, p.y, p.z);
  scene.add(mesh);
  otherPlayers.set(p.id, { mesh, health: p.health, name: p.name });
}

// --- Reseau ----------------------------------------------------------
const socket = io();
let myId = null;
let myHealth = 100;

const playerName = prompt('Choisis ton pseudo :', 'Joueur' + Math.floor(Math.random() * 1000)) || 'Joueur';

socket.on('connect', () => socket.emit('join', playerName));

socket.on('init', (data) => {
  myId = data.id;
  generateTerrain(new Map(data.modifications));
  data.players.forEach((p) => { if (p.id !== myId) spawnOtherPlayer(p); });
});

socket.on('playerJoined', (p) => { if (p.id !== myId) spawnOtherPlayer(p); });

socket.on('playerMoved', (d) => {
  const op = otherPlayers.get(d.id);
  if (op) {
    op.mesh.position.set(d.x, d.y, d.z);
    op.mesh.rotation.y = d.ry;
  }
});

socket.on('playerLeft', (id) => {
  const op = otherPlayers.get(id);
  if (op) { scene.remove(op.mesh); otherPlayers.delete(id); }
});

socket.on('blockChanged', (d) => {
  if (d.action === 'removed') removeBlock(d.x, d.y, d.z);
  else addBlock(d.x, d.y, d.z, d.blockType ?? 0);
});

socket.on('healthUpdate', (d) => {
  if (d.id === myId) { myHealth = d.health; updateHealthUI(); }
  else {
    const op = otherPlayers.get(d.id);
    if (op) op.health = d.health;
  }
});

socket.on('respawn', (d) => {
  if (d.id === myId) {
    controls.getObject().position.set(d.x, d.y, d.z);
    myHealth = d.health;
    updateHealthUI();
  } else {
    const op = otherPlayers.get(d.id);
    if (op) op.mesh.position.set(d.x, d.y, d.z);
  }
});

socket.on('chat', (d) => addChatLine(`${d.name}: ${d.msg}`));

// --- Deplacement -------------------------------------------------------
const move = { forward: false, backward: false, left: false, right: false };
let velocityY = 0;
let onGround = false;
let tool = 'pickaxe';

document.addEventListener('keydown', (e) => {
  switch (e.code) {
    case 'KeyW': case 'ArrowUp': move.forward = true; break;
    case 'KeyS': case 'ArrowDown': move.backward = true; break;
    case 'KeyA': case 'ArrowLeft': move.left = true; break;
    case 'KeyD': case 'ArrowRight': move.right = true; break;
    case 'Space': if (onGround) { velocityY = 6.2; onGround = false; } break;
    case 'Digit1': tool = 'pickaxe'; updateToolUI(); break;
    case 'Digit2': tool = 'sword'; updateToolUI(); break;
    case 'Enter': openChatInput(); break;
  }
});
document.addEventListener('keyup', (e) => {
  switch (e.code) {
    case 'KeyW': case 'ArrowUp': move.forward = false; break;
    case 'KeyS': case 'ArrowDown': move.backward = false; break;
    case 'KeyA': case 'ArrowLeft': move.left = false; break;
    case 'KeyD': case 'ArrowRight': move.right = false; break;
  }
});

// --- Minage / construction / combat -------------------------------------
const raycaster = new THREE.Raycaster();
const centerVec = new THREE.Vector2(0, 0);

document.addEventListener('mousedown', (e) => {
  if (!controls.isLocked) return;
  raycaster.setFromCamera(centerVec, camera);

  if (e.button === 0) {
    if (tool === 'sword') {
      const meshes = Array.from(otherPlayers.values()).map((o) => o.mesh);
      const hits = raycaster.intersectObjects(meshes, true);
      if (hits.length > 0 && hits[0].distance < 4) {
        let hitGroup = hits[0].object;
        while (hitGroup.parent && !Array.from(otherPlayers.values()).some((o) => o.mesh === hitGroup)) {
          hitGroup = hitGroup.parent;
        }
        for (const [id, op] of otherPlayers.entries()) {
          if (op.mesh === hitGroup) { socket.emit('attack', { targetId: id }); break; }
        }
      }
    } else {
      const hits = raycaster.intersectObjects(Array.from(blocks.values()));
      if (hits.length > 0 && hits[0].distance < 6) {
        const { x, y, z } = hits[0].object.userData;
        socket.emit('mine', { x, y, z });
        removeBlock(x, y, z);
      }
    }
  } else if (e.button === 2) {
    const hits = raycaster.intersectObjects(Array.from(blocks.values()));
    if (hits.length > 0 && hits[0].distance < 6) {
      const n = hits[0].face.normal;
      const pos = hits[0].object.userData;
      const nx = pos.x + Math.round(n.x);
      const ny = pos.y + Math.round(n.y);
      const nz = pos.z + Math.round(n.z);
      socket.emit('place', { x: nx, y: ny, z: nz, blockType: 1 });
      addBlock(nx, ny, nz, 1);
    }
  }
});
document.addEventListener('contextmenu', (e) => e.preventDefault());

// --- Boucle de jeu --------------------------------------------------------
const clock = new THREE.Clock();
let lastSent = 0;

function animate() {
  requestAnimationFrame(animate);
  const delta = Math.min(clock.getDelta(), 0.1);
  const speed = 5;

  const forwardAmount = (Number(move.forward) - Number(move.backward)) * speed * delta;
  const rightAmount = (Number(move.right) - Number(move.left)) * speed * delta;
  controls.moveForward(forwardAmount);
  controls.moveRight(rightAmount);

  velocityY -= 16 * delta;
  const obj = controls.getObject();
  obj.position.y += velocityY * delta;

  const groundH = heightAt(Math.round(obj.position.x), Math.round(obj.position.z)) + 1.7;
  if (obj.position.y <= groundH) {
    obj.position.y = groundH;
    velocityY = 0;
    onGround = true;
  }

  const now = performance.now();
  if (now - lastSent > 66) {
    lastSent = now;
    socket.emit('move', { x: obj.position.x, y: obj.position.y, z: obj.position.z, ry: camera.rotation.y });
  }

  renderer.render(scene, camera);
}
animate();

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// --- UI ----------------------------------------------------------------
function updateHealthUI() {
  document.getElementById('health').textContent = `❤️ ${myHealth}`;
}
function updateToolUI() {
  document.getElementById('tool').textContent = tool === 'pickaxe' ? '⛏️ Pioche' : '⚔️ Epee';
}
function addChatLine(text) {
  const box = document.getElementById('chatlog');
  const p = document.createElement('div');
  p.textContent = text;
  box.appendChild(p);
  box.scrollTop = box.scrollHeight;
  while (box.children.length > 8) box.removeChild(box.firstChild);
}
function openChatInput() {
  const input = document.getElementById('chatinput');
  controls.unlock();
  input.style.display = 'block';
  input.focus();
  input.onkeydown = (e) => {
    if (e.key === 'Enter') {
      if (input.value.trim()) socket.emit('chat', input.value.trim());
      input.value = '';
      input.style.display = 'none';
      input.blur();
    }
  };
}
updateToolUI();
updateHealthUI();

// ============================================================
// RondCraft - Serveur multijoueur temps reel
// Gere : le monde partage (blocs = rondins), les joueurs connectes,
// le minage/la construction et le combat.
// ============================================================

const express = require('express');
const http = require('http');
const path = require('path');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });

app.use(express.static(path.join(__dirname, 'public')));

// --- Generation du terrain -----------------------------------
// IMPORTANT : cette fonction doit rester IDENTIQUE a celle du
// fichier public/client.js, sinon le monde du serveur et celui
// affiche chez les joueurs ne correspondront plus.
const WORLD_HALF = 16; // le monde va de -16 a 15 sur X et Z

function heightAt(x, z) {
  const h = 3 + Math.sin(x * 0.3) * 1.5 + Math.cos(z * 0.3) * 1.5 + Math.sin((x + z) * 0.15);
  return Math.max(1, Math.round(h));
}

// Modifications apportees au monde de base (blocs casses/poses)
// cle "x,y,z" -> { action: 'removed' } | { action: 'placed', blockType }
const modifications = new Map();
function keyOf(x, y, z) {
  return `${x},${y},${z}`;
}

// Joueurs connectes : id -> { id, name, x, y, z, ry, health, color }
const players = new Map();

function randomSpawn() {
  const x = Math.floor(Math.random() * (WORLD_HALF * 2 - 4)) - (WORLD_HALF - 2);
  const z = Math.floor(Math.random() * (WORLD_HALF * 2 - 4)) - (WORLD_HALF - 2);
  return { x, y: heightAt(x, z) + 2, z };
}

io.on('connection', (socket) => {
  console.log('Connexion :', socket.id);

  socket.on('join', (name) => {
    const spawn = randomSpawn();
    const player = {
      id: socket.id,
      name: String(name || 'Joueur').slice(0, 16),
      x: spawn.x,
      y: spawn.y,
      z: spawn.z,
      ry: 0,
      health: 100,
      color: Math.floor(Math.random() * 0xffffff)
    };
    players.set(socket.id, player);

    // Envoie au nouveau joueur l'etat complet du monde
    socket.emit('init', {
      id: socket.id,
      worldHalf: WORLD_HALF,
      modifications: Array.from(modifications.entries()),
      players: Array.from(players.values())
    });

    socket.broadcast.emit('playerJoined', player);
  });

  socket.on('move', (data) => {
    const p = players.get(socket.id);
    if (!p) return;
    if (typeof data.x !== 'number' || typeof data.y !== 'number' || typeof data.z !== 'number') return;
    p.x = data.x;
    p.y = data.y;
    p.z = data.z;
    p.ry = data.ry || 0;
    socket.broadcast.emit('playerMoved', { id: socket.id, x: p.x, y: p.y, z: p.z, ry: p.ry });
  });

  socket.on('mine', ({ x, y, z }) => {
    if (![x, y, z].every(Number.isInteger)) return;
    modifications.set(keyOf(x, y, z), { action: 'removed' });
    io.emit('blockChanged', { x, y, z, action: 'removed' });
  });

  socket.on('place', ({ x, y, z, blockType }) => {
    if (![x, y, z].every(Number.isInteger)) return;
    modifications.set(keyOf(x, y, z), { action: 'placed', blockType: blockType || 0 });
    io.emit('blockChanged', { x, y, z, action: 'placed', blockType: blockType || 0 });
  });

  socket.on('attack', ({ targetId }) => {
    const attacker = players.get(socket.id);
    const target = players.get(targetId);
    if (!attacker || !target) return;

    const dx = attacker.x - target.x;
    const dy = attacker.y - target.y;
    const dz = attacker.z - target.z;
    const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (dist > 4) return; // portee max de l'epee

    target.health = Math.max(0, target.health - 15);
    io.emit('healthUpdate', { id: target.id, health: target.health });

    if (target.health === 0) {
      const spawn = randomSpawn();
      target.health = 100;
      target.x = spawn.x;
      target.y = spawn.y;
      target.z = spawn.z;
      io.emit('respawn', { id: target.id, x: target.x, y: target.y, z: target.z, health: 100 });
    }
  });

  socket.on('chat', (msg) => {
    const p = players.get(socket.id);
    if (!p) return;
    io.emit('chat', { name: p.name, msg: String(msg).slice(0, 200) });
  });

  socket.on('disconnect', () => {
    players.delete(socket.id);
    io.emit('playerLeft', socket.id);
    console.log('Deconnexion :', socket.id);
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`RondCraft en ecoute sur le port ${PORT}`);
});

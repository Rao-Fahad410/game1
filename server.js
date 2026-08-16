// Ridge Runner 3D — real-time multiplayer server
// Rooms are just codes in memory. Each client runs its own physics
// (client-authoritative) and streams its position ~12x/sec; the server
// relays that to everyone else in the room and tracks finish order.
// Good enough for racing with friends. Not hardened against cheating —
// don't expose this to the public internet for a competitive product.

const express = require('express');
const http = require('http');
const path = require('path');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });

app.use(express.static(path.join(__dirname, 'public')));

const MAX_PLAYERS = 8;
const COUNTDOWN_MS = 3400;
const ROOMS = Object.create(null); // code -> room

function newRoom(){
  return { players: new Map(), hostId: null, phase: 'lobby', finishOrder: [] };
}

function roomSummary(room){
  return {
    hostId: room.hostId,
    phase: room.phase,
    players: [...room.players.values()].map(p => ({
      id: p.id, name: p.name, driverId: p.driverId, ready: p.ready
    })),
  };
}

function cleanRoomCode(raw){
  return (raw || '').toString().trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6) || 'PUBLIC';
}

io.on('connection', (socket) => {
  let currentRoom = null;

  socket.on('join_room', ({ room, name, driverId } = {}) => {
    const code = cleanRoomCode(room);
    const cleanName = (name || 'Racer').toString().trim().slice(0, 16) || 'Racer';
    const cleanDriver = (driverId || 'rosa').toString().slice(0, 20);

    if (!ROOMS[code]) ROOMS[code] = newRoom();
    const r = ROOMS[code];

    if (r.phase === 'racing' || r.phase === 'countdown') {
      socket.emit('join_error', 'That room is mid-race. Wait for it to finish or use a different code.');
      return;
    }
    if (r.players.size >= MAX_PLAYERS) {
      socket.emit('join_error', 'That room is full (8 players max).');
      return;
    }

    currentRoom = code;
    socket.join(code);
    r.players.set(socket.id, {
      id: socket.id, name: cleanName, driverId: cleanDriver,
      ready: false, finishTime: null,
    });
    if (!r.hostId) r.hostId = socket.id;

    socket.emit('joined', { room: code, you: socket.id });
    io.to(code).emit('room_state', roomSummary(r));
  });

  socket.on('set_ready', (ready) => {
    const r = ROOMS[currentRoom]; if (!r) return;
    const p = r.players.get(socket.id); if (!p) return;
    p.ready = !!ready;
    io.to(currentRoom).emit('room_state', roomSummary(r));
  });

  socket.on('set_driver', (driverId) => {
    const r = ROOMS[currentRoom]; if (!r) return;
    const p = r.players.get(socket.id); if (!p) return;
    p.driverId = (driverId || 'rosa').toString().slice(0, 20);
    io.to(currentRoom).emit('room_state', roomSummary(r));
  });

  socket.on('start_race', () => {
    const r = ROOMS[currentRoom]; if (!r) return;
    if (socket.id !== r.hostId) return;
    const players = [...r.players.values()];
    if (players.length < 1 || !players.every(p => p.ready)) return;

    r.phase = 'countdown';
    r.finishOrder = [];
    players.forEach(p => { p.finishTime = null; });

    io.to(currentRoom).emit('race_starting', {
      countdownMs: COUNTDOWN_MS,
      players: players.map((p, i) => ({ id: p.id, name: p.name, driverId: p.driverId, slot: i })),
    });

    setTimeout(() => {
      const room = ROOMS[currentRoom];
      if (!room) return;
      room.phase = 'racing';
      io.to(currentRoom).emit('race_start', { startTime: Date.now() });
    }, COUNTDOWN_MS);
  });

  socket.on('state', (s) => {
    const r = ROOMS[currentRoom]; if (!r || r.phase !== 'racing') return;
    if (!r.players.has(socket.id)) return;
    socket.to(currentRoom).emit('opponent_state', Object.assign({ id: socket.id }, s));
  });

  socket.on('finished', ({ time } = {}) => {
    const r = ROOMS[currentRoom]; if (!r || r.phase !== 'racing') return;
    const p = r.players.get(socket.id); if (!p || p.finishTime != null) return;
    p.finishTime = typeof time === 'number' ? time : null;
    r.finishOrder.push({ id: socket.id, name: p.name, driverId: p.driverId, time: p.finishTime });

    io.to(currentRoom).emit('player_finished', {
      id: socket.id, name: p.name, time: p.finishTime, place: r.finishOrder.length,
    });

    const allDone = [...r.players.values()].every(pp => pp.finishTime != null);
    if (allDone) {
      r.phase = 'finished';
      io.to(currentRoom).emit('race_over', { standings: r.finishOrder });
    }
  });

  socket.on('request_rematch', () => {
    const r = ROOMS[currentRoom]; if (!r) return;
    r.phase = 'lobby';
    r.players.forEach(p => { p.ready = false; p.finishTime = null; });
    io.to(currentRoom).emit('room_state', roomSummary(r));
  });

  socket.on('leave_room', () => cleanup());
  socket.on('disconnect', () => cleanup());

  function cleanup(){
    if (!currentRoom || !ROOMS[currentRoom]) return;
    const r = ROOMS[currentRoom];
    r.players.delete(socket.id);
    socket.to(currentRoom).emit('opponent_left', { id: socket.id });
    if (r.players.size === 0) {
      delete ROOMS[currentRoom];
    } else {
      if (r.hostId === socket.id) r.hostId = [...r.players.keys()][0];
      io.to(currentRoom).emit('room_state', roomSummary(r));
    }
    currentRoom = null;
  }
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log('Ridge Runner 3D listening on port ' + PORT));

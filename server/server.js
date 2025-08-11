// server/server.js
const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = socketIo(server, {
  cors: {
    origin: "http://localhost:3000", // Your React app
    methods: ["GET", "POST"]
  }
});

// In-memory room storage (use Redis or DB in production)
const rooms = new Map();

// Generate unique room code
const generateRoomCode = () => {
  return Math.random().toString(36).substring(2, 8).toUpperCase();
};

io.on('connection', (socket) => {
  console.log('Player connected:', socket.id);

  // Create Room
  socket.on('createRoom', () => {
    const roomCode = generateRoomCode();
    rooms.set(roomCode, {
      players: [],
      gameState: {
        players: [
          { id: 1, name: 'Player 1', cards: [], points: 0, isDealer: false, optedOut: false, rings: { gold: 0, platinum: 0 } },
          { id: 2, name: 'Player 2', cards: [], points: 0, isDealer: false, optedOut: false, rings: { gold: 0, platinum: 0 } },
          { id: 3, name: 'Player 3', cards: [], points: 0, isDealer: false, optedOut: false, rings: { gold: 0, platinum: 0 } },
          { id: 4, name: 'Player 4', cards: [], points: 0, isDealer: false, optedOut: false, rings: { gold: 0, platinum: 0 } }
        ],
        gameState: 'setup',
        message: 'Waiting for players...'
      },
      host: socket.id,
      playerSockets: {} // socket.id → player id
    });

    socket.join(roomCode);
    rooms.get(roomCode).players.push(socket.id);
    rooms.get(roomCode).playerSockets[socket.id] = 1; // Assign Player 1

    socket.emit('roomCreated', roomCode);
    io.to(roomCode).emit('gameUpdate', rooms.get(roomCode).gameState);
  });

  // Join Room
  socket.on('joinRoom', ({ roomCode, playerName }) => {
    if (!rooms.has(roomCode)) {
      socket.emit('error', 'Room not found');
      return;
    }

    const room = rooms.get(roomCode);
    const availablePlayerId = [1, 2, 3, 4].find(id =>
      !Object.values(room.playerSockets).includes(id)
    );

    if (!availablePlayerId) {
      socket.emit('error', 'Room full');
      return;
    }

    socket.join(roomCode);
    room.players.push(socket.id);
    room.playerSockets[socket.id] = availablePlayerId;

    // Update player name
    room.gameState.players[availablePlayerId - 1].name = playerName;

    socket.emit('joinedRoom', { roomCode, playerId: availablePlayerId });
    io.to(roomCode).emit('gameUpdate', room.gameState);
  });

  // Handle Game Actions
  socket.on('gameAction', ({ roomCode, action }) => {
    if (!rooms.has(roomCode)) return;

    const room = rooms.get(roomCode);

    // Validate player ownership
    const playerId = room.playerSockets[socket.id];
    if (!playerId) return;

    // Apply action (you can expand this reducer-style)
    const gameState = room.gameState;

    // Broadcast to all
    io.to(roomCode).emit('gameUpdate', gameState);
  });

  // Disconnect
  socket.on('disconnect', () => {
    for (let [roomCode, room] of rooms) {
      if (room.players.includes(socket.id)) {
        room.players = room.players.filter(id => id !== socket.id);
        delete room.playerSockets[socket.id];

        if (room.players.length === 0) {
          rooms.delete(roomCode);
        } else {
          io.to(roomCode).emit('playerLeft');
        }
      }
    }
    console.log('Player disconnected:', socket.id);
  });
});

// Static files (optional for hosting)
app.use(express.static(path.join(__dirname, 'public')));

const PORT = process.env.PORT || 5000;
server.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});

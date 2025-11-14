const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const path = require("path");

const PORT = process.env.PORT || 3000;

const app = express();
const server = http.createServer(app);
const io = new Server(server);

// ------------------- BACKEND MULTIPLAYER -------------------

let rooms = {};

function getAvailableRoom() {
  for (let r in rooms) {
    if (Object.keys(rooms[r].players).length < rooms[r].maxPlayers) {
      return r;
    }
  }
  let roomId = "room_" + Math.random().toString(36).substr(2, 8);
  rooms[roomId] = { players: {}, maxPlayers: 6 };
  return roomId;
}

io.on("connection", (socket) => {
  console.log("Player:", socket.id);

  const roomId = getAvailableRoom();
  socket.join(roomId);

  rooms[roomId].players[socket.id] = {
    x: 200,
    y: 200,
    hp: 100,
  };

  socket.emit("connected", { roomId, id: socket.id });
  io.to(roomId).emit("update", rooms[roomId].players);

  socket.on("move", (pos) => {
    if (!rooms[roomId]) return;
    rooms[roomId].players[socket.id].x = pos.x;
    rooms[roomId].players[socket.id].y = pos.y;
    io.to(roomId).emit("update", rooms[roomId].players);
  });

  socket.on("shoot", (shot) => {
    io.to(roomId).emit("shoot", { shooter: socket.id, ...shot });
  });

  socket.on("disconnect", () => {
    console.log("Saiu:", socket.id);
    if (!rooms[roomId]) return;

    delete rooms[roomId].players[socket.id];

    if (Object.keys(rooms[roomId].players).length === 0) {
      delete rooms[roomId];
    } else {
      io.to(roomId).emit("update", rooms[roomId].players);
    }
  });
});

// ------------------- FRONTEND HTML SERVIDO PELO BACKEND -------------------

app.get("/", (req, res) => {
  res.send(`
<!DOCTYPE html>
<html>
<head>
<title>Tiro Multiplayer</title>
<style>
  body { margin: 0; background: #111; overflow: hidden; }
  canvas { background: #1d1d1d; display: block; margin: 0 auto; }
</style>
</head>
<body>
<canvas id="game" width="800" height="500"></canvas>

<script src="/socket.io/socket.io.js"></script>
<script>
const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");

const socket = io();

let myId = null;
let players = {};
let x = 200, y = 200;
let speed = 4;

// Recebe conexão inicial
socket.on("connected", data => {
  myId = data.id;
});

// Atualiza jogadores
socket.on("update", data => {
  players = data;
});

// Recebe tiros
socket.on("shoot", shot => {
  ctx.fillStyle = "yellow";
  ctx.fillRect(shot.x, shot.y, 6, 6);
});

// Movimento teclado
let keys = {};
document.addEventListener("keydown", e => keys[e.key] = true);
document.addEventListener("keyup", e => keys[e.key] = false);

function loop() {
  if (keys["w"]) y -= speed;
  if (keys["s"]) y += speed;
  if (keys["a"]) x -= speed;
  if (keys["d"]) x += speed;

  socket.emit("move", { x, y });

  ctx.clearRect(0, 0, canvas.width, canvas.height);

  for (let id in players) {
    let p = players[id];
    ctx.fillStyle = id === myId ? "cyan" : "red";
    ctx.fillRect(p.x, p.y, 20, 20);
  }

  requestAnimationFrame(loop);
}

// Atirar com clique
canvas.addEventListener("click", (e) => {
  const rect = canvas.getBoundingClientRect();
  let mx = e.clientX - rect.left;
  let my = e.clientY - rect.top;

  socket.emit("shoot", { x: mx, y: my });
});

loop();
</script>
</body>
</html>
  `);
});

server.listen(PORT, () => console.log("Servidor ON na porta", PORT));

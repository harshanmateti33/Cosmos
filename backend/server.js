const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const cors = require("cors");

const app = express();
app.use(cors());

const server = http.createServer(app);

const io = new Server(server, {
  cors: { origin: "*" }
});

let users = {};
const RADIUS = 150; // Radius for connections

function getRandomColor() {
  const colors = ['#EF4444', '#3B82F6', '#10B981', '#F59E0B', '#8B5CF6', '#EC4899', '#14B8A6'];
  return colors[Math.floor(Math.random() * colors.length)];
}

// 🔥 Proximity logic
function checkProximity() {
  let connections = {};
  let ids = Object.keys(users);
  
  ids.forEach(id => { connections[id] = []; });

  for (let i = 0; i < ids.length; i++) {
    for (let j = i + 1; j < ids.length; j++) {
      let u1 = users[ids[i]];
      let u2 = users[ids[j]];

      let dist = Math.sqrt(
        (u1.x - u2.x) ** 2 + (u1.y - u2.y) ** 2
      );

      if (dist < RADIUS) {
        connections[ids[i]].push(ids[j]);
        connections[ids[j]].push(ids[i]);
      }
    }
  }

  ids.forEach(id => {
    if(users[id]) {
      users[id].connections = connections[id];
    }
  });

  io.emit("connections", connections);
}

setInterval(checkProximity, 100);

io.on("connection", (socket) => {
  console.log("Socket connected:", socket.id);

  // New Event: Wait for User to submit Name/Permissions before putting them in the map
  socket.on("joinSpace", ({ username }) => {
     console.log("User Joined Space:", username, "[ID:", socket.id, "]");
     
     users[socket.id] = { 
        userId: socket.id,
        username: username || "Guest",
        x: Math.floor(Math.random() * 200) + 300, // DSA Area approx X
        y: Math.floor(Math.random() * 200) + 1400, // DSA Area approx Y 
        color: getRandomColor(),
        connections: []
      };

      io.emit("updateUsers", users);
  });

  socket.on("move", (pos) => {
    if (users[socket.id]) {
      users[socket.id].x = pos.x;
      users[socket.id].y = pos.y;
      io.emit("updateUsers", users);
    }
  });
  
  // Broadcast message to all users in proximity
  socket.on("sendMessage", ({ message }) => {
    const nearbyUsers = users[socket.id]?.connections || [];
    
    nearbyUsers.forEach(targetId => {
      io.to(targetId).emit("receiveMessage", {
        from: socket.id,
        color: users[socket.id]?.color,
        message,
        isSelf: false
      });
    });
    
    socket.emit("receiveMessage", {
        from: socket.id,
        color: users[socket.id]?.color,
        message,
        isSelf: true
    });
  });

  // Direct Message signaling
  socket.on("sendDirectMessage", ({ to, message }) => {
      // Send to recipient
      io.to(to).emit("receiveDirectMessage", {
          from: socket.id,
          message,
          timestamp: new Date().toISOString()
      });
      // Acknowledge back to sender
      socket.emit("receiveDirectMessage", {
          from: socket.id,
          to,
          message,
          timestamp: new Date().toISOString()
      });
  });

  // Broker WebRTC signaling
  socket.on("webrtc_signal", ({ to, type, payload }) => {
    io.to(to).emit("webrtc_signal", {
      from: socket.id,
      type,
      payload
    });
  });

  socket.on("disconnect", () => {
    console.log("Socket disconnected:", socket.id);
    if (users[socket.id]) {
        delete users[socket.id];
        io.emit("updateUsers", users);
    }
  });

  // Global Video Call Teleport
  socket.on("forceGlobalMeeting", () => {
     // Dev Club coordinates (approximate center/right side)
     io.emit("teleportToDevClub", { x: 2500, y: 1500 });
  });
});

server.listen(5000, () => {
  console.log("Server running on port 5000");
});
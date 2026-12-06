const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const cors = require('cors');

const app = express();
const server = http.createServer(app);
const io = socketIo(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"]
  }
});

app.use(cors());
app.use(express.json());

// Store connected devices
const devices = {
  phone: null,
  dashboard: null
};

// Phone state
let phoneState = {
  battery: 0,
  isPlaying: false,
  currentTrack: null,
  calls: [],
  sms: [],
  notifications: []
};

io.on('connection', (socket) => {
  console.log('New connection:', socket.id);

  // Device registration
  socket.on('register', (data) => {
    const { type, deviceName } = data;
    console.log(`Device registered: ${type} - ${deviceName}`);

    if (type === 'phone') {
      devices.phone = socket.id;
      socket.emit('registered', { success: true, type: 'phone' });
      
      // Send current state to dashboard if connected
      if (devices.dashboard) {
        io.to(devices.dashboard).emit('phone-connected', { connected: true });
      }
    } else if (type === 'dashboard') {
      devices.dashboard = socket.id;
      socket.emit('registered', { success: true, type: 'dashboard' });
      
      // Send current phone state to dashboard
      socket.emit('phone-state', phoneState);
      socket.emit('phone-connected', { 
        connected: devices.phone !== null 
      });
    }
  });

  // Phone sends updates
  socket.on('phone-update', (data) => {
    console.log('Phone update received:', data.type);
    
    // Update phone state
    Object.assign(phoneState, data);
    
    // Forward to dashboard
    if (devices.dashboard) {
      io.to(devices.dashboard).emit('phone-state', phoneState);
    }
  });

  // Incoming call notification
  socket.on('incoming-call', (data) => {
    console.log('Incoming call:', data);
    phoneState.calls.unshift({
      ...data,
      timestamp: Date.now()
    });
    
    if (devices.dashboard) {
      io.to(devices.dashboard).emit('incoming-call', data);
    }
  });

  // SMS notification
  socket.on('incoming-sms', (data) => {
    console.log('Incoming SMS:', data);
    phoneState.sms.unshift({
      ...data,
      timestamp: Date.now()
    });
    
    if (devices.dashboard) {
      io.to(devices.dashboard).emit('incoming-sms', data);
    }
  });

  // Music control from dashboard
  socket.on('music-control', (data) => {
    console.log('Music control:', data);
    
    if (devices.phone) {
      io.to(devices.phone).emit('music-control', data);
    } else {
      socket.emit('error', { message: 'Phone not connected' });
    }
  });

  // Music state update from phone
  socket.on('music-state', (data) => {
    console.log('Music state update:', data);
    phoneState.isPlaying = data.isPlaying;
    phoneState.currentTrack = data.track;
    
    if (devices.dashboard) {
      io.to(devices.dashboard).emit('music-state', data);
    }
  });

  // Handle disconnect
  socket.on('disconnect', () => {
    console.log('Device disconnected:', socket.id);
    
    if (socket.id === devices.phone) {
      devices.phone = null;
      if (devices.dashboard) {
        io.to(devices.dashboard).emit('phone-connected', { connected: false });
      }
    } else if (socket.id === devices.dashboard) {
      devices.dashboard = null;
    }
  });
});

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({
    status: 'OK',
    phoneConnected: devices.phone !== null,
    dashboardConnected: devices.dashboard !== null
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});

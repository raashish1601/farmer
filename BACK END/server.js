const app = require('./src/app');
const connectDB = require('./src/config/database');
const config = require('./src/config/env');
const os = require('os');

// Function to get local IP address
const getLocalIPAddress = () => {
  const interfaces = os.networkInterfaces();
  for (const interfaceName in interfaces) {
    const interfaceInfo = interfaces[interfaceName];
    for (const iface of interfaceInfo) {
      // Skip internal (loopback) and non-IPv4 addresses
      if (iface.family === 'IPv4' && !iface.internal) {
        return iface.address;
      }
    }
  }
  return 'localhost';
};

// Connect to database (non-blocking - server will start even if DB fails)
connectDB().catch(err => {
  console.error('Database connection failed, but server will continue:', err.message);
});

// Server configuration
const PORT = config.port;
const HOST = config.host || '0.0.0.0'; // Listen on all network interfaces
const localIP = getLocalIPAddress();

// Start server
const server = app.listen(PORT, HOST, () => {
  console.log('=================================');
  console.log(`🚀 Server running in ${config.nodeEnv} mode`);
  console.log(`📡 Listening on port ${PORT}`);
  console.log('');
  console.log('📍 Access URLs:');
  console.log(`   Local:            http://localhost:${PORT}/api`);
  console.log(`   Network:          http://${localIP}:${PORT}/api`);
  console.log(`   Health Check:     http://${localIP}:${PORT}/health`);
  console.log('');
  console.log('💡 To access from other devices on your network:');
  console.log(`   Use: http://${localIP}:${PORT}`);
  console.log('=================================');
});

// Handle server errors
server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`❌ Port ${PORT} is already in use`);
    console.log('💡 Try these solutions:');
    console.log(`   1. Kill process: lsof -ti:${PORT} | xargs kill -9`);
    console.log(`   2. Change PORT in .env file`);
    process.exit(1);
  } else {
    console.error('Server error:', err);
    process.exit(1);
  }
});

// Handle unhandled promise rejections
process.on('unhandledRejection', (err) => {
  console.error(`Unhandled Rejection: ${err.message}`);
  server.close(() => process.exit(1));
});

// Handle SIGTERM
process.on('SIGTERM', () => {
  console.log('SIGTERM received. Shutting down gracefully...');
  server.close(() => {
    console.log('Process terminated');
  });
});

// Handle SIGINT (Ctrl+C)
process.on('SIGINT', () => {
  console.log('\n🛑 Server is shutting down...');
  server.close(() => {
    console.log('✅ Server closed successfully');
    process.exit(0);
  });
});

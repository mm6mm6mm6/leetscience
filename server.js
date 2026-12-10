const http = require('http');
const { Server } = require('socket.io');
const { port, clientUrls } = require('./config');
const app = require('./app');
const { connectDB } = require('./db');
const { registerChat } = require('./socket/chat');

const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: clientUrls },
  maxHttpBufferSize: 1e4
});
registerChat(io);

const start = async () => {
  try {
    await connectDB();
    server.listen(port, () => {
      console.log(`Server running on http://localhost:${port}`);
    });
  } catch (error) {
    console.error('Не удалось подключиться к базе данных:', error);
    process.exit(1);
  }
};

start();

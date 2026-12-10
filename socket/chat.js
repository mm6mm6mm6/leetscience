const Message = require('../models/Message');
const { loadUser } = require('../middleware/auth');

const MAX_MESSAGE_LENGTH = 500;
const HISTORY_SIZE = 50;
const ROOM = 'general';

// socket.id → { id, name, role } пользователей в сети
const online = new Map();

const onlineList = () => {
  const byId = new Map([...online.values()].map((u) => [u.id, u]));
  return [...byId.values()];
};

const present = (message, user) => ({
  id: message.id,
  text: message.text,
  time: message.createdAt,
  user: { id: user.id ?? user._id.toString(), name: user.name, role: user.role }
});

function registerChat(io) {
  // Токен проверяется при рукопожатии, пользователь берётся из базы
  io.use(async (socket, next) => {
    const { token } = socket.handshake.auth;
    if (!token) return next(new Error('Нет токена: войдите в систему'));
    try {
      const user = await loadUser(token);
      socket.data.user = { id: user.id, name: user.name, role: user.role };
      next();
    } catch (error) {
      next(new Error(error.message));
    }
  });

  io.on('connection', async (socket) => {
    const { user } = socket.data;
    online.set(socket.id, user);
    socket.join(ROOM);

    // Новому участнику – последние сообщения из базы
    const history = await Message.find({ room: ROOM })
      .sort({ createdAt: -1 })
      .limit(HISTORY_SIZE)
      .populate('author', 'name role');
    socket.emit('history', history.reverse().filter((m) => m.author).map((m) => present(m, m.author)));

    socket.to(ROOM).emit('user joined', { user, time: new Date() });
    io.to(ROOM).emit('online', onlineList());

    socket.on('chat message', async (text) => {
      if (typeof text !== 'string') return;
      const trimmed = text.trim();
      if (!trimmed) return;
      if (trimmed.length > MAX_MESSAGE_LENGTH) {
        socket.emit('chat error', `Сообщение длиннее ${MAX_MESSAGE_LENGTH} символов`);
        return;
      }
      try {
        const message = await Message.create({ room: ROOM, author: user.id, text: trimmed });
        io.to(ROOM).emit('chat message', present(message, user));
      } catch {
        socket.emit('chat error', 'Сообщение не сохранено, повторите отправку');
      }
    });

    socket.on('typing', () => socket.to(ROOM).emit('typing', { user, socketId: socket.id }));
    socket.on('stop typing', () => socket.to(ROOM).emit('stop typing', { socketId: socket.id }));

    socket.on('disconnect', () => {
      online.delete(socket.id);
      socket.to(ROOM).emit('stop typing', { socketId: socket.id });
      socket.to(ROOM).emit('user left', { user, time: new Date() });
      io.to(ROOM).emit('online', onlineList());
    });
  });
}

module.exports = { registerChat };

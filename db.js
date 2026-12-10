const mongoose = require('mongoose');
const { mongoUri } = require('./config');

const connectDB = async (uri = mongoUri) => {
  await mongoose.connect(uri);
  console.log(`MongoDB connected: ${mongoose.connection.host}/${mongoose.connection.name}`);
};

module.exports = { connectDB };

require('dotenv').config();

module.exports = {
  OWNER_NUMBER: process.env.OWNER_NUMBER,
  SESSION_TIMEOUT_MINUTES: parseInt(process.env.SESSION_TIMEOUT_MINUTES, 10) || 30,
};

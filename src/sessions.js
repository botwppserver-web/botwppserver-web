const sessions = new Map();

function getSession(chatId) {
  return sessions.get(chatId) || null;
}

function createSession(chatId) {
  const session = {
    step: 'awaiting_name',
    name: null,
    phone: null,
    date: null,
    origin: null,
    destination: null,
    distanceKm: null,
    price: null,
  };
  sessions.set(chatId, session);
  return session;
}

function deleteSession(chatId) {
  sessions.delete(chatId);
}

module.exports = { getSession, createSession, deleteSession };

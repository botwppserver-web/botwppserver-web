const fs = require('fs');
const path = require('path');
const { SESSION_TIMEOUT_MINUTES } = require('./config');

const SESSIONS_FILE = path.join(__dirname, '..', 'data', 'sessions.json');
const TIMEOUT_MS = SESSION_TIMEOUT_MINUTES * 60 * 1000;

// Garante que o diretorio data/ exista
function ensureDataDir() {
  const dir = path.dirname(SESSIONS_FILE);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

// Carrega sessoes do disco (chamado uma vez na inicializacao)
let sessions = new Map();

function loadSessions() {
  ensureDataDir();
  try {
    if (fs.existsSync(SESSIONS_FILE)) {
      const raw = fs.readFileSync(SESSIONS_FILE, 'utf-8');
      const obj = JSON.parse(raw);
      sessions = new Map(Object.entries(obj));
      purgeExpired();
      console.log(`[sessions] ${sessions.size} sessao(oes) restaurada(s) do disco.`);
    }
  } catch (err) {
    console.error('[sessions] Erro ao carregar sessoes:', err.message);
    sessions = new Map();
  }
}

// Salva sessoes no disco (debounced para evitar I/O excessivo)
let saveTimer = null;

function scheduleSave() {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    persistToDisk();
  }, 1000);
}

function persistToDisk() {
  ensureDataDir();
  try {
    const obj = Object.fromEntries(sessions);
    fs.writeFileSync(SESSIONS_FILE, JSON.stringify(obj, null, 2), 'utf-8');
  } catch (err) {
    console.error('[sessions] Erro ao salvar sessoes:', err.message);
  }
}

// Forca o save imediato (usado no shutdown)
function flushSessions() {
  if (saveTimer) {
    clearTimeout(saveTimer);
    saveTimer = null;
  }
  persistToDisk();
}

// Remove sessoes expiradas
function purgeExpired() {
  const now = Date.now();
  for (const [chatId, session] of sessions) {
    if (now - session.updatedAt > TIMEOUT_MS) {
      sessions.delete(chatId);
    }
  }
}

function getSession(chatId) {
  const session = sessions.get(chatId) || null;
  if (!session) return null;

  // Checa timeout
  if (Date.now() - session.updatedAt > TIMEOUT_MS) {
    sessions.delete(chatId);
    scheduleSave();
    return null;
  }

  return session;
}

function createSession(chatId, phone) {
  const session = {
    step: 'awaiting_name',
    name: null,
    phone: phone || null,
    date: null,
    time: null,
    passengers: null,
    origin: null,
    destination: null,
    roundTrip: null,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
  sessions.set(chatId, session);
  scheduleSave();
  return session;
}

function updateSession(chatId, updates) {
  const session = sessions.get(chatId);
  if (!session) return null;
  Object.assign(session, updates, { updatedAt: Date.now() });
  scheduleSave();
  return session;
}

function deleteSession(chatId) {
  sessions.delete(chatId);
  scheduleSave();
}

// Carrega sessoes ao importar o modulo
loadSessions();

module.exports = {
  getSession,
  createSession,
  updateSession,
  deleteSession,
  flushSessions,
};

const fs = require('fs');
const path = require('path');

const LOGS_DIR = path.join(__dirname, '..', 'data');
const RIDES_LOG = path.join(LOGS_DIR, 'rides.log');

function ensureDir() {
  if (!fs.existsSync(LOGS_DIR)) {
    fs.mkdirSync(LOGS_DIR, { recursive: true });
  }
}

/**
 * Registra uma corrida completada no arquivo de log.
 * Formato: uma linha JSON por corrida (JSONL), facil de parsear depois.
 */
function logRide(session, chatId) {
  ensureDir();
  const entry = {
    timestamp: new Date().toISOString(),
    chatId,
    name: session.name,
    phone: session.phone,
    date: session.date,
    time: session.time,
    passengers: session.passengers,
    origin: session.origin,
    destination: session.destination,
    roundTrip: session.roundTrip,
  };
  const line = JSON.stringify(entry) + '\n';

  fs.appendFile(RIDES_LOG, line, (err) => {
    if (err) console.error('[logger] Erro ao gravar corrida:', err.message);
  });
}

module.exports = { logRide };

const { Client, LocalAuth } = require('whatsapp-web.js');
const qrcode = require('qrcode-terminal');
const http = require('http');
const { handleMessage } = require('./src/bot');
const { flushSessions } = require('./src/sessions');

// --- Health check HTTP (mantém Render acordado) ---
const PORT = process.env.PORT || 3000;
http.createServer((_req, res) => {
  res.writeHead(200);
  res.end('Bot rodando');
}).listen(PORT, () => {
  console.log(`[http] Health check na porta ${PORT}`);
});

const puppeteerArgs = ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage', '--disable-gpu'];
if (process.env.PUPPETEER_EXECUTABLE_PATH) {
  puppeteerArgs.push('--single-process');
}

const client = new Client({
  authStrategy: new LocalAuth(),
  puppeteer: {
    headless: true,
    executablePath: process.env.PUPPETEER_EXECUTABLE_PATH || undefined,
    args: puppeteerArgs,
  },
});

// --- QR Code ---
client.on('qr', (qr) => {
  console.log('QR Code recebido, escaneie com o WhatsApp:');
  qrcode.generate(qr, { small: true });
});

// --- Pronto ---
let bootTimestamp = null;

client.on('ready', () => {
  bootTimestamp = Math.floor(Date.now() / 1000);
  console.log('[bot] Bot esta pronto!');
});

// --- Reconexao automatica ---
client.on('disconnected', (reason) => {
  console.warn('[bot] Desconectado:', reason);
  console.log('[bot] Tentando reconectar em 5 segundos...');
  setTimeout(() => {
    client.initialize().catch((err) => {
      console.error('[bot] Falha ao reconectar:', err.message);
    });
  }, 5000);
});

client.on('auth_failure', (msg) => {
  console.error('[bot] Falha na autenticacao:', msg);
});

// --- Dedup de mensagens ---
const processedMessages = new Set();

client.on('message', (message) => {
  if (!bootTimestamp || message.timestamp < bootTimestamp) return;

  const msgId = message.id._serialized;
  if (processedMessages.has(msgId)) return;
  processedMessages.add(msgId);

  if (processedMessages.size > 1000) {
    const entries = [...processedMessages];
    entries.slice(0, 500).forEach((id) => processedMessages.delete(id));
  }

  console.log(`[msg] ${message.from}: ${message.body}`);
  handleMessage(client, message).catch((err) => {
    console.error('[bot] Erro ao processar mensagem:', err);
  });
});

// --- Graceful Shutdown ---
async function shutdown(signal) {
  console.log(`\n[bot] Recebido ${signal}. Encerrando...`);
  try {
    flushSessions();
    await client.destroy();
    console.log('[bot] Cliente destruido com sucesso.');
  } catch (err) {
    console.error('[bot] Erro no shutdown:', err.message);
  }
  process.exit(0);
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('uncaughtException', (err) => {
  console.error('[bot] Excecao nao tratada:', err);
  flushSessions();
});
process.on('unhandledRejection', (reason) => {
  console.error('[bot] Promise rejeitada nao tratada:', reason);
});

// --- Inicializa ---
client.initialize();

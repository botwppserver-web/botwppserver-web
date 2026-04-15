const { Client, LocalAuth } = require('whatsapp-web.js');
const qrcode = require('qrcode-terminal');
const QRCode = require('qrcode');
const http = require('http');
const { handleMessage } = require('./src/bot');
const { flushSessions } = require('./src/sessions');

// --- Estado do bot ---
let currentQR = null;
let botStatus = 'iniciando';

// --- Página web com QR Code ---
const PORT = process.env.PORT || 3000;
http.createServer(async (req, res) => {
  if (req.url === '/qr' && currentQR) {
    const qrImage = await QRCode.toDataURL(currentQR, { width: 300 });
    res.writeHead(200, { 'Content-Type': 'text/html' });
    res.end(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>Bot WhatsApp</title>
        <meta http-equiv="refresh" content="5">
        <style>
          body { font-family: Arial; display: flex; justify-content: center; align-items: center; min-height: 100vh; margin: 0; background: #f0f0f0; }
          .card { background: white; padding: 40px; border-radius: 12px; box-shadow: 0 2px 10px rgba(0,0,0,0.1); text-align: center; }
          h2 { color: #25D366; }
          p { color: #666; }
        </style>
      </head>
      <body>
        <div class="card">
          <h2>Conectar WhatsApp</h2>
          <p>Escaneie o QR Code abaixo com o WhatsApp:</p>
          <img src="${qrImage}" />
          <p><small>A página atualiza automaticamente a cada 5 segundos</small></p>
        </div>
      </body>
      </html>
    `);
  } else {
    res.writeHead(200, { 'Content-Type': 'text/html' });
    res.end(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>Bot WhatsApp</title>
        <meta http-equiv="refresh" content="5">
        <style>
          body { font-family: Arial; display: flex; justify-content: center; align-items: center; min-height: 100vh; margin: 0; background: #f0f0f0; }
          .card { background: white; padding: 40px; border-radius: 12px; box-shadow: 0 2px 10px rgba(0,0,0,0.1); text-align: center; }
          .online { color: #25D366; }
          .waiting { color: #FF9800; }
        </style>
      </head>
      <body>
        <div class="card">
          ${botStatus === 'conectado'
            ? '<h2 class="online">✅ Bot Online</h2><p>O bot está conectado e funcionando.</p>'
            : '<h2 class="waiting">⏳ Aguardando conexão...</h2><p>Acesse <a href="/qr">/qr</a> para escanear o QR Code.</p>'
          }
        </div>
      </body>
      </html>
    `);
  }
}).listen(PORT, () => {
  console.log(`[http] Servidor web na porta ${PORT}`);
});

const puppeteerArgs = [
  '--no-sandbox',
  '--disable-setuid-sandbox',
  '--disable-dev-shm-usage',
  '--disable-gpu',
  '--disable-extensions',
  '--disable-software-rasterizer',
  '--disable-background-networking',
  '--disable-default-apps',
  '--disable-sync',
  '--disable-translate',
  '--no-first-run',
  '--no-zygote',
  '--single-process',
  '--js-flags=--max-old-space-size=256',
];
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
  currentQR = qr;
  botStatus = 'aguardando_qr';
  console.log('[bot] QR Code recebido. Acesse a URL do Render + /qr para escanear.');
  qrcode.generate(qr, { small: true });
});

// --- Pronto ---
let bootTimestamp = null;

client.on('ready', () => {
  bootTimestamp = Math.floor(Date.now() / 1000);
  currentQR = null;
  botStatus = 'conectado';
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

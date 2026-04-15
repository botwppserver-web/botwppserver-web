# Migração whatsapp-web.js → Baileys + Deploy Railway

## Objetivo
Migrar o bot WhatsApp de whatsapp-web.js (Puppeteer/Chromium ~400MB RAM) para Baileys (protocolo direto ~50MB RAM) para viabilizar hospedagem gratuita no Railway.

## O que muda

### index.js (reescrito)
- Inicialização Baileys com `makeWASocket`
- Auth state salvo em `auth_info/` via `useMultiFileAuthState`
- QR Code no terminal via `qrcode-terminal`
- Reconexão automática via status codes do Baileys
- Mini servidor HTTP (express) na porta `PORT` para health check do Railway
- Graceful shutdown (SIGINT/SIGTERM) salvando sessões
- Filtro de mensagens antigas (ignora mensagens antes do boot)

### src/bot.js (adaptado)
- `handleMessage(sock, msg)` em vez de `handleMessage(client, message)`
- Mensagem: `msg.message.conversation` ou `msg.message.extendedTextMessage.text` em vez de `message.body`
- Remetente: `msg.key.remoteJid` em vez de `message.from`
- Enviar: `sock.sendMessage(jid, { text })` em vez de `client.sendMessage(jid, text)`
- Responder: `sock.sendMessage(jid, { text }, { quoted: msg })` em vez de `message.reply(text)`
- Telefone: extrair de `msg.key.remoteJid` (formato `5571999999999@s.whatsapp.net`)
- Filtros: `@s.whatsapp.net` (privado) em vez de `@c.us`/`@lid`, `@g.us` (grupo) igual

### src/config.js (simplificado)
- Remove `BOT_PHONE_NUMBER` (Baileys não precisa)
- Adiciona `PORT` para o servidor HTTP

### package.json
- Remove: `whatsapp-web.js`, `qrcode-terminal` (Baileys tem QR próprio mas vamos manter para exibir)
- Adiciona: `@whiskeysockets/baileys`, `express`
- Mantém: `dotenv`

### Novos arquivos
- `Procfile` - instrução para Railway: `web: node index.js`

## O que NÃO muda
- `src/sessions.js` - zero mudanças
- `src/logger.js` - zero mudanças
- `.env` / `.gitignore` - apenas ajustar gitignore para `auth_info/`
- Fluxo de conversa inteiro (nome → data → horário → passageiros → origem → destino → bate-volta)
- Triggers, comando cancelar, timeout de sessão

## Deploy Railway
1. Push código para GitHub
2. Conectar repo no Railway
3. Configurar variáveis de ambiente (OWNER_NUMBER, SESSION_TIMEOUT_MINUTES)
4. Railway detecta Procfile e roda automaticamente
5. Primeiro boot: QR Code aparece nos logs do Railway
6. Escanear QR, sessão salva em `auth_info/`

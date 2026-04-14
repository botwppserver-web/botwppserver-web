# Bot WhatsApp de Turismo — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a WhatsApp bot that collects client info (name, phone, date, origin, destination), calculates route distance via OpenRouteService, presents a quote at R$3.50/km, and notifies the business owner on confirmation.

**Architecture:** Guided conversation flow using an in-memory session Map keyed by chat ID. Each session tracks the current step and collected data. Distance calculation uses OpenRouteService Geocode + Directions APIs via axios.

**Tech Stack:** Node.js, whatsapp-web.js, qrcode-terminal, axios, OpenRouteService API

---

## File Structure

```
index.js              → Entry point: initializes WhatsApp client, wires up bot handler
src/
  config.js           → Constants: PRICE_PER_KM, OWNER_NUMBER, ORS_API_KEY
  sessions.js         → In-memory session store (Map + helper functions)
  distance.js         → OpenRouteService integration (geocode + directions)
  bot.js              → Message handler: conversation flow state machine
```

---

### Task 1: Config Module

**Files:**
- Create: `src/config.js`

- [ ] **Step 1: Create config.js with all constants**

```js
module.exports = {
  PRICE_PER_KM: 3.5,
  OWNER_NUMBER: '5500000000000@c.us', // Replace with actual owner number
  ORS_API_KEY: 'YOUR_API_KEY_HERE',   // Replace with OpenRouteService API key
  ORS_GEOCODE_URL: 'https://api.openrouteservice.org/geocode/search',
  ORS_DIRECTIONS_URL: 'https://api.openrouteservice.org/v2/directions/driving-car',
};
```

- [ ] **Step 2: Commit**

```bash
git add src/config.js
git commit -m "feat: add config module with constants"
```

---

### Task 2: Sessions Module

**Files:**
- Create: `src/sessions.js`

- [ ] **Step 1: Create sessions.js with session store and helpers**

```js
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
```

- [ ] **Step 2: Commit**

```bash
git add src/sessions.js
git commit -m "feat: add in-memory session store"
```

---

### Task 3: Distance Module

**Files:**
- Create: `src/distance.js`

- [ ] **Step 1: Install axios**

```bash
npm install axios
```

- [ ] **Step 2: Create distance.js with geocode and route calculation**

```js
const axios = require('axios');
const { ORS_API_KEY, ORS_GEOCODE_URL, ORS_DIRECTIONS_URL } = require('./config');

async function geocode(address) {
  const response = await axios.get(ORS_GEOCODE_URL, {
    params: {
      api_key: ORS_API_KEY,
      text: address,
      'boundary.country': 'BR',
      size: 1,
    },
  });

  const features = response.data.features;
  if (!features || features.length === 0) {
    throw new Error(`Não foi possível encontrar o endereço: "${address}"`);
  }

  const [lng, lat] = features[0].geometry.coordinates;
  return { lat, lng };
}

async function calculateDistance(originAddress, destinationAddress) {
  const origin = await geocode(originAddress);
  const destination = await geocode(destinationAddress);

  const response = await axios.post(
    ORS_DIRECTIONS_URL,
    {
      coordinates: [
        [origin.lng, origin.lat],
        [destination.lng, destination.lat],
      ],
    },
    {
      headers: {
        Authorization: ORS_API_KEY,
        'Content-Type': 'application/json',
      },
    }
  );

  const distanceMeters = response.data.routes[0].summary.distance;
  const distanceKm = Math.round(distanceMeters / 1000);
  return distanceKm;
}

module.exports = { geocode, calculateDistance };
```

- [ ] **Step 3: Commit**

```bash
git add src/distance.js package.json package-lock.json
git commit -m "feat: add OpenRouteService distance calculation module"
```

---

### Task 4: Bot Message Handler

**Files:**
- Create: `src/bot.js`

- [ ] **Step 1: Create bot.js with the full conversation flow state machine**

```js
const { getSession, createSession, deleteSession } = require('./sessions');
const { calculateDistance } = require('./distance');
const { PRICE_PER_KM, OWNER_NUMBER } = require('./config');

async function handleMessage(client, message) {
  if (message.fromMe) return;
  if (message.from === 'status@broadcast') return;
  if (!message.from.endsWith('@c.us')) return;

  const chatId = message.from;
  const text = message.body.trim();
  let session = getSession(chatId);

  // Trigger: new conversation from website
  if (!session) {
    if (text.toLowerCase().includes('contato pelo site')) {
      createSession(chatId);
      await message.reply(
        'Olá! Obrigado por entrar em contato pelo nosso site! Vou preparar um orçamento para você.\n\nQual é o seu nome?'
      );
    }
    return;
  }

  // Step: awaiting_name
  if (session.step === 'awaiting_name') {
    session.name = text;
    session.step = 'awaiting_phone';
    await message.reply(`Prazer, ${session.name}! Qual o seu telefone para contato?`);
    return;
  }

  // Step: awaiting_phone
  if (session.step === 'awaiting_phone') {
    session.phone = text;
    session.step = 'awaiting_date';
    await message.reply('Qual a data da viagem?');
    return;
  }

  // Step: awaiting_date
  if (session.step === 'awaiting_date') {
    session.date = text;
    session.step = 'awaiting_origin';
    await message.reply('Qual o local de saída?');
    return;
  }

  // Step: awaiting_origin
  if (session.step === 'awaiting_origin') {
    session.origin = text;
    session.step = 'awaiting_destination';
    await message.reply('Qual o local de destino?');
    return;
  }

  // Step: awaiting_destination
  if (session.step === 'awaiting_destination') {
    session.destination = text;
    session.step = 'awaiting_confirmation';

    try {
      const distanceKm = await calculateDistance(session.origin, session.destination);
      const price = distanceKm * PRICE_PER_KM;
      session.distanceKm = distanceKm;
      session.price = price;

      const priceFormatted = price.toLocaleString('pt-BR', {
        style: 'currency',
        currency: 'BRL',
      });

      await message.reply(
        `Aqui está o seu orçamento:\n\n` +
        `De: *${session.origin}*\n` +
        `Para: *${session.destination}*\n` +
        `Distância: *${distanceKm} km*\n` +
        `Valor: *${priceFormatted}*\n\n` +
        `Deseja confirmar a reserva? (sim/não)`
      );
    } catch (error) {
      await message.reply(
        'Desculpe, não consegui calcular a distância para os endereços informados. ' +
        'Por favor, tente novamente com endereços mais específicos.\n\n' +
        'Qual o local de saída?'
      );
      session.step = 'awaiting_origin';
      session.origin = null;
      session.destination = null;
    }
    return;
  }

  // Step: awaiting_confirmation
  if (session.step === 'awaiting_confirmation') {
    const answer = text.toLowerCase();

    if (answer === 'sim') {
      const priceFormatted = session.price.toLocaleString('pt-BR', {
        style: 'currency',
        currency: 'BRL',
      });

      // Notify owner
      await client.sendMessage(
        OWNER_NUMBER,
        `NOVA RESERVA CONFIRMADA\n\n` +
        `Nome: ${session.name}\n` +
        `Telefone: ${session.phone}\n` +
        `Data: ${session.date}\n` +
        `Saída: ${session.origin}\n` +
        `Destino: ${session.destination}\n` +
        `Distância: ${session.distanceKm} km\n` +
        `Valor: ${priceFormatted}`
      );

      await message.reply(
        'Reserva confirmada com sucesso! Entraremos em contato em breve para mais detalhes. Obrigado!'
      );

      deleteSession(chatId);
    } else if (answer === 'não' || answer === 'nao') {
      await message.reply(
        'Obrigado pelo contato! Se mudar de ideia, estamos à disposição.'
      );
      deleteSession(chatId);
    } else {
      await message.reply('Por favor, responda com *sim* ou *não*.');
    }
    return;
  }
}

module.exports = { handleMessage };
```

- [ ] **Step 2: Commit**

```bash
git add src/bot.js
git commit -m "feat: add conversation flow state machine"
```

---

### Task 5: Wire Up index.js

**Files:**
- Modify: `index.js`

- [ ] **Step 1: Replace index.js content to use the bot handler**

Replace the entire content of `index.js` with:

```js
const { Client } = require('whatsapp-web.js');
const qrcode = require('qrcode-terminal');
const { handleMessage } = require('./src/bot');

const client = new Client();

client.on('qr', (qr) => {
  console.log('QR Code recebido, escaneie com o WhatsApp:');
  qrcode.generate(qr, { small: true });
});

client.on('ready', () => {
  console.log('Bot está pronto!');
});

client.on('message', (message) => {
  handleMessage(client, message);
});

client.initialize();
```

- [ ] **Step 2: Commit**

```bash
git add index.js
git commit -m "feat: wire up bot handler in index.js"
```

---

### Task 6: Manual Smoke Test

- [ ] **Step 1: Set real values in config.js**

Edit `src/config.js` and replace:
- `OWNER_NUMBER` with your actual WhatsApp number in format `55DDDNUMBER@c.us`
- `ORS_API_KEY` with your OpenRouteService API key (get free at https://openrouteservice.org)

- [ ] **Step 2: Start the bot**

```bash
npm start
```

Expected: QR code appears in terminal.

- [ ] **Step 3: Scan QR code and test the flow**

From another WhatsApp number, send "contato pelo site" and follow the guided flow:
1. Bot asks name → reply with a name
2. Bot asks phone → reply with a phone
3. Bot asks date → reply with a date
4. Bot asks origin → reply with a city (e.g., "São Paulo")
5. Bot asks destination → reply with a city (e.g., "Santos")
6. Bot shows distance + price → reply "sim"
7. Check your own WhatsApp for the confirmation message

- [ ] **Step 4: Final commit**

```bash
git add src/config.js
git commit -m "chore: configure API key and owner number"
```

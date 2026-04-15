const { getSession, createSession, updateSession, deleteSession } = require('./sessions');
const { OWNER_NUMBER } = require('./config');
const { logRide } = require('./logger');

function formatPhoneNumber(number) {
  if (number.length === 13 && number.startsWith('55')) {
    const ddd = number.slice(2, 4);
    const num = number.slice(4);
    return `(${ddd}) ${num.slice(0, 5)}-${num.slice(5)}`;
  }
  return number;
}

async function getPhone(message) {
  try {
    const contact = await message.getContact();
    if (contact.number) {
      return formatPhoneNumber(contact.number);
    }
  } catch (err) {
    console.error('[bot] Erro ao buscar contato:', err.message);
  }
  const raw = message.from.replace('@c.us', '').replace('@lid', '');
  return formatPhoneNumber(raw);
}

async function handleMessage(client, message) {
  if (message.fromMe || message.id.fromMe) return;
  if (message.from === 'status@broadcast') return;
  if (!message.from.endsWith('@c.us') && !message.from.endsWith('@lid')) return;

  const chatId = message.from;
  const text = message.body.trim();
  if (!text) return;

  const lower = text.toLowerCase();
  let session = getSession(chatId);

  // --- Comando "cancelar": reseta a conversa a qualquer momento ---
  if (session && (lower === 'cancelar' || lower === 'cancela' || lower === 'sair')) {
    deleteSession(chatId);
    await message.reply('Atendimento cancelado. Se precisar, é só chamar novamente! 😊');
    return;
  }

  // --- Trigger: nova conversa vinda do site ---
  if (!session) {
    const triggers = ['vim pelo site', 'quero um orçamento', 'quero um orcamento', 'solicitar corrida', 'contato pelo site'];
    if (triggers.some(t => lower.includes(t))) {
      const phone = await getPhone(message);
      createSession(chatId, phone);
      await message.reply(
        'Olá! Obrigado por entrar em contato pelo nosso site! 😊\n\n' +
        'Para preparar seu orçamento, preciso de algumas informações.\n\n' +
        'Qual é o seu nome?\n\n' +
        '_A qualquer momento, digite *cancelar* para encerrar._'
      );
    }
    return;
  }

  // --- Step: awaiting_name ---
  if (session.step === 'awaiting_name') {
    updateSession(chatId, { name: text, step: 'awaiting_date' });
    await message.reply(`Prazer, ${text}! Qual a data da viagem?`);
    return;
  }

  // --- Step: awaiting_date ---
  if (session.step === 'awaiting_date') {
    updateSession(chatId, { date: text, step: 'awaiting_time' });
    await message.reply('Qual o horário de partida?\n_(Ex: 08:00, 14:30, manhã)_');
    return;
  }

  // --- Step: awaiting_time ---
  if (session.step === 'awaiting_time') {
    updateSession(chatId, { time: text, step: 'awaiting_passengers' });
    await message.reply('Quantos passageiros serão?');
    return;
  }

  // --- Step: awaiting_passengers ---
  if (session.step === 'awaiting_passengers') {
    updateSession(chatId, { passengers: text, step: 'awaiting_origin' });
    await message.reply('Qual o local de saída?\n_(Ex: Pelourinho, Salvador ou Rua da Ajuda, 100, Salvador)_');
    return;
  }

  // --- Step: awaiting_origin ---
  if (session.step === 'awaiting_origin') {
    updateSession(chatId, { origin: text, step: 'awaiting_destination' });
    await message.reply('Qual o local de destino?\n_(Ex: Aeroporto de Salvador ou Shopping da Bahia, Salvador)_');
    return;
  }

  // --- Step: awaiting_destination ---
  if (session.step === 'awaiting_destination') {
    updateSession(chatId, { destination: text, step: 'awaiting_roundtrip' });
    await message.reply('A viagem é *bate-volta*? (sim/não)');
    return;
  }

  // --- Step: awaiting_roundtrip ---
  if (session.step === 'awaiting_roundtrip') {
    const isRoundTrip = ['sim', 's', 'si', 'yes', 'bate volta', 'bate-volta'].includes(lower);
    updateSession(chatId, { roundTrip: isRoundTrip ? 'Sim' : 'Não' });

    const finalSession = getSession(chatId);

    // Notifica o motorista (com try/catch para não perder a corrida)
    try {
      await client.sendMessage(
        OWNER_NUMBER,
        `🚗 NOVA SOLICITAÇÃO DE CORRIDA\n\n` +
        `👤 Nome: ${finalSession.name}\n` +
        `📞 Telefone: ${finalSession.phone}\n` +
        `📅 Data: ${finalSession.date}\n` +
        `🕐 Horário: ${finalSession.time}\n` +
        `👥 Passageiros: ${finalSession.passengers}\n` +
        `🔄 Bate-volta: ${finalSession.roundTrip}\n` +
        `📍 Saída: ${finalSession.origin}\n` +
        `📍 Destino: ${finalSession.destination}`
      );
    } catch (err) {
      console.error('[bot] Erro ao notificar motorista:', err.message);
      await message.reply(
        'Desculpe, houve um problema ao enviar sua solicitação. ' +
        'Por favor, tente novamente em alguns minutos.'
      );
      return;
    }

    await message.reply(
      `Perfeito, ${finalSession.name}! Recebi todas as informações:\n\n` +
      `📅 Data: *${finalSession.date}*\n` +
      `🕐 Horário: *${finalSession.time}*\n` +
      `👥 Passageiros: *${finalSession.passengers}*\n` +
      `🔄 Bate-volta: *${finalSession.roundTrip}*\n` +
      `📍 Saída: *${finalSession.origin}*\n` +
      `📍 Destino: *${finalSession.destination}*\n\n` +
      `Entraremos em contato em breve com o valor e mais detalhes. Obrigado! 😊`
    );

    logRide(finalSession, chatId);
    deleteSession(chatId);
    return;
  }
}

module.exports = { handleMessage };

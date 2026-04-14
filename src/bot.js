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

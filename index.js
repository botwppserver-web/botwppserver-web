const { Client } = require('whatsapp-web.js');
const qrcode = require('qrcode-terminal');

const client = new Client();

client.on('qr', (qr) => {
    console.log('QR Code recebido, escaneie com o WhatsApp:');
    qrcode.generate(qr, { small: true });
});

client.on('ready', () => {
    console.log('Bot está pronto!');
});

client.on('message', async (message) => {
    if (message.fromMe) return; // Não responder às próprias mensagens
    if (message.from === 'status@broadcast') return; // Não responder a atualizações de status
    if (!message.from.endsWith('@c.us')) return; // Responder apenas a mensagens pessoais (não grupos ou status)

    // Verificar se a mensagem indica que veio do site (ex: contém "contato pelo site", ignorando maiúsculas/minúsculas)
    if (message.body.toLowerCase().includes('contato pelo site')) {
        // Responder com uma mensagem automática
        await message.reply('Olá! Obrigado por entrar em contato pelo site. Como posso ajudá-lo hoje?');
    }
});

client.initialize();
# Bot WhatsApp de Turismo — Design Spec

## Objetivo

Bot WhatsApp para serviço de turismo/transporte. O cliente inicia contato via site, o bot coleta dados, calcula distância, apresenta orçamento (R$3,50/km), e notifica o dono quando há confirmação.

## Fluxo da Conversa

Etapas sequenciais por conversa:

1. **Gatilho** — Cliente envia mensagem contendo "contato pelo site"
2. **Nome** — Bot pergunta o nome
3. **Telefone** — Bot pergunta o telefone
4. **Data da viagem** — Bot pergunta a data
5. **Local de saída** — Bot pergunta o local de partida
6. **Local de destino** — Bot pergunta o destino
7. **Orçamento** — Bot calcula distância (OpenRouteService), multiplica por R$3,50/km e apresenta valor
8. **Confirmação** — "sim" envia notificação ao dono; "não" agradece e encerra

## Arquitetura

```
index.js          → Ponto de entrada, inicializa o client
src/
  bot.js          → Handler de mensagens, gerencia o fluxo por etapas
  sessions.js     → Map de sessões em memória (estado por conversa)
  distance.js     → Integração com OpenRouteService (geocode + rota)
  config.js       → Constantes (preço/km, número do dono, API key)
```

## Sessão em Memória

Cada conversa é rastreada por um `Map<chatId, session>`:

```js
{
  step: "awaiting_name" | "awaiting_phone" | "awaiting_date" | "awaiting_origin" | "awaiting_destination" | "awaiting_confirmation",
  name: string,
  phone: string,
  date: string,
  origin: string,
  destination: string,
  distanceKm: number,
  price: number
}
```

## Cálculo de Distância

1. Geocodifica endereço de saída → coordenadas (lat/lng) via OpenRouteService Geocode API
2. Geocodifica endereço de destino → coordenadas (lat/lng)
3. Calcula rota via OpenRouteService Directions API → distância em km

API Key gratuita: limite de 2.000 requisições/dia.

## Notificação ao Dono

Mensagem enviada ao número do dono no WhatsApp:

```
NOVA RESERVA CONFIRMADA
Nome: [nome]
Telefone: [telefone]
Data: [data]
Saída: [origem]
Destino: [destino]
Distância: [X] km
Valor: R$ [Y]
```

## Recusa

Se o cliente responde "não", o bot envia: "Obrigado pelo contato! Se mudar de ideia, estamos à disposição." e encerra a sessão.

## Dependências

- `whatsapp-web.js` (já instalado)
- `qrcode-terminal` (já instalado)
- `axios` (a instalar — para chamadas HTTP ao OpenRouteService)

## Configuração Necessária

- API Key do OpenRouteService (gratuita em openrouteservice.org)
- Número do dono do bot (formato WhatsApp: `5511999999999@c.us`)

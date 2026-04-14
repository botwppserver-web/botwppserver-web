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

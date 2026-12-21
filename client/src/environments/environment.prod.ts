/** Production settings. Point apiUrl/wsUrl at the deployed server if it isn't served from the same origin. */
export const environment = {
  production: true,
  apiUrl: '/api',
  wsUrl: '/ws',
  googleMapsApiKey: 'YOUR_GOOGLE_MAPS_API_KEY',
  defaultCenter: { lat: 12.9716, lng: 77.5946 },
};

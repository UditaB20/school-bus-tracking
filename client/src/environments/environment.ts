/**
 * Development settings. `ng serve` proxies /api and /ws to the Spring Boot server on :8080
 * (see proxy.conf.json), so relative URLs work.
 *
 * googleMapsApiKey: a browser key with "Maps JavaScript API" and "Directions API" enabled.
 * Restrict it by HTTP referrer in Google Cloud Console. It is visible to anyone who loads the page.
 */
export const environment = {
  production: false,
  apiUrl: '/api',
  wsUrl: '/ws',
  googleMapsApiKey: 'YOUR_GOOGLE_MAPS_API_KEY',
  defaultCenter: { lat: 12.9716, lng: 77.5946 },
};

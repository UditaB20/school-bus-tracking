import { decodePolyline, densify, haversineMeters } from './polyline';

describe('polyline helpers', () => {
  it('decodes the example from the Google polyline docs', () => {
    const points = decodePolyline('_p~iF~ps|U_ulLnnqC_mqNvxq`@');
    expect(points).toEqual([
      { lat: 38.5, lng: -120.2 },
      { lat: 40.7, lng: -120.95 },
      { lat: 43.252, lng: -126.453 },
    ]);
  });

  it('returns an empty path for empty input', () => {
    expect(decodePolyline(null)).toEqual([]);
    expect(decodePolyline('')).toEqual([]);
  });

  it('measures distance like the server geofence', () => {
    expect(haversineMeters({ lat: 12.97, lng: 77.59 }, { lat: 12.979, lng: 77.59 })).toBeCloseTo(1000.8, 0);
  });

  it('densifies a path into roughly even steps', () => {
    const path = densify([{ lat: 12.97, lng: 77.59 }, { lat: 12.979, lng: 77.59 }], 100);
    expect(path.length).toBe(11);
    expect(path.at(-1)).toEqual({ lat: 12.979, lng: 77.59 });
  });
});

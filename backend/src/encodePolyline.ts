// backend/src/encodePolyline.ts
// Helper utilities for encoding and decoding polylines compatible with Google Polyline format.

export interface LatLng {
  lat: number;
  lng: number;
}

// Encodes an array of coordinates into a polyline string.
export function encodePolyline(points: LatLng[]): string {
  let lastLat = 0;
  let lastLng = 0;
  let result = '';

  points.forEach(({ lat, lng }) => {
    const latE5 = Math.round(lat * 1e5);
    const lngE5 = Math.round(lng * 1e5);

    const dLat = latE5 - lastLat;
    const dLng = lngE5 - lastLng;

    result += encodeSignedNumber(dLat) + encodeSignedNumber(dLng);

    lastLat = latE5;
    lastLng = lngE5;
  });

  return result;
}

// Decodes a polyline string back into coordinates.
export function decodePolyline(polyline: string): LatLng[] {
  let index = 0;
  const len = polyline.length;
  let lat = 0;
  let lng = 0;
  const coordinates: LatLng[] = [];

  while (index < len) {
    const [dLat, nextIndexLat] = decodeNextNumber(polyline, index);
    index = nextIndexLat;
    const [dLng, nextIndexLng] = decodeNextNumber(polyline, index);
    index = nextIndexLng;

    lat += dLat;
    lng += dLng;

    coordinates.push({ lat: lat / 1e5, lng: lng / 1e5 });
  }

  return coordinates;
}

function encodeSignedNumber(num: number): string {
  let sgnNum = num << 1;
  if (num < 0) {
    sgnNum = ~sgnNum;
  }
  return encodeUnsignedNumber(sgnNum);
}

function encodeUnsignedNumber(num: number): string {
  let encoded = '';
  while (num >= 0x20) {
    encoded += String.fromCharCode((0x20 | (num & 0x1f)) + 63);
    num >>= 5;
  }
  encoded += String.fromCharCode(num + 63);
  return encoded;
}

function decodeNextNumber(polyline: string, index: number): [number, number] {
  let result = 0;
  let shift = 0;
  let byte: number;

  do {
    byte = polyline.charCodeAt(index++) - 63;
    result |= (byte & 0x1f) << shift;
    shift += 5;
  } while (byte >= 0x20);

  const shouldInvert = (result & 1) === 1;
  result >>= 1;
  if (shouldInvert) {
    result = ~result;
  }

  return [result, index];
}

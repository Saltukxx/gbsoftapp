// backend/src/roadsClient.ts
// Google Roads API integration helper. Falls back to the original points when the API key is missing or requests fail.

import fetch from 'node-fetch';

export interface RawGpsPoint {
  lat: number;
  lng: number;
  t?: string | number;
}

export interface SnappedPoint extends RawGpsPoint {
  originalIndex: number;
  placeId?: string;
}

const ROADS_ENDPOINT = 'https://roads.googleapis.com/v1/snapToRoads';

export async function snapToRoads(points: RawGpsPoint[]): Promise<SnappedPoint[]> {
  if (!points.length) {
    return [];
  }

  const apiKey = process.env.GOOGLE_MAPS_API_KEY;
  if (!apiKey) {
    // No API key configured – return the incoming points with index metadata so downstream logic still works.
    return points.map((point, index) => ({ ...point, originalIndex: index }));
  }

  try {
    const pathParam = points.map((pt) => `${pt.lat},${pt.lng}`).join('|');
    const url = `${ROADS_ENDPOINT}?path=${encodeURIComponent(pathParam)}&interpolate=true&key=${apiKey}`;

    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`Roads API responded with ${response.status}`);
    }

    const data = (await response.json()) as { snappedPoints?: Array<{ location: { latitude: number; longitude: number }; originalIndex?: number; placeId?: string }> };

    if (!data.snappedPoints?.length) {
      return points.map((point, index) => ({ ...point, originalIndex: index }));
    }

    return data.snappedPoints.map((item, idx) => ({
      lat: item.location.latitude,
      lng: item.location.longitude,
      t: points[item.originalIndex ?? idx]?.t,
      originalIndex: item.originalIndex ?? idx,
      placeId: item.placeId
    }));
  } catch (error) {
    console.warn('[roadsClient] Falling back to raw GPS points:', (error as Error).message);
    return points.map((point, index) => ({ ...point, originalIndex: index }));
  }
}

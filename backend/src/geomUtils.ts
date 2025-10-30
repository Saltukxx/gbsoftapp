// backend/src/geomUtils.ts
// Utility helpers for PostGIS queries and mock fallbacks.

import { PoolClient } from 'pg';
import {
  fetchSampleSegmentsInViewport,
  findSampleSegmentIdsForLineString,
  markSampleSegmentsClean as markSampleSegmentsCleanSample
} from './sampleSegments';

export interface SegmentRecord {
  id: string;
  status: 'clean' | 'dirty';
  encoded: string;
  updated_at: string;
}

export async function findIntersectingSegmentIds(client: PoolClient, wktLineString: string): Promise<string[]> {
  const sql = `
    SELECT id
    FROM segments
    WHERE geom && ST_GeomFromText($1, 4326)
      AND ST_DWithin(geom, ST_GeomFromText($1, 4326), 0)
  `;

  try {
    const result = await client.query<{ id: string }>(sql, [wktLineString]);
    return result.rows.map((row) => row.id);
  } catch (error) {
    console.warn('[geomUtils] Failed to query intersections, using sample dataset:', (error as Error).message);
    return findSampleSegmentIdsForLineString(wktLineString);
  }
}

export async function markSegmentsClean(client: PoolClient, segmentIds: string[]): Promise<SegmentRecord[]> {
  if (!segmentIds.length) {
    return [];
  }

  const sql = `
    UPDATE segments
    SET status = 'clean',
        updated_at = NOW()
    WHERE id = ANY($1::uuid[])
    RETURNING id, status, ST_AsEncodedPolyline(geom, 5) AS encoded, updated_at
  `;

  try {
    const result = await client.query<SegmentRecord>(sql, [segmentIds]);
    return result.rows;
  } catch (error) {
    console.warn('[geomUtils] Failed to update segments, using sample dataset:', (error as Error).message);
    return markSampleSegmentsCleanSample(segmentIds);
  }
}

export async function fetchSegmentsInViewport(
  client: PoolClient,
  bounds: { ne: { lat: number; lng: number }; sw: { lat: number; lng: number } },
  zoom: number
): Promise<SegmentRecord[]> {
  const sql = `
    SELECT id,
           status,
           ST_AsEncodedPolyline(geom, 5) AS encoded,
           updated_at
    FROM segments
    WHERE geom && ST_MakeEnvelope($1, $2, $3, $4, 4326)
    LIMIT $5
  `;

  const limit = zoom >= 16 ? 2000 : zoom >= 12 ? 1000 : 500;

  try {
    const result = await client.query<SegmentRecord>(sql, [bounds.sw.lng, bounds.sw.lat, bounds.ne.lng, bounds.ne.lat, limit]);
    return result.rows;
  } catch (error) {
    console.warn('[geomUtils] Fetch viewport segments failed – using sample dataset:', (error as Error).message);
    return fetchSampleSegmentsInViewport(bounds, limit);
  }
}

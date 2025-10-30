// backend/src/routes/ingest.ts
// POST /ingest endpoint for vehicle telemetry ingestion and cleaning events.

import { Router, Request, Response } from 'express';
import { Pool, PoolClient } from 'pg';
import { snapToRoads, RawGpsPoint } from '../roadsClient';
import { findIntersectingSegmentIds, markSegmentsClean } from '../geomUtils';
import { broadcastSegmentStatus, broadcastVehiclePosition } from '../ws';
import { findSampleSegmentIdsForPath, markSampleSegmentsClean as markSampleSegmentsCleanSample } from '../sampleSegments';

interface IngestBody {
  vehicleId: string;
  cleaning: boolean;
  gps: RawGpsPoint[];
  routeId?: string;
  nextStopId?: string;
}

const router = Router();
const connectionString = process.env.DATABASE_URL;
const pool: Pool | null = connectionString ? new Pool({ connectionString }) : null;

function requireApiKey(req: Request, res: Response) {
  const headerKey = (req.headers['x-api-key'] as string) || '';
  const targetKey = process.env.SERVER_API_KEY || '';
  if (targetKey && headerKey !== targetKey) {
    res.status(401).json({ error: 'Invalid API key.' });
    return false;
  }
  return true;
}

// Helper function to calculate bearing between two points
function calculateBearing(from: { lat: number; lng: number }, to: { lat: number; lng: number }): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const toDeg = (rad: number) => (rad * 180) / Math.PI;

  const lat1 = toRad(from.lat);
  const lat2 = toRad(to.lat);
  const dLng = toRad(to.lng - from.lng);

  const y = Math.sin(dLng) * Math.cos(lat2);
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);

  const bearing = toDeg(Math.atan2(y, x));
  return (bearing + 360) % 360;
}

router.post('/ingest', async (req, res) => {
  if (!requireApiKey(req, res)) {
    return;
  }

  const { vehicleId, cleaning = false, gps = [], routeId, nextStopId } = req.body as IngestBody;

  if (!vehicleId || !Array.isArray(gps) || gps.length < 2) {
    res.status(400).json({ error: 'vehicleId and at least two gps points are required.' });
    return;
  }

  try {
    const snapped = await snapToRoads(gps);
    
    // Get latest position and calculate heading
    const latestPosition = snapped[snapped.length - 1];
    const previousPosition = snapped[snapped.length - 2];
    const heading = calculateBearing(previousPosition, latestPosition);
    
    // Broadcast vehicle position update
    broadcastVehiclePosition({
      type: 'vehicle_position',
      vehicleId: String(vehicleId),
      lat: latestPosition.lat,
      lng: latestPosition.lng,
      timestamp: new Date().toISOString(),
      routeId,
      nextStopId,
      heading,
      cleaning
    });

    if (!pool) {
      const affectedSegmentIds = cleaning
        ? findSampleSegmentIdsForPath(snapped.map(({ lat, lng }) => ({ lat, lng })))
        : [];
      const updatedSegments = cleaning ? markSampleSegmentsCleanSample(affectedSegmentIds) : [];
      updatedSegments.forEach((segment) => {
        broadcastSegmentStatus({
          type: 'segment_status',
          id: segment.id,
          status: segment.status,
          updated_at: segment.updated_at
        });
      });

      res.json({
        vehicleId,
        cleaning,
        snappedCount: snapped.length,
        affectedSegments: affectedSegmentIds,
        fallback: true,
        position: { lat: latestPosition.lat, lng: latestPosition.lng, heading }
      });
      return;
    }

    let client: PoolClient | null = null;
    try {
      client = await pool.connect();
    } catch (connectError) {
      console.warn('[ingest] database connection failed, using sample dataset:', (connectError as Error).message);
      const affectedSegmentIds = cleaning
        ? findSampleSegmentIdsForPath(snapped.map(({ lat, lng }) => ({ lat, lng })))
        : [];
      const updatedSegments = cleaning ? markSampleSegmentsCleanSample(affectedSegmentIds) : [];
      updatedSegments.forEach((segment) => {
        broadcastSegmentStatus({
          type: 'segment_status',
          id: segment.id,
          status: segment.status,
          updated_at: segment.updated_at
        });
      });

      res.json({
        vehicleId,
        cleaning,
        snappedCount: snapped.length,
        affectedSegments: affectedSegmentIds,
        fallback: true
      });
      return;
    }

    const lineStringWkt = toLineString(snapped);

    try {
      await client.query('BEGIN');
      
      // Update vehicle position in database
      await client.query(
        `
        UPDATE vehicles
        SET last_known_latitude = $1,
            last_known_longitude = $2
        WHERE id = $3
        `,
        [latestPosition.lat, latestPosition.lng, vehicleId]
      );

      await client.query(
        `
        INSERT INTO clean_events (vehicle_id, cleaning, path_geom)
        VALUES ($1, $2, ST_GeomFromText($3, 4326))
      `,
        [vehicleId, cleaning, lineStringWkt]
      );

      let affectedSegmentIds: string[] = [];

      if (cleaning) {
        affectedSegmentIds = await findIntersectingSegmentIds(client, lineStringWkt);
        const updatedSegments = await markSegmentsClean(client, affectedSegmentIds);
        updatedSegments.forEach((segment) => {
          broadcastSegmentStatus({
            type: 'segment_status',
            id: segment.id,
            status: segment.status,
            updated_at: segment.updated_at
          });
        });
      }

      await client.query('COMMIT');

      res.json({
        vehicleId,
        cleaning,
        snappedCount: snapped.length,
        affectedSegments: affectedSegmentIds,
        position: { lat: latestPosition.lat, lng: latestPosition.lng, heading }
      });
    } catch (innerError) {
      if (client) {
        await client.query('ROLLBACK');
      }
      console.error('[ingest] transaction failed:', innerError);
      res.status(500).json({ error: 'Failed to persist cleaning event.' });
    } finally {
      client?.release();
    }
  } catch (error) {
    console.error('[ingest] unexpected error', error);
    res.status(500).json({ error: 'Unexpected error while ingesting data.' });
  }
});

function toLineString(points: RawGpsPoint[]): string {
  const coords = points.map((point) => `${point.lng} ${point.lat}`).join(',');
  return `LINESTRING(${coords})`;
}

export default router;

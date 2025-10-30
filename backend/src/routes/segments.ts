// backend/src/routes/segments.ts
// GET /segments endpoint for retrieving road segments inside the current viewport.

import { Router } from 'express';
import { Pool, PoolClient } from 'pg';
import { fetchSegmentsInViewport } from '../geomUtils';
import { fetchSampleSegmentsInViewport } from '../sampleSegments';

const router = Router();
const connectionString = process.env.DATABASE_URL;
const pool: Pool | null = connectionString ? new Pool({ connectionString }) : null;

router.get('/segments', async (req, res) => {
  const { ne, sw, zoom = '14' } = req.query as { ne?: string; sw?: string; zoom?: string };

  if (!ne || !sw) {
    res.status(400).json({ error: 'ne and sw query parameters are required.' });
    return;
  }

  const neParts = ne.split(',').map((part) => Number.parseFloat(part));
  const swParts = sw.split(',').map((part) => Number.parseFloat(part));

  if (neParts.length !== 2 || swParts.length !== 2 || neParts.some(Number.isNaN) || swParts.some(Number.isNaN)) {
    res.status(400).json({ error: 'Invalid coordinate format.' });
    return;
  }

  const bounds = {
    ne: { lat: neParts[0], lng: neParts[1] },
    sw: { lat: swParts[0], lng: swParts[1] }
  };

  const zoomLevel = Number.parseInt(zoom, 10) || 14;
  const limit = zoomLevel >= 16 ? 2000 : zoomLevel >= 12 ? 1000 : 500;

  if (!pool) {
    const segments = fetchSampleSegmentsInViewport(bounds, limit);
    res.json({ segments, fallback: true });
    return;
  }

  let client: PoolClient | null = null;
  try {
    client = await pool.connect();
  } catch (error) {
    console.warn('[segments] database connection failed, using sample dataset:', (error as Error).message);
    const segments = fetchSampleSegmentsInViewport(bounds, limit);
    res.json({ segments, fallback: true });
    return;
  }

  try {
    const segments = await fetchSegmentsInViewport(client, bounds, zoomLevel);
    res.json({ segments });
  } catch (error) {
    console.error('[segments] unexpected error', error);
    res.status(500).json({ error: 'Unable to load segments.' });
  } finally {
    client.release();
  }
});

export default router;

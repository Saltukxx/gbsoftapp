import express from 'express';
import {
  ensureDatabase,
  createDataAccessLayer,
  createReportService,
  registerLegacyRoutes
} from '../server';
import { createAuthenticateRequest } from './middleware/authenticate';
import { createAuthRouter, addPublicPasswordResetRoutes } from './routes/auth';
import { PORT } from './config';
import { createHealthRouter } from './routes/health';
import { createCorsMiddleware } from './middleware/cors';
import { createLoginRateLimiter } from './middleware/loginRateLimit';

export async function createApp() {
  await ensureDatabase();
  const dal = createDataAccessLayer();
  const reportService = createReportService({ dal, logger: console });
  const authenticateRequest = createAuthenticateRequest({ getUserById: dal.getUserById });
  const { rateLimitLoginAttempts, resetLoginAttempts } = createLoginRateLimiter();

  const app = express();
  app.use(express.json({ limit: '1mb' }));
  app.use(createCorsMiddleware());

  app.use('/health', createHealthRouter());

  // Public password reset routes (before authentication)
  const publicRouter = express.Router();
  addPublicPasswordResetRoutes(publicRouter, dal);
  app.use('/auth', publicRouter);

  const authRouter = createAuthRouter({
    dal,
    rateLimitLoginAttempts,
    resetLoginAttempts,
    authenticateRequest
  });

  app.use('/auth', authRouter);

  // GPS ingestion endpoint (no authentication, uses API key)
  app.post('/ingest', async (req, res) => {
    try {
      const { vehicleId, cleaning = false, gps = [], routeId, nextStopId } = req.body;

      if (!vehicleId || !Array.isArray(gps) || gps.length < 2) {
        return res.status(400).json({ error: 'vehicleId and at least two gps points are required.' });
      }

      // Get latest position
      const latestPosition = gps[gps.length - 1];
      const previousPosition = gps[gps.length - 2];
      
      // Calculate heading
      const calculateBearing = (from: any, to: any) => {
        const toRad = (deg: number) => (deg * Math.PI) / 180;
        const toDeg = (rad: number) => (rad * 180) / Math.PI;
        const lat1 = toRad(from.lat);
        const lat2 = toRad(to.lat);
        const dLng = toRad(to.lng - from.lng);
        const y = Math.sin(dLng) * Math.cos(lat2);
        const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
        const bearing = toDeg(Math.atan2(y, x));
        return (bearing + 360) % 360;
      };
      
      const heading = calculateBearing(previousPosition, latestPosition);

      // Update vehicle position in database
      try {
        const vehicle = await dal.getVehicleById(vehicleId);
        if (vehicle) {
          await dal.updateVehicle(vehicleId, {
            lastKnownLatitude: latestPosition.lat,
            lastKnownLongitude: latestPosition.lng
          });
        }
      } catch (dbError: any) {
        console.warn('[ingest] Failed to update vehicle position:', dbError.message);
      }

      // TODO: Broadcast vehicle position via WebSocket when available
      // For now, just log it
      console.log(`[ingest] Vehicle ${vehicleId} position updated:`, {
        lat: latestPosition.lat,
        lng: latestPosition.lng,
        heading,
        routeId,
        cleaning
      });

      res.json({
        vehicleId,
        cleaning,
        snappedCount: gps.length,
        position: { lat: latestPosition.lat, lng: latestPosition.lng, heading }
      });
    } catch (error: any) {
      console.error('[ingest] Error processing GPS data:', error);
      res.status(500).json({ error: 'Failed to process GPS data.' });
    }
  });

  registerLegacyRoutes({ app, dal, db: dal.db, authenticateRequest, reportService });

  return { app, dal, reportService };
}

export async function startServer(port = PORT) {
  const { app, reportService } = await createApp();

  reportService.schedule();

  return new Promise((resolve) => {
    const server = app.listen(port, () => {
      console.log(`API server listening on port ${port}`);
      resolve({ app, server });
    });
  });
}

if (require.main === module) {
  startServer().catch((err) => {
    console.error('Failed to start API server', err);
    process.exit(1);
  });
}

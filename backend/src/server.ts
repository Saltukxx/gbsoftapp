import http from 'http';
import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import ingestRouter from './routes/ingest';
import segmentsRouter from './routes/segments';
import { initWebSocketServer } from './ws';

dotenv.config();

const PORT = Number(process.env.PORT || 3003);
const app = express();

app.use(cors());
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: false }));

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', service: 'telemetry-backend' });
});

app.use(ingestRouter);
app.use(segmentsRouter);

const server = http.createServer(app);
initWebSocketServer(server);

server.listen(PORT, () => {
  console.log(`[backend] telemetry service listening on port ${PORT}`);
});

process.on('SIGTERM', () => {
  console.log('[backend] received SIGTERM, shutting down');
  server.close(() => process.exit(0));
});

process.on('SIGINT', () => {
  console.log('[backend] received SIGINT, shutting down');
  server.close(() => process.exit(0));
});

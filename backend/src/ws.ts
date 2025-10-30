// backend/src/ws.ts
// WebSocket broadcaster for segment status and vehicle position updates.

import { Server as HttpServer } from 'http';
import { Server as HttpsServer } from 'https';
import { WebSocketServer } from 'ws';

export interface SegmentStatusMessage {
  type: 'segment_status';
  id: string;
  status: 'clean' | 'dirty';
  updated_at?: string;
}

export interface VehiclePositionMessage {
  type: 'vehicle_position';
  vehicleId: string;
  lat: number;
  lng: number;
  timestamp: string;
  routeId?: string;
  nextStopId?: string;
  progress?: number;
  heading?: number;
  speed?: number;
  cleaning?: boolean;
}

type WebSocketMessage = SegmentStatusMessage | VehiclePositionMessage;

let wss: WebSocketServer | null = null;

// Store last known vehicle positions for new clients
const vehiclePositions = new Map<string, VehiclePositionMessage>();

export function initWebSocketServer(server: HttpServer | HttpsServer): void {
  wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (socket) => {
    // Send ready message
    socket.send(JSON.stringify({ type: 'ready' }));

    // Send all current vehicle positions to new client
    if (vehiclePositions.size > 0) {
      vehiclePositions.forEach((position) => {
        socket.send(JSON.stringify(position));
      });
    }
  });
}

export function broadcastSegmentStatus(payload: SegmentStatusMessage): void {
  if (!wss || wss.clients.size === 0) {
    return;
  }

  const message = JSON.stringify(payload);
  wss.clients.forEach((client) => {
    if (client.readyState === client.OPEN) {
      client.send(message);
    }
  });
}

export function broadcastVehiclePosition(payload: VehiclePositionMessage): void {
  if (!wss || wss.clients.size === 0) {
    return;
  }

  // Store the latest position
  vehiclePositions.set(payload.vehicleId, payload);

  const message = JSON.stringify(payload);
  wss.clients.forEach((client) => {
    if (client.readyState === client.OPEN) {
      client.send(message);
    }
  });
}

export function getVehiclePositions(): Map<string, VehiclePositionMessage> {
  return vehiclePositions;
}

export function clearVehiclePosition(vehicleId: string): void {
  vehiclePositions.delete(vehicleId);
}

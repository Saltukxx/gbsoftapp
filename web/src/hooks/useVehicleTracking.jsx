// web/src/hooks/useVehicleTracking.jsx
// Hook for real-time vehicle position tracking via WebSocket

import { useEffect, useState, useRef, useCallback } from 'react';
import { useAuth } from './useAuth';

const getWsUrl = (token) => {
  const wsProtocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const wsHost = window.location.hostname;
  // Default to port 3002 for local development (backend port), use same host in production
  const wsPort = window.location.hostname === 'localhost' ? '3002' : window.location.port;
  const wsBase = wsPort ? `${wsHost}:${wsPort}` : wsHost;
  return `${wsProtocol}//${wsBase}/ws-notifications?token=${token}`;
};

export function useVehicleTracking() {
  const { token } = useAuth();
  const [vehiclePositions, setVehiclePositions] = useState(new Map());
  const [connected, setConnected] = useState(false);
  const wsRef = useRef(null);
  const reconnectTimeoutRef = useRef(null);

  const connect = useCallback(() => {
    if (!token) {
      console.log('[useVehicleTracking] No token available, skipping connection');
      return;
    }

    if (wsRef.current?.readyState === WebSocket.OPEN) {
      return;
    }

    try {
      const wsUrl = getWsUrl(token);
      const ws = new WebSocket(wsUrl);

      ws.addEventListener('open', () => {
        console.log('[useVehicleTracking] WebSocket connected');
        setConnected(true);
      });

      ws.addEventListener('message', (event) => {
        try {
          const message = JSON.parse(event.data);

          if (message.type === 'vehicle_position') {
            const positionData = message.payload || message;
            setVehiclePositions((prev) => {
              const next = new Map(prev);
              next.set(positionData.vehicleId, {
                vehicleId: positionData.vehicleId,
                lat: positionData.lat,
                lng: positionData.lng,
                timestamp: positionData.timestamp,
                routeId: positionData.routeId,
                nextStopId: positionData.nextStopId,
                progress: positionData.progress,
                heading: positionData.heading,
                speed: positionData.speed,
                cleaning: positionData.cleaning,
                receivedAt: Date.now()
              });
              return next;
            });
          }
        } catch (error) {
          console.warn('[useVehicleTracking] Failed to parse message:', error);
        }
      });

      ws.addEventListener('close', () => {
        console.log('[useVehicleTracking] WebSocket closed, will reconnect...');
        setConnected(false);
        wsRef.current = null;
        
        // Reconnect after 3 seconds
        reconnectTimeoutRef.current = setTimeout(() => {
          connect();
        }, 3000);
      });

      ws.addEventListener('error', (error) => {
        console.error('[useVehicleTracking] WebSocket error:', error);
      });

      wsRef.current = ws;
    } catch (error) {
      console.error('[useVehicleTracking] Failed to create WebSocket:', error);
      reconnectTimeoutRef.current = setTimeout(() => {
        connect();
      }, 3000);
    }
  }, [token]);

  useEffect(() => {
    connect();

    return () => {
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
      }
      if (wsRef.current) {
        wsRef.current.close();
      }
    };
  }, [connect]);

  // Clean up stale positions (older than 5 minutes)
  useEffect(() => {
    const interval = setInterval(() => {
      const now = Date.now();
      setVehiclePositions((prev) => {
        const next = new Map(prev);
        let hasChanges = false;

        next.forEach((position, vehicleId) => {
          if (now - position.receivedAt > 5 * 60 * 1000) {
            next.delete(vehicleId);
            hasChanges = true;
          }
        });

        return hasChanges ? next : prev;
      });
    }, 30000); // Check every 30 seconds

    return () => clearInterval(interval);
  }, []);

  const getVehiclePosition = useCallback((vehicleId) => {
    return vehiclePositions.get(String(vehicleId));
  }, [vehiclePositions]);

  const getVehiclesOnRoute = useCallback((routeId) => {
    const vehicles = [];
    vehiclePositions.forEach((position) => {
      if (position.routeId === routeId) {
        vehicles.push(position);
      }
    });
    return vehicles;
  }, [vehiclePositions]);

  return {
    vehiclePositions,
    connected,
    getVehiclePosition,
    getVehiclesOnRoute
  };
}


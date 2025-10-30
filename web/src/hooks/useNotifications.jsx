import { useEffect, useRef, useCallback, useState } from 'react';

const WS_BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:3002').replace('http', 'ws');
const WS_RECONNECT_DELAYS = [1000, 2000, 5000, 10000, 30000]; // Exponential backoff

export function useNotifications({ token, onNotification, onUnreadCountUpdate }) {
  const wsRef = useRef(null);
  const reconnectAttemptRef = useRef(0);
  const reconnectTimerRef = useRef(null);
  const [isConnected, setIsConnected] = useState(false);

  const connect = useCallback(() => {
    if (!token) {
      return;
    }

    // Clean up existing connection
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }

    try {
      const wsUrl = `${WS_BASE_URL}/ws-notifications?token=${encodeURIComponent(token)}`;
      const ws = new WebSocket(wsUrl);

      ws.onopen = () => {
        console.log('[ws] Connected to notification server');
        setIsConnected(true);
        reconnectAttemptRef.current = 0;
      };

      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          
          if (data.type === 'connected') {
            console.log('[ws] Authentication successful', data.userId);
          } else if (data.type === 'notification') {
            console.log('[ws] Received notification', data.payload);
            if (onNotification) {
              onNotification(data.payload);
            }
            if (onUnreadCountUpdate) {
              onUnreadCountUpdate((prev) => prev + 1);
            }
          } else if (data.type === 'error') {
            console.error('[ws] Server error:', data.message);
          }
        } catch (error) {
          console.error('[ws] Failed to parse message', error);
        }
      };

      ws.onerror = (error) => {
        console.error('[ws] Connection error', error);
      };

      ws.onclose = () => {
        console.log('[ws] Connection closed');
        setIsConnected(false);
        wsRef.current = null;

        // Attempt reconnection with exponential backoff
        const delayIndex = Math.min(reconnectAttemptRef.current, WS_RECONNECT_DELAYS.length - 1);
        const delay = WS_RECONNECT_DELAYS[delayIndex];
        
        console.log(`[ws] Reconnecting in ${delay}ms (attempt ${reconnectAttemptRef.current + 1})`);
        
        reconnectTimerRef.current = setTimeout(() => {
          reconnectAttemptRef.current += 1;
          connect();
        }, delay);
      };

      wsRef.current = ws;
    } catch (error) {
      console.error('[ws] Failed to create WebSocket connection', error);
    }
  }, [token, onNotification, onUnreadCountUpdate]);

  useEffect(() => {
    if (token) {
      connect();
    }

    return () => {
      if (reconnectTimerRef.current) {
        clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [connect, token]);

  const disconnect = useCallback(() => {
    if (reconnectTimerRef.current) {
      clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
    setIsConnected(false);
  }, []);

  return {
    isConnected,
    disconnect
  };
}



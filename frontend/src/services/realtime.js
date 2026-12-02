import { SOCKET_ORIGIN } from './api';

const TRANSPORT_ENV = import.meta.env.VITE_REALTIME_TRANSPORT;
const IS_CLOUDFLARE_HOST =
  typeof window !== 'undefined' &&
  (/counter\.garix\.in$/.test(window.location.hostname) ||
    window.location.hostname.endsWith('.workers.dev'));

const USE_NATIVE_WS =
  TRANSPORT_ENV === 'ws' || (TRANSPORT_ENV !== 'socketio' && IS_CLOUDFLARE_HOST);

const PING_INTERVAL_MS = 12000;
const PONG_TIMEOUT_MS = 4500;

/**
 * Connects either to Cloudflare Durable Object WebSocket (/ws?room=...)
 * or Socket.IO (/socket.io) depending on build target, with zombie-socket detection,
 * exponential backoff, and online/visibility recovery for low-connectivity networks.
 */
export function subscribeRoom(room, handlers = {}) {
  const { onConnect, onDisconnect, onSyncNeeded, events = {} } = handlers;

  if (!USE_NATIVE_WS) {
    let disposed = false;
    let socket = null;

    const handleWake = () => {
      if (disposed) return;
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      if (socket && !socket.connected) {
        socket.connect();
      }
      onSyncNeeded?.();
    };

    window.addEventListener('online', handleWake);
    document.addEventListener('visibilitychange', handleWake);

    import('socket.io-client').then(({ io }) => {
      if (disposed) return;
      socket = io(SOCKET_ORIGIN, {
        transports: ['websocket', 'polling'],
        reconnectionDelay: 700,
        reconnectionDelayMax: 6000,
      });

      socket.on('connect', () => {
        onConnect?.();
        if (room === 'kitchen') socket.emit('join-kitchen');
        else if (room === 'admin') socket.emit('join-admin');
        else if (room.startsWith('order:')) socket.emit('join-order', room.slice(6));
      });

      socket.on('disconnect', () => onDisconnect?.());

      for (const [eventName, fn] of Object.entries(events)) {
        socket.on(eventName, fn);
      }
    });

    return () => {
      disposed = true;
      window.removeEventListener('online', handleWake);
      document.removeEventListener('visibilitychange', handleWake);
      socket?.disconnect();
    };
  }

  let closed = false;
  let ws = null;
  let retryTimer = null;
  let pingTimer = null;
  let pongTimer = null;
  let retryAttempt = 0;
  let wasConnected = false;

  const clearTimers = () => {
    if (pingTimer) {
      clearInterval(pingTimer);
      pingTimer = null;
    }
    if (pongTimer) {
      clearTimeout(pongTimer);
      pongTimer = null;
    }
    if (retryTimer) {
      clearTimeout(retryTimer);
      retryTimer = null;
    }
  };

  const forceReconnectNow = () => {
    if (closed) return;
    if (retryTimer) {
      clearTimeout(retryTimer);
      retryTimer = null;
    }
    if (ws) {
      try {
        ws.onopen = null;
        ws.onmessage = null;
        ws.onerror = null;
        ws.onclose = null;
        ws.close();
      } catch {
        // Ignore close errors on dead socket
      }
      ws = null;
    }
    if (wasConnected) {
      wasConnected = false;
      onDisconnect?.();
    }
    connect();
  };

  const sendPingWithWatchdog = (timeoutMs = PONG_TIMEOUT_MS) => {
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    try {
      ws.send(JSON.stringify({ type: 'ping', ts: Date.now() }));
    } catch {
      forceReconnectNow();
      return;
    }
    if (pongTimer) clearTimeout(pongTimer);
    pongTimer = setTimeout(() => {
      // Zombie / half-open TCP socket detected on flaky mobile network
      forceReconnectNow();
    }, timeoutMs);
  };

  const scheduleReconnect = () => {
    if (closed || retryTimer) return;
    const baseDelay = Math.min(8000, Math.round(600 * Math.pow(1.6, retryAttempt)));
    const jitter = Math.floor(Math.random() * 250);
    retryAttempt = Math.min(retryAttempt + 1, 8);
    retryTimer = setTimeout(() => {
      retryTimer = null;
      connect();
    }, baseDelay + jitter);
  };

  const connect = () => {
    if (closed) return;
    if (ws && (ws.readyState === WebSocket.CONNECTING || ws.readyState === WebSocket.OPEN)) {
      return;
    }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      scheduleReconnect();
      return;
    }

    clearTimers();

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const baseHost = SOCKET_ORIGIN.startsWith('http')
      ? new URL(SOCKET_ORIGIN).host
      : window.location.host;
    const url = `${protocol}//${baseHost}/ws?room=${encodeURIComponent(room)}`;

    const socket = new WebSocket(url);
    ws = socket;

    socket.onopen = () => {
      if (closed || ws !== socket) return;
      retryAttempt = 0;
      wasConnected = true;
      onConnect?.();
      pingTimer = setInterval(() => sendPingWithWatchdog(), PING_INTERVAL_MS);
    };

    socket.onmessage = (evt) => {
      if (pongTimer) {
        clearTimeout(pongTimer);
        pongTimer = null;
      }
      try {
        const msg = JSON.parse(evt.data);
        if (msg?.event && events[msg.event]) {
          events[msg.event](msg.payload);
        }
      } catch {
        // Ignore malformed non-JSON messages
      }
    };

    socket.onclose = () => {
      if (ws !== socket) return;
      if (pingTimer) {
        clearInterval(pingTimer);
        pingTimer = null;
      }
      if (pongTimer) {
        clearTimeout(pongTimer);
        pongTimer = null;
      }
      ws = null;
      wasConnected = false;
      onDisconnect?.();
      if (!closed) {
        scheduleReconnect();
      }
    };

    socket.onerror = () => {
      try {
        socket.close();
      } catch {
        // Ignore
      }
    };
  };

  const handleNetworkWake = () => {
    if (closed) return;
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
    onSyncNeeded?.();
    if (!ws || ws.readyState === WebSocket.CLOSED || ws.readyState === WebSocket.CLOSING) {
      retryAttempt = 0;
      forceReconnectNow();
    } else if (ws.readyState === WebSocket.OPEN) {
      sendPingWithWatchdog(2500);
    }
  };

  window.addEventListener('online', handleNetworkWake);
  document.addEventListener('visibilitychange', handleNetworkWake);

  connect();

  return () => {
    closed = true;
    window.removeEventListener('online', handleNetworkWake);
    document.removeEventListener('visibilitychange', handleNetworkWake);
    clearTimers();
    if (ws) {
      try {
        ws.onopen = null;
        ws.onmessage = null;
        ws.onerror = null;
        ws.onclose = null;
        ws.close();
      } catch {
        // Ignore
      }
      ws = null;
    }
  };
}

import { SOCKET_ORIGIN } from './api';

const USE_NATIVE_WS = import.meta.env.VITE_REALTIME_TRANSPORT === 'ws';

/**
 * Connects either to Cloudflare Durable Object WebSocket (/ws?room=...)
 * or Socket.IO (/socket.io) depending on build target, returning a cleanup function.
 */
export function subscribeRoom(room, handlers = {}) {
  const { onConnect, onDisconnect, events = {} } = handlers;

  if (!USE_NATIVE_WS) {
    let disposed = false;
    let socket = null;

    import('socket.io-client').then(({ io }) => {
      if (disposed) return;
      socket = io(SOCKET_ORIGIN, { transports: ['websocket', 'polling'] });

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
      socket?.disconnect();
    };
  }

  let closed = false;
  let ws = null;
  let retryTimer = null;
  let pingTimer = null;

  const connect = () => {
    if (closed) return;
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const baseHost = SOCKET_ORIGIN.startsWith('http')
      ? new URL(SOCKET_ORIGIN).host
      : window.location.host;
    const url = `${protocol}//${baseHost}/ws?room=${encodeURIComponent(room)}`;

    ws = new WebSocket(url);

    ws.onopen = () => {
      onConnect?.();
      pingTimer = setInterval(() => {
        if (ws && ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'ping' }));
        }
      }, 25000);
    };

    ws.onmessage = (evt) => {
      try {
        const msg = JSON.parse(evt.data);
        if (msg?.event && events[msg.event]) {
          events[msg.event](msg.payload);
        }
      } catch {
        // Ignore malformed non-JSON messages
      }
    };

    ws.onclose = () => {
      if (pingTimer) clearInterval(pingTimer);
      onDisconnect?.();
      if (!closed) {
        retryTimer = setTimeout(connect, 2500);
      }
    };

    ws.onerror = () => {
      ws?.close();
    };
  };

  connect();

  return () => {
    closed = true;
    if (pingTimer) clearInterval(pingTimer);
    if (retryTimer) clearTimeout(retryTimer);
    ws?.close();
  };
}

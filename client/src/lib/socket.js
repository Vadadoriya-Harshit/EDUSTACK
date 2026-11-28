const SOCKET_URL = import.meta.env.VITE_API_URL || undefined;

/**
 * Connects a Socket.IO client, forcing WebSocket transport in production
 * so Vercel Fluid Compute connections do not stall on sticky HTTP long-polling.
 */
export async function connectSocket() {
  const { io } = await import('socket.io-client');
  return io(SOCKET_URL, {
    withCredentials: true,
    ...(import.meta.env.PROD ? { transports: ['websocket'] } : {}),
  });
}

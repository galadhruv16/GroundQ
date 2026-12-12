import net from 'node:net';

function isHostPortInUse(host, port) {
  return new Promise((resolve) => {
    const socket = net.createConnection({ host, port });
    socket.once('connect', () => {
      socket.destroy();
      resolve(true);
    });
    socket.once('error', () => resolve(false));
  });
}

export async function isPortInUse(port) {
  const [v4, v6] = await Promise.all([
    isHostPortInUse('127.0.0.1', port),
    isHostPortInUse('::1', port),
  ]);
  return v4 || v6;
}

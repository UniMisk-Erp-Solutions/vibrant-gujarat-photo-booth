// The development and preview servers forward /api to the backend on this
// computer. With `--host` they are visible on the network, so /api is refused to
// every other device. A tablet on USB (`adb reverse`) counts as this computer.
export function isLoopback(address = '') {
  return address === '::1' || /^(::ffff:)?127\./.test(address);
}

export function apiGuard(req, res, next) {
  if (!req.url.startsWith('/api') || isLoopback(req.socket.remoteAddress)) return next();
  res.statusCode = 403;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify({ detail: { code: 'unavailable' } }));
}

export function localApiOnly() {
  return {
    name: 'local-api-only',
    configureServer(server) {
      server.middlewares.use(apiGuard);
    },
    configurePreviewServer(server) {
      server.middlewares.use(apiGuard);
    },
  };
}

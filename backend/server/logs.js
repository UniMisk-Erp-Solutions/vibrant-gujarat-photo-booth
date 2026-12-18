// A small logger, and the access log with visitors' links kept out of it.
const PRIVATE_PATH = /(\/api\/generations\/|\/d\/)[^/?\s]+/g;

// A job ID or download token in a logged path would be a working link
export const hideSecretPaths = (text) => String(text).replace(PRIVATE_PATH, '$1:id');

const stamp = () => new Date().toISOString().replace('T', ' ').slice(0, 19);

export function logger(name = 'photobooth') {
  const write = (level, message) => {
    if (process.env.BOOTH_QUIET === '1') return;
    console.log(`${stamp()} ${level} ${name}: ${message}`);
  };
  return { info: (m) => write('INFO', m), warning: (m) => write('WARNING', m), error: (m) => write('ERROR', m) };
}

export function accessLog(log = logger('access')) {
  return (req, res, next) => {
    res.on('finish', () => {
      log.info(hideSecretPaths(`${req.method} ${req.originalUrl.split('?')[0]} ${res.statusCode}`));
    });
    next();
  };
}

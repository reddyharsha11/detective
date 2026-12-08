const serialize = (level, message, meta = {}) =>
  JSON.stringify({
    timestamp: new Date().toISOString(),
    level,
    message,
    ...meta
  });

export const logger = {
  info: (message, meta = {}) => {
    if (process.env.NODE_ENV === 'test') return;
    process.stdout.write(`${serialize('info', message, meta)}\n`);
  },
  error: (message, meta = {}) => {
    if (process.env.NODE_ENV === 'test') return;
    process.stderr.write(`${serialize('error', message, meta)}\n`);
  }
};

export function errorHandler(err, req, res, _next) {
  const status = err.statusCode || err.status || 500;
  const message = err.message || 'Internal server error';
  if (status >= 500) {
    console.error('[API Error]', err);
  }
  res.status(status).json({
    error: message,
    ...(process.env.NODE_ENV === 'development' && status >= 500 ? { detail: err.stack } : {}),
  });
}

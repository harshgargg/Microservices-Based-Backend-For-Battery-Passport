export function notFound(req, res) {
  return res.status(404).json({ message: 'Route not found' });
}

export function errorHandler(err, req, res, next) {
  console.error(err);
  return res.status(err.status || 500).json({ message: err.message || 'Server error' });
}
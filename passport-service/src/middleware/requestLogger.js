import logger from '../logger.js';

export default function requestLogger(req, res, next) {
  logger.info('request', { method: req.method, path: req.path, user: req.user?.id });
  next();
}
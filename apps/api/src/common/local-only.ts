import type { NextFunction, Request, Response } from 'express';

/**
 * There is no login, so protect the localhost API from other websites open in the browser:
 * the Host check blocks DNS rebinding and the Origin check blocks cross-site writes.
 */
export function localOnly(allowedOrigin: string) {
  return (req: Request, res: Response, next: NextFunction) => {
    const hostOk = req.hostname === 'localhost' || req.hostname === '127.0.0.1';
    const origin = req.headers.origin;
    const originOk = req.method === 'GET' || !origin || origin === allowedOrigin;
    if (hostOk && originOk) return next();
    res.status(403).json({ statusCode: 403, message: 'Forbidden' });
  };
}

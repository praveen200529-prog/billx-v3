import type { NextFunction, Request, Response } from 'express';

// Express 4 does not forward async route rejections to error middleware automatically.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const Layer = require('express/lib/router/layer');

const origHandleRequest = Layer.prototype.handle_request;
Layer.prototype.handle_request = function handle_request(
  req: Request,
  res: Response,
  next: NextFunction
) {
  const fn = this.handle;
  if (typeof fn !== 'function' || fn.length > 3) {
    return origHandleRequest.call(this, req, res, next);
  }
  try {
    const result = fn(req, res, next);
    if (result && typeof (result as Promise<unknown>).catch === 'function') {
      (result as Promise<unknown>).catch(next);
    }
  } catch (err) {
    next(err);
  }
};

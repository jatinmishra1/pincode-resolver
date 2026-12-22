import { AppError } from '../lib/errors.js';

export const notFoundHandler = () => {
  throw new AppError(404, 'ROUTE_NOT_FOUND', 'This route does not exist.');
};

export const errorHandler = (error, req, res, _next) => {
  const appError = toAppError(error);
  if (appError.status >= 500) req.log.error({ err: error }, 'request failed');
  res.status(appError.status).json({ error: { code: appError.code, message: appError.message } });
};

function toAppError(error) {
  if (error instanceof AppError) return error;
  if (error instanceof URIError)
    return new AppError(400, 'INVALID_PINCODE', 'The pincode is not valid text.');
  return new AppError(500, 'INTERNAL_ERROR', 'Something went wrong.');
}

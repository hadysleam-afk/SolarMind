import { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';

export const errorHandler = (
  err: any,
  req: Request,
  res: Response,
  next: NextFunction
) => {
  // Handle Zod Validation Errors
  if (err instanceof ZodError) {
    return res.status(400).json({
      success: false,
      error: 'Validation Error',
      details: err.errors.map(e => ({
        path: e.path.join('.'),
        message: e.message,
      })),
    });
  }

  // Handle Multer Errors
  if (err.name === 'MulterError') {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({
        success: false,
        error: 'Uploaded image file exceeds the 10MB limit',
      });
    }
    return res.status(400).json({
      success: false,
      error: `Upload Error: ${err.message}`,
    });
  }

  // Everything else is unexpected. Its message can name a table, a constraint or an
  // upstream service, so it is logged here and never sent to the caller.
  const rawStatus = typeof err.statusCode === 'number' ? err.statusCode : err.status;
  const status = typeof rawStatus === 'number' && rawStatus >= 400 && rawStatus <= 599 ? rawStatus : 500;

  console.error(`[API Error] ${req.method} ${req.url} (${status}):`, err);

  if (status >= 500) {
    return res.status(status).json({
      success: false,
      error: 'Something went wrong on our side. The failure is logged; try again in a moment.',
      code: 'INTERNAL_ERROR',
      stack: process.env.NODE_ENV === 'development' ? err.stack : undefined,
    });
  }

  return res.status(status).json({
    success: false,
    error: err.message || 'Request failed',
    stack: process.env.NODE_ENV === 'development' ? err.stack : undefined,
  });
};

/**
 * An error the API means to answer with.
 *
 * The handler in middleware/error.ts turns this into the JSON the web app shows, so a
 * refusal reaches the person with the sentence we wrote for them instead of a stack
 * trace or a bare status code.
 */
export class ApiError extends Error {
  readonly statusCode: number;
  readonly code: string;
  readonly details?: Record<string, unknown>;

  constructor(
    statusCode: number,
    message: string,
    code = 'ERROR',
    details?: Record<string, unknown>
  ) {
    super(message);
    this.name = 'ApiError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

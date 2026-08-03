import { HTTP_STATUS, type HttpStatusCode } from '~/constants/http-status';
import { HttpError } from '~/http-error';

export type ValidationErrors = Record<string, string[]>;

export class ValidationError extends HttpError<{ errors: ValidationErrors }> {
  constructor(errors: ValidationErrors, message = 'Validation failed') {
    super(HTTP_STATUS.BAD_REQUEST, message, { name: 'ValidationError', details: { errors } });
  }
}

export class UnauthorizedError extends HttpError {
  constructor(message = 'Unauthorized') {
    super(HTTP_STATUS.UNAUTHORIZED, message, { name: 'UnauthorizedError' });
  }
}

export class ForbiddenError extends HttpError {
  constructor(message = 'Forbidden') {
    super(HTTP_STATUS.FORBIDDEN, message, { name: 'ForbiddenError' });
  }
}

export class NotFoundError extends HttpError {
  constructor(message = 'Not found') {
    super(HTTP_STATUS.NOT_FOUND, message, { name: 'NotFoundError' });
  }
}

export class ConflictError extends HttpError {
  constructor(message = 'Conflict') {
    super(HTTP_STATUS.CONFLICT, message, { name: 'ConflictError' });
  }
}

export function httpError(status: HttpStatusCode, message: string, name = 'HttpError'): HttpError {
  return new HttpError(status, message, { name });
}

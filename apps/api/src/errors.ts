import type { ErrorCode } from '@vizo/shared';

const STATUS = {
  invalid: 400,
  unauthorized: 401,
  forbidden: 403,
  not_found: 404,
  conflict: 409,
  too_large: 413,
  rate_limited: 429,
  server: 500,
} as const satisfies Partial<Record<ErrorCode, number>>;

export type HttpCode = keyof typeof STATUS;

/** Thrown anywhere in a handler; the error handler turns it into the shared `ErrorBody`. */
export class HttpError extends Error {
  constructor(
    readonly code: HttpCode,
    message?: string,
  ) {
    super(message ?? code);
  }
  get status(): number {
    return STATUS[this.code];
  }
}

export const fail = (code: HttpCode, message?: string): never => {
  throw new HttpError(code, message);
};

/** A unique index rejected an insert (Mongo 11000 / Memory equivalent). */
export class DuplicateError extends Error {}

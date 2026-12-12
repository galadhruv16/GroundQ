import type { ErrorRequestHandler } from 'express';
import { HttpError } from '../lib/http-error.js';

type SupabaseError = {
  body?: unknown;
  code?: string;
  details?: string;
  message?: string;
  status?: number;
};

const isJsonSyntaxError = (error: unknown): boolean =>
  error instanceof SyntaxError &&
  typeof (error as SupabaseError).status === 'number' &&
  (error as SupabaseError).status === 400 &&
  'body' in error;

const getErrorResponse = (error: unknown) => {
  if (!error || typeof error !== 'object') {
    return {
      body: {
        error: {
          code: 'INTERNAL_ERROR',
          details: {},
          message: 'Internal server error',
        },
      },
      status: 500,
    };
  }

  if (error instanceof HttpError) {
    return {
      body: {
        error: {
          code: error.code,
          details: error.details,
          message: error.message,
        },
      },
      status: error.statusCode,
    };
  }

  if (isJsonSyntaxError(error)) {
    return {
      body: {
        error: {
          code: 'VALIDATION_ERROR',
          details: {},
          message: 'Request body contains malformed JSON.',
        },
      },
      status: 400,
    };
  }

  const typedError = error as SupabaseError;

  switch (typedError.code) {
    case 'PGRST116':
      return {
        body: {
          error: {
            code: 'NOT_FOUND',
            details: {},
            message: 'The requested resource was not found.',
          },
        },
        status: 404,
      };
    case '42501':
      return {
        body: {
          error: {
            code: 'FORBIDDEN',
            details: {},
            message: 'You do not have access to this resource.',
          },
        },
        status: 403,
      };
    case '23505':
      return {
        body: {
          error: {
            code: 'CONFLICT',
            details: {},
            message: 'The requested resource conflicts with existing data.',
          },
        },
        status: 409,
      };
    case '22P02':
      return {
        body: {
          error: {
            code: 'VALIDATION_ERROR',
            details: {},
            message: 'The request contains invalid data.',
          },
        },
        status: 400,
      };
    default:
      if (typedError.message && typedError.message.includes('CORS')) {
        return {
          body: {
            error: {
              code: 'FORBIDDEN',
              details: {},
              message: typedError.message,
            },
          },
          status: 403,
        };
      }
      return {
        body: {
          error: {
            code: 'INTERNAL_ERROR',
            details: {},
            message: 'Internal server error',
          },
        },
        status:
          typedError.status && typedError.status >= 400
            ? typedError.status
            : 500,
      };
  }
};

export const errorHandler: ErrorRequestHandler = (
  error,
  _request,
  response,
  _next,
) => {
  console.error(error);
  const result = getErrorResponse(error);
  response.status(result.status).json(result.body);
};

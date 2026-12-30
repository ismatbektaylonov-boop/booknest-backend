import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Response } from 'express';
import { GraphQLError } from 'graphql';

const graphqlCodes: Record<number, string> = {
  400: 'BAD_USER_INPUT',
  401: 'UNAUTHENTICATED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  409: 'CONFLICT',
  429: 'TOO_MANY_REQUESTS',
  503: 'SERVICE_UNAVAILABLE',
};

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void | GraphQLError {
    const status =
      exception instanceof HttpException
        ? exception.getStatus()
        : HttpStatus.INTERNAL_SERVER_ERROR;
    const response =
      exception instanceof HttpException ? exception.getResponse() : undefined;
    const message =
      status >= 500
        ? status === 503
          ? 'Service unavailable'
          : 'Internal server error'
        : typeof response === 'string'
          ? response
          : ((response as { message?: string | string[] } | undefined)
              ?.message ?? 'Request failed');
    if (!(exception instanceof HttpException))
      this.logger.error('Unhandled application exception');
    if (host.getType<string>() === 'graphql') {
      return new GraphQLError(
        Array.isArray(message) ? message.join(', ') : message,
        {
          extensions: {
            code:
              (typeof response === 'object' &&
              'bookingCode' in response &&
              typeof response.bookingCode === 'string'
                ? response.bookingCode
                : undefined) ??
              graphqlCodes[status] ??
              'INTERNAL_SERVER_ERROR',
          },
        },
      );
    }
    host
      .switchToHttp()
      .getResponse<Response>()
      .status(status)
      .json({ statusCode: status, message });
  }
}

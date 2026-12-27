import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';
import type { Response } from 'express';
import { GraphQLError } from 'graphql';

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void | GraphQLError {
    const status = exception instanceof HttpException ? exception.getStatus() : HttpStatus.INTERNAL_SERVER_ERROR;
    const response = exception instanceof HttpException ? exception.getResponse() : undefined;
    const message = status >= 500 ? (status === 503 ? 'Service unavailable' : 'Internal server error') :
      typeof response === 'string' ? response : (response as { message?: string | string[] } | undefined)?.message ?? 'Request failed';
    if (!(exception instanceof HttpException)) this.logger.error('Unhandled application exception');
    if (host.getType<string>() === 'graphql') {
      return new GraphQLError(Array.isArray(message) ? message.join(', ') : message, {
        extensions: { code: status >= 500 ? 'INTERNAL_SERVER_ERROR' : 'BAD_USER_INPUT' },
      });
    }
    host.switchToHttp().getResponse<Response>().status(status).json({ statusCode: status, message });
  }
}

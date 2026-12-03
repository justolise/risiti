import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { Response } from 'express';
import type { RequestWithId } from './request-id.middleware';

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse<Response>();
    const req = ctx.getRequest<RequestWithId>();
    const requestId = req.requestId ?? 'unknown';

    let statusCode = HttpStatus.INTERNAL_SERVER_ERROR;
    let error = 'Internal Server Error';
    let message: string | string[] = 'Something went wrong on our side. Try again.';

    if (exception instanceof HttpException) {
      statusCode = exception.getStatus();
      const body = exception.getResponse();
      if (typeof body === 'string') {
        message = body;
      } else if (typeof body === 'object' && body !== null) {
        const record = body as Record<string, unknown>;
        if (typeof record.error === 'string') {
          error = record.error;
        } else {
          error = HttpStatus[statusCode] ?? 'Error';
        }
        if (typeof record.message === 'string' || Array.isArray(record.message)) {
          message = record.message as string | string[];
        }
      }
      if (statusCode >= 500) {
        this.logger.error(
          `[${requestId}] ${req.method} ${req.originalUrl} -> ${statusCode}`,
          exception instanceof Error ? exception.stack : undefined,
        );
      } else {
        this.logger.warn(`[${requestId}] ${req.method} ${req.originalUrl} -> ${statusCode}`);
      }
    } else if (exception instanceof Prisma.PrismaClientKnownRequestError) {
      if (exception.code === 'P2002') {
        statusCode = HttpStatus.CONFLICT;
        error = 'Conflict';
        message = 'A record with those details already exists.';
      } else if (exception.code === 'P2025') {
        statusCode = HttpStatus.NOT_FOUND;
        error = 'Not Found';
        message = 'Record not found.';
      } else {
        statusCode = HttpStatus.INTERNAL_SERVER_ERROR;
        error = 'Internal Server Error';
        message = 'Could not save data. Please try again.';
      }
      this.logger.error(
        `[${requestId}] Prisma ${exception.code} on ${req.method} ${req.originalUrl}`,
        exception.stack,
      );
    } else if (exception instanceof Prisma.PrismaClientValidationError) {
      statusCode = HttpStatus.BAD_REQUEST;
      error = 'Bad Request';
      message = 'Invalid request data.';
      this.logger.warn(`[${requestId}] Prisma validation error on ${req.method} ${req.originalUrl}`);
    } else {
      this.logger.error(
        `[${requestId}] Unhandled error on ${req.method} ${req.originalUrl}: ${
          exception instanceof Error ? exception.message : String(exception)
        }`,
        exception instanceof Error ? exception.stack : undefined,
      );
    }

    res.status(statusCode).json({
      statusCode,
      error,
      message,
      requestId,
    });
  }
}

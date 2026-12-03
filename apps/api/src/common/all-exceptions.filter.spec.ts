import { BadRequestException, type ArgumentsHost } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AllExceptionsFilter } from './all-exceptions.filter';

describe('AllExceptionsFilter', () => {
  const filter = new AllExceptionsFilter();

  function makeHost(requestId = 'req-12345678') {
    const json = jest.fn();
    const status = jest.fn(() => ({ json }));
    const req = {
      method: 'POST',
      originalUrl: '/api/v1/expenses',
      requestId,
    };
    const host = {
      switchToHttp: () => ({
        getResponse: () => ({ status }),
        getRequest: () => req,
      }),
    } as unknown as ArgumentsHost;

    return { host, status, json };
  }

  it('formats HttpException uniformly with requestId', () => {
    const { host, status, json } = makeHost();
    filter.catch(new BadRequestException(['field is invalid']), host);

    expect(status).toHaveBeenCalledWith(400);
    expect(json).toHaveBeenCalledWith({
      statusCode: 400,
      error: 'Bad Request',
      message: ['field is invalid'],
      requestId: 'req-12345678',
    });
  });

  it('masks Prisma errors and unhandled errors without leaking internal details', () => {
    const p2002 = new Prisma.PrismaClientKnownRequestError('Unique constraint failed on table X', {
      code: 'P2002',
      clientVersion: '6.19.3',
    });
    const r1 = makeHost('req-p2002-11');
    filter.catch(p2002, r1.host);
    expect(r1.status).toHaveBeenCalledWith(409);
    expect(r1.json).toHaveBeenCalledWith({
      statusCode: 409,
      error: 'Conflict',
      message: 'A record with those details already exists.',
      requestId: 'req-p2002-11',
    });

    const r2 = makeHost('req-unkn-22');
    filter.catch(new Error('SELECT * FROM secret_table crashed'), r2.host);
    expect(r2.status).toHaveBeenCalledWith(500);
    expect(r2.json).toHaveBeenCalledWith({
      statusCode: 500,
      error: 'Internal Server Error',
      message: 'Something went wrong on our side. Try again.',
      requestId: 'req-unkn-22',
    });
  });
});

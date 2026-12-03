import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RolesGuard } from './roles.guard';

function ctx(user: unknown): ExecutionContext {
  return {
    getHandler: () => undefined,
    getClass: () => undefined,
    switchToHttp: () => ({ getRequest: () => ({ user }) }),
  } as unknown as ExecutionContext;
}

describe('RolesGuard', () => {
  const reflector = { getAllAndOverride: jest.fn() } as unknown as Reflector;
  const guard = new RolesGuard(reflector);

  it('allows any user when no roles are required', () => {
    (reflector.getAllAndOverride as jest.Mock).mockReturnValue(undefined);
    expect(guard.canActivate(ctx({ role: 'STAFF' }))).toBe(true);
  });

  it('allows a user whose role is required', () => {
    (reflector.getAllAndOverride as jest.Mock).mockReturnValue(['OWNER']);
    expect(guard.canActivate(ctx({ role: 'OWNER' }))).toBe(true);
  });

  it('blocks a user whose role is not required', () => {
    (reflector.getAllAndOverride as jest.Mock).mockReturnValue(['OWNER']);
    expect(() => guard.canActivate(ctx({ role: 'STAFF' }))).toThrow(ForbiddenException);
  });

  it('blocks when there is no authenticated user', () => {
    (reflector.getAllAndOverride as jest.Mock).mockReturnValue(['OWNER']);
    expect(() => guard.canActivate(ctx(undefined))).toThrow(ForbiddenException);
  });
});

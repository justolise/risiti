import { ForbiddenException, type ExecutionContext } from '@nestjs/common';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import { Reflector } from '@nestjs/core';
import { ROLES_KEY } from '../../auth/roles.decorator';
import { RolesGuard } from '../../auth/roles.guard';
import { PaymentsController } from './payments.controller';
import type { PaymentsService } from './payments.service';

describe('PaymentsController role checks', () => {
  const reflector = new Reflector();
  const guard = new RolesGuard(reflector);
  const service = {
    voidPayment: jest.fn().mockResolvedValue({ id: 'p1', status: 'VOIDED' }),
  } as unknown as PaymentsService;
  const controller = new PaymentsController(service);

  it('protects DELETE /payments/:id with RolesGuard and @Roles("OWNER")', () => {
    const method = PaymentsController.prototype.voidPayment;
    const guards = Reflect.getMetadata(GUARDS_METADATA, method) as unknown[];
    const roles = reflector.getAllAndOverride<string[]>(ROLES_KEY, [method, PaymentsController]);

    expect(guards).toContain(RolesGuard);
    expect(roles).toEqual(['OWNER']);
  });

  it('blocks STAFF from voiding a payment and allows OWNER', async () => {
    const makeCtx = (role: 'OWNER' | 'STAFF'): ExecutionContext =>
      ({
        getHandler: () => PaymentsController.prototype.voidPayment,
        getClass: () => PaymentsController,
        switchToHttp: () => ({ getRequest: () => ({ user: { id: 'u1', orgId: 'o1', role } }) }),
      }) as unknown as ExecutionContext;

    expect(() => guard.canActivate(makeCtx('STAFF'))).toThrow(ForbiddenException);
    expect(guard.canActivate(makeCtx('OWNER'))).toBe(true);

    await expect(
      controller.voidPayment({ id: 'u1', orgId: 'o1', role: 'OWNER', email: 'a@b.co' }, 'p1'),
    ).resolves.toEqual({ id: 'p1', status: 'VOIDED' });
    expect(service.voidPayment).toHaveBeenCalledWith('o1', 'p1');
  });
});

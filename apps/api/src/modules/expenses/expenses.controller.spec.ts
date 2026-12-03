import { ForbiddenException, type ExecutionContext } from '@nestjs/common';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import { Reflector } from '@nestjs/core';
import { ROLES_KEY } from '../../auth/roles.decorator';
import { RolesGuard } from '../../auth/roles.guard';
import { ExpensesController } from './expenses.controller';
import type { ExpensesService } from './expenses.service';

describe('ExpensesController role checks', () => {
  const reflector = new Reflector();
  const guard = new RolesGuard(reflector);
  const service = { softDelete: jest.fn().mockResolvedValue({ deleted: true }) } as unknown as ExpensesService;
  const controller = new ExpensesController(service);

  it('protects DELETE /expenses/:id with RolesGuard and @Roles("OWNER")', () => {
    const method = ExpensesController.prototype.remove;
    const guards = Reflect.getMetadata(GUARDS_METADATA, method) as unknown[];
    const roles = reflector.getAllAndOverride<string[]>(ROLES_KEY, [method, ExpensesController]);

    expect(guards).toContain(RolesGuard);
    expect(roles).toEqual(['OWNER']);
  });

  it('blocks STAFF from deleting an expense and allows OWNER', async () => {
    const makeCtx = (role: 'OWNER' | 'STAFF'): ExecutionContext =>
      ({
        getHandler: () => ExpensesController.prototype.remove,
        getClass: () => ExpensesController,
        switchToHttp: () => ({ getRequest: () => ({ user: { id: 'u1', orgId: 'o1', role } }) }),
      }) as unknown as ExecutionContext;

    expect(() => guard.canActivate(makeCtx('STAFF'))).toThrow(ForbiddenException);
    expect(guard.canActivate(makeCtx('OWNER'))).toBe(true);

    await expect(
      controller.remove({ id: 'u1', orgId: 'o1', role: 'OWNER', email: 'a@b.co' }, 'exp-1'),
    ).resolves.toEqual({ deleted: true });
    expect(service.softDelete).toHaveBeenCalledWith('o1', 'exp-1');
  });
});

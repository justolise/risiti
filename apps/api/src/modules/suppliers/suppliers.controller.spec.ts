import { ForbiddenException, type ExecutionContext } from '@nestjs/common';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import { Reflector } from '@nestjs/core';
import { ROLES_KEY } from '../../auth/roles.decorator';
import { RolesGuard } from '../../auth/roles.guard';
import { SuppliersController } from './suppliers.controller';
import type { SuppliersService } from './suppliers.service';

describe('SuppliersController role checks', () => {
  const reflector = new Reflector();
  const guard = new RolesGuard(reflector);
  const service = { softDelete: jest.fn().mockResolvedValue({ deleted: true }) } as unknown as SuppliersService;
  const controller = new SuppliersController(service);

  it('protects DELETE /suppliers/:id with RolesGuard and @Roles("OWNER")', () => {
    const method = SuppliersController.prototype.remove;
    const guards = Reflect.getMetadata(GUARDS_METADATA, method) as unknown[];
    const roles = reflector.getAllAndOverride<string[]>(ROLES_KEY, [method, SuppliersController]);

    expect(guards).toContain(RolesGuard);
    expect(roles).toEqual(['OWNER']);
  });

  it('blocks STAFF from deleting a supplier and allows OWNER', async () => {
    const makeCtx = (role: 'OWNER' | 'STAFF'): ExecutionContext =>
      ({
        getHandler: () => SuppliersController.prototype.remove,
        getClass: () => SuppliersController,
        switchToHttp: () => ({ getRequest: () => ({ user: { id: 'u1', orgId: 'o1', role } }) }),
      }) as unknown as ExecutionContext;

    expect(() => guard.canActivate(makeCtx('STAFF'))).toThrow(ForbiddenException);
    expect(guard.canActivate(makeCtx('OWNER'))).toBe(true);

    await expect(
      controller.remove({ id: 'u1', orgId: 'o1', role: 'OWNER', email: 'a@b.co' }, 'sup-1'),
    ).resolves.toEqual({ deleted: true });
    expect(service.softDelete).toHaveBeenCalledWith('o1', 'sup-1');
  });
});

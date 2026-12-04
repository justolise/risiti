import { ForbiddenException, type ExecutionContext } from '@nestjs/common';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import { Reflector } from '@nestjs/core';
import { validate } from 'class-validator';
import { ROLES_KEY } from '../../auth/roles.decorator';
import { RolesGuard } from '../../auth/roles.guard';
import { VoidVoucherDto } from './dto/voucher.dto';
import { VouchersController } from './vouchers.controller';
import type { VouchersService } from './vouchers.service';

describe('VouchersController role & void reason checks', () => {
  const reflector = new Reflector();
  const guard = new RolesGuard(reflector);
  const service = {
    voidVoucher: jest.fn().mockResolvedValue({ id: 'v1', status: 'VOIDED' }),
  } as unknown as VouchersService;
  const controller = new VouchersController(service);

  it('protects POST /vouchers/:id/void with RolesGuard and @Roles("OWNER")', () => {
    const method = VouchersController.prototype.voidVoucher;
    const guards = Reflect.getMetadata(GUARDS_METADATA, method) as unknown[];
    const roles = reflector.getAllAndOverride<string[]>(ROLES_KEY, [method, VouchersController]);

    expect(guards).toContain(RolesGuard);
    expect(roles).toEqual(['OWNER']);
  });

  it('blocks STAFF from voiding a voucher and requires a reason >= 5 chars', async () => {
    const makeCtx = (role: 'OWNER' | 'STAFF'): ExecutionContext =>
      ({
        getHandler: () => VouchersController.prototype.voidVoucher,
        getClass: () => VouchersController,
        switchToHttp: () => ({ getRequest: () => ({ user: { id: 'u1', orgId: 'o1', role } }) }),
      }) as unknown as ExecutionContext;

    expect(() => guard.canActivate(makeCtx('STAFF'))).toThrow(ForbiddenException);
    expect(guard.canActivate(makeCtx('OWNER'))).toBe(true);

    const shortDto = new VoidVoucherDto();
    shortDto.reason = 'bad';
    const errors = await validate(shortDto);
    expect(errors.length).toBeGreaterThan(0);

    await expect(
      controller.voidVoucher(
        { id: 'u1', orgId: 'o1', role: 'OWNER', email: 'a@b.co' },
        'v1',
        { reason: 'Duplicate voucher issued' },
      ),
    ).resolves.toEqual({ id: 'v1', status: 'VOIDED' });
    expect(service.voidVoucher).toHaveBeenCalledWith('o1', 'v1', 'u1', 'Duplicate voucher issued');
  });
});

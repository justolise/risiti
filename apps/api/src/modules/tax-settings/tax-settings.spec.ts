import { ConflictException, ForbiddenException, NotFoundException, type ExecutionContext } from '@nestjs/common';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import { Reflector } from '@nestjs/core';
import { ROLES_KEY } from '../../auth/roles.decorator';
import { RolesGuard } from '../../auth/roles.guard';
import type { PrismaService } from '../../prisma/prisma.service';
import { TaxSettingsController } from './tax-settings.controller';
import { TaxSettingsService } from './tax-settings.service';

describe('TaxSettingsService & TaxSettingsController', () => {
  const orgId = '11111111-1111-4111-8111-111111111111';
  const rateId = '77777777-7777-4777-8777-777777777777';

  let prisma: {
    whtRate: {
      findMany: jest.Mock;
      findFirst: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
      delete: jest.Mock;
    };
    organization: {
      findFirst: jest.Mock;
      update: jest.Mock;
    };
  };
  let service: TaxSettingsService;

  beforeEach(() => {
    prisma = {
      whtRate: {
        findMany: jest.fn(),
        findFirst: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
      organization: {
        findFirst: jest.fn(),
        update: jest.fn(),
      },
    };
    service = new TaxSettingsService(prisma as unknown as PrismaService);
  });

  it('enforces tenant isolation and unique category per org on WHT rates', async () => {
    prisma.whtRate.findFirst.mockResolvedValue(null);
    await expect(service.updateWhtRate('other-org', rateId, { rate: '0.05' })).rejects.toThrow(
      NotFoundException,
    );
    await expect(service.deleteWhtRate('other-org', rateId)).rejects.toThrow(NotFoundException);

    prisma.whtRate.findFirst.mockResolvedValue({ id: rateId });
    await expect(
      service.createWhtRate(orgId, { category: 'Rent', rate: '0.10' }),
    ).rejects.toThrow(ConflictException);
  });

  it('blocks STAFF from mutating WHT rates or org settings while allowing reads', async () => {
    const reflector = new Reflector();
    const guard = new RolesGuard(reflector);

    const makeCtx = (handler: Function): ExecutionContext =>
      ({
        getHandler: () => handler,
        getClass: () => TaxSettingsController,
        switchToHttp: () => ({ getRequest: () => ({ user: { id: 'u1', orgId, role: 'STAFF' } }) }),
      }) as unknown as ExecutionContext;

    const writeHandlers = [
      TaxSettingsController.prototype.createWhtRate,
      TaxSettingsController.prototype.updateWhtRate,
      TaxSettingsController.prototype.deleteWhtRate,
      TaxSettingsController.prototype.updateOrgSettings,
    ];

    for (const handler of writeHandlers) {
      const guards = Reflect.getMetadata(GUARDS_METADATA, handler) as unknown[];
      const roles = reflector.getAllAndOverride<string[]>(ROLES_KEY, [
        handler,
        TaxSettingsController,
      ]);
      expect(guards).toContain(RolesGuard);
      expect(roles).toEqual(['OWNER']);
      expect(() => guard.canActivate(makeCtx(handler))).toThrow(ForbiddenException);
    }

    expect(guard.canActivate(makeCtx(TaxSettingsController.prototype.listWhtRates))).toBe(true);
    expect(guard.canActivate(makeCtx(TaxSettingsController.prototype.getOrgSettings))).toBe(true);
  });
});

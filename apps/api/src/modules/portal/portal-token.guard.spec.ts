import { NotFoundException, type ExecutionContext } from '@nestjs/common';
import { hashToken } from '../../common/token';
import type { PrismaService } from '../../prisma/prisma.service';
import type { AuditService } from '../audit/audit.service';
import { PortalTokenGuard, type PortalRequest } from './portal-token.guard';

describe('PortalTokenGuard', () => {
  const orgId = '11111111-1111-4111-8111-111111111111';
  const supplierId = '22222222-2222-4222-8222-222222222222';
  const inviteId = '33333333-3333-4333-8333-333333333333';
  const rawToken = 'valid-token-value-1234567890';

  let prisma: {
    supplierInvite: {
      findUnique: jest.Mock;
      updateMany: jest.Mock;
    };
  };
  let audit: { log: jest.Mock };
  let guard: PortalTokenGuard;

  function makeContext(token?: string): { ctx: ExecutionContext; req: PortalRequest } {
    const req = {
      params: token !== undefined ? { token } : {},
      headers: {},
      ip: '197.232.10.5',
    } as unknown as PortalRequest;

    const ctx = {
      switchToHttp: () => ({
        getRequest: () => req,
      }),
    } as unknown as ExecutionContext;

    return { ctx, req };
  }

  beforeEach(() => {
    prisma = {
      supplierInvite: {
        findUnique: jest.fn(),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
    };
    audit = { log: jest.fn().mockResolvedValue(undefined) };
    guard = new PortalTokenGuard(
      prisma as unknown as PrismaService,
      audit as unknown as AuditService,
    );
  });

  it('validates active invite, sets openedAt on first open, logs audit, and attaches req.portal', async () => {
    prisma.supplierInvite.findUnique.mockResolvedValue({
      id: inviteId,
      supplierId,
      orgId,
      expiresAt: new Date(Date.now() + 60_000),
      openedAt: null,
      revokedAt: null,
      supplier: { deletedAt: null },
    });

    const { ctx, req } = makeContext(rawToken);
    const allowed = await guard.canActivate(ctx);

    expect(allowed).toBe(true);
    expect(prisma.supplierInvite.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { tokenHash: hashToken(rawToken) } }),
    );
    expect(prisma.supplierInvite.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: inviteId, openedAt: null },
      }),
    );
    expect(audit.log).toHaveBeenCalledWith(
      expect.objectContaining({
        orgId,
        actorType: 'SUPPLIER',
        actorId: supplierId,
        action: 'supplier_invite.opened',
        entity: 'SupplierInvite',
        entityId: inviteId,
      }),
    );
    expect(req.portal).toEqual({ inviteId, supplierId, orgId });
  });

  it('does not update openedAt or audit again if already opened', async () => {
    prisma.supplierInvite.findUnique.mockResolvedValue({
      id: inviteId,
      supplierId,
      orgId,
      expiresAt: new Date(Date.now() + 60_000),
      openedAt: new Date('2026-12-01T10:00:00Z'),
      revokedAt: null,
      supplier: { deletedAt: null },
    });

    const { ctx } = makeContext(rawToken);
    expect(await guard.canActivate(ctx)).toBe(true);
    expect(prisma.supplierInvite.updateMany).not.toHaveBeenCalled();
    expect(audit.log).not.toHaveBeenCalled();
  });

  it('throws the same generic 404 for missing, unknown, expired, revoked, or deleted-supplier tokens', async () => {
    const scenarios = [
      null,
      {
        id: inviteId,
        supplierId,
        orgId,
        expiresAt: new Date(Date.now() - 1000),
        openedAt: null,
        revokedAt: null,
        supplier: { deletedAt: null },
      },
      {
        id: inviteId,
        supplierId,
        orgId,
        expiresAt: new Date(Date.now() + 60_000),
        openedAt: null,
        revokedAt: new Date(),
        supplier: { deletedAt: null },
      },
      {
        id: inviteId,
        supplierId,
        orgId,
        expiresAt: new Date(Date.now() + 60_000),
        openedAt: null,
        revokedAt: null,
        supplier: { deletedAt: new Date() },
      },
    ];

    for (const row of scenarios) {
      prisma.supplierInvite.findUnique.mockResolvedValueOnce(row);
      const { ctx } = makeContext(rawToken);
      await expect(guard.canActivate(ctx)).rejects.toThrow(
        new NotFoundException('This link is not valid or has expired.'),
      );
    }

    const { ctx: emptyCtx } = makeContext('');
    await expect(guard.canActivate(emptyCtx)).rejects.toThrow(
      new NotFoundException('This link is not valid or has expired.'),
    );
  });
});

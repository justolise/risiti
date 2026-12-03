import {
  CanActivate,
  ExecutionContext,
  Injectable,
  NotFoundException,
  Optional,
  createParamDecorator,
} from '@nestjs/common';
import type { Request } from 'express';
import { getRequestIp } from '../../common/request-ip';
import { hashToken } from '../../common/token';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';

export interface PortalContext {
  inviteId: string;
  supplierId: string;
  orgId: string;
}

export interface PortalRequest extends Request {
  portal?: PortalContext;
}

export const PortalCtx = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): PortalContext => {
    const req = ctx.switchToHttp().getRequest<PortalRequest>();
    if (!req.portal) {
      throw new NotFoundException('This link is not valid or has expired.');
    }
    return req.portal;
  },
);

const INVALID_PORTAL_LINK_MESSAGE = 'This link is not valid or has expired.';

@Injectable()
export class PortalTokenGuard implements CanActivate {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly audit?: AuditService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<PortalRequest>();
    const rawToken = typeof req.params?.token === 'string' ? req.params.token.trim() : '';
    if (!rawToken) {
      throw new NotFoundException(INVALID_PORTAL_LINK_MESSAGE);
    }

    const tokenHash = hashToken(rawToken);
    const invite = await this.prisma.supplierInvite.findUnique({
      where: { tokenHash },
      select: {
        id: true,
        supplierId: true,
        orgId: true,
        expiresAt: true,
        openedAt: true,
        revokedAt: true,
        supplier: { select: { deletedAt: true } },
      },
    });

    if (
      !invite ||
      invite.revokedAt !== null ||
      invite.expiresAt.getTime() <= Date.now() ||
      invite.supplier.deletedAt !== null
    ) {
      throw new NotFoundException(INVALID_PORTAL_LINK_MESSAGE);
    }

    if (!invite.openedAt) {
      const now = new Date();
      const updated = await this.prisma.supplierInvite.updateMany({
        where: { id: invite.id, openedAt: null },
        data: { openedAt: now },
      });
      if (updated.count > 0 && this.audit) {
        await this.audit.log({
          orgId: invite.orgId,
          actorType: 'SUPPLIER',
          actorId: invite.supplierId,
          action: 'supplier_invite.opened',
          entity: 'SupplierInvite',
          entityId: invite.id,
          ip: getRequestIp(req),
        });
      }
    }

    req.portal = {
      inviteId: invite.id,
      supplierId: invite.supplierId,
      orgId: invite.orgId,
    };

    return true;
  }
}

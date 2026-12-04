import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { NotificationItem, NotificationType, PaginatedResult } from '@risiti/shared';
import type { AuthUser } from '../../common/current-user.decorator';
import { PrismaService } from '../../prisma/prisma.service';
import type { ListNotificationsQueryDto } from './dto/notification.dto';

export interface CreateDeduplicatedNotificationInput {
  orgId: string;
  userId?: string | null;
  type: NotificationType;
  title: string;
  body: string;
  linkPath?: string | null;
  dedupeKey: string;
}

@Injectable()
export class NotificationsService {
  constructor(private readonly prisma: PrismaService) {}

  private visibilityWhere(user: Pick<AuthUser, 'id' | 'orgId' | 'role'>): Prisma.NotificationWhereInput {
    if (user.role === 'OWNER') {
      return {
        orgId: user.orgId,
        OR: [{ userId: null }, { userId: user.id }],
      };
    }
    return {
      orgId: user.orgId,
      userId: user.id,
    };
  }

  private toItem(row: {
    id: string;
    userId: string | null;
    type: NotificationType;
    title: string;
    body: string;
    linkPath: string | null;
    readAt: Date | null;
    createdAt: Date;
  }): NotificationItem {
    return {
      id: row.id,
      userId: row.userId,
      type: row.type,
      title: row.title,
      body: row.body,
      linkPath: row.linkPath,
      readAt: row.readAt ? row.readAt.toISOString() : null,
      createdAt: row.createdAt.toISOString(),
    };
  }

  async list(
    user: AuthUser,
    query: ListNotificationsQueryDto,
  ): Promise<PaginatedResult<NotificationItem>> {
    const page = query.page ?? 1;
    const pageSize = Math.min(query.pageSize ?? 25, 100);
    const where: Prisma.NotificationWhereInput = {
      ...this.visibilityWhere(user),
      ...(query.unread ? { readAt: null } : {}),
    };

    const [total, rows] = await this.prisma.$transaction([
      this.prisma.notification.count({ where }),
      this.prisma.notification.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);

    return {
      data: rows.map((row) => this.toItem(row)),
      page,
      pageSize,
      total,
    };
  }

  async getUnreadCount(user: AuthUser): Promise<{ count: number }> {
    const count = await this.prisma.notification.count({
      where: {
        ...this.visibilityWhere(user),
        readAt: null,
      },
    });
    return { count };
  }

  async markRead(user: AuthUser, notificationId: string): Promise<NotificationItem> {
    const existing = await this.prisma.notification.findFirst({
      where: {
        id: notificationId,
        ...this.visibilityWhere(user),
      },
    });
    if (!existing) {
      throw new NotFoundException('Notification not found');
    }

    if (existing.readAt) {
      return this.toItem(existing);
    }

    const updated = await this.prisma.notification.update({
      where: { id: existing.id },
      data: { readAt: new Date() },
    });
    return this.toItem(updated);
  }

  async markAllRead(user: AuthUser): Promise<{ updated: number }> {
    const result = await this.prisma.notification.updateMany({
      where: {
        ...this.visibilityWhere(user),
        readAt: null,
      },
      data: { readAt: new Date() },
    });
    return { updated: result.count };
  }

  async createDeduplicated(
    input: CreateDeduplicatedNotificationInput,
  ): Promise<{ created: boolean; notification?: NotificationItem }> {
    try {
      const row = await this.prisma.notification.create({
        data: {
          orgId: input.orgId,
          userId: input.userId ?? null,
          type: input.type,
          title: input.title,
          body: input.body,
          linkPath: input.linkPath ?? null,
          dedupeKey: input.dedupeKey,
        },
      });
      return { created: true, notification: this.toItem(row) };
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        return { created: false };
      }
      throw err;
    }
  }
}

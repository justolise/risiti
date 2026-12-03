import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { Role } from '@risiti/shared';

export interface AuthUser {
  id: string;
  orgId: string;
  role: Role;
  email: string;
}

export const CurrentUser = createParamDecorator((_: unknown, ctx: ExecutionContext): AuthUser => {
  return ctx.switchToHttp().getRequest().user;
});

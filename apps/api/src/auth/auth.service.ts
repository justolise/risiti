import { ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import {
  DEFAULT_WHT_RATES,
  normalizeEmail,
  normalizeKraPin,
  type AuthResponse,
  type PublicUser,
  type Role,
} from '@risiti/shared';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';

type TokenUser = { id: string; orgId: string; role: Role | string; email: string; fullName: string };

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
  ) {}

  async register(dto: RegisterDto): Promise<AuthResponse> {
    const email = normalizeEmail(dto.email);
    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) throw new ConflictException('An account with this email already exists');

    const passwordHash = await bcrypt.hash(dto.password, 12);
    const user = await this.prisma.$transaction(async (tx) => {
      const org = await tx.organization.create({
        data: { name: dto.businessName, kraPin: normalizeKraPin(dto.kraPin) },
      });
      await tx.whtRate.createMany({
        data: DEFAULT_WHT_RATES.map((r) => ({
          orgId: org.id,
          category: r.category,
          rate: r.rate,
          thresholdKes: r.thresholdKes,
          note: r.note,
        })),
      });
      return tx.user.create({
        data: { email, passwordHash, fullName: dto.fullName, role: 'OWNER', orgId: org.id },
      });
    });
    return this.issueToken(user);
  }

  async login(dto: LoginDto): Promise<AuthResponse> {
    const email = normalizeEmail(dto.email);
    const user = await this.prisma.user.findUnique({ where: { email } });
    const ok = user && user.isActive && (await bcrypt.compare(dto.password, user.passwordHash));
    if (!user || !ok) throw new UnauthorizedException('Incorrect email or password');
    return this.issueToken(user);
  }

  async me(userId: string): Promise<PublicUser> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { org: { select: { id: true, name: true, kraPin: true } } },
    });
    if (!user) throw new UnauthorizedException();
    return { ...this.publicUser(user), org: user.org };
  }

  private issueToken(user: TokenUser): AuthResponse {
    const accessToken = this.jwt.sign({ sub: user.id, orgId: user.orgId, role: user.role });
    return { accessToken, user: this.publicUser(user) };
  }

  private publicUser(user: TokenUser): PublicUser {
    return { id: user.id, orgId: user.orgId, role: user.role as Role, email: user.email, fullName: user.fullName };
  }
}

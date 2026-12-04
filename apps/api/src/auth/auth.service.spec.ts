import { ConflictException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { AuthService } from './auth.service';

describe('AuthService', () => {
  const tx = {
    organization: { create: jest.fn().mockResolvedValue({ id: 'org1' }) },
    whtRate: { createMany: jest.fn().mockResolvedValue({ count: 7 }) },
    user: {
      create: jest.fn().mockResolvedValue({
        id: 'u1', orgId: 'org1', role: 'OWNER', email: 'a@b.co', fullName: 'Ann',
      }),
    },
  };
  const prisma: any = {
    user: { findUnique: jest.fn() },
    $transaction: jest.fn((cb: (t: typeof tx) => unknown) => cb(tx)),
  };
  const jwt = { sign: jest.fn().mockReturnValue('token') } as unknown as JwtService;
  const service = new AuthService(prisma, jwt);

  beforeEach(() => jest.clearAllMocks());

  it('rejects registration with an email that already exists', async () => {
    prisma.user.findUnique.mockResolvedValue({ id: 'x' });
    await expect(
      service.register({ fullName: 'Ann', email: 'a@b.co', password: 'longenough1', businessName: 'Acme' }),
    ).rejects.toThrow(ConflictException);
  });

  it('creates the organisation and an OWNER user together', async () => {
    prisma.user.findUnique.mockResolvedValue(null);
    const res = await service.register({
      fullName: 'Ann', email: 'A@B.co', password: 'longenough1', businessName: 'Acme',
    });
    expect(tx.organization.create).toHaveBeenCalled();
    expect(tx.whtRate.createMany).toHaveBeenCalled();
    expect(tx.user.create.mock.calls[0][0].data.role).toBe('OWNER');
    expect(tx.user.create.mock.calls[0][0].data.email).toBe('a@b.co');
    expect(res.accessToken).toBe('token');
  });

  it('rejects a wrong password with a generic message', async () => {
    const passwordHash = await bcrypt.hash('right-password', 4);
    prisma.user.findUnique.mockResolvedValue({ id: 'u1', isActive: true, passwordHash });
    await expect(service.login({ email: 'a@b.co', password: 'wrong' })).rejects.toThrow(
      'Incorrect email or password',
    );
  });

  it('rejects an inactive user', async () => {
    const passwordHash = await bcrypt.hash('right-password', 4);
    prisma.user.findUnique.mockResolvedValue({ id: 'u1', isActive: false, passwordHash });
    await expect(service.login({ email: 'a@b.co', password: 'right-password' })).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('returns a token and a public user on valid login', async () => {
    const passwordHash = await bcrypt.hash('right-password', 4);
    prisma.user.findUnique.mockResolvedValue({
      id: 'u1', orgId: 'org1', role: 'OWNER', email: 'a@b.co', fullName: 'Ann', isActive: true, passwordHash,
    });
    const res = await service.login({ email: 'a@b.co', password: 'right-password' });
    expect(res.accessToken).toBe('token');
    expect(res.user).not.toHaveProperty('passwordHash');
  });
});

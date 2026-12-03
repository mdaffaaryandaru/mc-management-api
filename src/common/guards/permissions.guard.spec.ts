import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PermissionsGuard } from './permissions.guard';

describe('PermissionsGuard (Granular CRUD)', () => {
  let guard: PermissionsGuard;
  let reflector: Reflector;

  beforeEach(() => {
    reflector = new Reflector();
    guard = new PermissionsGuard(reflector);
  });

  function mockContext(user: any) {
    return {
      getHandler: () => ({}),
      getClass: () => ({}),
      switchToHttp: () => ({
        getRequest: () => ({ user }),
      }),
    } as unknown as ExecutionContext;
  }

  it('bypasses permission check for super_admin', () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(['pendaftar.delete']);
    const ctx = mockContext({ roleKey: 'super_admin', permissions: [] });
    expect(guard.canActivate(ctx)).toBe(true);
  });

  it('allows access when user has granular read permission', () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(['pendaftar.read']);
    const ctx = mockContext({ roleKey: 'admin', permissions: ['pendaftar.read'] });
    expect(guard.canActivate(ctx)).toBe(true);
  });

  it('rejects access when user only has read but endpoint requires create', () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(['pendaftar.create']);
    const ctx = mockContext({ roleKey: 'admin', permissions: ['pendaftar.read'] });
    expect(() => guard.canActivate(ctx)).toThrow(ForbiddenException);
  });
});

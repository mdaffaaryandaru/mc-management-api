import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PERMISSIONS_KEY } from '../decorators/require-permission.decorator';
import type { AuthUser } from '../../modules/auth/interfaces/auth-user.interface';

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const required = this.reflector.getAllAndOverride<string[]>(
      PERMISSIONS_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (!required?.length) return true;

    const { user } = context.switchToHttp().getRequest<{ user?: AuthUser }>();
    if (!user) throw new ForbiddenException('Akses ditolak.');
    if (user.roleKey === 'super_admin') return true;

    const allowed = required.every((permission) =>
      user.permissions.includes(permission),
    );
    if (!allowed)
      throw new ForbiddenException('Anda tidak memiliki izin untuk aksi ini.');
    return true;
  }
}

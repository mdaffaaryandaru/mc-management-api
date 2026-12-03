import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Observable, tap } from 'rxjs';
import type { AuthUser } from '../../modules/auth/interfaces/auth-user.interface';
import {
  AUDIT_KEY,
  type AuditMetadata,
} from '../../common/decorators/audit.decorator';
import { AuditService } from '../../modules/audit/audit.service';

/**
 * Mencatat setiap endpoint yang ditandai @Audit() ke koleksi audit_logs.
 * Metadata dibaca lewat Reflector; kegagalan audit tidak boleh menggagalkan request.
 */
@Injectable()
export class AuditInterceptor implements NestInterceptor {
  constructor(
    private readonly reflector: Reflector,
    private readonly auditService: AuditService,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const metadata = this.reflector.getAllAndOverride<AuditMetadata>(AUDIT_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (!metadata) return next.handle();

    const request = context.switchToHttp().getRequest<{
      user?: AuthUser;
      ip?: string;
      headers?: Record<string, string | string[] | undefined>;
    }>();

    const userAgent = request.headers?.['user-agent'];

    return next.handle().pipe(
      tap(() => {
        void this.auditService
          .record({
            userId: request.user?.id ?? null,
            userName: request.user?.name ?? 'Anonim',
            action: metadata.action,
            module: metadata.module,
            detail: request.ip || '',
            ip: request.ip,
            userAgent: typeof userAgent === 'string' ? userAgent : '',
          })
          .catch(() => undefined);
      }),
    );
  }
}
import { SetMetadata } from '@nestjs/common';

export const AUDIT_KEY = 'audit';

export interface AuditMetadata {
  action: string;
  module: string;
}

/** Tandai endpoint mutasi agar otomatis dicatat oleh AuditInterceptor. */
export const Audit = (action: string, module = 'Administrator') =>
  SetMetadata(AUDIT_KEY, { action, module } satisfies AuditMetadata);

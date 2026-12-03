import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type LoginAttemptDocument = HydratedDocument<LoginAttempt>;

/** Counter percobaan login per kombinasi IP+akun; TTL 15 menit (PRD §5.1). */
@Schema({ collection: 'login_attempts', timestamps: true })
export class LoginAttempt {
  @Prop({ required: true, unique: true })
  key!: string;

  @Prop({ default: 0 })
  count!: number;

  @Prop({ type: Date, required: true, index: { expires: 0 } })
  expiresAt!: Date;
}

export const LoginAttemptSchema = SchemaFactory.createForClass(LoginAttempt);

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type UserDocument = HydratedDocument<User>;

@Schema({ _id: false })
export class RefreshToken {
  @Prop({ required: true })
  jti!: string;

  /** SHA-256 dari token mentah — token asli tidak pernah disimpan. */
  @Prop({ required: true })
  hash!: string;

  @Prop({ required: true })
  expiresAt!: Date;
}

@Schema({ _id: false })
export class UserPreferences {
  @Prop({ enum: ['auto', 'light', 'dark'], default: 'auto' })
  theme!: string;

  /** Notifikasi surel (pengingat jadwal, hasil penyaringan, survei). */
  @Prop({ default: true })
  notifEmail!: boolean;

  @Prop({ enum: [15, 30, 60], default: 30 })
  sessionTimeout!: number;
}

/**
 * Akun pengguna untuk autentikasi dan kredensial (IAM).
 * Data master demografi & profesi dipisahkan ke koleksi domain masing-masing.
 */
@Schema({ collection: 'users', timestamps: true })
export class User {
  @Prop({ required: true, trim: true })
  name!: string;

  @Prop({ required: true, unique: true, trim: true, lowercase: true })
  email!: string;

  @Prop({ default: '', trim: true })
  phone!: string;

  /** Brand/nama usaha kos yang dipakai di pesan penagihan. */
  @Prop({ default: '', trim: true })
  businessName!: string;

  /** Rekening penerima pembayaran (dipakai pada pesan tagihan). */
  @Prop({ default: '', trim: true })
  bankName!: string;

  @Prop({ default: '', trim: true })
  bankAccountNumber!: string;

  @Prop({ default: '', trim: true })
  bankAccountHolder!: string;

  @Prop({ required: true, select: false })
  passwordHash!: string;

  @Prop({ required: true, trim: true, index: true })
  roleKey!: string;

  @Prop({ type: String, default: null })
  avatarFileId!: string | null;

  @Prop({ default: true })
  isActive!: boolean;

  @Prop({ type: Date, default: null })
  lastLoginAt!: Date | null;

  @Prop({ default: true })
  mustChangePassword!: boolean;

  @Prop({ type: UserPreferences, default: () => ({}) })
  prefs!: UserPreferences;

  @Prop({ default: 0 })
  failedLoginCount!: number;

  @Prop({ type: Date, default: null })
  lockedUntil!: Date | null;

  @Prop({ type: [RefreshToken], default: [], select: false })
  refreshTokens!: RefreshToken[];
}

export const UserSchema = SchemaFactory.createForClass(User);

// ponytail: single index on phone for quick auth lookup via mobile number
UserSchema.index({ phone: 1 });

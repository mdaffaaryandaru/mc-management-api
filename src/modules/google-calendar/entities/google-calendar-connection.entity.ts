import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { User } from '../../users/entities/user.entity';

export type GoogleCalendarConnectionDocument =
  HydratedDocument<GoogleCalendarConnection>;

@Schema({ collection: 'google_calendar_connections', timestamps: true })
export class GoogleCalendarConnection {
  @Prop({
    type: Types.ObjectId,
    ref: User.name,
    required: true,
    unique: true,
  })
  userId!: Types.ObjectId;

  @Prop({ required: true, trim: true, lowercase: true })
  googleEmail!: string;

  @Prop({ trim: true, default: '' })
  googleName!: string;

  @Prop({ trim: true, default: 'primary' })
  calendarId!: string;

  @Prop({ trim: true, default: 'Kalender Utama' })
  calendarSummary!: string;

  /** Jika true, sinkronisasi berjalan 2 arah (MC -> Google dan Google -> Dashboard). Jika false, hanya 1 arah (MC -> Google). */
  @Prop({ default: true })
  twoWayEnabled!: boolean;

  /** Jika true, perubahan Event & Invoice MC otomatis dikirim ke Google Calendar. */
  @Prop({ default: true })
  autoPushEvents!: boolean;

  @Prop({ required: true })
  encryptedAccessToken!: string;

  @Prop({ type: String, default: null })
  encryptedRefreshToken!: string | null;

  @Prop({ type: Date, default: null })
  tokenExpiresAt!: Date | null;

  @Prop({ type: Date, default: null })
  lastSyncedAt!: Date | null;

  @Prop({ type: String, default: null })
  lastError!: string | null;
}

export const GoogleCalendarConnectionSchema = SchemaFactory.createForClass(
  GoogleCalendarConnection,
);

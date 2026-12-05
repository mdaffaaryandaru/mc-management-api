import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type ManualTodoDocument = HydratedDocument<ManualTodo>;

@Schema({ timestamps: true, collection: 'manual_todos' })
export class ManualTodo {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true })
  userId!: Types.ObjectId;

  @Prop({ type: String, required: true, trim: true, maxlength: 200 })
  title!: string;

  @Prop({ type: String, trim: true, default: '', maxlength: 1000 })
  note!: string;

  @Prop({ type: String, default: null })
  dueDate!: string | null;

  @Prop({ type: Boolean, default: false })
  done!: boolean;

  @Prop({ type: Date, default: null })
  completedAt!: Date | null;

  createdAt?: Date;
  updatedAt?: Date;
}

export const ManualTodoSchema = SchemaFactory.createForClass(ManualTodo);
ManualTodoSchema.index({ userId: 1, done: 1, dueDate: 1, createdAt: -1 });

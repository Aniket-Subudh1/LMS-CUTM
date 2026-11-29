import mongoose, { Schema, type InferSchemaType, type Model } from 'mongoose';

// MOB-08 (approved by Swagat on 29 Nov 2026): a phone that receives the student app's push notifications. It belongs
// to the mobile session that registered it: signing that session out deletes it (`jti`), "Sign out everywhere" and a
// password change make it stale (`sv` behind the user's sessionVersion), and it expires with the session.
const deviceSchema = new Schema(
  {
    token: { type: String, required: true, trim: true, maxlength: 200 },
    userId: { type: Schema.Types.ObjectId, required: true },
    platform: { type: String, enum: ['ios', 'android'], required: true },
    jti: { type: String, required: true },
    sv: { type: Number, required: true },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true },
);

deviceSchema.index({ token: 1 }, { unique: true });
deviceSchema.index({ userId: 1 });
deviceSchema.index({ jti: 1 });
deviceSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export type DeviceDoc = InferSchemaType<typeof deviceSchema>;
export const Device: Model<DeviceDoc> = mongoose.models.Device ?? mongoose.model('Device', deviceSchema);

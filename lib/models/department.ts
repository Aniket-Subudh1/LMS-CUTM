import mongoose, { Schema, type InferSchemaType, type Model } from 'mongoose';

const departmentSchema = new Schema(
  {
    code: { type: String, required: true, uppercase: true, trim: true, maxlength: 10 },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    status: { type: String, enum: ['active', 'archived'], required: true, default: 'active' },
    // M14 (ROL-01): the school the department belongs to, if an admin has set one; its dean oversees the department.
    schoolId: { type: Schema.Types.ObjectId, default: null },
  },
  { timestamps: true },
);

departmentSchema.index({ code: 1 }, { unique: true });
// A dean's departments (overseenDepartments).
departmentSchema.index({ schoolId: 1 });

export type DepartmentDoc = InferSchemaType<typeof departmentSchema>;
export const Department: Model<DepartmentDoc> =
  mongoose.models.Department ?? mongoose.model('Department', departmentSchema);

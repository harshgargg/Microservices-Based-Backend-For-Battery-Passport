import mongoose from 'mongoose';

const PassportSchema = new mongoose.Schema(
  {
    data: { type: Object, required: true },
    ownerUserId: { type: String },
  },
  { timestamps: true }
);

export default mongoose.model('Passport', PassportSchema);
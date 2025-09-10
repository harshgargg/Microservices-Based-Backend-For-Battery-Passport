import mongoose from 'mongoose';

const DocumentSchema = new mongoose.Schema(
  {
    fileName: { type: String, required: true },
    s3Key: { type: String, required: true },
    mimeType: { type: String },
    size: { type: Number },
  },
  { timestamps: true }
);

export default mongoose.model('Document', DocumentSchema);
import { Router } from 'express';
import multer from 'multer';
import AWS from 'aws-sdk';
import Document from '../models/Document.js';
import { authenticate, authorize } from '../middleware/auth.js';

const router = Router();
const upload = multer({ storage: multer.memoryStorage() });

const s3 = new AWS.S3({
  endpoint: process.env.S3_ENDPOINT,
  accessKeyId: process.env.S3_ACCESS_KEY,
  secretAccessKey: process.env.S3_SECRET_KEY,
  s3ForcePathStyle: true,
  signatureVersion: 'v4',
  sslEnabled: process.env.S3_USE_SSL === 'true'
});

// Optional S3 client targeting a public endpoint for presigned URLs
const s3Public = process.env.S3_PUBLIC_ENDPOINT
  ? new AWS.S3({
      endpoint: process.env.S3_PUBLIC_ENDPOINT,
      accessKeyId: process.env.S3_ACCESS_KEY,
      secretAccessKey: process.env.S3_SECRET_KEY,
      s3ForcePathStyle: true,
      signatureVersion: 'v4',
      sslEnabled: (process.env.S3_PUBLIC_ENDPOINT || '').startsWith('https')
    })
  : null;

// Upload file
router.post('/upload', authenticate, authorize('admin', 'user'), upload.single('file'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ message: 'Missing file' });
    const key = `${Date.now()}_${req.file.originalname}`;
    await s3
      .putObject({ Bucket: process.env.S3_BUCKET, Key: key, Body: req.file.buffer, ContentType: req.file.mimetype })
      .promise();

    const doc = await Document.create({ fileName: req.file.originalname, s3Key: key, mimeType: req.file.mimetype, size: req.file.size });
    return res.status(201).json({ docId: doc._id, fileName: doc.fileName, createdAt: doc.createdAt });
  } catch (err) {
    return res.status(500).json({ message: 'Upload failed', error: err.message });
  }
});

// Update metadata
router.put('/:docId', authenticate, authorize('admin'), async (req, res) => {
  try {
    const doc = await Document.findByIdAndUpdate(req.params.docId, { $set: req.body }, { new: true });
    if (!doc) return res.status(404).json({ message: 'Not found' });
    return res.json(doc);
  } catch (err) {
    return res.status(500).json({ message: 'Server error', error: err.message });
  }
});

// Delete file
router.delete('/:docId', authenticate, authorize('admin'), async (req, res) => {
  try {
    const doc = await Document.findById(req.params.docId);
    if (!doc) return res.status(404).json({ message: 'Not found' });
    await s3.deleteObject({ Bucket: process.env.S3_BUCKET, Key: doc.s3Key }).promise();
    await Document.deleteOne({ _id: doc._id });
    return res.json({ message: 'Deleted' });
  } catch (err) {
    return res.status(500).json({ message: 'Server error', error: err.message });
  }
});

// Get presigned URL
router.get('/:docId', authenticate, authorize('admin', 'user'), async (req, res) => {
  try {
    const doc = await Document.findById(req.params.docId);
    if (!doc) return res.status(404).json({ message: 'Not found' });

    // Prefer signing against public endpoint client to avoid host-rewrite signature mismatch
    const client = s3Public || s3;
    const url = client.getSignedUrl('getObject', { Bucket: process.env.S3_BUCKET, Key: doc.s3Key, Expires: 300 });
    return res.json({ url });
  } catch (err) {
    return res.status(500).json({ message: 'Server error', error: err.message });
  }
});

export default router;
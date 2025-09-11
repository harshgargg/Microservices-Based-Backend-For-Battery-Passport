import express from 'express';
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import morgan from 'morgan';
import cors from 'cors';
import AWS from 'aws-sdk';
import documentRoutes from './routes/documents.js';
import logger from './logger.js';
import swaggerUi from 'swagger-ui-express';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const swaggerDoc = require('./swagger.json');

dotenv.config();

const app = express();
app.use(cors());
app.use(express.json());
app.use(morgan('dev'));

app.get('/health', (req, res) => res.json({ status: 'ok' }));
app.use('/api/documents', documentRoutes);
app.use('/docs', swaggerUi.serve, swaggerUi.setup(swaggerDoc));

const port = process.env.PORT || 4003;

const s3 = new AWS.S3({
  endpoint: process.env.S3_ENDPOINT,
  accessKeyId: process.env.S3_ACCESS_KEY,
  secretAccessKey: process.env.S3_SECRET_KEY,
  s3ForcePathStyle: true,
  signatureVersion: 'v4',
  sslEnabled: process.env.S3_USE_SSL === 'true'
});

async function ensureBucket() {
  const bucket = process.env.S3_BUCKET;
  try {
    await s3.headBucket({ Bucket: bucket }).promise();
    logger.info(`Bucket '${bucket}' exists`);
  } catch (err) {
    if (err.statusCode === 404 || err.code === 'NotFound' || err.code === 'NoSuchBucket') {
      logger.info(`Creating bucket '${bucket}'`);
      await s3.createBucket({ Bucket: bucket }).promise();
    } else {
      logger.warn('Bucket check failed', { error: err.message });
    }
  }
}

async function start() {
  try {
    await mongoose.connect(process.env.MONGO_URI);
    await ensureBucket();
    app.listen(port, () => logger.info(`Document Service running on ${port}`));
  } catch (err) {
    logger.error('Startup error', { error: err.message });
    process.exit(1);
  }
}

start();
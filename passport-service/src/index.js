import express from 'express';
import mongoose from 'mongoose';
import morgan from 'morgan';
import dotenv from 'dotenv';
import cors from 'cors';
import passportRoutes from './routes/passports.js';
import { initProducer } from './kafka/producer.js';
import { notFound, errorHandler } from './middleware/error.js';
import logger from './logger.js';
import swaggerUi from 'swagger-ui-express';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const swaggerDoc = require('./swagger.json');

dotenv.config();

const app = express();
app.use(cors());
app.use(express.json({ limit: '2mb' }));
app.use(morgan('dev'));

app.get('/health', (req, res) => res.json({ status: 'ok' }));
app.use('/api/passports', passportRoutes);
app.use('/docs', swaggerUi.serve, swaggerUi.setup(swaggerDoc));
app.use(notFound);
app.use(errorHandler);

const port = process.env.PORT || 4002;

async function start() {
  try {
    await mongoose.connect(process.env.MONGO_URI);
    await initProducer();
    app.listen(port, () => logger.info(`Passport Service running on ${port}`));
  } catch (err) {
    logger.error('Startup error', { error: err.message });
    process.exit(1);
  }
}

start();
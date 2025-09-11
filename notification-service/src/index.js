import { Kafka } from 'kafkajs';
import dotenv from 'dotenv';
import nodemailer from 'nodemailer';
import express from 'express';
import swaggerUi from 'swagger-ui-express';
import logger from './logger.js';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const swaggerDoc = require('./swagger.json');

dotenv.config();

const brokers = (process.env.KAFKA_BROKERS || 'kafka:29092').split(',');

const kafka = new Kafka({
  clientId: 'notification-service',
  brokers,
  ssl: process.env.KAFKA_SSL === 'true' ? { rejectUnauthorized: false } : false,
  sasl: process.env.KAFKA_SASL_MECHANISM
    ? {
        mechanism: process.env.KAFKA_SASL_MECHANISM,
        username: process.env.KAFKA_SASL_USERNAME,
        password: process.env.KAFKA_SASL_PASSWORD,
      }
    : undefined,
});

const consumer = kafka.consumer({ groupId: process.env.KAFKA_GROUP_ID || 'notification-service-group' });

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: parseInt(process.env.SMTP_PORT || '587', 10),
  secure: process.env.SMTP_SECURE === 'true',
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
});

const app = express();
app.get('/health', (req, res) => res.json({ status: 'ok' }));
app.use('/docs', swaggerUi.serve, swaggerUi.setup(swaggerDoc));

function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

async function connectWithRetry(fn, label, { retries = 20, delayMs = 2000 } = {}) {
  let lastErr;
  for (let i = 1; i <= retries; i++) {
    try {
      await fn();
      return;
    } catch (err) {
      lastErr = err;
      logger.warn(`${label} failed (attempt ${i}/${retries})`, { error: err.message });
      await sleep(delayMs);
    }
  }
  throw lastErr;
}

async function start() {
  await connectWithRetry(() => consumer.connect(), 'Kafka consumer connect');
  await connectWithRetry(() => consumer.subscribe({ topic: process.env.KAFKA_TOPIC_CREATED, fromBeginning: true }), 'Subscribe created');
  await connectWithRetry(() => consumer.subscribe({ topic: process.env.KAFKA_TOPIC_UPDATED, fromBeginning: true }), 'Subscribe updated');
  await connectWithRetry(() => consumer.subscribe({ topic: process.env.KAFKA_TOPIC_DELETED, fromBeginning: true }), 'Subscribe deleted');

  logger.info('Notification Service listening to Kafka topics');

  await consumer.run({
    eachMessage: async ({ topic, partition, message }) => {
      const payloadStr = message.value ? message.value.toString() : '{}';
      let data = {};
      try {
        data = JSON.parse(payloadStr);
      } catch (e) {
        logger.warn('Invalid JSON payload', { payload: payloadStr });
      }

      const to = data.email || process.env.NOTIFY_TO;
      const infoStr = `Topic: ${topic}\nPartition: ${partition}\nPayload: ${payloadStr}`;
      logger.info('Notification received', { topic, partition, payload: payloadStr });

      if (!to) {
        logger.warn('No recipient email found; skipping email send');
        return;
      }

      try {
        await transporter.sendMail({
          from: process.env.SMTP_USER,
          to,
          subject: `Battery Passport Event - ${topic}`,
          text: infoStr,
        });
        logger.info('Email sent', { to });
      } catch (err) {
        logger.warn('Email send failed', { error: err.message, to });
      }
    },
  });

  const port = process.env.PORT || 4004;
  app.listen(port, () => logger.info(`Notification Service HTTP listening on ${port}`));
}

start().catch((e) => {
  logger.error('Notification service error', { error: e.message });
  process.exit(1);
});
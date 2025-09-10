import { Kafka } from 'kafkajs';

const kafka = new Kafka({
  brokers: [process.env.KAFKA_BROKER || 'kafka:29092'],
  clientId: 'passport-service',
});

const producer = kafka.producer();

async function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

export async function initProducer({ retries = 20, delayMs = 2000 } = {}) {
  let lastErr;
  for (let i = 1; i <= retries; i++) {
    try {
      await producer.connect();
      return;
    } catch (err) {
      lastErr = err;
      console.warn(`Kafka producer connect failed (attempt ${i}/${retries}): ${err.message}`);
      await sleep(delayMs);
    }
  }
  throw lastErr;
}

export async function emitEvent(topic, payload) {
  await producer.send({ topic, messages: [{ value: JSON.stringify(payload) }] });
}
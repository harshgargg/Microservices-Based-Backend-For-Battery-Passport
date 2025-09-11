# Microservices Backend for Battery Passport

This repository contains a simplified microservices-based backend for managing digital battery passports.

## Services
- **auth-service**: JWT authentication, registration, login, role-based access (admin, user). Swagger: http://localhost:4001/docs
- **passport-service**: CRUD for battery passports, emits Kafka events (passport.created/updated/deleted). Swagger: http://localhost:4002/docs
- **document-service**: File upload to S3-compatible storage (MinIO), metadata in MongoDB. Swagger: http://localhost:4003/docs
- **notification-service**: Kafka consumer; sends email notifications via SMTP (Nodemailer). Health + Swagger: http://localhost:4004/health, http://localhost:4004/docs

## Tech Stack
- Node.js (JavaScript), Express
- MongoDB
- Apache Kafka (with Zookeeper)
- MinIO (S3-compatible)
- JWT, bcrypt, Nodemailer
- Docker / Docker Compose

## Quick Start (Local via Docker Compose)
1. Configure envs:
   - **auth-service/.env**: set a strong `JWT_SECRET`
   - **notification-service/.env**: set valid `SMTP_*`, `NOTIFY_TO`
2. Start the stack:
```bash
# From repo root
docker compose up --build
```
3. After services are healthy:
- Auth Service: http://localhost:4001
- Passport Service: http://localhost:4002
- Document Service: http://localhost:4003
- Notification Service: http://localhost:4004
- MinIO Console: http://localhost:9001 (login: minioadmin/minioadmin)
- Kafka Broker: localhost:9092
- MongoDB: localhost:27017

## Architecture Overview
- **Separate services & ports/containers** via Docker Compose
- **Synchronous HTTP**: Passport & Document services call Auth Service `/api/auth/verify` using `AUTH_SERVICE_URL`
- **Asynchronous Kafka**: Passport emits `passport.created|updated|deleted`; Notification consumes and sends email/logs
- **Configuration via .env** per service
- **Winston** for centralized JSON logging
- **Swagger** for each service under `/docs`

## Kafka Topics & Payloads
- **Topics**:
  - `passport.created`
  - `passport.updated`
  - `passport.deleted`
- **Payload structure** (JSON):
```json
{
  "id": "<passportId>",
  "action": "created|updated|deleted",
  "timestamp": 1717411200000
}
```

## API Usage (Examples)
### 1) Register and Login (Auth Service)
- Register admin:
```bash
curl -s -X POST http://localhost:4001/api/auth/register \
  -H 'Content-Type: application/json' \
  -d '{"email":"admin@example.com","password":"Admin@123","role":"admin"}'
```
- Login and get token:
```bash
TOKEN=$(curl -s -X POST http://localhost:4001/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"admin@example.com","password":"Admin@123"}' | jq -r .token)
echo $TOKEN
```
- Verify token:
```bash
curl -s -H "Authorization: Bearer $TOKEN" http://localhost:4001/api/auth/verify
```

### 2) Create / Get / Update / Delete Passport (Passport Service)
- Create (admin):
```bash
PID=$(curl -s -X POST http://localhost:4002/api/passports \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"data":{"generalInformation":{"batteryIdentifier":"BP-2024-011"}}}' | jq -r ._id)
echo $PID
```
- Get:
```bash
curl -s -H "Authorization: Bearer $TOKEN" http://localhost:4002/api/passports/$PID
```
- Update:
```bash
curl -s -X PUT http://localhost:4002/api/passports/$PID \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"data":{"generalInformation":{"batteryIdentifier":"BP-2024-012"}}}'
```
- Delete:
```bash
curl -s -X DELETE -H "Authorization: Bearer $TOKEN" http://localhost:4002/api/passports/$PID
```

### 3) Upload & Fetch Document (Document Service)
- Upload (needs a local file e.g., sample.pdf):
```bash
DOC=$(curl -s -X POST http://localhost:4003/api/documents/upload \
  -H "Authorization: Bearer $TOKEN" \
  -F file=@sample.pdf | jq -r .docId)
echo $DOC
```
- Get presigned URL:
```bash
curl -s -H "Authorization: Bearer $TOKEN" http://localhost:4003/api/documents/$DOC
```

### 4) Notifications (Notification Service)
- Watch logs from docker compose for notification-service; on create/update/delete of passports you should see:
  - Kafka event consumed
  - Email sent (requires valid SMTP env)

### 5) Swagger UIs
- Auth: http://localhost:4001/docs
- Passport: http://localhost:4002/docs
- Document: http://localhost:4003/docs
- Notification: http://localhost:4004/docs

## Deployment Guide (Hosted API)
Below are guidelines to deploy each service to a hosting provider like **Render**. Use managed services for infra.

### Recommended managed services
- **MongoDB**: MongoDB Atlas (connection string)
- **Kafka**: Upstash Kafka (bootstrap servers + credentials) or Redpanda Cloud
- **S3 storage**: AWS S3 or Cloudflare R2 (S3-compatible)
- **SMTP**: Mailtrap (sandbox) or a real SMTP provider

### General steps (Render)
1. Push this repo to a public GitHub repository.
2. Create 4 Web Services on Render, one per service (auth, passport, document, notification).
3. For each service, choose “Use Docker” so the Dockerfile in that service folder is used.
4. Set the **Port** (auth 4001, passport 4002, document 4003, notification 4004).
5. Configure **Environment Variables** (see next section) using managed service URLs/keys.
6. For inter-service HTTP calls, set `AUTH_SERVICE_URL` in other services to the public URL of the deployed Auth service (e.g., `https://<auth-host>/`).
7. For Kafka, set the broker(s), topics, and any SASL/TLS envs required by your provider.
8. After deploy, note the public URLs and update the “Hosted API” section below.

### Environment Variables (Hosted)
- **auth-service**
  - `PORT=4001`
  - `MONGO_URI=<MongoDB Atlas connection string>`
  - `JWT_SECRET=<strong secret>`
  - `JWT_EXPIRES_IN=1d`
- **passport-service**
  - `PORT=4002`
  - `MONGO_URI=<MongoDB Atlas connection string>`
  - `AUTH_SERVICE_URL=https://<your-auth-service-host>`
  - `KAFKA_BROKER=<kafka broker(s)>`
  - `KAFKA_TOPIC_CREATED=passport.created`
  - `KAFKA_TOPIC_UPDATED=passport.updated`
  - `KAFKA_TOPIC_DELETED=passport.deleted`
  - (If provider requires) `KAFKA_SASL_MECHANISM`, `KAFKA_SASL_USERNAME`, `KAFKA_SASL_PASSWORD`, `KAFKA_SSL=true`
- **document-service**
  - `PORT=4003`
  - `MONGO_URI=<MongoDB Atlas connection string>`
  - `AUTH_SERVICE_URL=https://<your-auth-service-host>`
  - `S3_ENDPOINT=<AWS S3 or R2 endpoint, e.g., https://s3.amazonaws.com>`
  - `S3_PUBLIC_ENDPOINT=<public endpoint (optional), often same as S3_ENDPOINT>`
  - `S3_BUCKET=<bucket name>`
  - `S3_ACCESS_KEY=<access key>`
  - `S3_SECRET_KEY=<secret key>`
  - `S3_USE_SSL=true`
- **notification-service**
  - `PORT=4004`
  - `KAFKA_BROKER=<kafka broker(s)>`
  - `KAFKA_GROUP_ID=notification-service-group`
  - `KAFKA_TOPIC_CREATED=passport.created`
  - `KAFKA_TOPIC_UPDATED=passport.updated`
  - `KAFKA_TOPIC_DELETED=passport.deleted`
  - `SMTP_HOST=<smtp host>`
  - `SMTP_PORT=587`
  - `SMTP_SECURE=false`
  - `SMTP_USER=<smtp user>`
  - `SMTP_PASS=<smtp pass>`
  - `NOTIFY_TO=<notification recipient>`

### Hosted API (fill after deploy)
- **GitHub (public)**: [https://github.com/harshgargg/Microservices-Based-Backend-For-Battery-Passport.git](https://github.com/harshgargg/Microservices-Based-Backend-For-Battery-Passport.git)
- **Auth Service**: [https://auth-service-t9jd.onrender.com](https://auth-service-t9jd.onrender.com)
- **Passport Service**: [https://passport-service-z62z.onrender.com](https://passport-service-z62z.onrender.com)
- **Document Service**: [https://document-service-48x2.onrender.com](https://document-service-48x2.onrender.com)
- **Notification Service**: [https://notification-service-bcxl.onrender.com](https://notification-service-bcxl.onrender.com)

## Postman
- Import `postman_collection.json` from repo root.
- Run requests in order: **Register → Login → Create Passport → Get Passport → Upload Document → Get Document URL**.

## CI
- Minimal CI with GitHub Actions: installs dependencies and builds Docker images for all services on PRs and pushes to `main`.

## Health Endpoints
- GET `/health` on each service returns `{ "status": "ok" }`.

## Notes
- Document-service auto-creates the MinIO/S3 bucket if missing (for local MinIO).
- Kafka auto-creates topics locally; in managed Kafka, create topics if required by your provider.
- Services use internal hostnames in Docker: `mongo`, `kafka`, `auth-service`, `minio`.
- Do not commit secrets; use environment variables on the hosting platform.

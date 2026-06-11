const express = require('express');
const { createClient } = require('redis');

const { createMysqlPool }  = require('./_shared/db');
const { createMinioClient } = require('./_shared/minio');
const { attachHealthRoutes } = require('./_shared/health');
const createRoutes = require('./routes');

const app = express();
app.use(express.json());
const PORT = process.env.PORT || 3000;

const db     = createMysqlPool({ database: 'event_service' });
const minio  = createMinioClient();
const bucket = process.env.MINIO_BUCKET || 'hall-pictures';

const redis = createClient({
    url: process.env.REDIS_URL || 'redis://default:redis_password_dev@redis:6379',
});
redis.on('error', (err) => console.error('[redis]', err.message));
redis.connect().catch((err) => console.error('[redis] connect failed:', err.message));

app.use('/', createRoutes({ db, minio, bucket, redis }));
attachHealthRoutes(app, { service: 'event-configurator', db, minio, bucket, redis });

app.listen(PORT, () => console.log(`[event-configurator] listening on :${PORT}`));

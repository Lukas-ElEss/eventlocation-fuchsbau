const express = require('express');
const { createClient } = require('redis');

const { createMysqlPool }   = require('./_shared/db');
const { attachHealthRoutes } = require('./_shared/health');
const createRoutes = require('./routes');

const app = express();
app.use(express.json());
const PORT = process.env.PORT || 3000;

const db = createMysqlPool({ database: 'product_service' });

const redis = createClient({
    url: process.env.REDIS_URL || 'redis://default:redis_password_dev@redis:6379',
});
redis.on('error', (err) => console.error('[redis]', err.message));
redis.connect().catch((err) => console.error('[redis] connect failed:', err.message));

app.use('/', createRoutes({ db, redis }));
attachHealthRoutes(app, { service: 'cart', db, redis });

app.listen(PORT, () => console.log(`[cart] listening on :${PORT}`));

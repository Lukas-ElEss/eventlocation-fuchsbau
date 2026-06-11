const express = require('express');
const { createClient } = require('redis');

const { attachHealthRoutes } = require('./_shared/health');
const createRoutes = require('./routes');

const app = express();
app.use(express.json());
const PORT = process.env.PORT || 3000;

const redis = createClient({
    url: process.env.REDIS_URL || 'redis://default:redis_password_dev@redis:6379',
});
redis.on('error', (err) => console.error('[redis]', err.message));
redis.connect().catch((err) => console.error('[redis] connect failed:', err.message));

app.use('/', createRoutes({ redis }));
attachHealthRoutes(app, { service: 'weather', redis });

app.listen(PORT, () => console.log(`[weather] listening on :${PORT}`));

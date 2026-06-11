const express = require('express');

const { createMysqlPool }   = require('./_shared/db');
const { createMinioClient }  = require('./_shared/minio');
const { attachHealthRoutes } = require('./_shared/health');
const createRoutes = require('./routes');

const app = express();
app.use(express.json());
const PORT = process.env.PORT || 3000;

const db     = createMysqlPool({ database: 'product_service' });
const minio  = createMinioClient();
const bucket = process.env.MINIO_BUCKET || 'shop-pictures';

app.use('/', createRoutes({ db, minio, bucket }));
attachHealthRoutes(app, { service: 'shop', db, minio, bucket });

app.listen(PORT, () => console.log(`[shop] listening on :${PORT}`));

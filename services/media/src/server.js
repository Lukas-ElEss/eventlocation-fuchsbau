const express = require('express');

const { createMysqlPool }   = require('./_shared/db');
const { createMinioClient }  = require('./_shared/minio');
const { attachHealthRoutes } = require('./_shared/health');
const createRoutes = require('./routes');

const app = express();
app.use(express.json());
const PORT = process.env.PORT || 3000;

const db     = createMysqlPool({ database: 'media_service' });
const minio  = createMinioClient();
const bucket = process.env.MINIO_BUCKET || 'media-store';

app.use('/', createRoutes({ db, minio, bucket }));
attachHealthRoutes(app, { service: 'media', db, minio, bucket });

app.listen(PORT, () => console.log(`[media] listening on :${PORT}`));

// Mountet /health (Liveness) und /ready (Readiness inkl. DB/MinIO/Redis-Probe).
function attachHealthRoutes(app, { service, db, minio, bucket, redis } = {}) {
    app.get('/health', (req, res) => {
        res.json({ status: 'ok', service });
    });

    app.get('/ready', async (req, res) => {
        const result = { status: 'ok' };
        try {
            if (db) {
                await db.query('SELECT 1');
                result.mysql = 'ok';
            }
            if (minio && bucket) {
                const ok = await minio.bucketExists(bucket).catch(() => false);
                result.minio = ok ? 'ok' : 'bucket_missing';
            }
            if (redis) {
                result.redis = await redis.ping();
            }
            res.json(result);
        } catch (err) {
            res.status(503).json({ status: 'not_ready', error: err.message });
        }
    });
}

module.exports = { attachHealthRoutes };

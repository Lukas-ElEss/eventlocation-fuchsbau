const express = require('express');

function guessMime(filename) {
    const ext = filename.toLowerCase().split('.').pop();
    return ({ svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg',
              jpeg: 'image/jpeg', webp: 'image/webp', mp4: 'video/mp4',
              webm: 'video/webm' }[ext] || 'application/octet-stream');
}

module.exports = function createRoutes({ db, minio, bucket }) {
    const router = express.Router();

    // Alle aktiven Assets (Bilder + Videos), gruppiert nach Typ
    router.get('/assets', async (req, res) => {
        try {
            const [rows] = await db.query(
                `SELECT id, type, title, description, url, source,
                        external_provider AS externalProvider,
                        external_id AS externalId, tags
                   FROM media_assets WHERE active = TRUE ORDER BY type, id`,
            );
            const grouped = rows.reduce((acc, asset) => {
                const cat = asset.type || 'other';
                if (!acc[cat]) acc[cat] = [];
                acc[cat].push(asset);
                return acc;
            }, {});
            res.json({ bucket, categories: grouped });
        } catch (err) {
            console.error('[media] /assets failed:', err.message);
            res.status(500).json({ error: err.message });
        }
    });

    // Datei aus MinIO streamen — mit Range-Request-Support für Video-Seeking
    router.get('/assets/:category/:filename', async (req, res) => {
        const objectKey = `${req.params.category}/${decodeURIComponent(req.params.filename)}`;
        try {
            const stat        = await minio.statObject(bucket, objectKey);
            const contentType = stat.metaData?.['content-type'] || guessMime(req.params.filename);
            const fileSize    = stat.size;
            const range       = req.headers.range;

            if (range) {
                const [rawStart, rawEnd] = range.replace(/bytes=/, '').split('-');
                const start     = parseInt(rawStart, 10);
                const end       = rawEnd ? parseInt(rawEnd, 10) : fileSize - 1;
                const chunkSize = end - start + 1;

                res.writeHead(206, {
                    'Content-Range':  `bytes ${start}-${end}/${fileSize}`,
                    'Accept-Ranges':  'bytes',
                    'Content-Length': chunkSize,
                    'Content-Type':   contentType,
                });
                const stream = await minio.getObject(bucket, objectKey, start, chunkSize);
                stream.pipe(res);
            } else {
                res.setHeader('Content-Type',   contentType);
                res.setHeader('Content-Length', fileSize);
                res.setHeader('Accept-Ranges',  'bytes');
                res.setHeader('Cache-Control',  'public, max-age=3600');
                const stream = await minio.getObject(bucket, objectKey);
                stream.pipe(res);
            }
        } catch (err) {
            if (err.code === 'NoSuchKey' || err.code === 'NotFound') {
                return res.status(404).json({ error: 'asset_not_found', key: objectKey });
            }
            console.error('[media] stream failed:', err.message);
            res.status(500).json({ error: err.message });
        }
    });

    return router;
};

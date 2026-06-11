const express = require('express');

function guessMime(filename) {
    const ext = filename.toLowerCase().split('.').pop();
    return ({ svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg',
              jpeg: 'image/jpeg', webp: 'image/webp', avif: 'image/avif' }[ext] || 'application/octet-stream');
}

module.exports = function createRoutes({ db, minio, bucket }) {
    const router = express.Router();

    // Produktbild aus MinIO streamen — muss VOR /products/:id stehen
    router.get('/products/images/:filename', async (req, res) => {
        const key = decodeURIComponent(req.params.filename);
        try {
            const stat = await minio.statObject(bucket, key);
            res.setHeader('Content-Type', stat.metaData?.['content-type'] || guessMime(key));
            res.setHeader('Content-Length', stat.size);
            res.setHeader('Cache-Control', 'public, max-age=3600');
            const stream = await minio.getObject(bucket, key);
            stream.pipe(res);
        } catch (err) {
            if (err.code === 'NoSuchKey' || err.code === 'NotFound') {
                return res.status(404).json({ error: 'image_not_found', key });
            }
            console.error('[shop] image stream failed:', err.message);
            res.status(500).json({ error: err.message });
        }
    });

    // Alle aktiven Produkte
    router.get('/products', async (req, res) => {
        try {
            const [rows] = await db.query(
                `SELECT id, category, name, description, price, stock, image_key AS imageKey
                   FROM merch_products WHERE active = TRUE ORDER BY category, name`,
            );
            const products = rows.map(p => ({
                ...p,
                imageUrl: p.imageKey ? `/api/shop/products/images/${encodeURIComponent(p.imageKey)}` : null,
            }));
            res.json(products);
        } catch (err) {
            console.error('[shop] /products failed:', err.message);
            res.status(500).json({ error: err.message });
        }
    });

    // Einzelnes Produkt
    router.get('/products/:id', async (req, res) => {
        try {
            const [rows] = await db.query(
                `SELECT id, category, name, description, price, stock, image_key AS imageKey
                   FROM merch_products WHERE id = ? AND active = TRUE`,
                [req.params.id],
            );
            if (!rows.length) return res.status(404).json({ error: 'product_not_found' });
            const p = rows[0];
            res.json({
                ...p,
                imageUrl: p.imageKey ? `/api/shop/products/images/${encodeURIComponent(p.imageKey)}` : null,
            });
        } catch (err) {
            console.error('[shop] /products/:id failed:', err.message);
            res.status(500).json({ error: err.message });
        }
    });

    return router;
};

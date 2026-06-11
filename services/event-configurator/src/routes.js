const express = require('express');

// Buchungssession TTL: 7 Tage (parallel zur Cookie-Lebensdauer)
const SESSION_TTL = 7 * 24 * 60 * 60;
const sessionKey = (userId) => `booking:${userId}`;

function guessMime(filename) {
    const ext = filename.toLowerCase().split('.').pop();
    return ({ svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg',
              jpeg: 'image/jpeg', webp: 'image/webp' }[ext] || 'application/octet-stream');
}

module.exports = function createRoutes({ db, minio, bucket, redis }) {
    const router = express.Router();

    // --- SÄLE ---

    // Saal-Bild aus MinIO streamen (vor /halls/:id, damit express nicht "images" als ID parst)
    router.get('/halls/images/:filename', async (req, res) => {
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
            console.error('[event-configurator] image stream failed:', err.message);
            res.status(500).json({ error: err.message });
        }
    });

    // Alle aktiven Säle
    router.get('/halls', async (req, res) => {
        try {
            const [rows] = await db.query(
                `SELECT id, name, capacity, area_sqm AS areaSqm, base_price AS basePrice,
                        description, image_key AS imageKey
                   FROM halls WHERE active = TRUE ORDER BY base_price`,
            );
            const halls = rows.map(h => ({
                ...h,
                imageUrl: h.imageKey ? `/api/configurator/halls/images/${encodeURIComponent(h.imageKey)}` : null,
            }));
            res.json(halls);
        } catch (err) {
            console.error('[event-configurator] /halls failed:', err.message);
            res.status(500).json({ error: err.message });
        }
    });

    // --- VERFÜGBARKEIT ---

    // Gebuchte Tage eines Monats — für den Buchungskalender
    router.get('/bookings/availability', async (req, res) => {
        const year  = parseInt(req.query.year)  || new Date().getFullYear();
        const month = parseInt(req.query.month) || new Date().getMonth() + 1;
        const pad   = (n) => String(n).padStart(2, '0');
        const start = `${year}-${pad(month)}-01`;
        const end   = `${year}-${pad(month)}-31`;
        try {
            const [rows] = await db.query(
                `SELECT DATE_FORMAT(event_date, '%Y-%m-%d') AS date
                   FROM bookings WHERE event_date BETWEEN ? AND ?
                   ORDER BY event_date`,
                [start, end],
            );
            res.json({ year, month, booked: rows.map(r => r.date) });
        } catch (err) {
            console.error('[event-configurator] /bookings/availability failed:', err.message);
            res.status(500).json({ error: err.message });
        }
    });

    // --- PAKETE ---

    router.get('/options', async (req, res) => {
        try {
            const [[catering], [tech], [services]] = await Promise.all([
                db.query('SELECT id, name, description, price FROM catering_packages WHERE active = TRUE ORDER BY price'),
                db.query('SELECT id, name, description, price FROM tech_packages    WHERE active = TRUE ORDER BY price'),
                db.query('SELECT id, name, description, price FROM service_packages WHERE active = TRUE ORDER BY price'),
            ]);
            res.json({ catering, tech, services });
        } catch (err) {
            console.error('[event-configurator] /options failed:', err.message);
            res.status(500).json({ error: err.message });
        }
    });

    // --- REDIS SESSION ---

    router.get('/session/:userId', async (req, res) => {
        try {
            const data = await redis.get(sessionKey(req.params.userId));
            res.json(data ? JSON.parse(data) : {});
        } catch (err) {
            console.error('[event-configurator] GET session failed:', err.message);
            res.status(500).json({ error: err.message });
        }
    });

    router.post('/session/:userId', async (req, res) => {
        try {
            const session = req.body || {};
            await redis.set(sessionKey(req.params.userId), JSON.stringify(session), {
                EX: SESSION_TTL,
            });
            res.status(201).json(session);
        } catch (err) {
            console.error('[event-configurator] POST session failed:', err.message);
            res.status(500).json({ error: err.message });
        }
    });

    // --- BUCHUNG ---

    router.post('/bookings', async (req, res) => {
        const {
            userId, hallId, eventDate, eventTime,
            customerName, customerEmail, customerPhone, customerAddress,
            items = [], totalPrice,
        } = req.body || {};

        if (!hallId || !eventDate || !eventTime || !customerName || !customerEmail) {
            return res.status(400).json({ error: 'missing_required_fields' });
        }

        const conn = await db.getConnection();
        try {
            await conn.beginTransaction();

            // Doppelbuchung prüfen
            const [existing] = await conn.execute(
                'SELECT id FROM bookings WHERE hall_id = ? AND event_date = ?',
                [hallId, eventDate],
            );
            if (existing.length > 0) {
                await conn.rollback();
                return res.status(409).json({ error: 'date_already_booked', message: 'Dieser Termin ist bereits vergeben.' });
            }

            const [result] = await conn.execute(
                `INSERT INTO bookings
                    (hall_id, event_date, event_time, customer_name, customer_email,
                     customer_phone, customer_address, total_price)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
                [hallId, eventDate, eventTime, customerName, customerEmail,
                 customerPhone || null, customerAddress || null, totalPrice || 0],
            );
            const bookingId = result.insertId;

            for (const item of items) {
                await conn.execute(
                    `INSERT INTO booking_items (booking_id, item_type, ref_id, name, price)
                     VALUES (?, ?, ?, ?, ?)`,
                    [bookingId, item.type, item.refId, item.name, item.price],
                );
            }

            await conn.commit();

            // Session aus Redis löschen
            if (userId) {
                await redis.del(sessionKey(userId)).catch(() => {});
            }

            // Saalname für Bestätigung nachladen
            const [[hall]] = await db.query('SELECT name FROM halls WHERE id = ?', [hallId]);

            res.status(201).json({
                bookingId,
                hallName: hall?.name || '',
                eventDate,
                eventTime,
                customerName,
                totalPrice,
            });
        } catch (err) {
            await conn.rollback();
            console.error('[event-configurator] POST /bookings failed:', err.message);
            res.status(500).json({ error: err.message });
        } finally {
            conn.release();
        }
    });

    return router;
};

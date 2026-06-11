const express = require('express');

const TTL = 86400; // 24 h
const cartKey = (userId) => `cart:${userId}`;

async function loadCart(redis, userId) {
    const data = await redis.get(cartKey(userId));
    return data ? JSON.parse(data) : { items: [], total: 0 };
}

async function saveCart(redis, userId, cart) {
    await redis.set(cartKey(userId), JSON.stringify(cart), { EX: TTL });
}

module.exports = function createRoutes({ db, redis }) {
    const router = express.Router();

    // Warenkorb abrufen
    router.get('/:userId', async (req, res) => {
        try {
            res.json(await loadCart(redis, req.params.userId));
        } catch (err) {
            console.error('[cart] GET failed:', err.message);
            res.status(500).json({ error: err.message });
        }
    });

    // Produkt hinzufügen
    router.post('/:userId/add', async (req, res) => {
        try {
            const { id, name, price, imageUrl } = req.body;
            const cart = await loadCart(redis, req.params.userId);
            cart.items.push({ id, name, price: Number(price), imageUrl: imageUrl || null });
            cart.total = cart.items.reduce((s, i) => s + Number(i.price), 0);
            await saveCart(redis, req.params.userId, cart);
            res.status(201).json(cart);
        } catch (err) {
            console.error('[cart] POST add failed:', err.message);
            res.status(500).json({ error: err.message });
        }
    });

    // Produkt entfernen (index-basiert, da Duplikate erlaubt)
    router.delete('/:userId/items/:index', async (req, res) => {
        try {
            const idx = Number.parseInt(req.params.index, 10);
            const cart = await loadCart(redis, req.params.userId);
            if (!Number.isInteger(idx) || idx < 0 || idx >= cart.items.length) {
                return res.status(404).json({ error: 'index_out_of_range' });
            }
            cart.items.splice(idx, 1);
            cart.total = cart.items.reduce((s, i) => s + Number(i.price), 0);
            await saveCart(redis, req.params.userId, cart);
            res.json(cart);
        } catch (err) {
            console.error('[cart] DELETE failed:', err.message);
            res.status(500).json({ error: err.message });
        }
    });

    // Checkout — Warenkorb in MySQL persistieren, Redis leeren
    router.post('/:userId/checkout', async (req, res) => {
        const { customerName, customerEmail, customerPhone, customerAddress } = req.body || {};
        if (!customerName || !customerEmail) {
            return res.status(400).json({ error: 'missing_required_fields' });
        }

        const cart = await loadCart(redis, req.params.userId);
        if (!cart.items.length) {
            return res.status(400).json({ error: 'cart_empty' });
        }

        const conn = await db.getConnection();
        try {
            await conn.beginTransaction();

            const [result] = await conn.execute(
                `INSERT INTO orders (customer_name, customer_email, customer_phone, customer_address, total_amount)
                 VALUES (?, ?, ?, ?, ?)`,
                [customerName, customerEmail, customerPhone || null, customerAddress || null, cart.total],
            );
            const orderId = result.insertId;

            for (const item of cart.items) {
                await conn.execute(
                    `INSERT INTO order_items (order_id, product_id, product_name, quantity, unit_price)
                     VALUES (?, ?, ?, 1, ?)`,
                    [orderId, item.id || 0, item.name, item.price],
                );
            }

            await conn.commit();

            // Warenkorb leeren
            await redis.del(cartKey(req.params.userId)).catch(() => {});

            res.status(201).json({
                orderId,
                customerName,
                totalAmount: cart.total,
                itemCount: cart.items.length,
            });
        } catch (err) {
            await conn.rollback();
            console.error('[cart] POST checkout failed:', err.message);
            res.status(500).json({ error: err.message });
        } finally {
            conn.release();
        }
    });

    return router;
};

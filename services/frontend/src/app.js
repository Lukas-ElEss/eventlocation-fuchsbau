const express = require('express');
const path = require('path');
const crypto = require('crypto');
const cookieParser = require('cookie-parser');
const expressLayouts = require('express-ejs-layouts');
const { createProxyMiddleware } = require('http-proxy-middleware');

const app = express();
const BACKEND_URL = process.env.BACKEND_URL || 'http://lb-backend';

// /api/... vom Browser → lb-backend (pathRewrite stellt /api-Präfix wieder her,
// da express.use('/api', ...) es aus req.url entfernt)
app.use('/api', createProxyMiddleware({
    target: BACKEND_URL,
    changeOrigin: true,
    pathRewrite: (path) => `/api${path}`,
    on: {
        error: (err, req, res) => {
            console.error(`[frontend-proxy] error:`, err.message);
            if (res && !res.headersSent) res.status(502).json({ error: 'bad_gateway' });
        },
    },
}));

// cartId aus httpOnly-Cookie — überlebt Frontend-Neustarts, kein serverseitiger Store nötig
app.use(cookieParser());
app.use((req, res, next) => {
    let cartId = req.cookies.cartId;
    if (!cartId) {
        cartId = crypto.randomUUID();
        res.cookie('cartId', cartId, { httpOnly: true, sameSite: 'lax', maxAge: 7 * 24 * 60 * 60 * 1000 });
    }
    req.cartId = cartId;
    next();
});

app.use(express.static(path.join(__dirname, '..', 'public')));
app.use(expressLayouts);
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, '..', 'views'));
app.set('layout', 'mainlayout');
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// --- Health ---
app.get('/health', (req, res) => res.json({ status: 'ok', service: 'frontend' }));

// --- Hilfsfunktion ---
async function apiFetch(url) {
    const r = await fetch(url);
    if (!r.ok) throw new Error(`${url} → HTTP ${r.status}`);
    return r.json();
}

// =============================================================================
// SEITEN
// =============================================================================

// Startseite
app.get('/', async (req, res) => {
    try {
        const [mediaData, weather] = await Promise.allSettled([
            apiFetch(`${BACKEND_URL}/api/media/assets`),
            apiFetch(`${BACKEND_URL}/api/weather/current`),
        ]);
        res.render('landingpage', {
            assets:  mediaData.status  === 'fulfilled' ? mediaData.value  : { categories: {} },
            weather: weather.status    === 'fulfilled' ? weather.value    : null,
        });
    } catch (err) {
        console.error('[frontend] landingpage error:', err.message);
        res.render('landingpage', { assets: { categories: {} }, weather: null });
    }
});

// Event-Konfigurator
app.get('/konfigurator', async (req, res) => {
    try {
        const [halls, options] = await Promise.all([
            apiFetch(`${BACKEND_URL}/api/configurator/halls`),
            apiFetch(`${BACKEND_URL}/api/configurator/options`),
        ]);
        res.render('configurator', { halls, options });
    } catch (err) {
        console.error('[frontend] konfigurator error:', err.message);
        res.status(500).render('error', { message: 'Konfigurator momentan nicht erreichbar.' });
    }
});

// Buchung speichern (POST vom Buchungsformular)
app.post('/buchung', async (req, res) => {
    try {
        // items kommt als JSON-String aus dem hidden input
        const items = (() => { try { return JSON.parse(req.body.items || '[]'); } catch { return []; } })();
        const payload = { ...req.body, items, userId: req.cartId };
        const r = await fetch(`${BACKEND_URL}/api/configurator/bookings`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
        });
        if (!r.ok) {
            const err = await r.json().catch(() => ({}));
            throw new Error(err.error || `HTTP ${r.status}`);
        }
        const booking = await r.json();
        res.render('booking-confirmation', { booking });
    } catch (err) {
        console.error('[frontend] buchung error:', err.message);
        res.status(500).render('error', { message: `Buchung fehlgeschlagen: ${err.message}` });
    }
});

// Merchandise-Shop
app.get('/shop', async (req, res) => {
    try {
        const products = await apiFetch(`${BACKEND_URL}/api/shop/products`);
        res.render('webshop', { products });
    } catch (err) {
        console.error('[frontend] shop error:', err.message);
        res.status(500).render('error', { message: 'Shop momentan nicht erreichbar.' });
    }
});

// Warenkorb
app.get('/warenkorb', async (req, res) => {
    try {
        const cart = await apiFetch(`${BACKEND_URL}/api/cart/${req.cartId}`);
        res.render('cart', { cart });
    } catch (err) {
        console.error('[frontend] warenkorb error:', err.message);
        res.render('cart', { cart: { items: [], total: 0 } });
    }
});

// Kasse (Checkout-Formular)
app.get('/kasse', async (req, res) => {
    try {
        const cart = await apiFetch(`${BACKEND_URL}/api/cart/${req.cartId}`);
        res.render('checkout', { cart });
    } catch (err) {
        console.error('[frontend] kasse error:', err.message);
        res.status(500).render('error', { message: 'Kasse momentan nicht erreichbar.' });
    }
});

// Bestellung abschicken
app.post('/kasse', async (req, res) => {
    try {
        const r = await fetch(`${BACKEND_URL}/api/cart/${req.cartId}/checkout`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(req.body),
        });
        if (!r.ok) {
            const err = await r.json().catch(() => ({}));
            throw new Error(err.error || `HTTP ${r.status}`);
        }
        const order = await r.json();
        res.render('order-confirmation', { order });
    } catch (err) {
        console.error('[frontend] kasse-post error:', err.message);
        res.status(500).render('error', { message: `Bestellung fehlgeschlagen: ${err.message}` });
    }
});

// Verfügbarkeit (Buchungskalender)
app.get('/verfuegbarkeit', (req, res) => {
    res.render('availability', {});
});

// Anfahrt & Lage
app.get('/anfahrt', (req, res) => {
    const mapsUrl = process.env.MAPS_EMBED_URL ||
        'https://www.openstreetmap.org/export/embed.html?bbox=9.208%2C48.488%2C9.220%2C48.494&layer=mapnik&marker=48.4906%2C9.2132';
    res.render('location', { mapsUrl });
});

// Impressionen
app.get('/impressionen', async (req, res) => {
    try {
        const assets = await apiFetch(`${BACKEND_URL}/api/media/assets`);
        res.render('impressions', { assets });
    } catch (err) {
        console.error('[frontend] impressionen error:', err.message);
        res.render('impressions', { assets: { categories: {} } });
    }
});

// =============================================================================
// BFF-ENDPUNKTE — Cart (cartId aus httpOnly-Cookie serverseitig injiziert)
// =============================================================================

app.get('/cart/status', async (req, res) => {
    try {
        const cart = await apiFetch(`${BACKEND_URL}/api/cart/${req.cartId}`);
        res.json(cart);
    } catch (err) {
        res.status(502).json({ items: [], total: 0 });
    }
});

app.post('/cart/add', async (req, res) => {
    try {
        const r = await fetch(`${BACKEND_URL}/api/cart/${req.cartId}/add`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(req.body),
        });
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        res.json({ success: true, cart: await r.json() });
    } catch (err) {
        res.status(502).json({ success: false, message: err.message });
    }
});

app.post('/cart/remove', async (req, res) => {
    const { index } = req.body || {};
    try {
        const r = await fetch(
            `${BACKEND_URL}/api/cart/${req.cartId}/items/${encodeURIComponent(index)}`,
            { method: 'DELETE' },
        );
        if (!r.ok) return res.status(r.status).json({ success: false });
        res.json({ success: true, cart: await r.json() });
    } catch (err) {
        res.status(502).json({ success: false, message: err.message });
    }
});

const PORT = process.env.PORT || 80;
app.listen(PORT, () => {
    console.log(`[frontend] listening on :${PORT}`);
});

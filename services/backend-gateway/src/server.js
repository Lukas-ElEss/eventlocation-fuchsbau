const express = require('express');
const { createProxyMiddleware } = require('http-proxy-middleware');

const app = express();
const PORT = process.env.PORT || 3000;

const UPSTREAMS = {
    configurator: process.env.CONFIGURATOR_LB_URL || 'http://lb-configurator',
    shop:         process.env.SHOP_LB_URL         || 'http://lb-shop',
    cart:         process.env.CART_LB_URL         || 'http://lb-cart',
    media:        process.env.MEDIA_LB_URL        || 'http://lb-media',
    weather:      process.env.WEATHER_LB_URL      || 'http://lb-weather',
};

app.get('/health', (req, res) => {
    res.json({ status: 'ok', service: 'backend-gateway', upstreams: UPSTREAMS });
});

const proxyOpts = (target) => ({
    target,
    changeOrigin: true,
    logger: console,
    on: {
        error: (err, req, res) => {
            console.error(`[gateway] upstream ${target} error:`, err.message);
            if (res && !res.headersSent) {
                res.status(502).json({ error: 'bad_gateway', upstream: target });
            }
        },
    },
});

app.use('/api/configurator', createProxyMiddleware(proxyOpts(UPSTREAMS.configurator)));
app.use('/api/shop',         createProxyMiddleware(proxyOpts(UPSTREAMS.shop)));
app.use('/api/cart',         createProxyMiddleware(proxyOpts(UPSTREAMS.cart)));
app.use('/api/media',        createProxyMiddleware(proxyOpts(UPSTREAMS.media)));
app.use('/api/weather',      createProxyMiddleware(proxyOpts(UPSTREAMS.weather)));

app.listen(PORT, () => {
    console.log(`[backend-gateway] listening on :${PORT}`);
    console.log('[backend-gateway] upstreams:', UPSTREAMS);
});

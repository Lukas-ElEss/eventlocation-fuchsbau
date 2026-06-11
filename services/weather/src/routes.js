const express = require('express');

// Reutlingen-Koordinaten
const LAT = 48.4917;
const LON = 9.2041;
const CACHE_KEY = 'weather:reutlingen';
const CACHE_TTL = 10 * 60; // 10 Minuten

// WMO-Wettercodes → lesbare Beschreibung + Icon
const WMO_CODES = {
    0: { label: 'Klarer Himmel',        icon: '☀️' },
    1: { label: 'Überwiegend klar',     icon: '🌤️' },
    2: { label: 'Teils bewölkt',        icon: '⛅' },
    3: { label: 'Bedeckt',              icon: '☁️' },
    45: { label: 'Neblig',              icon: '🌫️' },
    48: { label: 'Gefrierender Nebel',  icon: '🌫️' },
    51: { label: 'Leichter Nieselregen',icon: '🌦️' },
    61: { label: 'Leichter Regen',      icon: '🌧️' },
    63: { label: 'Mäßiger Regen',       icon: '🌧️' },
    65: { label: 'Starker Regen',       icon: '🌧️' },
    71: { label: 'Leichter Schneefall', icon: '🌨️' },
    80: { label: 'Regenschauer',        icon: '🌦️' },
    95: { label: 'Gewitter',            icon: '⛈️' },
};

module.exports = function createRoutes({ redis }) {
    const router = express.Router();

    router.get('/current', async (req, res) => {
        try {
            // Cache prüfen
            const cached = await redis.get(CACHE_KEY);
            if (cached) {
                return res.json({ ...JSON.parse(cached), cached: true });
            }

            // Open-Meteo API abfragen (schlüsselfrei, kostenlos)
            const url = `https://api.open-meteo.com/v1/forecast?latitude=${LAT}&longitude=${LON}` +
                        `&current_weather=true&hourly=relativehumidity_2m,windspeed_10m` +
                        `&timezone=Europe%2FBerlin`;

            const response = await fetch(url, { signal: AbortSignal.timeout(8000) });
            if (!response.ok) throw new Error(`Open-Meteo HTTP ${response.status}`);

            const data = await response.json();
            const cw = data.current_weather || {};

            const wmo = WMO_CODES[cw.weathercode] || { label: 'Unbekannt', icon: '🌡️' };
            const weather = {
                temperature: Math.round(cw.temperature ?? 0),
                windspeed: Math.round(cw.windspeed ?? 0),
                weathercode: cw.weathercode ?? 0,
                label: wmo.label,
                icon: wmo.icon,
                location: 'Reutlingen',
                time: cw.time || new Date().toISOString(),
            };

            // In Redis cachen (TTL 10 min)
            await redis.set(CACHE_KEY, JSON.stringify(weather), { EX: CACHE_TTL });

            res.json({ ...weather, cached: false });
        } catch (err) {
            console.error('[weather] fetch failed:', err.message);
            // Fallback: aus Cache, auch wenn abgelaufen
            const stale = await redis.get(CACHE_KEY).catch(() => null);
            if (stale) return res.json({ ...JSON.parse(stale), cached: true, stale: true });
            res.status(503).json({ error: 'weather_unavailable', message: err.message });
        }
    });

    return router;
};

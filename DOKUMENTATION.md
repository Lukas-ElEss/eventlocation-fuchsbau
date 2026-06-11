# Technische Dokumentation — Fuchsbau Reutlingen

Cloud-native Web-Anwendung im Rahmen des Kurses *Cloud-Based Web Application Development*, Hochschule Reutlingen.

---

## 1. Projektübersicht

Der **Fuchsbau** (Wilhelmstraße 94, 72764 Reutlingen, 1. OG) ist eine reale Eventlocation mit bis zu 199 Personen Kapazität. Die Web-Anwendung ermöglicht:

- Online-Buchung der Location mit 5 zubuchbaren Leistungen (Bar & Getränke, Catering, HiFi, Fotograf, Dachterrasse)
- Doppelbuchungsschutz: bereits gebuchte Termine können nicht erneut gebucht werden
- Einsicht in den Verfügbarkeitskalender (`/verfuegbarkeit`)
- Merchandise-Shop mit Warenkorb und Checkout
- Impressionen-Galerie mit Bildern, YouTube-Videos und lokalen WebM-Videos
- Wetter-Widget für Reutlingen
- Anfahrts-Informationen mit eingebetteter Karte (`/anfahrt`)

---

## 2. Architektur

### 2.1 Überblick

```
Browser
  │
  └─► frontend :3000  (BFF – Backend for Frontend)
        │
        └─► lb-backend  (nginx Round-Robin)
              │
              └─► backend-gateway  (Reverse Proxy)
                    │
                    ├─► lb-configurator ─► event-configurator
                    ├─► lb-shop         ─► shop
                    ├─► lb-cart         ─► cart
                    ├─► lb-media        ─► media
                    └─► lb-weather      ─► weather ─► Open-Meteo API
```

### 2.2 Netzwerke

| Netzwerk | Typ | Zweck |
|----------|-----|-------|
| `frontend-net` | bridge | Browser ↔ Frontend ↔ lb-backend |
| `backend-net` | bridge (internal) | Alle internen Services, nicht vom Host erreichbar |
| `egress-net` | bridge | Nur weather-Service für ausgehende API-Anfragen |

### 2.3 Services

| Service | Technologie | Zuständigkeit |
|---------|-------------|---------------|
| `frontend` | Node.js + Express + EJS | Server-side Rendering, BFF-Proxy, Cookie-Management |
| `backend-gateway` | Node.js + Express | Reverse Proxy zu den 5 Microservice-LBs |
| `lb-backend` | nginx 1.27 | Load Balancer vor backend-gateway |
| `lb-configurator` | nginx 1.27 | Load Balancer vor event-configurator |
| `lb-shop` | nginx 1.27 | Load Balancer vor shop |
| `lb-cart` | nginx 1.27 | Load Balancer vor cart |
| `lb-media` | nginx 1.27 | Load Balancer vor media |
| `lb-weather` | nginx 1.27 | Load Balancer vor weather |
| `event-configurator` | Node.js + Express | Buchungslogik, Verfügbarkeit, Doppelbuchungsprüfung |
| `shop` | Node.js + Express | Produktkatalog |
| `cart` | Node.js + Express | Warenkorb (Redis) + Checkout (MySQL) |
| `media` | Node.js + Express | Galerie-Assets aus MinIO mit Range-Request-Support |
| `weather` | Node.js + Express | Wetter-API mit Redis-Cache |
| `mysql` | MySQL 8.0 | Persistente Datenspeicherung |
| `redis` | Redis 7 | Session-Cache, Warenkorb, Wetter-Cache |
| `minio` | MinIO | Objekt-Storage für Bilder und Videos |
| `minio-init` | MinIO Client | Einmaliger Init-Container für Buckets + Assets |

---

## 3. Datenspeicherung

### 3.1 MySQL-Datenbanken

**`event_service`** — Buchungslogik

| Tabelle | Inhalt |
|---------|--------|
| `halls` | Location-Daten (1 Eintrag: Fuchsbau Reutlingen, 199 Pers., 1200 €) |
| `catering_packages` | Bar & Getränke (350 €), Catering-Service (600 €) |
| `tech_packages` | HiFi-Upgrade (250 €) |
| `service_packages` | Fotograf (800 €), Dachterrasse (200 €) |
| `bookings` | Buchungen mit Kundendaten + Datum (UNIQUE pro hall_id + event_date) |
| `booking_items` | Einzelne gebuchte Leistungen je Buchung |

**`product_service`** — Shop

| Tabelle | Inhalt |
|---------|--------|
| `merch_products` | Merchandise-Produkte mit Bild-Key |
| `orders` | Bestellungen |
| `order_items` | Bestellpositionen |

**`media_service`** — Medien

| Tabelle | Inhalt |
|---------|--------|
| `media_assets` | Bilder (MinIO-Pfade) und Videos (MinIO-Pfade + YouTube-Embed-URLs) |

### 3.2 Redis-Keys

| Key | TTL | Inhalt |
|-----|-----|--------|
| `cart:<userId>` | 24 h | Warenkorb als JSON-Array |
| `booking:<userId>` | 7 Tage | Buchungs-Session |
| `weather:reutlingen` | 10 min | Gecachte Wetterdaten |

### 3.3 MinIO-Buckets

| Bucket | Inhalt |
|--------|--------|
| `hall-pictures` | Venue-Bild (Konfigurator) |
| `shop-pictures` | Produkt-Bilder (Shop) |
| `media-store` | Galerie-Bilder + lokale WebM-Videos |

---

## 4. API-Endpunkte

Alle Endpunkte sind intern unter `/api/...` erreichbar. Das Frontend proxied Anfragen vom Browser über den BFF.

### event-configurator (`/api/configurator/...`)

| Methode | Pfad | Beschreibung |
|---------|------|--------------|
| GET | `/halls` | Alle aktiven Locations mit Bild-URL |
| GET | `/halls/images/:filename` | Bild-Proxy aus MinIO |
| GET | `/options` | Add-ons (catering, tech, services) |
| GET | `/bookings/availability?year&month` | Gebuchte Tage eines Monats → `{ year, month, booked: ['YYYY-MM-DD', ...] }` |
| GET | `/session/:userId` | Buchungs-Session aus Redis |
| POST | `/session/:userId` | Buchungs-Session speichern |
| POST | `/bookings` | Buchung anlegen (MySQL-Transaktion, Doppelbuchungsprüfung → HTTP 409) |

### shop (`/api/shop/...`)

| Methode | Pfad | Beschreibung |
|---------|------|--------------|
| GET | `/products` | Alle aktiven Produkte |
| GET | `/products/:id` | Einzelnes Produkt |
| GET | `/products/images/:filename` | Bild-Proxy aus MinIO |

### cart (`/api/cart/...`)

| Methode | Pfad | Beschreibung |
|---------|------|--------------|
| GET | `/:userId` | Warenkorb aus Redis |
| POST | `/:userId` | Warenkorb überschreiben |
| POST | `/:userId/add` | Produkt hinzufügen |
| DELETE | `/:userId/items/:index` | Produkt entfernen |
| POST | `/:userId/checkout` | Checkout → MySQL-Transaktion |

### media (`/api/media/...`)

| Methode | Pfad | Beschreibung |
|---------|------|--------------|
| GET | `/assets` | Alle Assets gruppiert nach Typ (`image`, `video`) und Quelle |
| GET | `/assets/:category/:filename` | Datei-Proxy aus MinIO (Range-Request-Support für Video-Seeking) |

### weather (`/api/weather/...`)

| Methode | Pfad | Beschreibung |
|---------|------|--------------|
| GET | `/current` | Aktuelles Wetter Reutlingen (Open-Meteo, Redis-gecacht) |

---

## 5. Frontend

### 5.1 Seiten

| Route | View | Beschreibung |
|-------|------|--------------|
| `/` | `landingpage.ejs` | Hero-Video (YouTube), Galerie-Slider, Wetter, Highlights |
| `/konfigurator` | `configurator.ejs` | Event buchen, Add-ons, Datum mit Verfügbarkeitsprüfung |
| `/verfuegbarkeit` | `availability.ejs` | Monatskalender, grün/rot, Klick → Konfigurator |
| `/impressionen` | `impressions.ejs` | Bildergalerie, YouTube-Videos, lokale WebM-Videos |
| `/shop` | `webshop.ejs` | Produktkatalog mit Warenkorb |
| `/warenkorb` | `cart.ejs` | Warenkorb-Übersicht |
| `/kasse` | `checkout.ejs` | Checkout-Formular |
| `/anfahrt` | `location.ejs` | Eingebettete Karte + Anreise-Informationen |

### 5.2 Rendering

Server-side Rendering mit **EJS** + `express-ejs-layouts`. Das Frontend ruft beim Seitenaufruf die benötigten API-Daten vom Backend ab und rendert das HTML serverseitig.

### 5.3 Session-Management

Ein `cartId` (UUID) wird als `httpOnly`-Cookie gesetzt (7 Tage TTL). Er dient als Benutzer-Identifikator für:
- den Warenkorb in Redis (`cart:<cartId>`)
- die Buchungs-Session in Redis (`booking:<cartId>`)

Kein serverseitiger Session-Store — der Cookie überlebt Frontend-Neustarts.

### 5.4 BFF-Endpunkte

Das Frontend stellt folgende serverseitige Endpunkte bereit (cartId wird automatisch aus dem Cookie injiziert):

| Pfad | Beschreibung |
|------|--------------|
| `GET /cart/status` | Warenkorb-Status |
| `POST /cart/add` | Artikel hinzufügen |
| `POST /cart/remove` | Artikel entfernen |

---

## 6. Buchungsablauf

```
1. GET /verfuegbarkeit
   → Vanilla-JS-Kalender lädt Monatsdaten via
     GET /api/configurator/bookings/availability?year&month
   → Belegte Tage werden rot/durchgestrichen dargestellt
   → Klick auf freien Tag → /konfigurator?date=YYYY-MM-DD

2. GET /konfigurator
   → Frontend lädt halls + options vom event-configurator
   → Location (Fuchsbau) wird automatisch ausgewählt
   → URL-Parameter ?date wird ins Datumsfeld übernommen
   → Client lädt gebuchte Tage erneut und deaktiviert Submit-Button
     falls Datum bereits belegt (+ zeigt Warnmeldung)

3. User wählt Add-ons + bestätigt Datum
   → Client-seitige Preis-Berechnung

4. POST /buchung (Frontend-BFF)
   → Parst items-JSON aus hidden input
   → POST /api/configurator/bookings
   → event-configurator prüft Doppelbuchung (SELECT vor INSERT)
     → HTTP 409 falls Datum bereits vergeben
   → MySQL-Transaktion: INSERT bookings + booking_items
   → Redis-Session löschen
   → Render booking-confirmation.ejs
```

---

## 7. Warenkorb & Checkout

```
1. User klickt "In den Warenkorb" (Shop)
   → POST /cart/add (BFF)
   → Redis: cart:<cartId> aktualisiert

2. GET /kasse
   → Redis-Warenkorb laden + rendern

3. POST /kasse
   → POST /api/cart/:userId/checkout
   → MySQL-Transaktion: INSERT orders + order_items
   → Redis-Warenkorb löschen
   → Render order-confirmation.ejs
```

---

## 8. Wetter-Service

- **Koordinaten:** 48.4917° N, 9.2041° E (Reutlingen Stadtmitte)
- **API:** Open-Meteo (kostenlos, kein API-Key)
- **Cache:** Redis-Key `weather:reutlingen`, TTL 10 Minuten
- **Fallback:** Bei API-Fehler werden abgelaufene Cache-Daten zurückgegeben

---

## 9. Bilder & Videos

### Bild- und Video-Proxy

Medien werden **nie** direkt aus MinIO geladen. Der Browser ruft `/api/<service>/assets/<pfad>` auf → Node.js-Service streamt die Datei aus MinIO → Browser. MinIO liegt im internen `backend-net` und ist vom Host/Browser nicht direkt erreichbar.

### Video-Streaming (Range Requests)

Lokale Videos (`.webm`) werden mit **Range-Request-Support** ausgeliefert:
- Browser sendet `Range: bytes=<start>-<end>`
- media-Service antwortet mit HTTP **206 Partial Content**
- Header: `Content-Range`, `Accept-Ranges: bytes`, `Content-Length`
- Ermöglicht Vor-/Zurückspulen im Browser ohne Neustart des Streams

### Video-Quellen (Impressionen-Seite)

Die Impressionen-Seite unterscheidet zwei Video-Typen aus der DB:

| `source`-Wert | Darstellung | Sektion |
|---------------|-------------|---------|
| `youtube` | `<iframe>` mit YouTube-Embed-URL | „Videos" |
| `minio` | `<video>` + `<source src="/api/media/assets/...">` | „Reutlingen" |

### Karte (`/anfahrt`)

Standardmäßig OpenStreetMap (kostenlos, kein API-Key) mit Pin bei **48.4906° N, 9.2132° E** (Wilhelmstraße 94, verifiziert via Nominatim-Geocoding). Per `MAPS_EMBED_URL`-Env-Var kann eine Google Maps Embed-URL hinterlegt werden.

### Assets ersetzen / hinzufügen

Dateien in `infrastructure/minio/seed-assets/` ablegen und `docker compose down -v && docker compose up -d --build` ausführen. `minio-init` spiegelt beim Start alle Dateien in die Buckets. Neue Dateinamen brauchen zusätzlich einen Eintrag in `media_assets` (SQL-Seed).

---

## 10. Docker Compose

### Build-Zeit vs. Laufzeit

**Wichtig:** Alle Node.js-Services backen ihren Source-Code zur **Build-Zeit** per `COPY` ins Image (keine Laufzeit-Volume-Mounts für `src/`, `views/`, `public/`). Das bedeutet:

| Änderung | Erforderlicher Befehl |
|----------|-----------------------|
| Node.js-Code, EJS-Views, CSS/JS | `docker compose up -d --build` |
| MySQL-Seeds (`.sql`), MinIO-Assets | `docker compose down -v && docker compose up -d --build` |
| Nur Container neu starten (keine Code-Änderung) | `docker compose up -d` |

Ohne `--build` laufen die alten gecachten Images — Code-Änderungen haben keine Wirkung.

**Ausnahmen** (host-gemountet, immer aktuell ohne rebuild):
- `infrastructure/mysql/init/*.sql` → nur `-v` nötig
- `infrastructure/minio/seed-assets/` → nur `-v` nötig
- `infrastructure/minio/init.sh` → nur `-v` nötig

### YAML-Anker (Wiederverwendung)

```yaml
x-microservice-env: &microservice-env   # Gemeinsame Env-Vars
x-restart:          &restart            # restart: unless-stopped
x-logging:          &logging            # json-file, 10MB, 3 Dateien
x-res-node:         &res-node           # CPU 0.5, RAM 128MB
```

### Resource-Limits

| Profil | CPU | RAM |
|--------|-----|-----|
| `res-tiny` (nginx) | 0.25 | 48 MB |
| `res-node` (Microservices) | 0.50 | 128 MB |
| `res-mysql` | 1.0 | 384 MB |
| `res-redis` | 0.25 | 64 MB |
| `res-minio` | 0.50 | 256 MB |

### Volumes

| Volume | Inhalt |
|--------|--------|
| `mysql_data` | MySQL-Daten |
| `redis_data` | Redis-Persistenz (AOF) |
| `minio_data` | MinIO-Objekte |

`docker compose down` entfernt Container, aber **nicht** Volumes. Mit `-v` werden Volumes ebenfalls gelöscht (Seeds werden bei nächstem Start neu eingespielt).

---

## 11. Technologie-Stack

| Kategorie | Technologie |
|-----------|-------------|
| Frontend | Node.js, Express, EJS, express-ejs-layouts, Vanilla JS |
| Backend | Node.js, Express |
| Datenbank | MySQL 8.0 (mysql2 mit Connection Pooling) |
| Cache / Session | Redis 7 (ioredis) |
| Objekt-Storage | MinIO |
| Load Balancer | nginx 1.27 (Round-Robin, Docker DNS) |
| Containerisierung | Docker, Docker Compose |
| Wetter-API | Open-Meteo (kostenlos, kein Key) |
| Karte | OpenStreetMap Embed (Standard) / Google Maps Embed (via Env-Var) |
| Video-Embedding | YouTube iframes + HTML5 `<video>` mit Range-Request-Proxy |

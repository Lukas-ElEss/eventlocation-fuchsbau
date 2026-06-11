-- =============================================================================
-- Schema + Seed-Daten für alle drei Service-Datenbanken
-- =============================================================================

-- ---------------------------------------------------------------------------
-- event_service — Venue, Leistungen, Buchungen
-- ---------------------------------------------------------------------------
USE event_service;

CREATE TABLE IF NOT EXISTS halls (
    id          INT AUTO_INCREMENT PRIMARY KEY,
    name        VARCHAR(100)   NOT NULL,
    capacity    INT            NOT NULL,
    area_sqm    INT            NOT NULL,
    base_price  DECIMAL(10,2)  NOT NULL,
    description TEXT,
    image_key   VARCHAR(255),
    active      BOOLEAN        DEFAULT TRUE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS catering_packages (
    id          INT AUTO_INCREMENT PRIMARY KEY,
    name        VARCHAR(100)   NOT NULL,
    description TEXT,
    price       DECIMAL(10,2)  NOT NULL,
    active      BOOLEAN        DEFAULT TRUE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS tech_packages (
    id          INT AUTO_INCREMENT PRIMARY KEY,
    name        VARCHAR(100)   NOT NULL,
    description TEXT,
    price       DECIMAL(10,2)  NOT NULL,
    active      BOOLEAN        DEFAULT TRUE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS service_packages (
    id          INT AUTO_INCREMENT PRIMARY KEY,
    name        VARCHAR(100)   NOT NULL,
    description TEXT,
    price       DECIMAL(10,2)  NOT NULL,
    active      BOOLEAN        DEFAULT TRUE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS bookings (
    id                INT AUTO_INCREMENT PRIMARY KEY,
    hall_id           INT            NOT NULL,
    event_date        DATE           NOT NULL,
    event_time        TIME           NOT NULL,
    customer_name     VARCHAR(200)   NOT NULL,
    customer_email    VARCHAR(200)   NOT NULL,
    customer_phone    VARCHAR(50),
    customer_address  TEXT,
    total_price       DECIMAL(10,2)  NOT NULL,
    created_at        TIMESTAMP      DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (hall_id) REFERENCES halls(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS booking_items (
    id          INT AUTO_INCREMENT PRIMARY KEY,
    booking_id  INT            NOT NULL,
    item_type   ENUM('catering','tech','service') NOT NULL,
    ref_id      INT            NOT NULL,
    name        VARCHAR(200)   NOT NULL,
    price       DECIMAL(10,2)  NOT NULL,
    FOREIGN KEY (booking_id) REFERENCES bookings(id)
) ENGINE=InnoDB;

-- Seed: Fuchsbau — eine Location
INSERT INTO halls (name, capacity, area_sqm, base_price, description, image_key) VALUES
('Fuchsbau Reutlingen', 199, 250, 1200.00,
 'Exklusive Eventlocation im 1. OG, Wilhelmstraße 94, Reutlingen. Drei Bereiche: Lounge, Multifunktionsraum und Dachterrasse. Barrierefrei per Aufzug erreichbar. Inklusive: WC, Bar, Lautsprecher, Leinwand & Beamer. Bis zu 199 Personen.',
 'fuchsbau-venue.webp');

-- Seed: Getränke & Catering
INSERT INTO catering_packages (name, description, price) VALUES
('Bar & Getränke',   'Getränkepaket inkl. Barservice für die gesamte Veranstaltungsdauer. Softdrinks, Bier, Wein und Spirituosen.', 350.00),
('Catering-Service', 'Fingerfood-Buffet und warme Speisen durch unser Partner-Cateringunternehmen. Auf Wunsch auch vegan/vegetarisch.', 600.00);

-- Seed: Technik-Upgrade
INSERT INTO tech_packages (name, description, price) VALUES
('HiFi-Upgrade', 'Professionelles HiFi-Soundsystem für kristallklaren Raumklang. Ideal für Konzerte, DJ-Sets und Partys.', 250.00);

-- Seed: Services
INSERT INTO service_packages (name, description, price) VALUES
('Fotograf',     'Professioneller Eventfotograf für bis zu 6 Stunden inkl. Bildbearbeitung und digitaler Bildergalerie zum Download.', 800.00),
('Dachterrasse', 'Exklusive Nutzung der Dachterrasse mit Panoramablick über Reutlingen. Ideal für Sommerevents und Abendveranstaltungen.', 200.00);


-- ---------------------------------------------------------------------------
-- product_service — Merchandise-Produkte, Bestellungen
-- ---------------------------------------------------------------------------
USE product_service;

CREATE TABLE IF NOT EXISTS merch_products (
    id          INT AUTO_INCREMENT PRIMARY KEY,
    category    VARCHAR(100)   NOT NULL,
    name        VARCHAR(200)   NOT NULL,
    description TEXT,
    price       DECIMAL(10,2)  NOT NULL,
    stock       INT            DEFAULT 100,
    image_key   VARCHAR(255),
    active      BOOLEAN        DEFAULT TRUE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS orders (
    id               INT AUTO_INCREMENT PRIMARY KEY,
    customer_name    VARCHAR(200)   NOT NULL,
    customer_email   VARCHAR(200)   NOT NULL,
    customer_phone   VARCHAR(50),
    customer_address TEXT,
    total_amount     DECIMAL(10,2)  NOT NULL,
    created_at       TIMESTAMP      DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS order_items (
    id           INT AUTO_INCREMENT PRIMARY KEY,
    order_id     INT            NOT NULL,
    product_id   INT            NOT NULL,
    product_name VARCHAR(200)   NOT NULL,
    quantity     INT            NOT NULL DEFAULT 1,
    unit_price   DECIMAL(10,2)  NOT NULL,
    FOREIGN KEY (order_id) REFERENCES orders(id)
) ENGINE=InnoDB;

-- Seed: Fuchsbau Merchandise
INSERT INTO merch_products (category, name, description, price, stock, image_key) VALUES
('Bekleidung',  'Fuchsbau T-Shirt',   'Hochwertiges Baumwoll-T-Shirt mit gesticktem Fuchsbau-Logo. Erhältlich in S–XXL. Waschbar bei 60°C.', 29.99, 200, 'shirt.svg'),
('Bekleidung',  'Fuchsbau Hoodie',    'Weicher Kapuzenpullover aus Bio-Baumwolle. Aufdruck vorne und hinten. Erhältlich in S–XXL.',           59.99, 100, 'hoodie.svg'),
('Bekleidung',  'Fuchsbau Cap',       'Strukturierte Snapback-Cap aus recyceltem Material. One-size-fits-most. Besticktes Logo vorne.',       24.99, 150, 'cap.svg'),
('Accessoires', 'Fuchsbau Tasse',     'Qualitäts-Keramiktasse (330 ml) mit goldenem Fuchsbau-Logo. Spülmaschinenfest.',                       12.99, 300, 'mug.svg'),
('Accessoires', 'Fuchsbau Tote Bag',  'Langlebige Baumwolltasche (38 × 42 cm) mit Reißverschlussfach. Gedrucktes Logo in Goldfarbe.',         14.99, 250, 'tote.svg'),
('Accessoires', 'Sticker-Set (5 Stück)', 'Fünf hochwertige Vinyl-Sticker mit verschiedenen Fuchsbau-Motiven. Wasser- und kratzfest.',          7.99, 500, 'sticker.svg'),
('Gutscheine',  'Gutschein 50 €',     'Geschenkgutschein im Wert von 50 Euro. Einlösbar im Online-Shop. 3 Jahre gültig.',                    50.00,  50, 'gutschein.svg'),
('Gutscheine',  'Gutschein 100 €',    'Geschenkgutschein im Wert von 100 Euro. Einlösbar im Online-Shop. 3 Jahre gültig.',                  100.00,  50, 'gutschein.svg');


-- ---------------------------------------------------------------------------
-- media_service — Impressionen (Bilder aus MinIO + YouTube-Embeds)
-- ---------------------------------------------------------------------------
USE media_service;

CREATE TABLE IF NOT EXISTS media_assets (
    id                INT AUTO_INCREMENT PRIMARY KEY,
    type              ENUM('image','video')  NOT NULL,
    title             VARCHAR(200)           NOT NULL,
    description       TEXT,
    url               VARCHAR(500)           NOT NULL,
    source            ENUM('minio','youtube','external') NOT NULL DEFAULT 'minio',
    external_provider VARCHAR(100),
    external_id       VARCHAR(200),
    tags              VARCHAR(500),
    active            BOOLEAN                DEFAULT TRUE
) ENGINE=InnoDB;

-- Seed: Bilder (Proxy über media-Service → MinIO)
INSERT INTO media_assets (type, title, description, url, source, tags) VALUES
('image', 'Fuchsbau – Lounge',        'Die gemütliche Lounge-Area im Erdbereich.',             '/api/media/assets/impressions/fuchsbau-lounge.jpg',   'minio', 'lounge,innen'),
('image', 'Fuchsbau – Multifunktion', 'Der flexible Multifunktionsraum für Events aller Art.',  '/api/media/assets/impressions/fuchsbau-raum.webp',     'minio', 'raum,event'),
('image', 'Fuchsbau – Dachterrasse',  'Die Dachterrasse mit Panoramablick über Reutlingen.',   '/api/media/assets/impressions/fuchsbau-terrasse.webp', 'minio', 'terrasse,außen'),
('image', 'Fuchsbau – Bar',           'Unsere vollständig ausgestattete Bar.',                 '/api/media/assets/impressions/fuchsbau-bar.jpg',      'minio', 'bar,drinks'),
('image', 'Fuchsbau – Eingang',       'Barrierefreier Eingang und Personenaufzug im 1. OG.',   '/api/media/assets/impressions/fuchsbau-eingang.jpg',  'minio', 'eingang,barrierefrei');

-- Seed: Videos (YouTube-Embeds)
INSERT INTO media_assets (type, title, description, url, source, external_provider, external_id, tags) VALUES
('video', 'Fuchsbau – Imagevideo',   'Willkommen im Fuchsbau Reutlingen.',        'https://www.youtube.com/embed/Up9JSdyP2mM', 'youtube', 'youtube', 'Up9JSdyP2mM', 'image,film'),
('video', 'Fuchsbau – Impressionen', 'Stimmungsvolle Einblicke in den Fuchsbau.', 'https://www.youtube.com/embed/BHlUV8ibFaM', 'youtube', 'youtube', 'BHlUV8ibFaM', 'impressionen');

-- Seed: Videos (Lokal aus MinIO)
INSERT INTO media_assets (type, title, description, url, source, tags) VALUES
('video', 'Reutlingen – Luftaufnahme',  'Luftaufnahme über die Altstadt Reutlingen.',            'videos/reutlingen-luftaufnahme.webm',   'minio', 'reutlingen,aerial'),
('video', 'Reutlingen – Tübinger Tor',  'Das historische Tübinger Tor bei Abenddämmerung.',      'videos/reutlingen-tuebinger-tor.webm',  'minio', 'reutlingen,tor');

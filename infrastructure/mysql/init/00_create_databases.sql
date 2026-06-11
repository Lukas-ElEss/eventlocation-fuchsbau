-- Legt die drei Service-Datenbanken an und erteilt app_user die Rechte.
-- Läuft als Root beim ersten Start von MySQL (docker-entrypoint-initdb.d).

CREATE DATABASE IF NOT EXISTS event_service   CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE DATABASE IF NOT EXISTS product_service CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE DATABASE IF NOT EXISTS media_service   CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

GRANT ALL PRIVILEGES ON event_service.*   TO 'app_user'@'%';
GRANT ALL PRIVILEGES ON product_service.* TO 'app_user'@'%';
GRANT ALL PRIVILEGES ON media_service.*   TO 'app_user'@'%';

FLUSH PRIVILEGES;

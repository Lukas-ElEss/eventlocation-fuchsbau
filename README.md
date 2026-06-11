# Fuchsbau Reutlingen

Cloud-native Eventlocation-Web-App für den **Fuchsbau**, Wilhelmstraße 94, 72764 Reutlingen.

## Schnellstart

```bash
# Erststart (und nach jeder Code-Änderung)
docker compose up -d --build

# Mit phpMyAdmin (DB-Verwaltung auf :8080)
docker compose --profile webui up -d --build

# Neustart mit frischen Daten (Seeds + Assets neu laden)
docker compose down -v && docker compose up -d --build
```

Öffne **http://localhost:3000**

> **Wichtig — wann `--build` nötig ist:**
>
> | Änderung | Befehl |
> |----------|--------|
> | Node.js-Code, EJS-Views, CSS/JS | `docker compose up -d --build` |
> | Datenbank-Seeds, MinIO-Assets | `docker compose down -v && docker compose up -d --build` |
> | Keine Code-Änderungen (nur neu starten) | `docker compose up -d` |
>
> Der gesamte Source-Code wird zur **Build-Zeit** per `COPY` ins Docker-Image gebacken — ohne `--build` laufen die alten Images weiter und Code-Änderungen haben keine Wirkung.

## Seiten

| URL | Beschreibung |
|-----|--------------|
| `/` | Startseite mit Hero-Video, Galerie, Wetter |
| `/konfigurator` | Event buchen (Location + 5 Add-ons, Doppelbuchungsschutz) |
| `/verfuegbarkeit` | Buchungskalender (Monatsansicht, grün/rot) |
| `/impressionen` | Bildergalerie + YouTube-Videos + lokale WebM-Videos |
| `/shop` | Merchandise-Shop |
| `/anfahrt` | Karte (OpenStreetMap / Google Maps) + Anreise-Infos |

## Konfiguration

Kopiere `.env.example` nach `.env` und passe die Werte an:

```bash
cp .env.example .env
```

| Variable | Bedeutung | Standard |
|----------|-----------|---------|
| `MAPS_EMBED_URL` | Google Maps Embed-URL | OpenStreetMap (kein API-Key nötig) |
| `MYSQL_PASSWORD` | Datenbank-Passwort | `app_password_dev` |
| `REDIS_PASSWORD` | Redis-Passwort | `redis_password_dev` |
| `MINIO_ROOT_PASSWORD` | MinIO-Passwort | `minio_password_dev` |

**Google Maps einbinden (optional):**
1. maps.google.com → Adresse suchen → Teilen → „Karte einbetten"
2. Den `src="..."` Wert aus dem `<iframe>`-Code kopieren
3. In `.env` eintragen: `MAPS_EMBED_URL=https://www.google.com/maps/embed?pb=...`
4. `docker compose up -d --build` ausführen

Ohne `MAPS_EMBED_URL` wird OpenStreetMap eingebettet (Pin bei 48.4906° N, 9.2132° E — Wilhelmstraße 94, Reutlingen).

## Fotos & Videos hinzufügen

Dateien mit identischen Namen ersetzen:

```
infrastructure/minio/seed-assets/
  halls/
    fuchsbau-venue.webp              <- Hauptbild im Konfigurator
  media/
    impressions/
      fuchsbau-lounge.jpg            <- Galerie-Bilder (Impressionen-Seite)
      fuchsbau-raum.webp
      fuchsbau-terrasse.webp
      fuchsbau-bar.jpg
      fuchsbau-eingang.jpg
    videos/
      reutlingen-luftaufnahme.webm   <- Lokale Videos (Sektion "Reutlingen")
      reutlingen-tuebinger-tor.webm
```

Danach: `docker compose down -v && docker compose up -d --build`

Neue Dateien (andere Dateinamen) brauchen zusätzlich einen Eintrag in
`infrastructure/mysql/init/01_schema_and_seeds.sql` (Tabelle `media_assets`).

## YouTube-Videos ändern

In `infrastructure/mysql/init/01_schema_and_seeds.sql` die Video-IDs anpassen:

```sql
-- Imagevideo auf Startseite (Hero-Bereich)
('video', 'Fuchsbau – Imagevideo', ..., 'https://www.youtube.com/embed/VIDEOID', 'youtube', ...)

-- Impressionen-Seite
('video', 'Fuchsbau – Impressionen', ..., 'https://www.youtube.com/embed/VIDEOID', 'youtube', ...)
```

Danach: `docker compose down -v && docker compose up -d --build`

## Ports

| Service | Port |
|---------|------|
| Web-App | 3000 |
| phpMyAdmin | 8080 |
| MySQL | 3306 |
| Redis | 6379 |
| MinIO API | 9000 |
| MinIO Konsole | 9001 |

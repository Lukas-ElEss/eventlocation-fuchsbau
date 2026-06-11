#!/bin/sh
# Einmal-Init-Container: wartet auf MinIO, legt Buckets an und lädt Seed-Assets hoch.
# Idempotent — ein erneuter Aufruf auf einem bestehenden Setup ist ein No-op.

set -eu

ALIAS=local
ENDPOINT="http://${MINIO_HOST:-minio}:${MINIO_PORT:-9000}"

echo "[minio-init] warte auf MinIO unter ${ENDPOINT} ..."
until mc alias set "${ALIAS}" "${ENDPOINT}" "${MINIO_ROOT_USER}" "${MINIO_ROOT_PASSWORD}" >/dev/null 2>&1; do
    sleep 2
done
echo "[minio-init] MinIO erreichbar"

for bucket in "${MINIO_BUCKET_HALLS}" "${MINIO_BUCKET_SHOP}" "${MINIO_BUCKET_MEDIA}"; do
    if mc ls "${ALIAS}/${bucket}" >/dev/null 2>&1; then
        echo "[minio-init] Bucket ${bucket} existiert bereits"
    else
        mc mb "${ALIAS}/${bucket}"
        echo "[minio-init] Bucket ${bucket} angelegt"
    fi
    mc anonymous set download "${ALIAS}/${bucket}" >/dev/null
done

# Seed-Assets hochladen:
#   seed-assets/halls/        → ${MINIO_BUCKET_HALLS}     (z. B. hall-pictures)
#   seed-assets/shop/         → ${MINIO_BUCKET_SHOP}      (z. B. shop-pictures)
#   seed-assets/media/        → ${MINIO_BUCKET_MEDIA}     (z. B. media-store)
SEED_DIR=/seed
if [ -d "${SEED_DIR}" ]; then
    for entry in "halls:${MINIO_BUCKET_HALLS}" "shop:${MINIO_BUCKET_SHOP}" "media:${MINIO_BUCKET_MEDIA}"; do
        folder="${entry%%:*}"
        bucket="${entry##*:}"
        src="${SEED_DIR}/${folder}"
        if [ -d "${src}" ]; then
            echo "[minio-init] Spiegele ${src}/ nach ${bucket} ..."
            mc mirror --overwrite=false --quiet "${src}/" "${ALIAS}/${bucket}/"
            echo "[minio-init] Objekte in ${bucket}: $(mc ls --recursive "${ALIAS}/${bucket}" | wc -l)"
        fi
    done
else
    echo "[minio-init] kein Seed-Verzeichnis unter ${SEED_DIR} — überspringe"
fi

echo "[minio-init] fertig"

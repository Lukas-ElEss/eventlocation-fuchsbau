const { Client: MinioClient } = require('minio');

function createMinioClient() {
    return new MinioClient({
        endPoint:  process.env.MINIO_ENDPOINT   || 'minio',
        port:      +(process.env.MINIO_PORT      || 9000),
        useSSL:    false,
        accessKey: process.env.MINIO_ACCESS_KEY || 'minio_admin',
        secretKey: process.env.MINIO_SECRET_KEY || 'minio_password_dev',
    });
}

module.exports = { createMinioClient };

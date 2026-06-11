const mysql = require('mysql2/promise');

function createMysqlPool({ database } = {}) {
    return mysql.createPool({
        host:     process.env.MYSQL_HOST     || 'mysql',
        port:     +(process.env.MYSQL_PORT   || 3306),
        user:     process.env.MYSQL_USER     || 'app_user',
        password: process.env.MYSQL_PASSWORD || 'app_password_dev',
        database: database || process.env.MYSQL_DATABASE,
        charset:  'utf8mb4',
        waitForConnections: true,
        connectionLimit: 10,
    });
}

module.exports = { createMysqlPool };

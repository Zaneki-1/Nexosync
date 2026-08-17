const mysql = require('mysql2');
require('dotenv').config();

// Usamos createPool para mantener la conexión estable en producción
const conexion = mysql.createPool({
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    port: process.env.DB_PORT || 16562,
    ssl: {
        rejectUnauthorized: false // Indispensable para conectar con Aiven
    },
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0
});

// Prueba rápida de conexión al iniciar el servidor
conexion.getConnection((err, conn) => {
    if (err) {
        console.error('❌ Error conectando a la base de datos en Aiven:', err.message);
    } else {
        console.log('✅ Conectado a MySQL en Aiven de forma segura');
        conn.release();
    }
});

module.exports = conexion;
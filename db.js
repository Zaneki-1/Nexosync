const mysql = require('mysql2');
require('dotenv').config(); // <-- ¡Aquí cargamos el .env!

const conexion = mysql.createConnection({
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    port: process.env.DB_PORT || 3306 // Usa el puerto del .env o por defecto el 3306
});

conexion.connect(err => {
    if (err) {
        console.error('Error conectando a la base de datos:', err);
        throw err;
    }
    console.log('Conectado a MySQL de forma segura');
});

module.exports = conexion;
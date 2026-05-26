const mysql = require('mysql2');

const conexion = mysql.createConnection({
    host: 'localhost',
    user: 'root',
    password: 'K3v1n_1010',
    database: 'NEXOSYNC'
});

conexion.connect(err => {
    if (err) throw err;
    console.log('Conectado a MySQL');
});

module.exports = conexion;
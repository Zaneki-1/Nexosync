const express = require('express');
const session = require('express-session');
const db = require('./db');
const app = express();

app.use(express.json());
app.use(express.static('public')); 
app.use(session({
    secret: 'nexosync_secret',
    resave: false,
    saveUninitialized: false
}));

// LOGIN — recibe usuario y contraseña, busca en EMPLEADO
app.post('/login', (req, res) => {
    const { usuario, contraseña } = req.body;
    db.query(
        'SELECT * FROM EMPLEADO WHERE USUARIO = ? AND CONTRASEÑA = ?',
        [usuario, contraseña],
        (err, resultados) => {
            if (err) return res.status(500).json({ error: 'Error del servidor' });
            if (resultados.length === 0) {
                return res.status(401).json({ error: 'Usuario o contraseña incorrectos' });
            }
            const empleado = resultados[0];
            req.session.empleado = empleado; // guarda la sesión
            res.json({
                nombre: empleado.NOMBRE_EMPLEADO,
                cargo: empleado.CARGO
            });
        }
    );
});

// GET EMPLEADOS — para mostrar en home.html (admin)
app.get('/empleados', (req, res) => {
    db.query('SELECT * FROM EMPLEADO', (err, resultados) => {
        if (err) return res.status(500).json({ error: err });
        res.json(resultados);
    });
});

// Actualizar empleado
app.put('/empleados/:id', (req, res) => {
    const { NOMBRE_EMPLEADO, APELLIDO_EMPLEADO, CARGO, USUARIO } = req.body;
    db.query(
        'UPDATE EMPLEADO SET NOMBRE_EMPLEADO=?, APELLIDO_EMPLEADO=?, CARGO=?, USUARIO=? WHERE ID_EMPLEADO=?',
        [NOMBRE_EMPLEADO, APELLIDO_EMPLEADO, CARGO, USUARIO, req.params.id],
        (err) => {
            if (err) return res.status(500).json({ error: err });
            res.json({ mensaje: 'Empleado actualizado' });
        }
    );
});

// Eliminar empleado
app.delete('/empleados/:id', (req, res) => {
    db.query('DELETE FROM EMPLEADO WHERE ID_EMPLEADO = ?', [req.params.id], (err) => {
        if (err) return res.status(500).json({ error: err });
        res.json({ mensaje: 'Empleado eliminado' });
    });
});

app.listen(3000, () => console.log('Servidor en http://localhost:3000'));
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
            if (err) {
                console.error("Error en la consulta:", err);
                return res.status(500).json({ error: 'Error del servidor' });
            }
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
app.get('/api/productos', (req, res) => {
    db.query('SELECT * FROM producto', (err, resultados) => {
        if (err) {
            console.error("Error al consultar los productos:", err);
            return res.status(500).json({ error: 'Error De Nuestro Servidor' });
        }
        res.json(resultados);
    });
});

app.post('/registrarse', (req, res) => {
    const { nombre, apellido, cargo, usuario, contraseña } = req.body;
    // Validación simple en backend por si acaso
    if (!nombre || !apellido || !cargo || !usuario || !contraseña) {
        return res.status(400).json({ error: 'Todos los campos son obligatorios' });
    }
    // Consulta SQL usando los nombres EXACTOS de tus columnas en Workbench
    const querySQL = `
        INSERT INTO EMPLEADO (NOMBRE_EMPLEADO, APELLIDO_EMPLEADO, CARGO, USUARIO, CONTRASEÑA) 
        VALUES (?, ?, ?, ?, ?)
    `;
    db.query(
        querySQL,
        [nombre, apellido, cargo, usuario, contraseña],
        (err, resultado) => {
            if (err) {
                console.error("Error al insertar empleado:", err);
                if (err.code === 'ER_DUP_ENTRY') {
                    return res.status(400).json({ error: 'El nombre de usuario ya está registrado' });
                }
                return res.status(500).json({ error: 'Error interno del servidor al registrar' });
            }
            // Si todo salió bien, respondemos un estado 201 (Creado)
            res.status(201).json({ mensaje: 'Empleado registrado con éxito', id: resultado.insertId });
        }
    );
});

app.get('/api/mesas', (req, res) => {
    db.query('SELECT * FROM mesa', (err, resultados) => {
        if (err) {
            console.error("Error al consultar las mesas:", err);
            return res.status(500).json({ error: 'Error De Nuestro Servidor' });
        }
        res.json(resultados);
    });
});
// Ruta para actualizar el estado de una mesa específica
app.put('/api/mesas/:id', (req, res) => {
    const { id } = req.params;
    const { estado } = req.body; // Recibimos el nuevo estado ('ocupado', 'libre', 'mantenimiento')

    const query = 'UPDATE mesa SET ESTADO = ? WHERE ID_MESA = ?';
    
    db.query(query, [estado, id], (err, resultado) => {
        if (err) {
            console.error("Error al actualizar el estado de la mesa:", err);
            return res.status(500).json({ error: 'Error al actualizar la mesa en la base de datos' });
        }
        res.json({ mensaje: `Mesa ${id} actualizada a estado: ${estado} con éxito` });
    });
});
app.post('/api/pedidos', (req, res) => {
    const { total, productos } = req.body;

    if (!productos || productos.length === 0) {
        return res.status(400).json({ error: 'El carrito está vacío.' });
    }

    // Usamos ID_MESA = 1 e ID_EMPLEADO = 1 fijos de forma provisional. 
    // ID_CLIENTE se envía como NULL para que no te bloquee el desarrollo.
    const queryPedido = `
        INSERT INTO pedido (FECHA, HORA, TOTAL, ID_MESA, ID_EMPLEADO, ID_CLIENTE) 
        VALUES (CURDATE(), CURTIME(), ?, 1, 1, NULL)
    `;

    // PASO 1: Insertar la cabecera en la tabla 'pedido'
    db.query(queryPedido, [total], (errPedido, resultadoPedido) => {
        if (errPedido) {
            console.error("❌ Error al insertar en la tabla pedido:", errPedido);
            return res.status(500).json({ error: 'Hubo un problema al crear el pedido en la base de datos.' });
        }

        // ¡Aquí está la magia! Recuperamos el ID que MySQL generó automáticamente
        const nuevoIdPedido = resultadoPedido.insertId;
        console.log(`Pedido creado con éxito ID Asignado: ${nuevoIdPedido}`);

        // PASO 2: Mapeamos el array del carrito usando el ID real que acabamos de obtener
        const valoresDetalles = productos.map(p => [
            nuevoIdPedido, // <-- El ID dinámico e incremental
            p.id_producto,
            p.cantidad,
            p.subtotal
        ]);

        const queryDetalle = `
            INSERT INTO detalle (ID_PEDIDO, ID_PRODUCTO, CANTIDAD, SUBTOTAL) 
            VALUES ?
        `;

        // PASO 3: Insertar todos los platos amarrados al ID del pedido correspondiente
        db.query(queryDetalle, [valoresDetalles], (errDetalle) => {
            if (errDetalle) {
                console.error("Error al insertar los detalles en la base de datos:", errDetalle);
                return res.status(500).json({ error: 'Pedido creado, pero no se pudieron registrar los platos en detalle.' });
            }

            console.log(`✅ ¡Éxito absoluto! Pedido #${nuevoIdPedido} registrado con ${productos.length} productos.`);
            res.status(201).json({ 
                mensaje: 'Pedido y detalles registrados correctamente.', 
                id_pedido: nuevoIdPedido 
            });
        });
    });
});

    

app.listen(3000, () => console.log('Servidor en http://localhost:3000'));
app.use(express.static('public'));
const PORT = 3000;

// Al poner '0.0.0.0', le dices a Node que escuche a cualquier dispositivo de tu red local
app.listen(PORT, '0.0.0.0', () => {
    console.log(`   - Red WiFi: http://10.200.253.52:${PORT}`);
});
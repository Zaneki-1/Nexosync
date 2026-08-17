const express = require('express');
const session = require('express-session');
const cors = require('cors');
const db = require('./db');
const app = express();

// CORS: le decimos al navegador que SÍ está permitido que tu frontend
// (que ahora vive en un dominio distinto al backend) le pida datos a esta API.
// Sin esto, el navegador bloquea las peticiones aunque el backend responda bien.
app.use(cors());

app.use(express.json());
app.use(express.static('public')); 
app.use(session({
    secret: 'nexosync_secret',
    resave: false,
    saveUninitialized: false
}));

// LOGIN — recibe usuario y contraseña, busca en empleado
app.post('/login', (req, res) => {
    const { usuario, contraseña } = req.body;
    db.query(
        'SELECT * FROM empleado WHERE USUARIO = ? AND CONTRASEÑA = ?',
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
                id_empleado: empleado.ID_EMPLEADO,
                nombre: empleado.NOMBRE_EMPLEADO,
                cargo: empleado.CARGO
            });
        }
    );
});

// GET EMPLEADOS — para mostrar en home.html (admin)
app.get('/empleados', (req, res) => {
    db.query('SELECT * FROM empleado', (err, resultados) => {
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
    // Consulta SQL usando minúsculas para el nombre de la tabla
    const querySQL = `
        INSERT INTO empleado (NOMBRE_EMPLEADO, APELLIDO_EMPLEADO, CARGO, USUARIO, CONTRASEÑA) 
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

// POST CLIENTE — "buscar o crear" para evitar clientes duplicados.
app.post('/api/clientes', (req, res) => {
    const { nombre, telefono, correo } = req.body;

    if (!nombre || !telefono) {
        return res.status(400).json({ error: 'El nombre y el teléfono del cliente son obligatorios' });
    }

    const queryBuscar = 'SELECT ID_CLIENTE FROM cliente WHERE TELEFONO = ?';
    db.query(queryBuscar, [telefono], (errBuscar, resultados) => {
        if (errBuscar) {
            console.error('Error al buscar el cliente:', errBuscar);
            return res.status(500).json({ error: 'Error al buscar el cliente' });
        }

        // Ya existe un cliente con ese teléfono: NO creamos uno nuevo, reutilizamos el ID
        if (resultados.length > 0) {
            return res.json({ id_cliente: resultados[0].ID_CLIENTE, nuevo: false });
        }

        // No existe todavía: lo registramos por primera vez
        const queryInsertar = 'INSERT INTO cliente (NOMBRE, TELEFONO, CORREO) VALUES (?, ?, ?)';
        db.query(queryInsertar, [nombre, telefono, correo || null], (errInsertar, resultado) => {
            if (errInsertar) {
                console.error('Error al registrar el cliente:', errInsertar);
                return res.status(500).json({ error: 'Error al registrar el cliente' });
            }
            res.status(201).json({ id_cliente: resultado.insertId, nuevo: true });
        });
    });
});

app.post('/api/pedidos', (req, res) => {
    const { total, productos, id_empleado, id_mesa, id_cliente } = req.body;

    if (!productos || productos.length === 0) {
        return res.status(400).json({ error: 'El carrito está vacío.' });
    }

    const idEmpleadoFinal = id_empleado || 1;
    const idMesaFinal = id_mesa || 1;
    const idClienteFinal = id_cliente || null;

    const queryPedido = `
        INSERT INTO pedido (FECHA, HORA, TOTAL, ID_MESA, ID_EMPLEADO, ID_CLIENTE, ESTADO) 
        VALUES (CURDATE(), CURTIME(), ?, ?, ?, ?, 'pendiente')
    `;

    // PASO 1: Insertar la cabecera en la tabla 'pedido'
    db.query(queryPedido, [total, idMesaFinal, idEmpleadoFinal, idClienteFinal], (errPedido, resultadoPedido) => {
        if (errPedido) {
            console.error("❌ Error al insertar en la tabla pedido:", errPedido);
            return res.status(500).json({ error: 'Hubo un problema al crear el pedido en la base de datos.' });
        }

        const nuevoIdPedido = resultadoPedido.insertId;
        console.log(`Pedido creado con éxito ID Asignado: ${nuevoIdPedido}`);

        // PASO 2: Mapeamos el array del carrito usando el ID real que acabamos de obtener
        const valoresDetalles = productos.map(p => [
            nuevoIdPedido,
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

// GET PEDIDOS LISTOS — para el panel de solo lectura en mesero.html
app.get('/api/pedidos/listos', (req, res) => {
    const query = `
        SELECT 
            p.ID_PEDIDO,
            p.ESTADO,
            p.HORA,
            p.ID_MESA,
            COUNT(d.ID_DETALLE) AS total_productos
        FROM pedido p
        LEFT JOIN detalle d ON d.ID_PEDIDO = p.ID_PEDIDO
        WHERE p.ESTADO = 'listo'
        GROUP BY p.ID_PEDIDO, p.ESTADO, p.HORA, p.ID_MESA
        ORDER BY p.ID_PEDIDO DESC
    `;
    db.query(query, (err, resultados) => {
        if (err) {
            console.error("Error al consultar los pedidos listos:", err);
            return res.status(500).json({ error: 'Error al obtener los pedidos listos' });
        }
        res.json(resultados);
    });
});

// GET PEDIDO ACTIVO DE UNA MESA
app.get('/api/mesas/:id/pedido-activo', (req, res) => {
    const { id } = req.params;
    const query = `
        SELECT 
            p.ID_PEDIDO, p.TOTAL, p.ESTADO, p.HORA, p.ID_MESA, p.ID_EMPLEADO,
            c.ID_CLIENTE, c.NOMBRE, c.DOCUMENTO, c.TELEFONO, c.CORREO
        FROM pedido p
        LEFT JOIN cliente c ON c.ID_CLIENTE = p.ID_CLIENTE
        WHERE p.ID_MESA = ? AND p.ESTADO != 'facturado'
        ORDER BY p.ID_PEDIDO DESC
        LIMIT 1
    `;
    db.query(query, [id], (err, resultados) => {
        if (err) {
            console.error('Error al buscar el pedido activo de la mesa:', err);
            return res.status(500).json({ error: 'Error al buscar el pedido activo' });
        }
        if (resultados.length === 0) {
            return res.status(404).json({ error: 'Esta mesa no tiene un pedido activo por cobrar' });
        }
        res.json(resultados[0]);
    });
});

// GET LISTA DE PEDIDOS ACTIVOS — para dibujar las tarjetas en cocinero.html
app.get('/api/pedidos', (req, res) => {
    const query = `
        SELECT 
            p.ID_PEDIDO,
            p.ESTADO,
            p.HORA,
            p.ID_MESA,
            COUNT(d.ID_DETALLE) AS total_productos
        FROM pedido p
        LEFT JOIN detalle d ON d.ID_PEDIDO = p.ID_PEDIDO
        WHERE p.ESTADO NOT IN ('listo', 'facturado')
        GROUP BY p.ID_PEDIDO, p.ESTADO, p.HORA, p.ID_MESA
        ORDER BY p.ID_PEDIDO DESC
    `;
    db.query(query, (err, resultados) => {
        if (err) {
            console.error("Error al consultar los pedidos:", err);
            return res.status(500).json({ error: 'Error al obtener los pedidos' });
        }
        res.json(resultados);
    });
});

// GET DETALLE DE UN PEDIDO
app.get('/api/pedidos/:id/detalle', (req, res) => {
    const { id } = req.params;
    const query = `
        SELECT 
            pr.NOMBRE AS nombre_producto,
            d.CANTIDAD AS cantidad,
            d.SUBTOTAL AS subtotal
        FROM detalle d
        INNER JOIN producto pr ON pr.ID_PRODUCTO = d.ID_PRODUCTO
        WHERE d.ID_PEDIDO = ?
    `;
    db.query(query, [id], (err, resultados) => {
        if (err) {
            console.error("Error al consultar el detalle del pedido:", err);
            return res.status(500).json({ error: 'Error al obtener el detalle del pedido' });
        }
        res.json(resultados);
    });
});

// PUT ACTUALIZAR ESTADO DE UN PEDIDO
app.put('/api/pedidos/:id/estado', (req, res) => {
    const { id } = req.params;
    const { estado } = req.body;

    const query = 'UPDATE pedido SET ESTADO = ? WHERE ID_PEDIDO = ?';
    db.query(query, [estado, id], (err) => {
        if (err) {
            console.error("Error al actualizar el estado del pedido:", err);
            return res.status(500).json({ error: 'Error al actualizar el estado del pedido' });
        }
        res.json({ mensaje: `Pedido ${id} actualizado a estado: ${estado}` });
    });
});

// POST FACTURA — el paso final del flujo: el cajero cobra un pedido.
app.post('/api/facturas', (req, res) => {
    const { id_pedido, metodo_pago, documento } = req.body;

    if (!id_pedido || !metodo_pago) {
        return res.status(400).json({ error: 'Falta el pedido o el método de pago' });
    }

    const queryPedido = 'SELECT TOTAL, ID_MESA, ID_CLIENTE FROM pedido WHERE ID_PEDIDO = ?';
    db.query(queryPedido, [id_pedido], (errPedido, resPedido) => {
        if (errPedido) {
            console.error('Error al buscar el pedido para facturar:', errPedido);
            return res.status(500).json({ error: 'Error al buscar el pedido' });
        }
        if (resPedido.length === 0) {
            return res.status(404).json({ error: 'Ese pedido no existe' });
        }

        const { TOTAL, ID_MESA, ID_CLIENTE } = resPedido[0];

        const queryFactura = `
            INSERT INTO factura (ID_PEDIDO, FECHA, METODO_PAGO, TOTAL)
            VALUES (?, CURDATE(), ?, ?)
        `;
        db.query(queryFactura, [id_pedido, metodo_pago, TOTAL], (errFactura, resultadoFactura) => {
            if (errFactura) {
                console.error('Error al crear la factura:', errFactura);
                return res.status(500).json({ error: 'Error al crear la factura' });
            }

            // Cerramos el pedido
            db.query('UPDATE pedido SET ESTADO = ? WHERE ID_PEDIDO = ?', ['facturado', id_pedido], (errUpd) => {
                if (errUpd) console.error('No se pudo marcar el pedido como facturado:', errUpd);
            });

            // Liberamos la mesa
            db.query('UPDATE mesa SET ESTADO = ? WHERE ID_MESA = ?', ['libre', ID_MESA], (errMesa) => {
                if (errMesa) console.error('No se pudo liberar la mesa:', errMesa);
            });

            // Guardamos documento del cliente si aplica
            if (documento && ID_CLIENTE) {
                db.query(
                    "UPDATE cliente SET DOCUMENTO = ? WHERE ID_CLIENTE = ? AND (DOCUMENTO IS NULL OR DOCUMENTO = '')",
                    [documento, ID_CLIENTE],
                    (errDoc) => { if (errDoc) console.error('No se pudo guardar el documento del cliente:', errDoc); }
                );
            }

            res.status(201).json({
                id_factura: resultadoFactura.insertId,
                total: TOTAL,
                mensaje: `Factura #${resultadoFactura.insertId} generada con éxito`
            });
        });
    });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
    console.log(`Servidor corriendo exitosamente en el puerto ${PORT}`);
    console.log(`Servidor en http://localhost:${PORT}`);
});
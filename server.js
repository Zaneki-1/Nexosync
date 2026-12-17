const express = require('express');
const crypto = require('crypto');
const cors = require('cors');
const db = require('./db');
const app = express();

// CORS: le decimos al navegador que SÍ está permitido que tu frontend
// (que ahora vive en un dominio distinto al backend) le pida datos a esta API.
// Sin esto, el navegador bloquea las peticiones aunque el backend responda bien.
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(cors({ origin: (process.env.ORIGEN || 'https://nexosync-web.netlify.app,http://localhost:3000').split(',') }));
app.use((req, res, next) => {
    res.set({ 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer' });
    next();
});

app.use(express.json());
app.use(express.static('public')); 

const SECRETO = process.env.TOKEN_SECRET;
if (!SECRETO) throw new Error('Falta TOKEN_SECRET en las variables de entorno');

const firmar = d => crypto.createHmac('sha256', SECRETO).update(d).digest('base64url');
const cifrar = (clave, sal = crypto.randomBytes(16).toString('hex')) =>
    `${sal}:${crypto.scryptSync(String(clave), sal, 64).toString('hex')}`;
const esCifrada = v => /^[0-9a-f]{32}:[0-9a-f]{128}$/.test(v);

// Exige sesión válida; el administrador puede entrar a todo
const permitir = (...cargos) => (req, res, next) => {
    const [datos, firma] = (req.headers.authorization || '').replace('Bearer ', '').split('.');
    if (!datos || !firma || firma.length !== firmar(datos).length ||
        !crypto.timingSafeEqual(Buffer.from(firma), Buffer.from(firmar(datos)))) {
        return res.status(401).json({ error: 'Debes iniciar sesión' });
    }
    const usuario = JSON.parse(Buffer.from(datos, 'base64url'));
    if (usuario.exp < Date.now()) return res.status(401).json({ error: 'La sesión expiró' });
    db.query('SELECT CARGO FROM empleado WHERE ID_EMPLEADO = ? AND ACTIVO = 1', [usuario.id], (err, filas) => {
        if (err) return res.status(500).json({ error: 'Error del servidor' });
        if (!filas.length) return res.status(401).json({ error: 'Tu cuenta está desactivada' });
        usuario.cargo = filas[0].CARGO.toLowerCase();
        if (cargos.length && usuario.cargo !== 'administrador' && !cargos.includes(usuario.cargo)) {
            return res.status(403).json({ error: 'No tienes permiso para esta acción' });
        }
        req.usuario = usuario;
        next();
    });
};

// Freno a la fuerza bruta: 5 fallos bloquean 15 minutos
const intentos = new Map();
const frenar = (req, res, next) => {
    const clave = `${req.ip}|${String(req.body?.usuario).toLowerCase()}`;
    const i = intentos.get(clave);
    if (i && i.n >= 5 && Date.now() < i.hasta) return res.status(429).json({ error: 'Demasiados intentos. Espera 15 minutos' });
    res.on('finish', () => {
        if (res.statusCode === 401) intentos.set(clave, { n: i && Date.now() < i.hasta ? i.n + 1 : 1, hasta: Date.now() + 900000 });
        else if (res.statusCode === 200) intentos.delete(clave);
    });
    next();
};

// LOGIN — recibe usuario y contraseña, busca en empleado
app.post('/login', frenar, (req, res) => {
    const { usuario, contraseña } = req.body;
    db.query('SELECT * FROM empleado WHERE USUARIO = ? AND ACTIVO = 1', [usuario], (err, filas) => {
        if (err) return res.status(500).json({ error: 'Error del servidor' });
        const emp = filas[0];
        const guardada = emp ? String(emp['CONTRASEÑA']) : '';
        const correcta = emp && contraseña && (esCifrada(guardada)
            ? cifrar(contraseña, guardada.split(':')[0]) === guardada
            : contraseña === guardada);
        if (!correcta) return res.status(401).json({ error: 'Usuario o contraseña incorrectos' });

        // Las claves antiguas en texto plano se cifran en el primer ingreso
        if (!esCifrada(guardada)) {
            db.query('UPDATE empleado SET CONTRASEÑA = ? WHERE ID_EMPLEADO = ?',
                [cifrar(contraseña), emp.ID_EMPLEADO], e => e && console.error(e));
        }
        const datos = Buffer.from(JSON.stringify({
            id: emp.ID_EMPLEADO, cargo: emp.CARGO.toLowerCase(), exp: Date.now() + 8 * 3600 * 1000
        })).toString('base64url');
        res.json({ id_empleado: emp.ID_EMPLEADO, nombre: emp.NOMBRE_EMPLEADO, cargo: emp.CARGO,
            token: `${datos}.${firmar(datos)}` });
    });
});

// GET EMPLEADOS — para mostrar en home.html (admin)
app.get('/empleados', permitir('administrador'), (req, res) => {
    db.query('SELECT ID_EMPLEADO, NOMBRE_EMPLEADO, APELLIDO_EMPLEADO, CARGO, USUARIO FROM empleado', (err, resultados) => {
        if (err) return res.status(500).json({ error: err });
        res.json(resultados);
    });
});

app.get('/api/productos', permitir(), (req, res) => {
    db.query('SELECT * FROM producto', (err, resultados) => {
        if (err) {
            console.error("Error al consultar los productos:", err);
            return res.status(500).json({ error: 'Error De Nuestro Servidor' });
        }
        res.json(resultados);
    });
});

app.post('/registrarse', permitir('administrador'), (req, res, next) =>
    String(req.body.contraseña || '').length >= 8 ? next() : res.status(400).json({ error: 'La contraseña debe tener mínimo 8 caracteres' }), (req, res) => {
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
        [nombre, apellido, cargo, usuario, cifrar(contraseña)],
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

app.get('/api/mesas', permitir(), (req, res) => {
    db.query('SELECT * FROM mesa', (err, resultados) => {
        if (err) {
            console.error("Error al consultar las mesas:", err);
            return res.status(500).json({ error: 'Error De Nuestro Servidor' });
        }
        res.json(resultados);
    });
});

// Ruta para actualizar el estado de una mesa específica
app.put('/api/mesas/:id', permitir('mesero', 'cajero'), async (req, res, next) => {
    const { estado } = req.body;
    if (!['libre', 'ocupado', 'mantenimiento'].includes(estado)) return res.status(400).json({ error: 'Estado de mesa no válido' });
    if (estado === 'ocupado') return next();
    try {
        const [deuda] = await db.promise().query("SELECT 1 FROM pedido WHERE ID_MESA = ? AND ESTADO NOT IN ('facturado', 'cancelado') LIMIT 1", [req.params.id]);
        if (deuda.length) return res.status(409).json({ error: 'La mesa tiene pedidos sin cobrar' });
        next();
    } catch (e) { res.status(500).json({ error: 'Error del servidor' }); }
}, (req, res) => {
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
app.post('/api/clientes', permitir('mesero'), (req, res, next) => {
    const { nombre, telefono } = req.body;
    const valido = /^[^<>"]{2,100}$/.test(nombre || '') && /^[0-9+ ]{7,15}$/.test(telefono || '');
    valido ? next() : res.status(400).json({ error: 'Revisa el nombre y el teléfono del cliente' });
}, (req, res) => {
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

// Ejecuta varias consultas como una sola operación: se guardan todas o ninguna
async function transaccion(tarea) {
    const con = await db.promise().getConnection();
    try {
        await con.beginTransaction();
        const resultado = await tarea(con);
        await con.commit();
        return resultado;
    } catch (error) {
        await con.rollback();
        throw error;
    } finally {
        con.release();
    }
}
const fallo = (estado, mensaje) => Object.assign(new Error(mensaje), { estado });
const responderError = (res, e) => {
    if (!e.estado) console.error(e);
    res.status(e.estado || 500).json({ error: e.estado ? e.message : 'Error del servidor' });
};

app.post('/api/pedidos', permitir('mesero'), async (req, res) => {
    const { productos, id_mesa, id_cliente } = req.body;
    if (!Array.isArray(productos) || !productos.length ||
        !productos.every(p => p && Number.isInteger(p.cantidad) && p.cantidad > 0 && p.cantidad <= 50)) {
        return res.status(400).json({ error: 'El carrito está vacío o tiene cantidades no válidas' });
    }
    if (!id_mesa) return res.status(400).json({ error: 'Selecciona una mesa antes de ordenar' });
    try {
        const id = await transaccion(async con => {
            const [[mesa]] = await con.query('SELECT ESTADO FROM mesa WHERE ID_MESA = ?', [id_mesa]);
            if (!mesa || mesa.ESTADO === 'mantenimiento') throw fallo(400, 'Esa mesa no está disponible');
            const [filas] = await con.query('SELECT ID_PRODUCTO, PRECIO FROM producto WHERE ID_PRODUCTO IN (?) AND DISPONIBLE = 1',
                [productos.map(p => p.id_producto)]);
            const precios = new Map(filas.map(f => [f.ID_PRODUCTO, Number(f.PRECIO)]));
            if (!productos.every(p => precios.has(p.id_producto))) throw fallo(400, 'Hay un producto agotado o que no existe');
            const subtotal = p => precios.get(p.id_producto) * p.cantidad;
            const total = productos.reduce((suma, p) => suma + subtotal(p), 0);
            const [pedido] = await con.query(
                "INSERT INTO pedido (FECHA, HORA, TOTAL, ID_MESA, ID_EMPLEADO, ID_CLIENTE, ESTADO) VALUES (CURDATE(), CURTIME(), ?, ?, ?, ?, 'pendiente')",
                [total, id_mesa, req.usuario.id, id_cliente || null]);
            await con.query('INSERT INTO detalle (ID_PEDIDO, ID_PRODUCTO, CANTIDAD, SUBTOTAL, NOTA) VALUES ?',
                [productos.map(p => [pedido.insertId, p.id_producto, p.cantidad, subtotal(p), String(p.nota || '').slice(0, 255)])]);
            await con.query("UPDATE mesa SET ESTADO = 'ocupado' WHERE ID_MESA = ?", [id_mesa]);
            return pedido.insertId;
        });
        res.status(201).json({ mensaje: 'Pedido registrado', id_pedido: id });
    } catch (e) { responderError(res, e); }
});

// GET PEDIDOS LISTOS — para el panel de solo lectura en mesero.html
app.get('/api/pedidos/listos', permitir('mesero'), (req, res) => {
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

// CUENTA DE UNA MESA: reúne todos sus pedidos sin cobrar
app.get('/api/mesas/:id/pedido-activo', permitir('cajero'), async (req, res) => {
    try {
        const [pedidos] = await db.promise().query(
            `SELECT p.ID_PEDIDO, p.TOTAL, p.ID_MESA, c.NOMBRE, c.DOCUMENTO, c.TELEFONO, c.CORREO
             FROM pedido p LEFT JOIN cliente c ON c.ID_CLIENTE = p.ID_CLIENTE
             WHERE p.ID_MESA = ? AND p.ESTADO NOT IN ('facturado', 'cancelado')
             ORDER BY p.ID_PEDIDO DESC`, [req.params.id]);
        if (!pedidos.length) return res.status(404).json({ error: 'Esta mesa no tiene pedidos por cobrar' });
        const [productos] = await db.promise().query(
            `SELECT pr.NOMBRE AS nombre_producto, SUM(d.CANTIDAD) AS cantidad, SUM(d.SUBTOTAL) AS subtotal
             FROM detalle d INNER JOIN producto pr ON pr.ID_PRODUCTO = d.ID_PRODUCTO
             WHERE d.ID_PEDIDO IN (?) GROUP BY pr.ID_PRODUCTO, pr.NOMBRE`,
            [pedidos.map(p => p.ID_PEDIDO)]);
        const total = pedidos.reduce((suma, p) => suma + Number(p.TOTAL), 0);
        res.json({ ...pedidos[0], TOTAL: total, productos });
    } catch (e) { responderError(res, e); }
});

// GET LISTA DE PEDIDOS ACTIVOS — para dibujar las tarjetas en cocinero.html
app.get('/api/pedidos', permitir('cocinero'), (req, res) => {
    const query = `
        SELECT 
            p.ID_PEDIDO,
            p.ESTADO,
            p.HORA,
            p.ID_MESA,
            COUNT(d.ID_DETALLE) AS total_productos
        FROM pedido p
        LEFT JOIN detalle d ON d.ID_PEDIDO = p.ID_PEDIDO
        WHERE p.ESTADO NOT IN ('listo', 'entregado', 'facturado', 'cancelado')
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
app.get('/api/pedidos/:id/detalle', permitir(), (req, res) => {
    const { id } = req.params;
    const query = `
        SELECT 
            pr.NOMBRE AS nombre_producto,
            d.CANTIDAD AS cantidad,
            d.SUBTOTAL AS subtotal, d.NOTA AS nota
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
app.put('/api/pedidos/:id/estado', permitir('cocinero'), (req, res) => {
    const { id } = req.params;
    const { estado } = req.body;

    const query = "UPDATE pedido SET ESTADO = ? WHERE ID_PEDIDO = ? AND ESTADO NOT IN ('facturado', 'cancelado')";
    if (!['pendiente', 'preparacion', 'listo'].includes(estado)) {
        return res.status(400).json({ error: 'Estado no válido' });
    }
    db.query(query, [estado, id], (err) => {
        if (err) {
            console.error("Error al actualizar el estado del pedido:", err);
            return res.status(500).json({ error: 'Error al actualizar el estado del pedido' });
        }
        res.json({ mensaje: `Pedido ${id} actualizado a estado: ${estado}` });
    });
});

// POST FACTURA: cobra de una vez todos los pedidos pendientes de la mesa
app.post('/api/facturas', permitir('cajero'), async (req, res) => {
    const { id_pedido, metodo_pago, documento, recibido, calificacion, comentario, personas } = req.body;
    if (!id_pedido || !['efectivo', 'tarjeta', 'nequi', 'daviplata', 'transferencia'].includes(metodo_pago)) return res.status(400).json({ error: 'Falta el pedido o el método de pago' });
    try {
        const factura = await transaccion(async con => {
            const [[base]] = await con.query('SELECT ID_MESA, ID_CLIENTE, ESTADO FROM pedido WHERE ID_PEDIDO = ? FOR UPDATE', [id_pedido]);
            if (!base) throw fallo(404, 'Ese pedido no existe');
            if (['facturado', 'cancelado'].includes(base.ESTADO)) throw fallo(409, 'Ese pedido ya está cerrado');
            const [pedidos] = await con.query(
                "SELECT ID_PEDIDO, TOTAL FROM pedido WHERE ID_MESA = ? AND ESTADO NOT IN ('facturado', 'cancelado') FOR UPDATE",
                [base.ID_MESA]);
            let numero, total = 0;
            const aPagar = pedidos.reduce((suma, p) => suma + Number(p.TOTAL), 0);
            const monto = metodo_pago === 'efectivo' ? Number(recibido || aPagar) : null;
            if (monto !== null && !(monto >= aPagar)) throw fallo(400, 'El monto recibido no alcanza');
            const cambio = monto === null ? null : monto - aPagar;
            for (const p of pedidos) {
                const [f] = await con.query('INSERT INTO factura (ID_PEDIDO, FECHA, METODO_PAGO, TOTAL) VALUES (?, CURDATE(), ?, ?)',
                    [p.ID_PEDIDO, metodo_pago, p.TOTAL]);
                numero = numero || f.insertId;
                total += Number(p.TOTAL);
            }
            await con.query("UPDATE pedido SET ESTADO = 'facturado' WHERE ID_PEDIDO IN (?)", [pedidos.map(p => p.ID_PEDIDO)]);
            await con.query("UPDATE mesa SET ESTADO = 'libre' WHERE ID_MESA = ?", [base.ID_MESA]);
            if (documento && base.ID_CLIENTE) {
                await con.query("UPDATE cliente SET DOCUMENTO = ? WHERE ID_CLIENTE = ? AND (DOCUMENTO IS NULL OR DOCUMENTO = '')",
                    [documento, base.ID_CLIENTE]);
            }
            await con.query('UPDATE factura SET CALIFICACION = ?, COMENTARIO = ?, PERSONAS = ?, MONTO_RECIBIDO = ?, CAMBIO = ? WHERE ID_FACTURA = ?',
                [calificacion || null, String(comentario || '').slice(0, 255), personas || null, monto, cambio, numero]);
            return { id_factura: numero, total, cambio };
        });
        res.status(201).json(factura);
    } catch (e) { responderError(res, e); }
});

app.put('/api/pedidos/:id/entregado', permitir('mesero'), (req, res) => {
    db.query("UPDATE pedido SET ESTADO = 'entregado' WHERE ID_PEDIDO = ? AND ESTADO = 'listo'", [req.params.id],
        err => err ? res.status(500).json({ error: 'No se pudo entregar' }) : res.json({ ok: true }));
});

app.put('/api/productos/:id/disponible', permitir('cocinero'), (req, res) => {
    db.query('UPDATE producto SET DISPONIBLE = ? WHERE ID_PRODUCTO = ?', [req.body.disponible ? 1 : 0, req.params.id],
        err => err ? res.status(500).json({ error: 'No se pudo cambiar' }) : res.json({ ok: true }));
});

app.post('/api/mesas/:id/cancelar', permitir('mesero', 'cajero'), async (req, res) => {
    const motivo = String(req.body.motivo || '').trim().slice(0, 255);
    if (!motivo) return res.status(400).json({ error: 'Escribe el motivo' });
    try {
        const cancelados = await transaccion(async con => {
            const [r] = await con.query("UPDATE pedido SET ESTADO = 'cancelado', MOTIVO_CANCELACION = ? WHERE ID_MESA = ? AND ESTADO = 'pendiente'", [motivo, req.params.id]);
            if (!r.affectedRows) throw fallo(409, 'No hay pedidos pendientes para cancelar');
            await con.query("UPDATE mesa SET ESTADO = 'libre' WHERE ID_MESA = ? AND NOT EXISTS (SELECT 1 FROM pedido WHERE ID_MESA = ? AND ESTADO NOT IN ('facturado', 'cancelado'))", [req.params.id, req.params.id]);
            return r.affectedRows;
        });
        res.json({ cancelados });
    } catch (e) { responderError(res, e); }
});

app.use('/api/admin', permitir('administrador'), require('./rutas-admin')(db, cifrar));

// Los errores nunca muestran detalles internos
app.use((err, req, res, next) => {
    console.error(err.message);
    res.status(err.status || 500).json({ error: err.status === 400 ? 'Solicitud mal formada' : 'Error del servidor' });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
    console.log(`Servidor corriendo exitosamente en el puerto ${PORT}`);
    console.log(`Servidor en http://localhost:${PORT}`);
});
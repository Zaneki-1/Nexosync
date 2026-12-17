const router = require('express').Router();

module.exports = (db, cifrar) => {
    const q = async (sql, datos) => (await db.promise().query(sql, datos))[0];
    const ruta = fn => async (req, res) => {
        try { await fn(req, res); }
        catch (e) { console.error(e); res.status(500).json({ error: 'Error del servidor' }); }
    };

    router.get('/resumen', ruta(async (req, res) => {
        const r = [req.query.desde, req.query.hasta];
        const desdeFacturas = 'FROM factura f JOIN pedido p ON p.ID_PEDIDO = f.ID_PEDIDO';
        const enRango = 'WHERE f.FECHA BETWEEN ? AND ?';
        const [facturas, platos, meseros, [cancelados], gastos] = await Promise.all([
            q(`SELECT f.ID_FACTURA id, DATE_FORMAT(f.FECHA, '%Y-%m-%d') fecha, f.METODO_PAGO metodo, f.TOTAL total, p.ID_MESA mesa, f.CALIFICACION calificacion
               FROM factura f JOIN pedido p ON p.ID_PEDIDO = f.ID_PEDIDO ${enRango} ORDER BY f.ID_FACTURA DESC`, r),
            q(`SELECT pr.NOMBRE nombre, SUM(d.CANTIDAD) cantidad, SUM(d.SUBTOTAL) total ${desdeFacturas}
               JOIN detalle d ON d.ID_PEDIDO = p.ID_PEDIDO JOIN producto pr ON pr.ID_PRODUCTO = d.ID_PRODUCTO
               ${enRango} GROUP BY pr.ID_PRODUCTO, pr.NOMBRE ORDER BY cantidad DESC LIMIT 5`, r),
            q(`SELECT e.NOMBRE_EMPLEADO nombre, COUNT(*) cantidad, SUM(f.TOTAL) total ${desdeFacturas}
               JOIN empleado e ON e.ID_EMPLEADO = p.ID_EMPLEADO ${enRango}
               GROUP BY e.ID_EMPLEADO, e.NOMBRE_EMPLEADO ORDER BY total DESC`, r),
            q("SELECT COUNT(*) cantidad, COALESCE(SUM(TOTAL), 0) total FROM pedido WHERE ESTADO = 'cancelado' AND FECHA BETWEEN ? AND ?", r),
            q("SELECT DATE_FORMAT(FECHA, '%Y-%m-%d') fecha, CONCEPTO concepto, VALOR valor FROM gasto WHERE FECHA BETWEEN ? AND ? ORDER BY ID_GASTO DESC", r)
        ]);
        res.json({ facturas, platos, meseros, cancelados, gastos });
    }));

    router.post('/gastos', ruta(async (req, res) => {
        const { fecha, concepto, valor } = req.body;
        if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha) || !concepto || !(Number(valor) > 0)) return res.status(400).json({ error: 'Completa fecha, concepto y valor' });
        await q('INSERT INTO gasto (FECHA, CONCEPTO, VALOR) VALUES (?, ?, ?)', [fecha, concepto, valor]);
        res.status(201).json({ mensaje: 'Gasto guardado' });
    }));

    router.post('/cierre', ruta(async (req, res) => {
        const { fecha, contado, observacion } = req.body;
        if (!fecha || contado === '' || !(Number(contado) >= 0)) return res.status(400).json({ error: 'Escribe el efectivo contado' });
        const [{ esperado }] = await q("SELECT COALESCE(SUM(TOTAL), 0) esperado FROM factura WHERE FECHA = ? AND METODO_PAGO = 'efectivo'", [fecha]);
        await q(`INSERT INTO cierre_caja (FECHA, EFECTIVO_ESPERADO, EFECTIVO_CONTADO, OBSERVACION) VALUES (?, ?, ?, ?)
                 ON DUPLICATE KEY UPDATE EFECTIVO_ESPERADO = VALUES(EFECTIVO_ESPERADO),
                 EFECTIVO_CONTADO = VALUES(EFECTIVO_CONTADO), OBSERVACION = VALUES(OBSERVACION)`,
            [fecha, esperado, contado, observacion || null]);
        res.json({ esperado: Number(esperado), diferencia: Number(contado) - Number(esperado) });
    }));

    const CARGOS = ['Administrador', 'Cajero', 'Mesero', 'Cocinero'];
    router.get('/empleados', ruta(async (req, res) => res.json(await q(
        'SELECT ID_EMPLEADO id, NOMBRE_EMPLEADO nombre, APELLIDO_EMPLEADO apellido, CARGO cargo, USUARIO usuario, ACTIVO activo FROM empleado'))));
    router.get('/productos', ruta(async (req, res) => res.json(await q(
        'SELECT ID_PRODUCTO id, NOMBRE nombre, DESCRIPCION descripcion, PRECIO precio, CATEGORIA categoria, IMAGEN imagen, DISPONIBLE activo FROM producto'))));

    router.post('/empleados', ruta(async (req, res) => {
        const d = req.body;
        if (!d.nombre || !d.apellido || !d.usuario || String(d.clave || '').length < 8 || !CARGOS.includes(d.cargo)) return res.status(400).json({ error: 'Completa los campos; la clave necesita 8 caracteres' });
        const [repetido] = await q('SELECT 1 FROM empleado WHERE USUARIO = ?', [d.usuario]);
        if (d.id && String(d.id) !== '') return res.status(400).json({ error: 'Registro no válido' });
        if (repetido) return res.status(400).json({ error: 'El usuario ya existe' });
        await q('INSERT INTO empleado (NOMBRE_EMPLEADO, APELLIDO_EMPLEADO, CARGO, USUARIO, CONTRASEÑA) VALUES (?, ?, ?, ?, ?)',
            [d.nombre, d.apellido, d.cargo, d.usuario, cifrar(d.clave)]);
        res.json({ ok: true });
    }));
    router.put('/empleados/:id', ruta(async (req, res) => {
        const d = req.body;
        if (!d.nombre || !d.apellido || !d.usuario || !CARGOS.includes(d.cargo)) return res.status(400).json({ error: 'Completa todos los campos' });
        if (Number(req.params.id) === req.usuario.id && (!d.activo || d.cargo !== 'Administrador')) return res.status(400).json({ error: 'No puedes desactivar ni cambiar tu propio cargo' });
        await q('UPDATE empleado SET NOMBRE_EMPLEADO = ?, APELLIDO_EMPLEADO = ?, CARGO = ?, USUARIO = ?, ACTIVO = ? WHERE ID_EMPLEADO = ?',
            [d.nombre, d.apellido, d.cargo, d.usuario, d.activo ? 1 : 0, req.params.id]);
        if (d.clave && d.clave.length >= 8) await q('UPDATE empleado SET CONTRASEÑA = ? WHERE ID_EMPLEADO = ?', [cifrar(d.clave), req.params.id]);
        res.json({ ok: true });
    }));

    const plato = d => !/[<>"]/.test(`${d.nombre}${d.descripcion}${d.categoria}${d.imagen}`) && d.nombre && d.categoria && Number(d.precio) > 0 &&
        [d.nombre, d.descripcion || '', d.precio, d.categoria, d.imagen || '', d.activo ? 1 : 0];
    router.post('/productos', ruta(async (req, res) => {
        const v = plato(req.body);
        if (!v) return res.status(400).json({ error: 'Nombre, categoría y precio son obligatorios' });
        const [{ id }] = await q('SELECT COALESCE(MAX(ID_PRODUCTO), 0) + 1 id FROM producto');
        await q('INSERT INTO producto (ID_PRODUCTO, NOMBRE, DESCRIPCION, PRECIO, CATEGORIA, IMAGEN, DISPONIBLE) VALUES (?, ?, ?, ?, ?, ?, ?)', [id, ...v]);
        res.json({ ok: true });
    }));
    router.put('/productos/:id', ruta(async (req, res) => {
        const v = plato(req.body);
        if (!v) return res.status(400).json({ error: 'Nombre, categoría y precio son obligatorios' });
        await q('UPDATE producto SET NOMBRE = ?, DESCRIPCION = ?, PRECIO = ?, CATEGORIA = ?, IMAGEN = ?, DISPONIBLE = ? WHERE ID_PRODUCTO = ?', [...v, req.params.id]);
        res.json({ ok: true });
    }));

    return router;
};

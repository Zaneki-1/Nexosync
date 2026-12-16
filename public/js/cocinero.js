// URL de tu backend en Render. Está repetida en cada archivo (para no
// depender de un archivo extra), pero usamos "var" con esta comprobación
// para que NO truene si esta página carga más de uno de estos archivos
// a la vez (ej: mesas.js + clientes.js juntos en cajero.html).
if (typeof API_URL === "undefined") {
    var API_URL = "https://nexosync-backend.onrender.com";
}

// js/cocinero.js
// Variable global para rastrear qué pedido está mirando el cocinero en el modal
let pedidoActivoId = null;

const gridPedidos = document.getElementById('pedidos-grid');
const modalOverlay = document.getElementById('modal-overlay');
const modalTitulo = document.getElementById('modal-titulo-pedido');
const modalProductosLista = document.getElementById('modal-productos-lista');

// Traduce el estado que viene de MySQL a la clase de color y al texto del badge
const ESTILOS_ESTADO = {
    pendiente:   { clase: 'libre',         texto: 'Pendiente' },
    preparacion: { clase: 'mantenimiento', texto: 'En Preparación' },
    listo:       { clase: 'ocupado',       texto: 'Listo' }
};

// ===== CARGAR Y DIBUJAR LOS PEDIDOS REALES DESDE MYSQL =====
async function cargarPedidos() {
    try {
        const respuesta = await fetch(`${API_URL}/api/pedidos`);
        if (!respuesta.ok) throw new Error('Error al obtener los pedidos');

        const pedidos = await respuesta.json();
        gridPedidos.innerHTML = '';

        if (pedidos.length === 0) {
            gridPedidos.innerHTML = `<p style="color:#999; text-align:center; padding:1rem;">No hay pedidos activos por ahora.</p>`;
            return;
        }

        pedidos.forEach(pedido => {
            const estilo = ESTILOS_ESTADO[pedido.ESTADO] || ESTILOS_ESTADO.pendiente;

            const card = document.createElement('div');
            card.className = `mesa-card ${estilo.clase}`;
            card.onclick = () => abrirPedido(pedido.ID_PEDIDO, `Mesa ${pedido.ID_MESA}`);
            card.innerHTML = `
                <div class="mesa-numero">Pedido #${pedido.ID_PEDIDO}</div>
                <div class="mesa-capacidad"><i class="bi bi-clock"></i> ${pedido.HORA}</div>
                <div class="mesa-icono"><i class="bi bi-receipt"></i></div>
                <span class="mesa-estado-badge">${estilo.texto}</span>
                <div class="mesa-capacidad">${pedido.total_productos} producto(s)</div>
                <div class="mesa-glow"></div>
            `;
            gridPedidos.appendChild(card);
        });

    } catch (error) {
        console.error('Error al cargar los pedidos:', error);
        gridPedidos.innerHTML = `<p style="color:#ff4a4a; text-align:center; padding:1rem;">No se pudieron cargar los pedidos.</p>`;
    }
}

// ===== ABRIR PEDIDO (CONEXIÓN REAL A NODE.JS + MYSQL) =====
async function abrirPedido(idPedido, origen) {
    pedidoActivoId = idPedido; // Guardamos el ID del pedido abierto

    modalTitulo.innerText = `Pedido #${idPedido}`;
    document.getElementById('modal-origen-pedido').innerText = `Origen: ${origen}`;

    // Feedback visual mientras el servidor responde
    modalProductosLista.innerHTML = `<p style="color: #999; text-align: center; padding: 1rem;">Cargando cocina...</p>`;
    modalOverlay.classList.add('visible');

    try {
        // Petición directa a tu servidor Express
        const respuesta = await fetch(`${API_URL}/api/pedidos/${idPedido}/detalle`);

        if (!respuesta.ok) throw new Error("Error al obtener el detalle de la comanda");

        // Recibimos el array con el INNER JOIN ya procesado [{nombre_producto, cantidad}, ...]
        const productosDelPedido = await respuesta.json();
        modalProductosLista.innerHTML = "";

        if (productosDelPedido.length === 0) {
            modalProductosLista.innerHTML = `<p style="color: #ff4a4a; text-align: center; padding: 1rem;">La comanda está vacía.</p>`;
            return;
        }

        // Renderizamos los nombres y cantidades directamente desde MySQL
        productosDelPedido.forEach(item => {
            const itemHTML = `
                <div class="resumen-item" style="margin-bottom: 0.5rem; display: flex; justify-content: space-between; background: rgba(255,255,255,.04); padding: 0.8rem; border-radius: 0.7rem;">
                    <span class="resumen-item-nombre" style="color: #E0E0E0; font-weight: 600;">${item.nombre_producto}<br><small style="color:#f59e0b">${String(item.nota || '').replace(/</g, '&lt;')}</small></span>
                    <span class="resumen-item-cant" style="color: #6117CE; font-weight: 700; margin: 0 1rem;">X${item.cantidad}</span>
                </div>
            `;
            modalProductosLista.innerHTML += itemHTML;
        });

    } catch (error) {
        console.error("Error al conectar con Node.js:", error);
        modalProductosLista.innerHTML = `<p style="color: #ff4a4a; text-align: center; padding: 1rem;">Error de conexión con el servidor.</p>`;
    }
}

// ===== MANEJO DE CIERRE DEL MODAL =====
document.getElementById('btn-cerrar-modal').addEventListener('click', () => {
    modalOverlay.classList.remove('visible');
    pedidoActivoId = null;
});

// ===== CAMBIO DE ESTADO: AHORA SÍ SE GUARDA EN MYSQL =====
async function actualizarEstadoPedido(nuevoEstado) {
    if (!pedidoActivoId) return;

    try {
        const respuesta = await fetch(`${API_URL}/api/pedidos/${pedidoActivoId}/estado`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ estado: nuevoEstado })
        });

        if (!respuesta.ok) throw new Error('No se pudo actualizar el estado en el servidor');

        // Cerramos el modal y volvemos a pedir la lista actualizada a MySQL
        modalOverlay.classList.remove('visible');
        pedidoActivoId = null;
        await cargarPedidos();

    } catch (error) {
        console.error('Error al actualizar el estado del pedido:', error);
        alert('No se pudo guardar el cambio de estado. Inténtalo de nuevo.');
    }
}

// ===== INICIO: cargamos los pedidos apenas abre la página =====
cargarPedidos();

// Refrescamos automáticamente cada 10 segundos, así el cocinero
// ve pedidos nuevos sin tener que recargar la página a mano.
setInterval(cargarPedidos, 10000);
// Marcar platos como disponibles o agotados
const zona = document.createElement('details');
zona.style.marginTop = '2rem';
zona.innerHTML = '<summary style="cursor:pointer;font-weight:700;color:#6117ce">Disponibilidad de platos</summary>';
gridPedidos.after(zona);
fetch(`${API_URL}/api/productos`).then(r => r.json()).then(lista => lista.forEach(p => {
    const boton = document.createElement('button');
    let disponible = !!p.DISPONIBLE;
    const pintar = () => {
        boton.textContent = `${p.NOMBRE}: ${disponible ? 'Disponible' : 'Agotado'}`;
        boton.style.cssText = `margin:.3rem;padding:.6rem 1rem;border:0;border-radius:.7rem;color:#fff;background:${disponible ? '#15803d' : '#b91c1c'}`;
    };
    boton.onclick = async () => {
        const res = await fetch(`${API_URL}/api/productos/${p.ID_PRODUCTO}/disponible`, { method: 'PUT',
            headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ disponible: !disponible }) });
        if (res.ok) { disponible = !disponible; pintar(); }
    };
    pintar();
    zona.append(boton);
}));

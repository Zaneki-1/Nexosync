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
// Disponibilidad por categorías: elegir platos y confirmar
const zona = document.createElement('section');
zona.className = 'stock';
gridPedidos.after(zona);
const elegidos = new Map();

async function pintarStock() {
    const lista = await (await fetch(`${API_URL}/api/productos`)).json();
    elegidos.clear();
    zona.innerHTML = '<h2>Disponibilidad de platos</h2><p>Toca los platos y luego confirma.</p>';
    const grupos = {};
    lista.forEach(p => (grupos[p.CATEGORIA] ||= []).push(p));
    const acciones = document.createElement('div');
    acciones.className = 'acciones';
    const crear = (texto, disponible) => {
        const b = document.createElement('button');
        b.className = 'pill';
        b.onclick = async () => {
            const ids = [...elegidos].filter(([, estaba]) => estaba !== disponible).map(([id]) => id);
            if (!ids.length) return alert('Primero selecciona los platos');
            const respuestas = await Promise.all(ids.map(id => fetch(`${API_URL}/api/productos/${id}/disponible`, {
                method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ disponible }) })));
            alert(respuestas.every(r => r.ok) ? `Platos actualizados: ${ids.length}` : 'Algunos platos no se pudieron actualizar');
            pintarStock();
        };
        b.textContent = texto;
        acciones.append(b);
    };
    Object.entries(grupos).forEach(([categoria, platos]) => {
        const titulo = document.createElement('h3');
        titulo.textContent = categoria;
        const chips = document.createElement('div');
        chips.className = 'chips';
        platos.forEach(p => {
            const chip = document.createElement('button');
            chip.className = 'chip' + (p.DISPONIBLE ? '' : ' agotado');
            chip.textContent = `${p.DISPONIBLE ? '✔' : '✖'} ${p.NOMBRE}`;
            chip.onclick = () => {
                if (chip.classList.toggle('elegido')) elegidos.set(p.ID_PRODUCTO, !!p.DISPONIBLE);
                else elegidos.delete(p.ID_PRODUCTO);
            };
            chips.append(chip);
        });
        zona.append(titulo, chips);
    });
    crear('Confirmar fuera de stock', false);
    crear('Volver a disponible', true);
    zona.append(acciones);
}
pintarStock();

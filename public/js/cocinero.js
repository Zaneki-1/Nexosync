// js/cocina.js
// Variable global para rastrear qué pedido está mirando el cocinero en el modal
let pedidoActivoId = null;      

const modalOverlay = document.getElementById('modal-overlay');
const modalTitulo = document.getElementById('modal-titulo-pedido');
const modalProductosLista = document.getElementById('modal-productos-lista');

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
        const respuesta = await fetch(`/api/pedidos/${idPedido}/detalle`);
        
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
                    <span class="resumen-item-nombre" style="color: #E0E0E0; font-weight: 600;">${item.nombre_producto}</span>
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

// ===== CAMBIO VISUAL EN TIEMPO REAL =====
function actualizarEstadoPedido(nuevoEstado) {
    if (!pedidoActivoId) return;

    // 1. Buscamos todas las tarjetas en la pantalla
    const tarjetas = document.querySelectorAll('.mesa-card');
    let tarjetaEncontrada = null;

    // 2. Buscamos cuál tarjeta coincide con el pedido activo
    tarjetas.forEach(tarjeta => {
        if (tarjeta.outerHTML.includes(`abrirPedido(${pedidoActivoId}`)) {
            tarjetaEncontrada = tarjeta;
        }
    });

    // 3. Si la encontramos, alteramos su comportamiento visual
    if (tarjetaEncontrada) {
        // Limpiamos los estados anteriores de la tarjeta
        tarjetaEncontrada.classList.remove('libre', 'mantenimiento', 'ocupado');
        
        const badgeEstado = tarjetaEncontrada.querySelector('.mesa-estado-badge');

        // Aplicamos la lógica visual correspondiente a cada botón
        if (nuevoEstado === 'pendiente') {
            tarjetaEncontrada.classList.add('libre'); 
            if (badgeEstado) badgeEstado.innerText = "Pendiente";
        } 
        else if (nuevoEstado === 'preparacion') {
            tarjetaEncontrada.classList.add('mantenimiento'); 
            if (badgeEstado) badgeEstado.innerText = "En Preparación";
        } 
        else if (nuevoEstado === 'listo') {
            tarjetaEncontrada.classList.add('ocupado'); 
            if (badgeEstado) badgeEstado.innerText = "Listo";
        }
    }

    // Cerrar el modal tras cambiar el estado
    modalOverlay.classList.remove('visible');
    pedidoActivoId = null;
}
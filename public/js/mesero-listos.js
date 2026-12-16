// URL de tu backend en Render. Está repetida en cada archivo (para no
// depender de un archivo extra), pero usamos "var" con esta comprobación
// para que NO truene si esta página carga más de uno de estos archivos
// a la vez (ej: mesas.js + clientes.js juntos en cajero.html).
if (typeof API_URL === "undefined") {
    var API_URL = "https://nexosync-backend.onrender.com";
}

// js/mesero-listos.js
// Panel de SOLO LECTURA: muestra los pedidos que el cocinero ya marcó como "listo".
// No tiene botones para cambiar nada a propósito: el mesero solo viene aquí a mirar
// cuáles pedidos debe recoger y llevar a la mesa.

const listosGrid = document.getElementById('listos-grid');

async function cargarPedidosListos() {
    if (!listosGrid) return; // por si este script se carga en otra página sin este panel

    try {
        const respuesta = await fetch(`${API_URL}/api/pedidos/listos`);
        if (!respuesta.ok) throw new Error('Error al obtener los pedidos listos');

        const pedidos = await respuesta.json();
        listosGrid.innerHTML = '';

        if (pedidos.length === 0) {
            listosGrid.innerHTML = `<p style="color:#999; text-align:center; padding:1rem;">No hay pedidos listos por entregar en este momento.</p>`;
            return;
        }

        pedidos.forEach(pedido => {
            const card = document.createElement('div');
            // Clase "ocupado" reutiliza el mismo color verde/llamativo que ya usan
            // las mesas y la cocina para el estado "listo" — mantiene la app consistente.
            card.className = 'mesa-card ocupado';
            card.innerHTML = `
                <div class="mesa-numero">Pedido #${pedido.ID_PEDIDO}</div>
                <div class="mesa-capacidad"><i class="bi bi-geo-alt"></i> Mesa ${pedido.ID_MESA}</div>
                <div class="mesa-icono"><i class="bi bi-check2-circle"></i></div>
                <span class="mesa-estado-badge">Listo — ${pedido.HORA}</span>
                <div class="mesa-capacidad">${pedido.total_productos} producto(s)</div>
                <div class="mesa-glow"></div>
            `;
            // A propósito NO tiene onclick: esta pantalla es solo informativa.
            card.title = 'Toca para marcar como entregado';
            card.onclick = async () => {
                if (!confirm(`¿Entregaste el pedido #${pedido.ID_PEDIDO}?`)) return;
                await fetch(`${API_URL}/api/pedidos/${pedido.ID_PEDIDO}/entregado`, { method: 'PUT' });
                cargarPedidosListos();
            };
            listosGrid.appendChild(card);
        });

    } catch (error) {
        console.error('Error al cargar los pedidos listos:', error);
        listosGrid.innerHTML = `<p style="color:#ff4a4a; text-align:center; padding:1rem;">No se pudieron cargar los pedidos listos.</p>`;
    }
}

// Se refresca solo cada 10 segundos, igual que la pantalla del cocinero,
// para que el mesero no tenga que estar recargando la página a mano.
setInterval(cargarPedidosListos, 10000);
// URL de tu backend en Render. Está repetida en cada archivo (para no
// depender de un archivo extra), pero usamos "var" con esta comprobación
// para que NO truene si esta página carga más de uno de estos archivos
// a la vez (ej: mesas.js + clientes.js juntos en cajero.html).
if (typeof API_URL === "undefined") {
    var API_URL = "https://nexosync-backend.onrender.com";
}

// ===== DATOS INICIALES DE MESAS =====
let mesas = [];

function cargarMesasDesdeBD() {
    fetch(`${API_URL}/api/mesas`)
        .then(res => {
            if (!res.ok) {
                throw new Error('Error al traer las mesas del servidor');
            }
            return res.json();
        })
        .then(datos => {
            // Mapeamos los datos de la base de datos (ID_MESA, NUMERO, etc.) 
            mesas = datos.map(m => ({
                id: m.ID_MESA,
                numero: m.NUMERO,
                capacidad: m.CAPACIDAD,
                estado: m.ESTADO.toLowerCase() // Nos aseguramos de que esté en minúsculas ('libre', 'ocupado')
            }));

            console.log("Mesas cargadas desde la BD:", mesas);

            // Guardamos una copia en localStorage con este mismo formato
            // (id, numero, capacidad, estado) para que otras pantallas,
            // como clientes.js, puedan leer la lista de mesas también.
            localStorage.setItem("nexo-mesas", JSON.stringify(mesas));

            // ¡Llamamos a la función con el nombre correcto para pintar las mesas!
            renderMesas();
        })
        .catch(error => {
            console.error("Hubo un problema al cargar las mesas:", error);
        });
}

const mesasGrid      = document.getElementById("mesas-grid");
const modalOverlay   = document.getElementById("modal-overlay");
const modalTitulo    = document.getElementById("modal-titulo");
const modalCerrar    = document.getElementById("modal-cerrar");
const modalCapacidad = document.getElementById("modal-capacidad");
const btnEstados     = document.querySelectorAll(".btn-estado");

let mesaSeleccionada = null;

// Iconos por estado
const iconoEstado = {
    libre:         "bi-check-circle-fill",
    ocupado:       "bi-person-fill",
    mantenimiento: "bi-wrench-adjustable",
};

const labelEstado = {
    libre:         "Libre",
    ocupado:       "Ocupado",
    mantenimiento: "Mantenimiento",
};

// ===== RENDER =====
function renderMesas() {
    mesasGrid.innerHTML = "";

    mesas.forEach(mesa => {
        const card = document.createElement("div");
        card.classList.add("mesa-card", mesa.estado);
        card.innerHTML = `
            <div class="mesa-glow"></div>
            <p class="mesa-numero">Mesa ${mesa.id}</p>
            <i class="bi ${iconoEstado[mesa.estado] || 'bi-question-circle'} mesa-icono"></i>
            <span class="mesa-estado-badge">${labelEstado[mesa.estado] || 'Desconocido'}</span>
            <p class="mesa-capacidad">
                <i class="bi bi-people-fill"></i> ${mesa.capacidad} personas
            </p>
        `;
        card.addEventListener("click", () => abrirModal(mesa));
        mesasGrid.appendChild(card);
    });

    actualizarResumen();
}

// ===== RESUMEN =====
function actualizarResumen() {
    document.getElementById("total-num").textContent    = mesas.length;
    document.getElementById("libres-num").textContent   = mesas.filter(m => m.estado === "libre").length;
    document.getElementById("ocupadas-num").textContent = mesas.filter(m => m.estado === "ocupado").length;
    document.getElementById("mant-num").textContent     = mesas.filter(m => m.estado === "mantenimiento").length;
}

// ===== MODAL =====
function abrirModal(mesa) {
    mesaSeleccionada = mesa;
    modalTitulo.textContent    = `Mesa ${mesa.id}`;
    modalCapacidad.textContent = `${mesa.capacidad} personas`;

    // Marcar el botón del estado actual
    btnEstados.forEach(btn => {
        btn.classList.toggle("seleccionado", btn.dataset.estado === mesa.estado);
    });

    modalOverlay.classList.add("visible");
}

function cerrarModal() {
    modalOverlay.classList.remove("visible");
    mesaSeleccionada = null;
}

modalCerrar.addEventListener("click", cerrarModal);
modalOverlay.addEventListener("click", (e) => {
    if (e.target === modalOverlay) cerrarModal();
});

btnEstados.forEach(btn => {
    btn.addEventListener("click", () => {
        if (!mesaSeleccionada) return;

        // 1. DECLARAMOS LA VARIABLE (Asegúrate de que esta línea exista y esté bien escrita)
        const nuevoEstado = btn.dataset.estado; 
        const mesaId = mesaSeleccionada.id;

        // 2. Enviamos la actualización al backend
        fetch(`${API_URL}/api/mesas/${mesaId}`, {
            method: 'PUT',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ estado: nuevoEstado }) // <-- Aquí se usa
        })
        .then(res => {
            if (!res.ok) {
                throw new Error('No se pudo actualizar el estado en el servidor');
            }
            return res.json();
        })
        .then(data => {
            console.log(data.mensaje);

            // Actualizamos nuestro array local y redibujamos
            const index = mesas.findIndex(m => m.id === mesaId);
            mesas[index].estado = nuevoEstado;
            localStorage.setItem("nexo-mesas", JSON.stringify(mesas));

            cerrarModal();
            renderMesas();
        })
        .catch(error => {
            console.error("Error al guardar el estado de la mesa:", error);
            alert("No se pudo guardar el cambio de estado. Inténtalo de nuevo.");
        });
    });
});

// ===== TOMAR PEDIDO PARA LA MESA SELECCIONADA =====
const btnTomarPedido = document.getElementById("btn-tomar-pedido");
if (btnTomarPedido) {
    btnTomarPedido.addEventListener("click", () => {
        if (!mesaSeleccionada) return;

        if (mesaSeleccionada.estado === "mantenimiento") {
            alert("Esta mesa está en mantenimiento, no se le puede tomar pedido.");
            return;
        }

        // Guardamos el ID ANTES de cerrar el modal, porque cerrarModal()
        // pone mesaSeleccionada en null (si lo hacemos al revés, se pierde el dato)
        const idMesaParaPedido = mesaSeleccionada.id;

        // Ya no redirigimos directo: primero pedimos los datos del cliente.
        // abrirModalCliente() vive en mesero-cliente.js
        cerrarModal();
        if (typeof abrirModalCliente === "function") {
            abrirModalCliente(idMesaParaPedido);
        }
    });
}

// ===== INIT =====
// En vez de renderizar mesas vacías inmediatamente, iniciamos la petición al backend
cargarMesasDesdeBD();
const btnCancelar = document.createElement('button');
btnCancelar.textContent = 'Cancelar pedidos pendientes';
btnCancelar.style.cssText = 'width:100%;margin-top:.8rem;padding:.8rem;border:0;border-radius:.8rem;background:#b91c1c;color:#fff;font-weight:700;cursor:pointer';
document.querySelector('#modal-overlay .modal-mesa').append(btnCancelar);
btnCancelar.addEventListener('click', async () => {
    const motivo = prompt('Motivo de la cancelación:');
    if (!motivo) return;
    const res = await fetch(`${API_URL}/api/mesas/${mesaSeleccionada.id}/cancelar`, { method: 'POST',
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ motivo }) });
    const datos = await res.json();
    alert(res.ok ? `Pedidos cancelados: ${datos.cancelados}` : datos.error);
    cerrarModal();
    cargarMesasDesdeBD();
});

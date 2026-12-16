// URL de tu backend en Render. Está repetida en cada archivo (para no
// depender de un archivo extra), pero usamos "var" con esta comprobación
// para que NO truene si esta página carga más de uno de estos archivos
// a la vez (ej: mesas.js + clientes.js juntos en cajero.html).
if (typeof API_URL === "undefined") {
    var API_URL = "https://nexosync-backend.onrender.com";
}

// js/clientes.js — Pantalla del Cajero: cobrar un pedido y generar su factura.
//
// Flujo real (ya no es una simulación):
//   1. Se listan las mesas OCUPADAS (las que tienen algo que cobrar).
//   2. Al elegir una, se trae su pedido activo + los datos del cliente
//      que lo pidió, con un solo GET a /api/mesas/:id/pedido-activo.
//   3. Se trae el detalle del pedido (productos y cantidades) con el
//      mismo GET /api/pedidos/:id/detalle que ya usa cocinero.html.
//   4. Al generar la factura, se manda todo a POST /api/facturas, que
//      guarda la factura, cierra el pedido y libera la mesa en MySQL.

function capitalize(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
function formatCOP(n) { return "$" + Number(n).toLocaleString("es-CO"); }

// ===== ELEMENTOS DEL FORMULARIO =====
const selectMesa       = document.getElementById("cliente-mesa");
const inputNombre      = document.getElementById("cliente-nombre");
const inputDoc         = document.getElementById("cliente-doc");
const inputTel         = document.getElementById("cliente-tel");
const inputEmail       = document.getElementById("cliente-email");
const inputPersonas    = document.getElementById("cliente-personas");
const inputComentario  = document.getElementById("cliente-comentario");
const btnGenerar       = document.getElementById("btn-generar");

// ===== RESUMEN =====
const resumenVacio   = document.getElementById("resumen-vacio");
const resumenItems   = document.getElementById("resumen-items");
const resumenTotales = document.getElementById("resumen-totales");

// Aquí guardamos el pedido real que se está cobrando ahora mismo.
// Mientras esto sea null, no se puede generar factura.
let pedidoActivo = null;
let productosDelPedido = [];

// ===== CARGAR LAS MESAS OCUPADAS EN EL <select> =====
async function poblarSelectMesas() {
    selectMesa.innerHTML = `<option value="">— Seleccionar —</option>`;

    try {
        const respuesta = await fetch(`${API_URL}/api/mesas`);
        if (!respuesta.ok) throw new Error('Error al obtener las mesas');
        const mesas = await respuesta.json();

        mesas.forEach(mesa => {
            const estado = mesa.ESTADO.toLowerCase();
            const opt = document.createElement("option");
            opt.value = mesa.ID_MESA;
            opt.textContent = `Mesa ${mesa.ID_MESA} — ${capitalize(estado)} (${mesa.CAPACIDAD} personas)`;
            // Solo tiene sentido cobrar una mesa que está ocupada (tiene un pedido activo)
            if (estado !== "ocupado") opt.disabled = true;
            selectMesa.appendChild(opt);
        });
    } catch (error) {
        console.error("Error al cargar las mesas:", error);
    }
}

// ===== AL ELEGIR UNA MESA: TRAER SU PEDIDO REAL =====
selectMesa.addEventListener("change", async () => {
    const idMesa = selectMesa.value;
    limpiarResumen();
    pedidoActivo = null;

    if (!idMesa) return;

    try {
        const respuesta = await fetch(`${API_URL}/api/mesas/${idMesa}/pedido-activo`);

        if (respuesta.status === 404) {
            mostrarMensajeResumen("Esta mesa no tiene un pedido activo por cobrar.");
            return;
        }
        if (!respuesta.ok) throw new Error('Error al obtener el pedido de la mesa');

        pedidoActivo = await respuesta.json();

        // Autocompletamos los datos del cliente que ya existían en la BD
        inputNombre.value = pedidoActivo.NOMBRE || "";
        inputDoc.value    = pedidoActivo.DOCUMENTO || "";
        inputTel.value    = pedidoActivo.TELEFONO || "";
        inputEmail.value  = pedidoActivo.CORREO || "";

        // Traemos los productos de ese pedido
        productosDelPedido = pedidoActivo.productos;

        renderResumen();

    } catch (error) {
        console.error("Error al cargar el pedido de la mesa:", error);
        mostrarMensajeResumen("No se pudo cargar el pedido de esta mesa.");
    }
});

function mostrarMensajeResumen(texto) {
    const parrafo = resumenVacio.querySelector("p");
    const pequeno  = resumenVacio.querySelector("small");
    if (parrafo) parrafo.textContent = texto;
    if (pequeno) pequeno.textContent = "";

    resumenVacio.style.display  = "flex";
    resumenItems.style.display  = "none";
    resumenTotales.style.display = "none";
}

function limpiarResumen() {
    productosDelPedido = [];
    mostrarMensajeResumen("No hay productos en el carrito aún.");
}

// ===== DIBUJAR EL RESUMEN CON LOS PRODUCTOS REALES =====
function renderResumen() {
    if (productosDelPedido.length === 0) {
        mostrarMensajeResumen("Este pedido no tiene productos registrados.");
        return;
    }

    resumenVacio.style.display  = "none";
    resumenItems.style.display  = "flex";
    resumenTotales.style.display = "flex";

    resumenItems.innerHTML = "";
    productosDelPedido.forEach(p => {
        const div = document.createElement("div");
        div.classList.add("resumen-item");
        div.innerHTML = `
            <span class="resumen-item-nombre">${p.nombre_producto}</span>
            <span class="resumen-item-cant">x${p.cantidad}</span>
            <span class="resumen-item-precio">${formatCOP(p.subtotal)}</span>
        `;
        resumenItems.appendChild(div);
    });

    // El total real ya viene calculado y guardado en pedido.TOTAL (MySQL);
    // no inventamos IVA encima porque la BD no lo maneja como un valor aparte.
    document.getElementById("r-subtotal").textContent = formatCOP(pedidoActivo.TOTAL);
    document.getElementById("r-iva").textContent      = "Incluido";
    document.getElementById("r-total").textContent    = formatCOP(pedidoActivo.TOTAL);
}

// ===== ESTRELLAS (solo decorativo: no existe una tabla de calificaciones aún) =====
const estrellasEl    = document.getElementById("estrellas");
const estrellasLabel = document.getElementById("estrellas-label");
const iconosEstrella = estrellasEl.querySelectorAll("i");
let calificacion     = 0;

const labels = ["", "Muy malo 😞", "Regular 😕", "Bueno 🙂", "Muy bueno 😊", "Excelente 🤩"];

iconosEstrella.forEach(icon => {
    icon.addEventListener("mouseenter", () => destacar(icon.dataset.val));
    icon.addEventListener("mouseleave", () => destacar(calificacion));
    icon.addEventListener("click", () => {
        calificacion = parseInt(icon.dataset.val);
        destacar(calificacion);
        estrellasLabel.textContent = labels[calificacion];
    });
});

function destacar(val) {
    val = parseInt(val) || 0;
    iconosEstrella.forEach(i => {
        const v = parseInt(i.dataset.val);
        i.classList.toggle("activa", v <= val);
        i.classList.toggle("bi-star-fill", v <= val);
        i.classList.toggle("bi-star", v > val);
    });
}

// ===== GENERAR FACTURA (AHORA SÍ, CONTRA LA BASE DE DATOS) =====
btnGenerar.addEventListener("click", async () => {
    if (!pedidoActivo) {
        alert("Selecciona primero una mesa con un pedido activo.");
        return;
    }

    const doc    = inputDoc.value.trim();
    const metodo = document.querySelector("input[name='pago']:checked")?.value || "efectivo";

    btnGenerar.disabled = true;
    btnGenerar.innerText = "Generando...";

    try {
        const respuesta = await fetch(`${API_URL}/api/facturas`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                id_pedido: pedidoActivo.ID_PEDIDO,
                metodo_pago: metodo,
                documento: doc,
                recibido: inputRecibido.value,
                calificacion,
                comentario: inputComentario.value,
                personas: inputPersonas.value
            })
        });

        const datos = await respuesta.json();
        if (!respuesta.ok) { alert(datos.error); return; }

        mostrarFacturaGenerada(datos);
        if (datos.cambio !== null) alert(`Cambio a entregar: ${formatCOP(datos.cambio)}`);
        inputRecibido.value = "";

        // La mesa ya quedó libre en la BD: refrescamos el select y el panel de mesas
        poblarSelectMesas();
        if (typeof cargarMesasDesdeBD === "function") cargarMesasDesdeBD();

    } catch (error) {
        console.error("Error al generar la factura:", error);
        alert("Hubo un problema al generar la factura. Inténtalo de nuevo.");
    } finally {
        btnGenerar.disabled = false;
        btnGenerar.innerHTML = '<i class="bi bi-receipt"></i> Generar Factura';
    }
});

function mostrarFacturaGenerada(datos) {
    const ahora = new Date().toLocaleString("es-CO", { dateStyle: "medium", timeStyle: "short" });
    const metodo = document.querySelector("input[name='pago']:checked")?.value || "efectivo";

    document.getElementById("f-numero").textContent   = "Factura #" + String(datos.id_factura).padStart(4, "0");
    document.getElementById("f-fecha").textContent    = ahora;
    document.getElementById("f-nombre").textContent   = inputNombre.value || "—";
    document.getElementById("f-doc").textContent      = inputDoc.value || "—";
    document.getElementById("f-tel").textContent       = inputTel.value || "—";
    document.getElementById("f-email").textContent     = inputEmail.value || "—";
    document.getElementById("f-mesa").textContent      = `Mesa ${pedidoActivo.ID_MESA}`;
    document.getElementById("f-personas").textContent  = inputPersonas.value || "—";
    document.getElementById("f-metodo").textContent    = capitalize(metodo);
    document.getElementById("f-estrellas").textContent =
        calificacion > 0 ? `${calificacion}/5 — ${labels[calificacion]}` : "Sin calificar";

    const listaEl = document.getElementById("f-productos-lista");
    listaEl.innerHTML = "";
    productosDelPedido.forEach(p => {
        const fila = document.createElement("div");
        fila.classList.add("f-producto-fila");
        fila.innerHTML = `
            <span>${p.nombre_producto}</span>
            <span>x${p.cantidad}</span>
            <span>${formatCOP(p.subtotal)}</span>
        `;
        listaEl.appendChild(fila);
    });

    document.getElementById("f-subtotal").textContent = formatCOP(datos.total);
    document.getElementById("f-iva").textContent      = "Incluido";
    document.getElementById("f-total").textContent    = formatCOP(datos.total);

    document.getElementById("factura-generada").style.display = "flex";
    document.getElementById("factura-generada").scrollIntoView({ behavior: "smooth" });

    resumenVacio.style.display  = "none";
    resumenItems.style.display  = "none";
    resumenTotales.style.display = "none";
}

// ===== NUEVA FACTURA (limpiar todo para atender la siguiente mesa) =====
document.getElementById("btn-nueva-factura").addEventListener("click", () => {
    inputNombre.value = "";
    inputDoc.value = "";
    inputTel.value = "";
    inputEmail.value = "";
    selectMesa.value = "";
    inputPersonas.value = "";
    inputComentario.value = "";
    document.querySelector("input[name='pago'][value='efectivo']").checked = true;

    calificacion = 0;
    destacar(0);
    estrellasLabel.textContent = "Sin calificación";

    pedidoActivo = null;
    productosDelPedido = [];

    document.getElementById("factura-generada").style.display = "none";
    limpiarResumen();

    window.scrollTo({ top: 0, behavior: "smooth" });
});

// ===== INICIO =====
poblarSelectMesas();
limpiarResumen();
const inputRecibido = document.createElement('input');
inputRecibido.type = 'number';
inputRecibido.min = 0;
inputRecibido.placeholder = 'Monto recibido en efectivo';
inputRecibido.style.cssText = 'width:100%;box-sizing:border-box;margin-top:.8rem;padding:.8rem;border-radius:.8rem;border:1px solid #6117ce;background:#2a2a2a;color:#e0e0e0';
const textoCambio = document.createElement('p');
textoCambio.style.color = '#e0e0e0';
document.querySelector('.metodos-pago').after(inputRecibido, textoCambio);
inputRecibido.addEventListener('input', () => {
    const cambio = Number(inputRecibido.value) - Number(pedidoActivo?.TOTAL || 0);
    textoCambio.textContent = pedidoActivo && inputRecibido.value ? (cambio >= 0 ? `Cambio: ${formatCOP(cambio)}` : `Faltan ${formatCOP(-cambio)}`) : '';
});
document.querySelectorAll("input[name='pago']").forEach(r => r.addEventListener('change', () => {
    inputRecibido.hidden = textoCambio.hidden = r.value !== 'efectivo';
}));

// URL de tu backend en Render. Está repetida en cada archivo (para no
// depender de un archivo extra), pero usamos "var" con esta comprobación
// para que NO truene si esta página carga más de uno de estos archivos
// a la vez (ej: mesas.js + clientes.js juntos en cajero.html).
if (typeof API_URL === "undefined") {
    var API_URL = "https://nexosync-backend.onrender.com";
}

// js/mesero-cliente.js
// Maneja el formulario "Datos del Cliente" que aparece cuando el mesero
// pulsa "Tomar Pedido" en una mesa. Al enviarlo:
//   1. Llama a POST /api/clientes (busca por teléfono o crea uno nuevo)
//   2. Guarda el ID de mesa y el ID de cliente en localStorage
//   3. Redirige a pedido.html para que el mesero empiece a agregar productos

const modalClienteOverlay = document.getElementById('modal-cliente-overlay');
const formCliente = document.getElementById('form-cliente');
const modalClienteMesaTexto = document.getElementById('modal-cliente-mesa-texto');
const modalClienteError = document.getElementById('modal-cliente-error');
const btnClienteContinuar = document.getElementById('btn-cliente-continuar');
const btnClienteCerrar = document.getElementById('modal-cliente-cerrar');

let mesaParaPedido = null; // guardamos aquí el ID de la mesa mientras se llena el formulario

function abrirModalCliente(idMesa) {
    mesaParaPedido = idMesa;
    modalClienteMesaTexto.innerText = `Vas a tomar el pedido de la Mesa ${idMesa}. Ingresa los datos del cliente:`;
    modalClienteError.style.display = 'none';
    formCliente.reset();
    modalClienteOverlay.classList.add('visible');
}

function cerrarModalCliente() {
    modalClienteOverlay.classList.remove('visible');
    mesaParaPedido = null;
}

if (btnClienteCerrar) {
    btnClienteCerrar.addEventListener('click', cerrarModalCliente);
}

if (modalClienteOverlay) {
    modalClienteOverlay.addEventListener('click', (e) => {
        if (e.target === modalClienteOverlay) cerrarModalCliente();
    });
}

if (formCliente) {
    formCliente.addEventListener('submit', async (e) => {
        e.preventDefault(); // evitamos que el formulario recargue la página

        const nombre = document.getElementById('cliente-nombre-input').value.trim();
        const telefono = document.getElementById('cliente-telefono-input').value.trim();
        const correo = document.getElementById('cliente-correo-input').value.trim();

        if (!nombre || !telefono) {
            modalClienteError.innerText = 'El nombre y el teléfono son obligatorios.';
            modalClienteError.style.display = 'block';
            return;
        }

        // Deshabilitamos el botón mientras esperamos al servidor, para que
        // el mesero no pueda hacer doble clic y crear el cliente dos veces.
        btnClienteContinuar.disabled = true;
        btnClienteContinuar.innerText = 'Guardando...';

        try {
            const respuesta = await fetch(`${API_URL}/api/clientes`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ nombre, telefono, correo })
            });

            const datos = await respuesta.json();

            if (!respuesta.ok) {
                throw new Error(datos.error || 'No se pudo guardar el cliente');
            }

            // Guardamos la mesa y el cliente: pedido.html y factura.js los leerán
            // para amarrar el pedido a este cliente y esta mesa cuando se guarde en MySQL.
            localStorage.setItem('nexo-mesa-actual', mesaParaPedido);
            localStorage.setItem('nexo-id-cliente', datos.id_cliente);

            window.location.href = 'pedido.html';

        } catch (error) {
            console.error('Error al guardar el cliente:', error);
            modalClienteError.innerText = 'Hubo un problema al guardar el cliente. Inténtalo de nuevo.';
            modalClienteError.style.display = 'block';
            btnClienteContinuar.disabled = false;
            btnClienteContinuar.innerText = 'Continuar Al Pedido';
        }
    });
}
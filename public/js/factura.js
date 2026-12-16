// URL de tu backend en Render. Está repetida en cada archivo (para no
// depender de un archivo extra), pero usamos "var" con esta comprobación
// para que NO truene si esta página carga más de uno de estos archivos
// a la vez (ej: mesas.js + clientes.js juntos en cajero.html).
if (typeof API_URL === "undefined") {
    var API_URL = "https://nexosync-backend.onrender.com";
}

const productosEncarrito = JSON.parse(localStorage.getItem("productos-en-carrito"));

// Si el mesero venía de "Tomar Pedido" en una mesa, se lo mostramos aquí también
const mesaActualFactura = localStorage.getItem("nexo-mesa-actual");
const badgeFactura = document.getElementById("mesa-actual-badge");
if (mesaActualFactura && badgeFactura) {
    badgeFactura.innerText = `Pedido para: Mesa ${mesaActualFactura}`;
}

const contenedorCarritoVacio = document.querySelector("#carrito-vacio");
const contenedorCarritoProductos = document.querySelector("#carrito-producto");
const contenedorCarritoAcciones = document.querySelector("#carrito-acciones");
const contenedorCarritoComprado = document.querySelector("#carrito-comprado");
let botonesEliminar = document.querySelectorAll("#carrito-producto-eliminar");
const botonVaciar = document.querySelector("#carrito-acciones-vaciar");
const contenedorTotal = document.querySelector("#total");
const botonComprar = document.querySelector("#carrito-acciones-comprar");

function cargarProductosCarrito() {

    if (productosEncarrito && productosEncarrito.length > 0) {

        contenedorCarritoVacio.classList.add("disabled");
        contenedorCarritoProductos.classList.remove("disabled");
        contenedorCarritoAcciones.classList.remove("disabled");
        contenedorCarritoComprado.classList.add("disabled");

        contenedorCarritoProductos.innerHTML = "";

        productosEncarrito.forEach(producto => {

            const div = document.createElement("div");
            div.classList.add("carrito-producto");        
            div.innerHTML = `                        
            <img class="carrito-producto-imagen" src="img/${producto.IMAGEN}" alt="${producto.NOMBRE}">
                <div class="carrito-producto-titulo">
                    <small>Titulo</small>
                    <h3>${producto.NOMBRE}</h3>
                    <input class="nota" data-id="${producto.ID_PRODUCTO}" maxlength="255" placeholder="Nota: sin cebolla..." value="${(producto.nota || '').replace(/"/g, '&quot;')}">
                </div>
                <div class="carrito-producto-cantidad">
                    <small>Cantidad</small>
                    <p>${producto.cantidad}</p>
                </div>
                <div class="carrito-producto-precio">
                    <small>Precio</small>
                    <p>$${producto.PRECIO}</p>
                </div>
                <div class="carrito-producto-subtotal">
                    <small>Subtotal</small>
                    <p>$${producto.PRECIO * producto.cantidad}</p>
                </div>
                <button class="carrito-producto-eliminar" id="${producto.ID_PRODUCTO}"><i class="bi bi-trash3"></i></button> 
                `;

            contenedorCarritoProductos.append(div);
        });
    } else {
        contenedorCarritoVacio.classList.remove("disabled");
        contenedorCarritoProductos.classList.add("disabled");
        contenedorCarritoAcciones.classList.add("disabled");
        contenedorCarritoComprado.classList.add("disabled");
    }
    actualizarBotonesEliminar ();
    actualizarTotal();
}

cargarProductosCarrito();


function actualizarBotonesEliminar () {
    botonesEliminar = document.querySelectorAll(".carrito-producto-eliminar");

    botonesEliminar.forEach(boton => {
        boton.addEventListener("click", eliminarDelCarrito);
    })
}

function eliminarDelCarrito(e) {
    // Convertimos el ID del botón a número ya que en MySQL ID_PRODUCTO es un entero (INT)
    const idBoton = Number(e.currentTarget.id);
    const index = productosEncarrito.findIndex(producto => producto.ID_PRODUCTO === idBoton);
    
    if (index !== -1) {
        productosEncarrito.splice(index, 1);
        cargarProductosCarrito();
        localStorage.setItem("productos-en-carrito", JSON.stringify(productosEncarrito));
    }
}

botonVaciar.addEventListener("click", vaciarCarrito);

function vaciarCarrito() {
    const respuesta = confirm("¿Estás seguro de que quieres vaciar todo el carrito?");
    if (respuesta) {
        productosEncarrito.length = 0;
        localStorage.setItem("productos-en-carrito", JSON.stringify(productosEncarrito));
        cargarProductosCarrito();
    }
}

function actualizarTotal() {
    const totalCalculado = productosEncarrito.reduce((acc, producto) => acc + (producto.PRECIO * producto.cantidad), 0);

    contenedorTotal.innerText = `$${totalCalculado}`;
}  

botonComprar.addEventListener("click", comprarCarrito);

function comprarCarrito() {
    if (!productosEncarrito || productosEncarrito.length === 0) {
        alert("Tu carrito está vacío.");
        return;
    }

    // Calculamos el total acumulado de la orden
    const totalCompra = productosEncarrito.reduce((acc, p) => acc + (p.PRECIO * p.cantidad), 0);

    // Leemos quién es el empleado, para qué mesa es y quién es el cliente
    // (guardados al iniciar sesión y al llenar el formulario de "Tomar Pedido").
    // Si por alguna razón no existen, el servidor usa valores por defecto.
    const idEmpleado = localStorage.getItem("nexo-id-empleado");
    const idMesa = localStorage.getItem("nexo-mesa-actual");
    const idCliente = localStorage.getItem("nexo-id-cliente");

    // Estructuramos el objeto oficial para el backend
    const datosOrden = {
        total: totalCompra,
        id_empleado: idEmpleado,
        id_mesa: idMesa,
        id_cliente: idCliente,
        productos: productosEncarrito.map(producto => ({
            id_producto: producto.ID_PRODUCTO,
            cantidad: producto.cantidad,
            subtotal: producto.PRECIO * producto.cantidad,
            nota: producto.nota
        }))
    };

    // Enviamos al endpoint oficial
    fetch(`${API_URL}/api/pedidos`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify(datosOrden)
    })
    .then(res => {
        if (!res.ok) return res.json().then(d => { throw new Error(d.error); });
        return res.json();
    })
    .then(data => {
        console.log("¡Éxito!", data.mensaje, "ID Generado:", data.id_pedido);

        // Si el pedido era para una mesa concreta, la marcamos como "ocupado"
        // automáticamente en la base de datos, para que el resto del equipo la vea así.
        if (idMesa) {
            fetch(`${API_URL}/api/mesas/${idMesa}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ estado: 'ocupado' })
            }).catch(err => console.error('No se pudo marcar la mesa como ocupada:', err));
        }

        // Limpieza de la interfaz
        productosEncarrito.length = 0;
        localStorage.setItem("productos-en-carrito", JSON.stringify(productosEncarrito));
        localStorage.removeItem("nexo-mesa-actual");
        localStorage.removeItem("nexo-id-cliente");
        
        contenedorCarritoVacio.classList.add("disabled");
        contenedorCarritoProductos.classList.add("disabled");
        contenedorCarritoAcciones.classList.add("disabled");
        contenedorCarritoComprado.classList.remove("disabled");
    })
    .catch(error => {
        console.error("❌ Error en el flujo oficial:", error);
        alert(error.message);
    });
}
contenedorCarritoProductos.addEventListener('input', e => {
    if (!e.target.classList.contains('nota')) return;
    productosEncarrito.find(p => p.ID_PRODUCTO === Number(e.target.dataset.id)).nota = e.target.value;
    localStorage.setItem('productos-en-carrito', JSON.stringify(productosEncarrito));
});

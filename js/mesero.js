// Lee productos desde localStorage (agregados por el admin en home.html)
// Si no hay, muestra mensaje vacío

let productosDisponibles = JSON.parse(localStorage.getItem("nexo-productos")) || [];
let carritoMesero = [];

const contenedor = document.getElementById("contenedor-productos");
const carritolista = document.getElementById("carrito-lista");
const carritoTotal = document.getElementById("carrito-total");
const carritoCount = document.getElementById("carrito-count");
const numerito = document.getElementById("numerito");

// ===== FILTROS =====
document.querySelectorAll(".btn-filtro").forEach(btn => {
    btn.addEventListener("click", () => {
        document.querySelectorAll(".btn-filtro").forEach(b => b.classList.remove("active"));
        btn.classList.add("active");
        const cat = btn.dataset.cat;
        const filtrados = cat === "todos"
            ? productosDisponibles
            : productosDisponibles.filter(p => p.categoria.id === cat);
        renderProductos(filtrados);
    });
});

// ===== RENDER PRODUCTOS =====
function renderProductos(lista) {
    contenedor.innerHTML = "";

    if (lista.length === 0) {
        contenedor.innerHTML = `<p style="color:#888; grid-column:1/-1;">No hay productos disponibles en esta categoría.</p>`;
        return;
    }

    lista.forEach(producto => {
        // Solo mostrar productos en stock
        if (producto.stock === "agotado") return;

        const div = document.createElement("div");
        div.classList.add("producto");
        div.innerHTML = `
            <img class="producto-imagen" src="${producto.imagen}" alt="${producto.titulo}" onerror="this.src='https://via.placeholder.com/160x160/1A1A1A/6117CE?text=🍽️'">
            <div class="producto-detalle">
                <h3 class="producto-titulo">${producto.titulo}</h3>
                <p class="producto-precio">$${producto.precio.toLocaleString("es-CO")}</p>
                ${producto.stock === "bajo" ? '<span class="badge-bajo">Bajo stock</span>' : ''}
                <button class="producto-agregar" data-id="${producto.id}">Agregar</button>
            </div>
        `;
        div.querySelector(".producto-agregar").addEventListener("click", () => agregarAlCarrito(producto));
        contenedor.appendChild(div);
    });
}

// ===== CARRITO =====
function agregarAlCarrito(producto) {
    const existe = carritoMesero.find(p => p.id === producto.id);
    if (existe) {
        existe.cantidad++;
    } else {
        carritoMesero.push({ ...producto, cantidad: 1 });
    }
    renderCarrito();
}

function renderCarrito() {
    carritolista.innerHTML = "";

    if (carritoMesero.length === 0) {
        carritolista.innerHTML = `<p class="carrito-lateral-vacio"><i class="bi bi-cart-x"></i><br>Sin productos</p>`;
        carritoTotal.textContent = "$0";
        carritoCount.textContent = "0";
        numerito.textContent = "0";
        return;
    }

    let total = 0;
    carritoMesero.forEach(p => {
        total += p.precio * p.cantidad;
        const div = document.createElement("div");
        div.classList.add("carrito-lateral-item");
        div.innerHTML = `
            <div class="cli-info">
                <span class="cli-nombre">${p.titulo}</span>
                <span class="cli-precio">$${(p.precio * p.cantidad).toLocaleString("es-CO")}</span>
            </div>
            <div class="cli-controles">
                <button class="cli-btn" data-id="${p.id}" data-accion="restar"><i class="bi bi-dash"></i></button>
                <span class="cli-cant">${p.cantidad}</span>
                <button class="cli-btn" data-id="${p.id}" data-accion="sumar"><i class="bi bi-plus"></i></button>
                <button class="cli-btn cli-eliminar" data-id="${p.id}" data-accion="eliminar"><i class="bi bi-trash3"></i></button>
            </div>
        `;
        carritolista.appendChild(div);
    });

    // Eventos de controles
    carritolista.querySelectorAll(".cli-btn").forEach(btn => {
        btn.addEventListener("click", () => {
            const id = btn.dataset.id;
            const accion = btn.dataset.accion;
            const idx = carritoMesero.findIndex(p => p.id === id);
            if (accion === "sumar") carritoMesero[idx].cantidad++;
            if (accion === "restar") {
                carritoMesero[idx].cantidad--;
                if (carritoMesero[idx].cantidad <= 0) carritoMesero.splice(idx, 1);
            }
            if (accion === "eliminar") carritoMesero.splice(idx, 1);
            renderCarrito();
        });
    });

    const totalItems = carritoMesero.reduce((acc, p) => acc + p.cantidad, 0);
    carritoTotal.textContent = "$" + total.toLocaleString("es-CO");
    carritoCount.textContent = totalItems;
    numerito.textContent = totalItems;
}

// ===== ENVIAR PEDIDO =====
document.getElementById("btn-ordenar").addEventListener("click", () => {
    if (carritoMesero.length === 0) return;

    // Guardar pedido en localStorage para que el cocinero lo vea
    const pedidos = JSON.parse(localStorage.getItem("nexo-pedidos")) || [];
    const nuevoPedido = {
        id: Date.now(),
        items: carritoMesero.map(p => ({ ...p })),
        estado: "pendiente",
        hora: new Date().toLocaleTimeString("es-CO", { hour: "2-digit", minute: "2-digit" })
    };
    pedidos.push(nuevoPedido);
    localStorage.setItem("nexo-pedidos", JSON.stringify(pedidos));

    // También sincronizar con carrito general para factura
    localStorage.setItem("productos-en-carrito", JSON.stringify(carritoMesero));

    carritoMesero = [];
    renderCarrito();

    // Mostrar modal confirmación
    document.getElementById("modal-pedido-overlay").classList.add("visible");
});

document.getElementById("modal-pedido-cerrar").addEventListener("click", () => {
    document.getElementById("modal-pedido-overlay").classList.remove("visible");
});

// ===== VACIAR =====
document.getElementById("btn-vaciar").addEventListener("click", () => {
    if (carritoMesero.length === 0) return;
    if (confirm("¿Vaciar el pedido actual?")) {
        carritoMesero = [];
        renderCarrito();
    }
});

// ===== INIT =====
renderProductos(productosDisponibles);
renderCarrito();
// URL de tu backend en Render. Está repetida en cada archivo (para no
// depender de un archivo extra), pero usamos "var" con esta comprobación
// para que NO truene si esta página carga más de uno de estos archivos
// a la vez (ej: mesas.js + clientes.js juntos en cajero.html).
if (typeof API_URL === "undefined") {
    var API_URL = "https://nexosync-backend.onrender.com";
}

// Definimos la variable productos vacía para recibir los datos de MySQL
let productos = [];

// Hacemos la consulta al servidor local apenas se cargue el DOM
document.addEventListener('DOMContentLoaded', () => {
    fetch(`${API_URL}/api/productos`)
        .then(response => response.json())
        .then(datos => {
            productos = datos; // Llenamos el array con la respuesta de la base de datos
            cargarProductos(productos); // Ejecutamos tu función original con los datos reales
        })
        .catch(error => console.error('Error al obtener los productos desde el backend:', error));
});

const contenedorproductos = document.querySelector("#contenedor-productos");
const botonesCategorias = document.querySelectorAll(".boton-categoria");
const tituloPrincipal = document.querySelector(".titulo-principal");
let botonesAgregar = document.querySelector(".producto-agregar");
const numerito = document.querySelector(".numerito");


//nuevos estilos para la parte de principal//


// Ajustamos únicamente las propiedades a MAYÚSCULAS para que lea correctamente tu tabla MySQL
function cargarProductos(productosElegidos) {
    contenedorproductos.innerHTML = "";

    productosElegidos.forEach(producto => {
        const div = document.createElement("div");
        div.classList.add("producto");
        div.innerHTML = `
            <img class="producto-imagen" src="img/${producto.IMAGEN}" alt="${producto.NOMBRE}">
            <div class="producto-detalle">
                <h3 class="producto-titulo">${producto.NOMBRE}</h3>
                <p class="producto-precio">$${Number(producto.PRECIO).toLocaleString('es-CO')}</p>
                <button class="producto-agregar" id="${producto.ID_PRODUCTO}" ${producto.DISPONIBLE === 0 ? 'disabled style="opacity:.4"' : ''}>${producto.DISPONIBLE === 0 ? 'Agotado' : 'Agregar'}</button>
            </div>
        `;
        contenedorproductos.append(div);
    });

    actualizarBotonesAgregar ();
}

// Nota: Removemos la invocación directa 'cargarProductos(productos);' de aquí 
// porque ahora se ejecuta arriba, justo cuando los datos llegan del fetch.

botonesCategorias.forEach(boton => {
    boton.addEventListener("click", (e) =>{

        botonesCategorias.forEach(boton => boton.classList.remove("active"));
        e.currentTarget.classList.add("active");

        if(e.currentTarget.id != "todos") {
            const productoCategoria = productos.find(producto => producto.CATEGORIA === e.currentTarget.id);
            tituloPrincipal.innerText = productoCategoria.CATEGORIA;
            const productosBoton = productos.filter(producto => producto.CATEGORIA === e.currentTarget.id);
            cargarProductos(productosBoton);
        } else{
            tituloPrincipal.innerText = "Todos Los Productos";
            cargarProductos(productos);
        }
    })
});

function actualizarBotonesAgregar () {
    botonesAgregar = document.querySelectorAll(".producto-agregar");

    botonesAgregar.forEach(boton => {
        boton.addEventListener("click", agregarAlcarrito);
    })
}

let productosEncarrito;

let productosEnCarritoLS = localStorage.getItem("productos-en-carrito");

if (productosEnCarritoLS) {
    productosEncarrito = JSON.parse(productosEnCarritoLS);
    actualizarNumerito(); 
} else {
    productosEncarrito = [];
}

function agregarAlcarrito (e) {
    // Convertimos el ID a número ya que en tu BD está registrado como INT
    const idBoton = Number(e.currentTarget.id);
    const productoAgregado = productos.find(producto => producto.ID_PRODUCTO === idBoton);

    if (productosEncarrito.some(producto => producto.ID_PRODUCTO === idBoton)) {
        const index = productosEncarrito.findIndex(producto => producto.ID_PRODUCTO === idBoton);
        productosEncarrito[index].cantidad++;
    } else {
        const productoConCantidad = {...productoAgregado}; 
        productoConCantidad.cantidad = 1; 
        productosEncarrito.push(productoConCantidad);
    }
    
    actualizarNumerito();
    localStorage.setItem("productos-en-carrito", JSON.stringify(productosEncarrito));
}

function actualizarNumerito () {
    let nuevoNumerito = productosEncarrito.reduce((acc, producto) => acc + producto.cantidad, 0);
    if (numerito) numerito.innerText = nuevoNumerito;
}

// Buscador de productos
const buscador = document.createElement('input');
buscador.type = 'search';
buscador.placeholder = 'Buscar producto...';
buscador.style.cssText = 'padding:.7rem 1rem;border-radius:.8rem;border:2px solid #6117ce;margin-bottom:1rem;width:100%;max-width:360px';
contenedorproductos.before(buscador);
buscador.addEventListener('input', () => contenedorproductos.querySelectorAll('.producto').forEach(p =>
    p.style.display = p.querySelector('.producto-titulo').textContent.toLowerCase().includes(buscador.value.toLowerCase()) ? '' : 'none'));

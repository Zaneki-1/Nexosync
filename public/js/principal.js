const botonesCategorias = document.querySelectorAll(".boton-categoria");
const tituloPrincipal = document.querySelector(".titulo-principal");

const PINES = {
    admin:    "1234",
    cajero:   "2222",
    mesero:   "3333",
    cocinero: "4444"
};

const RUTAS = {
    admin:    "home.html",
    cajero:   "cajero.html",
    mesero:   "mesero.html",
    cocinero: "cocinero.html"
};

let rolActivo = "admin";

botonesCategorias.forEach(boton => {
    boton.addEventListener("click", (e) => {
        botonesCategorias.forEach(btn => btn.classList.remove("active"));
        e.currentTarget.classList.add("active");
        const rolSeleccionado = e.currentTarget.id;
        rolActivo = rolSeleccionado;
        tituloPrincipal.innerText = e.currentTarget.innerText.trim();
        document.getElementById("pin-acceso").value = "";
        document.getElementById("pin-acceso").focus();
    });
});

document.getElementById("btn-entrar").addEventListener("click", () => {
    const pin = document.getElementById("pin-acceso").value;
    if (pin === PINES[rolActivo]) {
        localStorage.setItem("nexo-rol", rolActivo);
        window.location.href = RUTAS[rolActivo];
    } else {
        const input = document.getElementById("pin-acceso");
        input.style.borderColor = "#ef4444";
        input.style.boxShadow = "0 0 0 3px rgba(239,68,68,0.2)";
        setTimeout(() => {
            input.style.borderColor = "";
            input.style.boxShadow = "";
        }, 1000);
        input.value = "";
        input.focus();
    }
});

// Allow Enter key
document.getElementById("pin-acceso").addEventListener("keydown", (e) => {
    if (e.key === "Enter") document.getElementById("btn-entrar").click();
});
// Modo claro/oscuro y acceso a Administración en todos los menús
document.documentElement.dataset.modo = localStorage.getItem('nexo-modo') || 'claro';
document.addEventListener('DOMContentLoaded', () => {
    if (document.querySelector('.barranav')) return;
    const boton = document.createElement('button');
    boton.id = 'modo';
    boton.className = 'pill';
    const pintar = () => boton.textContent = document.documentElement.dataset.modo === 'claro' ? '🌙 Oscuro' : '☀️ Claro';
    boton.onclick = () => {
        const nuevo = document.documentElement.dataset.modo === 'claro' ? 'oscuro' : 'claro';
        document.documentElement.dataset.modo = nuevo;
        localStorage.setItem('nexo-modo', nuevo);
        pintar();
    };
    pintar();
    document.body.append(boton);

    const salir = document.querySelector('aside .boton-volver');
    if (salir && localStorage.getItem('nexo-cargo') === 'administrador' && !document.querySelector('aside a[href="admin.html"]')) {
        const li = document.createElement('li');
        li.innerHTML = '<a class="boton-menu" href="admin.html"><i class="bi bi-graph-up"></i>Administración</a>';
        salir.closest('li').before(li);
    }
});

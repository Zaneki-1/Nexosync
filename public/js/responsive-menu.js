// js/responsive-menu.js
// Maneja el botón de hamburguesa (#open-menu) que aparece en modo celular.
// Se incluye igual en todas las páginas que tienen menú lateral (aside);
// si una página no tiene esos elementos, simplemente no hace nada.

document.addEventListener('DOMContentLoaded', () => {
    const aside     = document.querySelector('aside');
    const btnAbrir  = document.getElementById('open-menu');

    if (!aside || !btnAbrir) return; // esta página no tiene menú lateral

    // Abrir / cerrar al tocar el botón de hamburguesa
    btnAbrir.addEventListener('click', (e) => {
        e.stopPropagation(); // para que el clic no se confunda con "afuera del menú"
        aside.classList.toggle('aside-visible');
    });

    // Si el menú está abierto y tocas afuera de él, se cierra solo
    document.addEventListener('click', (e) => {
        const clickDentroDelMenu = aside.contains(e.target);
        const clickEnBotonAbrir  = btnAbrir.contains(e.target);

        if (aside.classList.contains('aside-visible') && !clickDentroDelMenu && !clickEnBotonAbrir) {
            aside.classList.remove('aside-visible');
        }
    });

    // Si tocas una opción del menú (para ir a otra sección), se cierra solo
    // así no toca cerrarlo a mano cada vez que navegas
    aside.querySelectorAll('.boton-menu').forEach(boton => {
        boton.addEventListener('click', () => {
            aside.classList.remove('aside-visible');
        });
    });
});
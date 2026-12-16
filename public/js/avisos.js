// Reemplaza las ventanas alert() por avisos con el estilo de Nexosync
(() => {
    const mostrar = texto => {
        let caja = document.getElementById('avisos');
        if (!caja) { caja = document.createElement('div'); caja.id = 'avisos'; caja.setAttribute('role', 'status'); document.body.append(caja); }
        const aviso = document.createElement('div');
        aviso.className = 'aviso';
        aviso.textContent = texto;
        caja.append(aviso);
        setTimeout(() => aviso.remove(), 4500);
    };
    window.alert = texto => {
        // Si la página cambia enseguida, el aviso se muestra en la siguiente
        sessionStorage.setItem('nexo-aviso', texto);
        setTimeout(() => sessionStorage.removeItem('nexo-aviso'), 600);
        mostrar(texto);
    };
    document.addEventListener('DOMContentLoaded', () => {
        const pendiente = sessionStorage.getItem('nexo-aviso');
        if (pendiente) { sessionStorage.removeItem('nexo-aviso'); mostrar(pendiente); }
    });
})();

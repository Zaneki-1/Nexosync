// Configuración común: URL del servidor, sesión y permisos de cada página
var API_URL = ['localhost', '127.0.0.1'].includes(location.hostname) ? '' : 'https://nexosync-backend.onrender.com';

(() => {
    const pagina = location.pathname.split('/').pop().replace('.html', '');
    if (pagina === 'inicio') localStorage.removeItem('nexo-token');

    const token = localStorage.getItem('nexo-token');
    const cargo = localStorage.getItem('nexo-cargo');
    const PERMISOS = { principal: ['mesero', 'cajero', 'cocinero'], clientes: ['cajero'], cajero: ['cajero'],
        mesero: ['mesero'], pedido: ['mesero'], factura: ['mesero'], cocinero: ['cocinero'],
        home: [], mesas: [], registrarse: [], admin: [], gestion: [] };

    if (PERMISOS[pagina]) {
        if (!token) location.replace('inicio.html');
        else if (cargo !== 'administrador' && !PERMISOS[pagina].includes(cargo)) location.replace('principal.html');
    }

    const original = window.fetch.bind(window);
    window.fetch = async (url, opciones = {}) => {
        const esApi = pagina !== 'inicio' && String(url).startsWith(API_URL + '/');
        if (esApi) opciones = { ...opciones, headers: { ...opciones.headers, Authorization: `Bearer ${token}` } };
        const res = await original(url, opciones);
        if (esApi && res.status === 401) location.replace('inicio.html');
        return res;
    };

    // Para quien no es administrador, "Salir" cierra la sesión
    document.addEventListener('DOMContentLoaded', () => {
        if (cargo !== 'administrador') {
            document.querySelectorAll('a[href="principal.html"]').forEach(a => a.href = 'inicio.html');
        }
    });
})();

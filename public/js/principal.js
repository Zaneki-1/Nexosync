const RUTAS = { admin: 'home.html', cajero: 'cajero.html', mesero: 'mesero.html', cocinero: 'cocinero.html' };
const cargo = localStorage.getItem('nexo-cargo');
if (cargo !== 'administrador') location.replace(RUTAS[cargo] || 'inicio.html');

let rolActivo = 'admin';
const botones = document.querySelectorAll('.boton-categoria');
botones.forEach(boton => boton.addEventListener('click', () => {
    botones.forEach(b => b.classList.remove('active'));
    boton.classList.add('active');
    rolActivo = boton.id;
    document.querySelector('.titulo-principal').innerText = boton.innerText.trim();
}));

document.getElementById('btn-entrar').addEventListener('click', () => {
    localStorage.setItem('nexo-rol', rolActivo);
    location.href = RUTAS[rolActivo];
});

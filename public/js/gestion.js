const CAMPOS = {
    empleados: ['nombre', 'apellido', 'cargo', 'usuario', 'clave'],
    productos: ['nombre', 'descripcion', 'precio', 'categoria', 'imagen']
};
const OPCIONES = { cargo: ['Administrador', 'Cajero', 'Mesero', 'Cocinero'], categoria: ['Entradas', 'Platos Fuertes', 'Bebidas', 'Postres'] };
const form = document.getElementById('formulario'), lista = document.getElementById('lista');
let tipo = 'empleados', actual = null;

function editar(item) {
    actual = item;
    form.innerHTML = `<h2>${item ? 'Editar' : 'Nuevo'}</h2>` + CAMPOS[tipo].map(c => OPCIONES[c]
        ? `<p>${c}<br><select name="${c}">${OPCIONES[c].map(o => `<option>${o}</option>`).join('')}</select></p>`
        : `<p>${c}<input name="${c}" type="${c === 'clave' ? 'password' : c === 'precio' ? 'number' : 'text'}"></p>`).join('') +
        `<p><label><input type="checkbox" name="activo" style="width:auto"> ${tipo === 'empleados' ? 'Activo' : 'Disponible'}</label></p>
         <button>Guardar</button> <button type="button" id="nuevo">Limpiar</button>`;
    CAMPOS[tipo].forEach(c => { if (item && c !== 'clave') form.elements[c].value = item[c] ?? ''; });
    form.elements.activo.checked = item ? !!item.activo : true;
    document.getElementById('nuevo').onclick = () => editar(null);
}
async function cargar() {
    const datos = await (await fetch(`${API_URL}/api/admin/${tipo}`)).json();
    lista.innerHTML = '';
    datos.forEach(d => {
        const fila = lista.insertRow();
        fila.insertCell().textContent = `${d.nombre} ${d.apellido || ''}`;
        fila.insertCell().textContent = d.cargo || '$' + Number(d.precio).toLocaleString('es-CO');
        fila.insertCell().textContent = d.activo ? '✅' : '⛔';
        fila.style.cursor = 'pointer';
        fila.onclick = () => editar(d);
    });
}
form.onsubmit = async e => {
    e.preventDefault();
    const cuerpo = Object.fromEntries(new FormData(form));
    cuerpo.activo = form.elements.activo.checked;
    const res = await fetch(`${API_URL}/api/admin/${tipo}${actual ? '/' + actual.id : ''}`,
        { method: actual ? 'PUT' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) });
    if (!res.ok) return alert((await res.json()).error);
    editar(null);
    cargar();
};
document.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { tipo = b.dataset.t; editar(null); cargar(); });
editar(null);
cargar();

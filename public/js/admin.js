const $ = id => document.getElementById(id);
const pesos = n => '$' + Number(n).toLocaleString('es-CO');
const limpio = t => String(t).replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
const dia = (d = new Date()) => d.toLocaleDateString('en-CA', { timeZone: 'America/Bogota' });
let periodo = 'hoy', datos = null;

async function api(ruta, cuerpo) {
    const res = await fetch(`${API_URL}/api/admin/${ruta}`, cuerpo &&
        { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) });
    const json = await res.json();
    if (!res.ok) throw new Error(json.error);
    return json;
}
function tabla(id, filas) {
    $(id).innerHTML = filas.map(f => `<tr>${f.map(c => `<td>${limpio(c)}</td>`).join('')}</tr>`).join('')
        || '<tr><td>Sin datos en este periodo</td></tr>';
}
async function cargar() {
    const hoy = dia();
    let desde = hoy;
    if (periodo === 'semana') desde = dia(new Date(Date.now() - 6 * 864e5));
    if (periodo === 'mes') desde = hoy.slice(0, 8) + '01';
    $('rango').textContent = `${desde} a ${hoy}`;
    try { datos = await api(`resumen?desde=${desde}&hasta=${hoy}`); }
    catch (e) { return alert(e.message); }

    const suma = (lista, campo) => lista.reduce((t, x) => t + Number(x[campo]), 0);
    const ventas = suma(datos.facturas, 'total'), gastos = suma(datos.gastos, 'valor');
    $('cifras').innerHTML = [
        ['Ventas', pesos(ventas)], ['Gastos', pesos(gastos)], ['Ganancia estimada', pesos(ventas - gastos)],
        ['Facturas', datos.facturas.length],
        ['Calificación', (() => { const c = datos.facturas.filter(f => f.calificacion); return c.length ? (suma(c, 'calificacion') / c.length).toFixed(1) + ' / 5' : '—'; })()], ['Ticket promedio', pesos(Math.round(ventas / (datos.facturas.length || 1)))],
        ['Pedidos cancelados', `${datos.cancelados.cantidad} (${pesos(datos.cancelados.total)})`]
    ].map(([t, v]) => `<div class="tarjeta">${t}<div class="cifra">${v}</div></div>`).join('');

    const metodos = {};
    datos.facturas.forEach(f => metodos[f.metodo] = (metodos[f.metodo] || 0) + Number(f.total));
    tabla('metodos', Object.entries(metodos).map(([m, v]) => [m, pesos(v)]));
    tabla('platos', datos.platos.map(p => [p.nombre, `x${p.cantidad}`, pesos(p.total)]));
    tabla('meseros', datos.meseros.map(m => [m.nombre, `${m.cantidad} fact.`, pesos(m.total)]));
    tabla('gastos', datos.gastos.map(g => [g.concepto, g.fecha, pesos(g.valor)]));
}
document.querySelectorAll('[data-p]').forEach(b => b.onclick = () => { periodo = b.dataset.p; cargar(); });
$('g-guardar').onclick = async () => {
    try {
        await api('gastos', { fecha: dia(), concepto: $('g-concepto').value.trim(), valor: $('g-valor').value });
        $('g-concepto').value = $('g-valor').value = '';
        cargar();
    } catch (e) { alert(e.message); }
};
$('c-guardar').onclick = async () => {
    try {
        const r = await api('cierre', { fecha: dia(), contado: $('c-contado').value, observacion: $('c-obs').value });
        $('c-resultado').textContent = `Ventas en efectivo: ${pesos(r.esperado)}. Diferencia: ${pesos(r.diferencia)}`;
    } catch (e) { alert(e.message); }
};
$('exportar').onclick = () => {
    if (!datos) return;
    const filas = [['Factura', 'Fecha', 'Mesa', 'Método', 'Total'],
        ...datos.facturas.map(f => [f.id, f.fecha, f.mesa, f.metodo, Math.round(f.total)])];
    const enlace = document.createElement('a');
    enlace.href = URL.createObjectURL(new Blob(['\ufeff' + filas.map(f => f.join(';')).join('\n')], { type: 'text/csv' }));
    enlace.download = `ventas-${dia()}.csv`;
    enlace.click();
};
cargar();

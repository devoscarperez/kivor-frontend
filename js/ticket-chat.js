// Ticket Chat — listado de atenciones (ticket_professional_customer)
// estilo lista de WhatsApp. Reutiliza exactamente los mismos
// endpoints que ya usa ticketm.js (GET /ticket y
// GET /ticket/{id}/professionals): no se agrega backend nuevo.

const DIAS_SEMANA_CHAT = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];

const MESES_CHAT = {
    "ene": 0, "enero": 0,
    "feb": 1, "febrero": 1,
    "mar": 2, "marzo": 2,
    "abr": 3, "abril": 3,
    "may": 4, "mayo": 4,
    "jun": 5, "junio": 5,
    "jul": 6, "julio": 6,
    "ago": 7, "agosto": 7,
    "sep": 8, "sept": 8, "septiembre": 8,
    "oct": 9, "octubre": 9,
    "nov": 10, "noviembre": 10,
    "dic": 11, "diciembre": 11,
};

// Mismo agrupamiento y traducción que ya usa ticketm.js -no se
// inventa un lenguaje visual nuevo, se reutiliza el existente.
// Completed/Approved/Finished quedan en "neutral" (gris) a propósito:
// su color semántico sigue sin definirse en el resto de KIVOR.
const STATUS_GRUPO_CHAT = {
    "Inactive": "error",
    "Assigned": "warning",
    "Started": "info",
    "Canceled": "error",
    "Unserved": "error",
};

const STATUS_ES_CHAT = {
    "Inactive": "Inactivo",
    "Assigned": "Asignado",
    "Started": "Iniciado",
    "Completed": "Completado",
    "Approved": "Aprobado",
    "Finished": "Finalizado",
    "Canceled": "Cancelado",
    "Unserved": "Sin servicio",
};

const CHAT_KEY_CRITERIO = "ticketchat_criterio";

function authHeadersChat() {
    const t = sessionStorage.getItem("access_token");
    return { "Authorization": `Bearer ${t}` };
}

function escapeHtmlChat(valor) {
    if (valor === null || valor === undefined) return "";
    return String(valor)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

function quitarAcentos(texto) {
    const marcasCombinantes = new RegExp("[\\u0300-\\u036f]", "g");
    return texto.normalize("NFD").replace(marcasCombinantes, "");
}

function fechaLocalISOChat(fecha) {
    const anio = fecha.getFullYear();
    const mes = String(fecha.getMonth() + 1).padStart(2, "0");
    const dia = String(fecha.getDate()).padStart(2, "0");
    return `${anio}-${mes}-${dia}`;
}

function hoyISOChat() {
    return fechaLocalISOChat(new Date());
}

function formatearHoraChat(valor) {
    if (!valor) return "-";
    const fecha = new Date(valor);
    if (isNaN(fecha.getTime())) return "-";
    return fecha.toLocaleTimeString("es-CL", { hour: "2-digit", minute: "2-digit", hour12: false });
}

function formatearFechaCortaChat(valor) {
    if (!valor) return "-";
    const fecha = new Date(valor);
    if (isNaN(fecha.getTime())) return "-";

    const dia = String(fecha.getDate()).padStart(2, "0");
    const mes = String(fecha.getMonth() + 1).padStart(2, "0");
    const anio = String(fecha.getFullYear()).slice(-2);
    return `${dia}.${mes}.${anio}`;
}

function formatearFechaHoraChat(valor) {
    if (!valor) return "-";
    return `${formatearFechaCortaChat(valor)} - ${formatearHoraChat(valor)}`;
}

// Devuelve la fecha del día de semana nombrado DENTRO de la semana
// calendario (lunes a domingo) que contiene a hoy -no el próximo día
// cronológico. Así "miércoles" un jueves da el miércoles de ESTA
// semana (hacia atrás), tal como pide la especificación; si el
// nombre coincide con el día de hoy, el resultado es hoy mismo.
function fechaDeDiaSemanaEnEstaSemana(nombreDia) {
    const idx = DIAS_SEMANA_CHAT.indexOf(nombreDia);
    if (idx === -1) return null;

    const hoy = new Date();
    const hoyIdx = hoy.getDay();
    const diffHastaLunes = hoyIdx === 0 ? -6 : 1 - hoyIdx;
    const lunes = new Date(hoy);
    lunes.setDate(hoy.getDate() + diffHastaLunes);

    const idxDesdeLunes = idx === 0 ? 6 : idx - 1;
    const resultado = new Date(lunes);
    resultado.setDate(lunes.getDate() + idxDesdeLunes);
    return resultado;
}

// Separa un posible token de fecha del resto del texto escrito (el
// resto se usa como filtro libre de clienta/profesional/estado).
// Acotado a los formatos que describe la especificación: hoy/ayer/
// mañana, nombre de día de semana, dd/mm y "dd mmm" -no es un parser
// de lenguaje libre.
function interpretarBusqueda(texto) {
    const crudo = (texto || "").trim();
    const normalizado = quitarAcentos(crudo.toLowerCase());
    const hoy = new Date();
    const diasNormalizados = DIAS_SEMANA_CHAT.map(quitarAcentos);

    const intentos = [
        { regex: /\bhoy\b/, resolver: () => hoy },
        { regex: /\bayer\b/, resolver: () => { const d = new Date(hoy); d.setDate(d.getDate() - 1); return d; } },
        { regex: /\bmanana\b/, resolver: () => { const d = new Date(hoy); d.setDate(d.getDate() + 1); return d; } },
        {
            regex: new RegExp(`\\b(${diasNormalizados.join("|")})\\b`),
            resolver: (match) => fechaDeDiaSemanaEnEstaSemana(DIAS_SEMANA_CHAT[diasNormalizados.indexOf(match[1])]),
        },
        {
            // dd/mm o dd-mm, año actual
            regex: /\b(\d{1,2})[\/\-](\d{1,2})\b/,
            resolver: (match) => {
                const d = new Date(hoy.getFullYear(), Number(match[2]) - 1, Number(match[1]));
                return isNaN(d.getTime()) ? null : d;
            },
        },
        {
            // "14 dic" / "14 de diciembre", año actual
            regex: new RegExp(`\\b(\\d{1,2})\\s+(?:de\\s+)?(${Object.keys(MESES_CHAT).join("|")})\\b`),
            resolver: (match) => {
                const d = new Date(hoy.getFullYear(), MESES_CHAT[match[2]], Number(match[1]));
                return isNaN(d.getTime()) ? null : d;
            },
        },
    ];

    for (const intento of intentos) {
        const match = normalizado.match(intento.regex);
        if (!match) continue;

        const fecha = intento.resolver(match);
        if (!fecha || isNaN(fecha.getTime())) continue;

        const textoLibre = crudo.replace(new RegExp(match[0], "i"), "").trim();
        return { fecha: fechaLocalISOChat(fecha), textoLibre };
    }

    return { fecha: null, textoLibre: crudo };
}

// El criterio (rango de fecha + texto libre) persiste hasta que el
// usuario lo reemplace: la fecha solo cambia cuando se reconoce un
// nuevo token de fecha en lo escrito; si no, se sigue filtrando
// dentro del último rango ya establecido.
function cargarCriterioGuardado() {
    try {
        const guardado = sessionStorage.getItem(CHAT_KEY_CRITERIO);
        if (guardado) return JSON.parse(guardado);
    } catch { /* usar default */ }
    return { desde: hoyISOChat(), hasta: hoyISOChat(), texto: "" };
}

function guardarCriterio(criterio) {
    sessionStorage.setItem(CHAT_KEY_CRITERIO, JSON.stringify(criterio));
}

async function cargarFilas(desde, hasta) {
    const params = new URLSearchParams();
    params.append("date_from", desde);
    params.append("date_to", hasta);
    params.append("order", "asc");
    params.append("date_field", "booking");

    const response = await fetch(`${API_BASE}/ticket?${params.toString()}`, {
        headers: authHeadersChat()
    });

    if (response.status === 401) {
        window.location.href = "login.html";
        return [];
    }

    const tickets = await response.json();
    if (!response.ok || !Array.isArray(tickets)) {
        throw new Error(tickets?.detail || "Respuesta inesperada del servidor.");
    }

    const porTicket = await Promise.all(tickets.map(async (t) => {
        if (!t.professional_count) return [];

        const resp = await fetch(`${API_BASE}/ticket/${t.ticket_id}/professionals`, {
            headers: authHeadersChat()
        });
        if (!resp.ok) return [];

        const profesionales = await resp.json();
        const filas = [];
        (profesionales || []).forEach(p => {
            const nombreProfesional = p.professional_name || p.professional_nickname || "Sin nombre";
            (p.customers || []).forEach(c => {
                filas.push({
                    ticketId: t.ticket_id,
                    fecha: c.ticket_professional_customer_booking_date,
                    clienta: c.customer_full_name || c.customer_nickname || "Sin clienta",
                    profesional: nombreProfesional,
                    estado: c.ticket_professional_customer_status,
                    familia: c.ticket_professional_customer_family,
                });
            });
        });
        return filas;
    }));

    // El filtro de fecha anterior solo decide qué TICKETS consultar
    // (un ticket entra a la lista si su cabecera o alguna de sus
    // atenciones cae en el rango -ver el fix de date_field=booking en
    // el backend); pero un ticket puede tener atenciones en varios
    // días distintos. Sin este filtro, se mostraban TODAS las
    // atenciones de esos tickets, no solo las del rango pedido.
    return porTicket.flat()
        .filter(f => fechaEnRangoChat(f.fecha, desde, hasta))
        .sort((a, b) => new Date(a.fecha) - new Date(b.fecha));
}

function fechaEnRangoChat(valor, desde, hasta) {
    if (!valor) return false;
    const fecha = new Date(valor);
    if (isNaN(fecha.getTime())) return false;

    const iso = fechaLocalISOChat(fecha);
    return iso >= desde && iso <= hasta;
}

function filasFiltradasPorTexto(filas, textoLibre) {
    const termino = quitarAcentos((textoLibre || "").trim().toLowerCase());
    if (!termino) return filas;

    return filas.filter(f => {
        const estadoTexto = STATUS_ES_CHAT[f.estado] || f.estado || "";
        const campos = [f.clienta, f.profesional, estadoTexto].map(v => quitarAcentos(String(v).toLowerCase()));
        return campos.some(c => c.includes(termino));
    });
}

function construirFilaHTML(fila) {
    const grupo = STATUS_GRUPO_CHAT[fila.estado] || "neutral";
    const textoEstado = STATUS_ES_CHAT[fila.estado] || fila.estado || "";
    const letraEstado = textoEstado.charAt(0).toUpperCase();
    const fechaAtributo = fila.fecha ? fechaLocalISOChat(new Date(fila.fecha)) : "";

    return `
        <div class="chat-fila" data-ticket-id="${fila.ticketId}" data-fecha="${fechaAtributo}">
            <span class="chat-avatar grupo-${grupo}" title="${escapeHtmlChat(textoEstado)}">${escapeHtmlChat(letraEstado)}</span>
            <div class="chat-info">
                <div class="chat-linea1">${escapeHtmlChat(fila.clienta)}</div>
                <div class="chat-linea2">
                    <span class="chat-profesional">${escapeHtmlChat(fila.profesional)}</span>
                    <span class="chat-familia">${escapeHtmlChat(fila.familia)}</span>
                    <span class="chat-hora">${formatearFechaHoraChat(fila.fecha)}</span>
                </div>
            </div>
        </div>
    `;
}

function renderFilas(filas) {
    const lista = document.getElementById("chatLista");

    if (!filas.length) {
        lista.innerHTML = `<div class="chat-vacio">No hay atenciones para los criterios buscados.</div>`;
        return;
    }

    lista.innerHTML = filas.map(construirFilaHTML).join("");
}

async function ejecutarBusqueda(criterio) {
    const lista = document.getElementById("chatLista");
    lista.innerHTML = `<div class="chat-vacio">Cargando...</div>`;

    try {
        const filas = await cargarFilas(criterio.desde, criterio.hasta);
        renderFilas(filasFiltradasPorTexto(filas, criterio.texto));
    } catch (error) {
        console.error("Error cargando atenciones:", error);
        lista.innerHTML = `<div class="chat-vacio">No se pudo cargar la lista. Intenta de nuevo.</div>`;
    }
}

let estadoFiltro = cargarCriterioGuardado();
let busquedaDebounce = null;

function inicializarBuscador() {
    const input = document.getElementById("chatBuscador");
    input.value = estadoFiltro.texto || "";

    input.addEventListener("input", () => {
        clearTimeout(busquedaDebounce);
        busquedaDebounce = setTimeout(() => {
            const interpretado = interpretarBusqueda(input.value);

            if (interpretado.fecha) {
                estadoFiltro.desde = interpretado.fecha;
                estadoFiltro.hasta = interpretado.fecha;
            }
            estadoFiltro.texto = interpretado.textoLibre;

            guardarCriterio(estadoFiltro);
            ejecutarBusqueda(estadoFiltro);
        }, 300);
    });
}

function inicializarClicFila() {
    document.getElementById("chatLista").addEventListener("click", (e) => {
        const fila = e.target.closest(".chat-fila");
        if (!fila) return;

        const ticketId = fila.dataset.ticketId;
        if (!ticketId) return;

        const params = new URLSearchParams();
        params.append("ticket_id", ticketId);
        if (fila.dataset.fecha) params.append("fecha", fila.dataset.fecha);

        window.location.href = `ticketm.html?${params.toString()}`;
    });
}

inicializarBuscador();
inicializarClicFila();
ejecutarBusqueda(estadoFiltro);

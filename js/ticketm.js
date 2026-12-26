// Ticket Mágico — Etapa 1: un ticket por pantalla, solo lectura + navegación.
// Sin cajones secretos todavía (eso viene en la próxima etapa).

const DIAS_SEMANA_M = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];

// Mismo agrupamiento de color que ya usa ticket.js (grupoStatus). Started/
// Completed/Approved/Finished quedan en "neutral" hasta que se defina su
// semántica/color en el resto de la app — no se inventa aquí. Canceled
// reusa "error", mismo criterio que ticket.js.
const STATUS_GRUPO_M = {
    "Inactive": "error",
    "Assigned": "warning",
    "Started": "info",
    "Canceled": "error",
    "Unserved": "error",
};

const STATUS_ES = {
    "Inactive": "Inactivo",
    "Assigned": "Asignado",
    "Started": "Iniciado",
    "Completed": "Completado",
    "Approved": "Aprobado",
    "Finished": "Finalizado",
    "Canceled": "Cancelado",
    "Unserved": "Sin servicio",
};

let ticketsDelDia = [];
let indiceActual = 0;

// Filtros: por defecto, "hoy" y todos los status. Se guardan en
// sessionStorage para que un F5 o un pull-to-refresh del navegador
// (ambos recargan la página desde cero) no los reinicie -solo el
// botón ⟳ los reinicia explícitamente a los valores por defecto.
const FILTROM_KEY_DESDE = "ticketm_filtro_desde";
const FILTROM_KEY_HASTA = "ticketm_filtro_hasta";
const FILTROM_KEY_STATUS = "ticketm_filtro_status";

let filtroDesde = null;
let filtroHasta = null;
let filtroStatus = [];

function cargarFiltrosGuardadosM() {
    filtroDesde = sessionStorage.getItem(FILTROM_KEY_DESDE) || hoyISOM();
    filtroHasta = sessionStorage.getItem(FILTROM_KEY_HASTA) || hoyISOM();

    try {
        const statusGuardado = sessionStorage.getItem(FILTROM_KEY_STATUS);
        filtroStatus = statusGuardado ? JSON.parse(statusGuardado) : [];
    } catch {
        filtroStatus = [];
    }
}

function guardarFiltrosM() {
    sessionStorage.setItem(FILTROM_KEY_DESDE, filtroDesde);
    sessionStorage.setItem(FILTROM_KEY_HASTA, filtroHasta);
    sessionStorage.setItem(FILTROM_KEY_STATUS, JSON.stringify(filtroStatus));
}

function authHeadersM() {
    const t = sessionStorage.getItem("access_token");
    return { "Authorization": `Bearer ${t}` };
}

function escapeHtmlM(valor) {
    if (valor === null || valor === undefined) return "";
    return String(valor)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

function formatearFechaM(valor) {
    if (!valor) return "-";
    const fecha = new Date(valor);
    if (isNaN(fecha.getTime())) return "-";
    return fecha.toLocaleString("es-CL", { dateStyle: "short", timeStyle: "short", hour12: false });
}

function formatearMontoM(valor) {
    return `$${Number(valor || 0).toLocaleString("es-CL")}`;
}

function tiempoTranscurridoM(valor) {
    if (!valor) return "-";
    const inicio = new Date(valor).getTime();
    if (isNaN(inicio)) return "-";

    const diffMin = Math.floor((Date.now() - inicio) / 60000);
    if (diffMin < 1) return "recién";
    if (diffMin < 60) return `${diffMin} min`;

    const diffH = Math.floor(diffMin / 60);
    if (diffH < 24) return `${diffH} h`;

    const diffD = Math.floor(diffH / 24);
    return `${diffD} d`;
}

function fechaLocalISOM(fecha) {
    const anio = fecha.getFullYear();
    const mes = String(fecha.getMonth() + 1).padStart(2, "0");
    const dia = String(fecha.getDate()).padStart(2, "0");
    return `${anio}-${mes}-${dia}`;
}

function actualizarFechaCabeceraM() {
    const hoy = new Date();
    const dia = DIAS_SEMANA_M[hoy.getDay()];
    const diaCapitalizado = dia.charAt(0).toUpperCase() + dia.slice(1);
    const fechaTexto = hoy.toLocaleDateString("es-CL", { day: "2-digit", month: "long", year: "numeric" });
    document.getElementById("ticketmFecha").textContent = `${diaCapitalizado}, ${fechaTexto}`;
}

function hoyISOM() {
    return fechaLocalISOM(new Date());
}

function filtrosSonPorDefecto() {
    return filtroDesde === hoyISOM() && filtroHasta === hoyISOM() && filtroStatus.length === 0;
}

function actualizarHuellaFiltros() {
    document.getElementById("btnFiltros").classList.toggle("ticketm-filtro-activo", !filtrosSonPorDefecto());
}

// Si se llega desde otra pantalla (ej. ticket-chat.html) con un
// ticket puntual en mente, el filtro de fecha se ajusta para
// garantizar que ese ticket aparezca en la carga; el salto a su
// posición ocurre después, una vez cargada la lista (ver el final de
// este archivo, donde se resuelve cargarTicketsDelDia()).
function leerTicketObjetivoURL() {
    const params = new URLSearchParams(window.location.search);
    const ticketId = params.get("ticket_id");
    const fecha = params.get("fecha");
    return ticketId ? { ticketId, fecha } : null;
}

function aplicarParametrosURLSiCorresponde() {
    const objetivo = leerTicketObjetivoURL();
    if (!objetivo || !objetivo.fecha) return;

    filtroDesde = objetivo.fecha;
    filtroHasta = objetivo.fecha;
    filtroStatus = [];
    guardarFiltrosM();
}

async function cargarTicketsDelDia() {
    if (filtroDesde === null) filtroDesde = hoyISOM();
    if (filtroHasta === null) filtroHasta = hoyISOM();

    const params = new URLSearchParams();
    params.append("date_from", filtroDesde);
    params.append("date_to", filtroHasta);
    filtroStatus.forEach(s => params.append("status", s));
    params.append("order", "asc");
    params.append("date_field", "booking");

    try {
        const response = await fetch(`${API_BASE}/ticket?${params.toString()}`, {
            headers: authHeadersM()
        });

        if (response.status === 401) {
            window.location.href = "login.html";
            return;
        }

        const tickets = await response.json();

        if (!response.ok || !Array.isArray(tickets)) {
            throw new Error(tickets?.detail || "Respuesta inesperada del servidor.");
        }

        ticketsDelDia = tickets;
        indiceActual = 0;
        renderActual();
        actualizarHuellaFiltros();

    } catch (error) {
        console.error("Error cargando tickets:", error);
        document.getElementById("ticketmSlot").innerHTML =
            `<div class="ticketm-vacio">No se pudo cargar el ticket. Intenta actualizar.</div>`;
    }
}

function numeroTicketPadded(ticketId) {
    return String(ticketId).padStart(5, "0");
}

// Orden en que se cicla el status al arrastrar verticalmente el
// talón izquierdo (abrir el cajón con doble tap, arrastrar, tap de
// nuevo para cerrar). Mismo orden que ya usan los filtros
// (TODOS_LOS_STATUS en ticket.js). El cierre del cajón sí persiste de
// verdad contra el backend (ver cerrarCajonStatus -> guardarStatusM),
// no es solo visual. Canceled queda al final: se llega arrastrando
// hasta el fondo, mismo mecanismo que cualquier otro estado, sin botón
// aparte.
const ORDEN_STATUS = ["Inactive", "Assigned", "Started", "Completed", "Approved", "Finished", "Canceled"];

function construirTicketHTML(t, contador) {
    const nombreClienta = escapeHtmlM(t.customer_full_name || t.customer_nickname || "Sin asignar");
    const grupo = STATUS_GRUPO_M[t.ticket_status] || "neutral";
    const statusTexto = STATUS_ES[t.ticket_status] || t.ticket_status;
    const numero = numeroTicketPadded(t.ticket_id);

    return `
        <div class="ticket" aria-label="Ticket número ${numero} de ${nombreClienta}">
            <span class="cut cut-l cut-top"></span>
            <span class="cut cut-l cut-bottom"></span>
            <span class="cut cut-r cut-top"></span>
            <span class="cut cut-r cut-bottom"></span>
            <div class="stub-status grupo-${grupo}" id="stubStatus" data-status="${escapeHtmlM(t.ticket_status)}">
                <span class="status-vertical">${escapeHtmlM(statusTexto)}</span>
            </div>
            <div class="stub"><span class="number">${numero}</span></div>
            <div class="ticket-flip-stage">
                <div class="ticket-flip" id="ticketFlip">
                    <div class="cara cara-frente">
                        <div class="name-wrap" id="nameWrap" data-nombre-real="${escapeHtmlM(t.customer_full_name || t.customer_nickname || "")}">
                            <h1 class="name" id="nombreTitular">${nombreClienta}</h1>
                            <div class="nombre-buscador" id="nombreBuscador">
                                <input type="text" class="nombre-buscador-input" id="nombreBuscadorInput" placeholder="Buscar clienta por nombre...">
                                <div class="nombre-buscador-resultados" id="nombreBuscadorResultados"></div>
                            </div>
                            <span class="atenciones-contador" id="atencionesContador"></span>
                        </div>
                        <div class="frame">
                            <div class="main">
                                <div class="rule"></div>
                                <div class="details">
                                    <div class="atenciones-lista" id="atencionesLista"><div class="ficha-vacio">—</div></div>
                                </div>
                                <div class="rule"></div>
                                <div class="ticket-footer">
                                    <span class="abono-footer" id="abonoFooter" data-monto="${Number(t.ticket_booking_deposit || 0)}">
                                        <span class="label">Abono</span>
                                        <strong class="abono-monto">${formatearMontoM(t.ticket_booking_deposit)}</strong>
                                        <input class="abono-input" id="abonoInput" type="number" inputmode="numeric" min="0" max="99999" step="1">
                                    </span>
                                    <span class="antiguedad">${tiempoTranscurridoM(t.primera_atencion || t.ticket_created_at)}</span>
                                    <!-- Cre/Act deshabilitado por ahora, no hace falta mostrarlo:
                                    <span class="ticket-fechas">Cre: ${formatearFechaM(t.ticket_created_at)} · Act: ${formatearFechaM(t.ticket_updated_at)}</span>
                                    -->
                                    <span class="ticket-contador">${contador}</span>
                                </div>
                            </div>
                        </div>
                    </div>
                    <div class="cara cara-dorso" id="caraDorso">
                        <div class="dorso-lista" id="dorsoLista"></div>
                        <div class="dorso-agregar">
                            <button type="button" class="dorso-agregar-toggle" id="dorsoAgregarToggle">+ Agregar atención</button>
                        </div>
                    </div>
                </div>
            </div>
            <div class="ticket-ingreso" id="ticketIngreso" hidden>
                <div class="ticket-ingreso-titulo">+ Agregar atención</div>
                <div class="dorso-campo">
                    <span class="dorso-campo-label">Clienta</span>
                    <div id="dorsoClienteCampo">
                        <button type="button" class="dorso-usar-titular" id="dorsoUsarTitular">Usar titular</button>
                        <input type="text" class="dorso-buscador-input" id="dorsoClienteInput" placeholder="o buscar clienta...">
                        <div class="dorso-buscador-resultados" id="dorsoClienteResultados"></div>
                    </div>
                </div>
                <div class="dorso-campo">
                    <span class="dorso-campo-label">Profesional</span>
                    <div id="dorsoProfesionalCampo">
                        <input type="text" class="dorso-buscador-input" id="dorsoProfesionalInput" placeholder="Buscar profesional...">
                        <div class="dorso-buscador-resultados" id="dorsoProfesionalResultados"></div>
                    </div>
                </div>
                <div class="dorso-campo">
                    <span class="dorso-campo-label">Familia</span>
                    <select class="dorso-select" id="dorsoFamiliaSelect">
                        <option value="">Selecciona una familia...</option>
                    </select>
                </div>
                <div class="dorso-campo dorso-campo-fecha">
                    <input type="date" id="dorsoFechaInput">
                    <input type="time" id="dorsoHoraInput">
                </div>
                <button type="button" class="dorso-confirmar" id="dorsoConfirmarBtn" disabled>Confirmar</button>
            </div>
        </div>
    `;
}

// La "ficha de atención" (Clienta – Profesional – Fecha hora) vive en
// ticket_professional_customer, no en el endpoint de lista — por eso
// se pide aparte, por ticket, reutilizando el mismo endpoint que ya
// usa ticket-profesionales.html.
let atencionesActuales = [];
let indiceAtencionActual = 0;

function aplanarAtenciones(profesionales) {
    const atenciones = [];
    (profesionales || []).forEach(p => {
        const nombreProfesional = p.professional_name || p.professional_nickname || "Sin nombre";
        (p.customers || []).forEach(c => {
            atenciones.push({
                tpId: p.ticket_professional_id,
                tpcId: c.ticket_professional_customer_id,
                clienta: c.customer_full_name || c.customer_nickname || "Sin clienta",
                profesional: nombreProfesional,
                estado: c.ticket_professional_customer_status,
                fecha: c.ticket_professional_customer_booking_date,
                fechaFin: c.ticket_professional_customer_booking_end_date,
                cambiadoEl: c.ticket_professional_customer_changed_at,
                familia: c.ticket_professional_customer_family
            });
        });
    });

    // Orden cronológico por booking_date, del más antiguo al más
    // reciente. Las que no tienen fecha quedan al final, no rompen
    // el orden de las que sí tienen.
    atenciones.sort((a, b) => {
        if (!a.fecha && !b.fecha) return 0;
        if (!a.fecha) return 1;
        if (!b.fecha) return -1;
        return new Date(a.fecha) - new Date(b.fecha);
    });

    return atenciones;
}

async function cargarAtenciones(ticketId) {
    try {
        const response = await fetch(`${API_BASE}/ticket/${ticketId}/professionals`, {
            headers: authHeadersM()
        });

        if (response.status === 401) {
            window.location.href = "login.html";
            return;
        }

        const profesionales = await response.json();
        atencionesActuales = aplanarAtenciones(profesionales);
        indiceAtencionActual = 0;
        renderFicha();

    } catch (error) {
        console.error("Error cargando atenciones:", error);
    }
}

// Lista de hasta 3 atenciones relajadas, con scroll vertical si hay
// más -reemplaza el modelo de "una a la vez con arrastre horizontal".
// El contador junto al nombre de la titular indica la posición actual
// según qué fila esté más arriba del scroll, y el total, para saber
// si conviene seguir desplazándose.
function renderFicha() {
    const lista = document.getElementById("atencionesLista");
    const contador = document.getElementById("atencionesContador");
    if (!lista) return;

    if (!atencionesActuales.length) {
        lista.innerHTML = `<div class="ficha-vacio">—</div>`;
        // El contador siempre va en formato NN-NN, incluso en cero -se
        // pidió que nunca desaparezca, a diferencia de antes que
        // quedaba vacío cuando no había atenciones.
        if (contador) contador.textContent = "00-00";
        ajustarNumeroTicket();
        renderDorso();
        return;
    }

    lista.innerHTML = atencionesActuales.map(a => `
        <div class="ficha-atencion">
            <span class="ficha-clienta">${escapeHtmlM(a.clienta)}</span>
            <span class="ficha-sep">–</span>
            <span class="ficha-profesional">${escapeHtmlM(a.profesional)}</span>
            <span class="ficha-sep">–</span>
            <span class="ficha-fecha">${formatearFechaM(a.fecha)}</span>
        </div>
    `).join("");

    lista.addEventListener("scroll", actualizarContadorAtenciones, { passive: true });
    actualizarContadorAtenciones();
    ajustarNumeroTicket();
    renderDorso();
}

function actualizarContadorAtenciones() {
    const lista = document.getElementById("atencionesLista");
    const contador = document.getElementById("atencionesContador");
    if (!lista || !contador || !atencionesActuales.length) return;

    const filas = lista.querySelectorAll(".ficha-atencion");
    if (!filas.length) return;

    let indiceVisible = 0;
    filas.forEach((fila, i) => {
        if (fila.offsetTop <= lista.scrollTop + 4) indiceVisible = i;
    });

    const posicion = String(indiceVisible + 1).padStart(2, "0");
    const total = String(atencionesActuales.length).padStart(2, "0");
    contador.textContent = `${posicion}-${total}`;
}

function ajustarNumeroTicket() {
    const stub = document.querySelector(".ticket .stub");
    const numero = document.querySelector(".ticket .number");
    if (stub && numero) {
        // El número (siempre 5 dígitos) debe ocupar todo el alto del talón.
        const alto = stub.clientHeight;
        numero.style.fontSize = `${Math.floor(alto / 5.2)}px`;
    }

    // Mismo criterio para el status: llenar el alto del talón. El
    // divisor usa el largo real de la palabra (varía 8-10 letras según
    // el status) en vez de un valor fijo, para que nunca se corte.
    // 0.8 en vez de 1.04 = ~30% más grande, para que ocupe de verdad
    // su espacio en vez de quedar flotando.
    const stubStatus = document.querySelector(".ticket .stub-status");
    const statusTexto = document.querySelector(".ticket .status-vertical");
    if (stubStatus && statusTexto) {
        const altoStatus = stubStatus.clientHeight;
        const largo = statusTexto.textContent.length || 1;
        statusTexto.style.fontSize = `${Math.floor(altoStatus / (largo * 0.8))}px`;
    }
}

// Las dos caras del giro casi nunca miden lo mismo (el dorso tiene
// lista + formulario de agregar, el frente no) -con ambas en
// position:absolute (necesario para el 3D del giro) .ticket-flip no
// tiene alto propio a menos que se lo demos. Se mide el alto real de
// la cara que corresponda mostrar y se aplica como alto explícito,
// igual que el resto del ticket: nunca se recorta ni se superpone,
// solo que acá hace falta un empujón de JS porque position:absolute
// no participa del alto automático del padre. Tope de 70% del alto
// de pantalla -más allá de eso, scroll interno en vez de seguir
// creciendo.
function ajustarAltoGiro() {
    const flip = document.getElementById("ticketFlip");
    if (!flip) return;

    // El ingreso de atención es un overlay encima de .ticket-flip, no
    // una de sus caras -se mide por separado con scrollHeight (ese sí
    // refleja el contenido real aunque esté clipeado por inset:0,
    // justo lo que se necesita para que el ticket crezca si el
    // formulario no entra en el alto que tenía el dorso).
    const ingreso = document.getElementById("ticketIngreso");
    if (ingreso && !ingreso.hidden) {
        const maxAltoIngreso = window.innerHeight * 0.7;
        flip.style.height = `${Math.min(ingreso.scrollHeight, maxAltoIngreso)}px`;
        return;
    }

    const girado = flip.classList.contains("girado");
    const activa = girado ? flip.querySelector(".cara-dorso") : flip.querySelector(".cara-frente");
    if (!activa) return;

    let altoReal;
    if (girado) {
        // cara-dorso es position:absolute;inset:0 -eso ata su propio
        // alto al que .ticket-flip YA tenía (bottom:0 la estira hasta
        // igualar al padre sin importar cuánto necesite su contenido
        // real), así que medirla "tal cual" nunca refleja una
        // necesidad más chica, solo ve overflow si el contenido ya no
        // entra en lo que había antes -mismo principio que el bug de
        // margin-top:auto encontrado antes al construir el dorso,
        // en otra forma. Se suelta bottom un instante (deja solo
        // top:0) para que el contenido real determine el alto, se
        // mide con offsetHeight (incluye el borde propio de
        // cara-dorso, que es justo lo que .ticket-flip necesita para
        // no recortarla por esos 4px), y se restaura.
        const bottomPrevio = activa.style.bottom;
        activa.style.bottom = "auto";
        altoReal = activa.offsetHeight;
        activa.style.bottom = bottomPrevio;
    } else {
        altoReal = activa.offsetHeight;
    }

    const maxAlto = window.innerHeight * 0.7;
    flip.style.height = `${Math.min(altoReal, maxAlto)}px`;
}

function renderActual() {
    const slot = document.getElementById("ticketmSlot");

    if (!ticketsDelDia.length) {
        const mensaje = filtrosSonPorDefecto()
            ? "No hay tickets agendados para hoy."
            : "No hay tickets para los filtros seleccionados.";
        slot.innerHTML = `<div class="ticketm-vacio">${mensaje}</div>`;
        return;
    }

    const actual = ticketsDelDia[indiceActual];
    const posicion = String(indiceActual + 1).padStart(2, "0");
    const total = String(ticketsDelDia.length).padStart(2, "0");

    slot.innerHTML = construirTicketHTML(actual, `${posicion}-${total}`);
    ajustarNumeroTicket();
    ajustarAltoGiro();

    // El talón nuevo siempre nace cerrado -evita que quede un "abierto"
    // colgado si el usuario navega a otro ticket sin cerrar el cajón.
    statusAbierto = false;
    statusOriginal = null;
    ultimoTapStatus = 0;

    nombreAbierto = false;
    ultimoTapNombre = 0;
    ultimoTapAtenciones = 0;
    dorsoSeleccion = { clienteId: null, clienteNombre: "", profesionalId: null, profesionalNombre: "" };

    ingresoAbierto = false;

    atencionesActuales = [];
    indiceAtencionActual = 0;
    // renderFicha() siempre primero -deja el contador en 00-00 y la
    // ficha en "—" de inmediato. Si el ticket SÍ tiene profesionales,
    // cargarAtenciones() los trae después y vuelve a llamar renderFicha()
    // con los datos reales. Antes, cuando professional_count era 0,
    // esta función nunca se llamaba y el contador quedaba vacío desde
    // el HTML inicial -nunca llegaba a pintarse ni "00-00" ni nada.
    renderFicha();
    if (actual.professional_count > 0) {
        cargarAtenciones(actual.ticket_id);
    }
}

let cambioEnCurso = false;

function prefiereMenosMovimiento() {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

// El ticket sale (hacia arriba si avanzamos, hacia abajo si retrocedemos)
// y recién cuando termina de salir entra el siguiente desde el lado
// opuesto -como pasar páginas. La animación se aplica al contenedor
// del ticket, nunca al ticket mismo (ese combo ya causó un glitch
// visual con la sombra en capa aparte; se verificó por separado).
function cambiarTicket(nuevoIndice, direccion) {
    if (cambioEnCurso) return;

    if (prefiereMenosMovimiento()) {
        indiceActual = nuevoIndice;
        renderActual();
        return;
    }

    cambioEnCurso = true;
    const slot = document.getElementById("ticketmSlot");
    const claseSale = direccion === "siguiente" ? "ticketm-sale-arriba" : "ticketm-sale-abajo";
    const claseEntra = direccion === "siguiente" ? "ticketm-entra-abajo" : "ticketm-entra-arriba";

    slot.classList.add(claseSale);

    slot.addEventListener("animationend", function alTerminarSalida() {
        slot.removeEventListener("animationend", alTerminarSalida);
        slot.classList.remove(claseSale);

        indiceActual = nuevoIndice;
        renderActual();

        slot.classList.add(claseEntra);
        slot.addEventListener("animationend", function alTerminarEntrada() {
            slot.removeEventListener("animationend", alTerminarEntrada);
            slot.classList.remove(claseEntra);
            cambioEnCurso = false;
        });
    });
}

function irAnterior() {
    if (indiceActual > 0) {
        cambiarTicket(indiceActual - 1, "anterior");
    }
}

function irSiguiente() {
    if (indiceActual < ticketsDelDia.length - 1) {
        cambiarTicket(indiceActual + 1, "siguiente");
    }
}

// El gesto de navegación vive específicamente en el número del ticket
// (el talón), no en toda la tarjeta — así no choca con otros cajones
// secretos que más adelante usarán arrastre horizontal (status, fichas
// de atención). Arrastrar hacia arriba avanza, hacia abajo retrocede.
//
// Pointer Events (no touchstart/touchend): antes este gesto no tenía
// ningún equivalente de mouse -en computador era imposible navegar
// entre tickets. Pointer unifica mouse/touch/lápiz en un solo camino
// de código, sin duplicar la lógica de arrastre para cada tipo de
// entrada. Se guarda el pointerId del down para ignorar el up de otro
// puntero si hay más de uno activo (multi-touch).
function inicializarArrastreNumero() {
    const slot = document.getElementById("ticketmSlot");
    let inicioY = null;
    let enTalon = false;
    let pointerId = null;

    slot.addEventListener("pointerdown", (e) => {
        enTalon = !!e.target.closest(".stub");
        inicioY = enTalon ? e.clientY : null;
        pointerId = enTalon ? e.pointerId : null;
    });

    slot.addEventListener("pointerup", (e) => {
        if (!enTalon || inicioY === null || e.pointerId !== pointerId) return;

        const finY = e.clientY;
        const deltaY = finY - inicioY;

        if (Math.abs(deltaY) > 40) {
            if (deltaY < 0) irSiguiente();
            else irAnterior();
        }

        inicioY = null;
        enTalon = false;
        pointerId = null;
    });
}

// El scroll táctil nativo de .atenciones-lista no se engancha en
// algunos navegadores/WebView de Android -el arrastre completo se lo
// lleva el scroll de la página en vez de la lista (comprobado en
// dispositivo real). Mismo criterio que el talón de status/número:
// touch-action:none en el CSS y acá se mueve scrollTop a mano según
// el delta del dedo, sin depender del navegador.
function inicializarArrastreAtencionesLista() {
    const slot = document.getElementById("ticketmSlot");
    let lista = null;
    let inicioY = null;
    let scrollInicio = 0;

    slot.addEventListener("touchstart", (e) => {
        lista = e.target.closest(".atenciones-lista");
        inicioY = lista ? e.touches[0].clientY : null;
        scrollInicio = lista ? lista.scrollTop : 0;
    }, { passive: true });

    slot.addEventListener("touchmove", (e) => {
        if (!lista || inicioY === null) return;

        const deltaY = inicioY - e.touches[0].clientY;
        lista.scrollTop = scrollInicio + deltaY;
        e.preventDefault();
    }, { passive: false });

    slot.addEventListener("touchend", () => {
        lista = null;
        inicioY = null;
    }, { passive: true });
}

// El cajón del status: doble-tap para abrir (se despega del ticket),
// arrastre vertical mientras está abierto para ciclar el estado, y un
// tap simple para cerrarlo -cerrar es lo que guarda el cambio de
// verdad, igual que guardar algo al volver a meter el cajón.
const DOBLE_TAP_MS = 350;
const UMBRAL_TAP_PX = 12;
const UMBRAL_CICLO_PX = 40;

let statusAbierto = false;
let statusOriginal = null;
let ultimoTapStatus = 0;

// Pointer Events, mismo criterio que inicializarArrastreNumero: antes
// este cajón (doble-tap + arrastre) solo respondía a touch, sin forma
// de abrirlo ni ciclarlo con mouse.
function inicializarArrastreStatus() {
    const slot = document.getElementById("ticketmSlot");
    let inicioY = null;
    let enStub = false;
    let pointerId = null;

    slot.addEventListener("pointerdown", (e) => {
        enStub = !!e.target.closest(".stub-status");
        inicioY = enStub ? e.clientY : null;
        pointerId = enStub ? e.pointerId : null;
    });

    slot.addEventListener("pointerup", (e) => {
        if (!enStub || inicioY === null || e.pointerId !== pointerId) return;

        const finY = e.clientY;
        const deltaY = finY - inicioY;

        if (Math.abs(deltaY) < UMBRAL_TAP_PX) {
            manejarTapStatus();
        } else if (statusAbierto && Math.abs(deltaY) > UMBRAL_CICLO_PX) {
            cambiarStatusVisual(deltaY < 0 ? 1 : -1);
        }

        inicioY = null;
        enStub = false;
        pointerId = null;
    });
}

function manejarTapStatus() {
    const ahora = Date.now();

    if (!statusAbierto) {
        if (ahora - ultimoTapStatus < DOBLE_TAP_MS) {
            abrirCajonStatus();
            ultimoTapStatus = 0;
        } else {
            ultimoTapStatus = ahora;
        }
    } else {
        cerrarCajonStatus();
    }
}

function abrirCajonStatus() {
    const stub = document.getElementById("stubStatus");
    if (!stub) return;

    statusAbierto = true;
    statusOriginal = stub.dataset.status;
    stub.classList.add("abierto");
}

function cerrarCajonStatus() {
    const stub = document.getElementById("stubStatus");
    if (!stub) return;

    statusAbierto = false;
    stub.classList.remove("abierto");

    const nuevoStatus = stub.dataset.status;
    if (nuevoStatus !== statusOriginal) {
        guardarStatusM(nuevoStatus, statusOriginal);
    }
}

// Tocar afuera del talón mientras está abierto cancela sin guardar
// -descarta cualquier cambio probado con el arrastre y cierra. Mismo
// criterio que el cajón del nombre: tocar afuera siempre cancela,
// tocar el elemento mismo siempre confirma.
function cancelarCajonStatus() {
    const stub = document.getElementById("stubStatus");
    if (!stub) return;

    statusAbierto = false;
    stub.classList.remove("abierto");
    aplicarStatusVisual(statusOriginal);
}

function inicializarCierreAfueraStatus() {
    const slot = document.getElementById("ticketmSlot");

    slot.addEventListener("click", (e) => {
        if (!statusAbierto) return;
        if (e.target.closest(".stub-status")) return;
        cancelarCajonStatus();
    });
}

// El cajón del abono: doble-tap sobre el monto lo abre -se despega
// sutilmente hacia abajo (ver .abono-footer.abierto en el css) y el
// monto se vuelve editable. A diferencia del status y el nombre, acá
// no hay gesto de cancelar: tocar afuera del ticket siempre guarda lo
// que haya quedado en el input, porque no hay nada más que confirmar
// -el monto escrito YA es el monto (se pidió así explícitamente).
let abonoAbierto = false;
let ultimoTapAbono = 0;

function inicializarCajonAbono() {
    const slot = document.getElementById("ticketmSlot");

    slot.addEventListener("click", (e) => {
        if (!e.target.closest(".abono-footer")) return;
        if (abonoAbierto) return; // ya abierto -el click es para usar el input, no para reabrir

        const ahora = Date.now();
        if (ahora - ultimoTapAbono < DOBLE_TAP_MS) {
            abrirCajonAbono();
            ultimoTapAbono = 0;
        } else {
            ultimoTapAbono = ahora;
        }
    });
}

function abrirCajonAbono() {
    const footer = document.getElementById("abonoFooter");
    const input = document.getElementById("abonoInput");
    if (!footer || !input) return;

    abonoAbierto = true;
    footer.classList.add("abierto");
    input.value = footer.dataset.monto;
    input.focus();
    input.select();
}

function cerrarCajonAbono() {
    const footer = document.getElementById("abonoFooter");
    const input = document.getElementById("abonoInput");
    if (!footer || !input) return;

    abonoAbierto = false;
    footer.classList.remove("abierto");

    const original = Number(footer.dataset.monto);
    let nuevoMonto = Math.trunc(Number(input.value));
    if (!Number.isFinite(nuevoMonto)) nuevoMonto = original;
    nuevoMonto = Math.min(99999, Math.max(0, nuevoMonto));

    footer.dataset.monto = String(nuevoMonto);
    footer.querySelector(".abono-monto").textContent = formatearMontoM(nuevoMonto);

    if (nuevoMonto !== original) {
        guardarAbonoM(nuevoMonto, original);
    }
}

// En document, no en #ticketmSlot -"afuera del ticket" incluye la
// topbar y cualquier otra zona de la página, no solo el resto del
// slot (ahí sí alcanzaría con escuchar en el slot, pero un clic en la
// topbar nunca llega a burbujear hasta un listener puesto en el slot,
// porque la topbar no es descendiente de #ticketmSlot).
function inicializarCierreAfueraAbono() {
    document.addEventListener("click", (e) => {
        if (!abonoAbierto) return;
        if (e.target.closest(".abono-footer")) return;
        cerrarCajonAbono();
    });
}

async function guardarAbonoM(nuevoMonto, montoAnterior) {
    const actual = ticketsDelDia[indiceActual];
    if (!actual) return;

    try {
        const response = await fetch(`${API_BASE}/ticket/${actual.ticket_id}/booking-deposit`, {
            method: "PATCH",
            headers: { ...authHeadersM(), "Content-Type": "application/json" },
            body: JSON.stringify({ booking_deposit: nuevoMonto })
        });

        if (response.status === 401) {
            window.location.href = "login.html";
            return;
        }

        const resultado = await response.json();

        if (!response.ok) {
            throw new Error(resultado?.detail || "No se pudo guardar el abono.");
        }

        actual.ticket_booking_deposit = resultado.ticket_booking_deposit;
        actual.ticket_updated_at = resultado.ticket_updated_at;

        mostrarToastM("Abono actualizado");

    } catch (error) {
        console.error("Error guardando abono:", error);

        const footer = document.getElementById("abonoFooter");
        if (footer) {
            footer.dataset.monto = String(montoAnterior);
            footer.querySelector(".abono-monto").textContent = formatearMontoM(montoAnterior);
        }

        mostrarToastM(error.message || "No se pudo guardar el abono.", true);
    }
}

function cambiarStatusVisual(direccion) {
    const stub = document.getElementById("stubStatus");
    if (!stub) return;

    const actual = stub.dataset.status;
    const indiceActualStatus = ORDEN_STATUS.indexOf(actual);
    const nuevoIndice = Math.min(ORDEN_STATUS.length - 1, Math.max(0, indiceActualStatus + direccion));
    if (nuevoIndice === indiceActualStatus) return;

    const nuevoStatus = ORDEN_STATUS[nuevoIndice];
    aplicarStatusVisual(nuevoStatus);
}

function aplicarStatusVisual(status) {
    const stub = document.getElementById("stubStatus");
    if (!stub) return;

    const grupo = STATUS_GRUPO_M[status] || "neutral";
    stub.dataset.status = status;
    stub.className = `stub-status grupo-${grupo}${stub.classList.contains("abierto") ? " abierto" : ""}`;
    stub.querySelector(".status-vertical").textContent = STATUS_ES[status] || status;
    ajustarNumeroTicket();
}

async function guardarStatusM(nuevoStatus, statusAnterior) {
    const actual = ticketsDelDia[indiceActual];
    if (!actual) return;

    try {
        const response = await fetch(`${API_BASE}/ticket/${actual.ticket_id}/status`, {
            method: "PATCH",
            headers: { ...authHeadersM(), "Content-Type": "application/json" },
            body: JSON.stringify({ status: nuevoStatus })
        });

        if (response.status === 401) {
            window.location.href = "login.html";
            return;
        }

        const resultado = await response.json();

        if (!response.ok) {
            throw new Error(resultado?.detail || "No se pudo cambiar el estado.");
        }

        actual.ticket_status = resultado.ticket_status;
        actual.ticket_status_changed_at = resultado.ticket_status_changed_at;
        actual.ticket_updated_at = resultado.ticket_updated_at;

        mostrarToastM("Estado actualizado");

    } catch (error) {
        console.error("Error cambiando status:", error);
        aplicarStatusVisual(statusAnterior);
        mostrarToastM(error.message || "No se pudo cambiar el estado.", true);
    }
}

let toastMTimeout = null;

function mostrarToastM(texto, esError = false) {
    const toast = document.getElementById("toastM");
    if (!toast) return;

    toast.textContent = texto;
    toast.classList.toggle("toast-error", esError);
    toast.classList.add("visible");

    if (toastMTimeout) clearTimeout(toastMTimeout);
    toastMTimeout = setTimeout(() => toast.classList.remove("visible"), 3500);
}

// El cajón del nombre: doble-tap lo abre (se levanta hacia arriba, el
// nombre se convierte en buscador). Elegir un resultado guarda y
// cierra en el mismo gesto -no hace falta un tap aparte para
// confirmar, porque elegir ya es una acción final, a diferencia del
// arrastre de status. Tocar afuera del cajón cancela sin guardar.
const NOMBRE_BUSQUEDA_DEBOUNCE_MS = 300;
const NOMBRE_BUSQUEDA_MIN_CHARS = 2;

let nombreAbierto = false;
let nombreBusquedaTimeout = null;
let ultimoTapNombre = 0;

function inicializarCajonNombre() {
    const slot = document.getElementById("ticketmSlot");

    slot.addEventListener("click", (e) => {
        const wrap = e.target.closest(".name-wrap");

        if (!nombreAbierto) {
            if (wrap) manejarTapNombre();
            return;
        }

        // Abierto: clic en un resultado selecciona; clic en cualquier
        // otro lado (incluido el propio campo) no cierra -el campo
        // necesita poder tocarse para escribir/mover el cursor.
        const resultado = e.target.closest(".nombre-resultado");
        if (resultado) {
            seleccionarClienta(resultado.dataset.customerId, resultado.dataset.nombre);
        } else if (!wrap) {
            cerrarCajonNombre(false);
        }
    });
}

function manejarTapNombre() {
    const ahora = Date.now();

    if (ahora - ultimoTapNombre < DOBLE_TAP_MS) {
        abrirCajonNombre();
        ultimoTapNombre = 0;
    } else {
        ultimoTapNombre = ahora;
    }
}

function abrirCajonNombre() {
    const wrap = document.getElementById("nameWrap");
    const input = document.getElementById("nombreBuscadorInput");
    if (!wrap || !input) return;

    nombreAbierto = true;
    wrap.classList.add("abierto");

    const nombreReal = wrap.dataset.nombreReal || "";
    input.value = nombreReal;
    document.getElementById("nombreBuscadorResultados").innerHTML = "";

    setTimeout(() => {
        input.focus();
        input.select();
    }, 50);

    ajustarNumeroTicket();
}

function cerrarCajonNombre(huboSeleccion) {
    const wrap = document.getElementById("nameWrap");
    if (!wrap) return;

    nombreAbierto = false;
    wrap.classList.remove("abierto");

    if (!huboSeleccion) {
        document.getElementById("nombreBuscadorInput").value = "";
        document.getElementById("nombreBuscadorResultados").innerHTML = "";
    }

    ajustarNumeroTicket();
}

function inicializarBusquedaNombre() {
    const slot = document.getElementById("ticketmSlot");

    slot.addEventListener("input", (e) => {
        if (!e.target.matches("#nombreBuscadorInput")) return;

        const termino = e.target.value.trim();
        clearTimeout(nombreBusquedaTimeout);

        if (termino.length < NOMBRE_BUSQUEDA_MIN_CHARS) {
            document.getElementById("nombreBuscadorResultados").innerHTML = "";
            return;
        }

        nombreBusquedaTimeout = setTimeout(() => buscarClientas(termino), NOMBRE_BUSQUEDA_DEBOUNCE_MS);
    });
}

async function buscarClientas(termino) {
    const resultados = document.getElementById("nombreBuscadorResultados");
    resultados.innerHTML = `<div class="nombre-resultado-vacio">Buscando...</div>`;

    try {
        const response = await fetch(`${API_BASE}/customer/search?q=${encodeURIComponent(termino)}`, {
            headers: authHeadersM()
        });

        if (response.status === 401) {
            window.location.href = "login.html";
            return;
        }

        const items = await response.json();
        renderResultadosNombre(items || []);

    } catch (error) {
        console.error("Error buscando clientas:", error);
        resultados.innerHTML = `<div class="nombre-resultado-vacio">Error al buscar. Intenta de nuevo.</div>`;
    }
}

function renderResultadosNombre(items) {
    const resultados = document.getElementById("nombreBuscadorResultados");

    if (!items.length) {
        resultados.innerHTML = `<div class="nombre-resultado-vacio">No se encontraron clientas.</div>`;
        ajustarNumeroTicket();
        return;
    }

    resultados.innerHTML = items.map(c => {
        const nombre = c.customer_full_name || c.customer_nickname || "(sin nombre)";
        return `
            <div class="nombre-resultado" data-customer-id="${c.customer_id}" data-nombre="${escapeHtmlM(nombre)}">
                <span class="nombre-resultado-nombre">${escapeHtmlM(nombre)}</span>
                <span class="nombre-resultado-meta">${escapeHtmlM(c.customer_mobile || "")}</span>
            </div>
        `;
    }).join("");

    ajustarNumeroTicket();
}

async function seleccionarClienta(customerId, nombre) {
    const actual = ticketsDelDia[indiceActual];
    if (!actual) return;

    try {
        const response = await fetch(`${API_BASE}/ticket/${actual.ticket_id}/customer`, {
            method: "PATCH",
            headers: { ...authHeadersM(), "Content-Type": "application/json" },
            body: JSON.stringify({ customer_id: Number(customerId) })
        });

        if (response.status === 401) {
            window.location.href = "login.html";
            return;
        }

        const resultado = await response.json();

        if (!response.ok) {
            throw new Error(resultado?.detail || "No se pudo asociar la clienta.");
        }

        actual.ticket_customer_id = resultado.ticket_customer_id;
        actual.customer_full_name = nombre;
        actual.customer_nickname = nombre;

        document.getElementById("nombreTitular").textContent = nombre;
        document.getElementById("nameWrap").dataset.nombreReal = nombre;

        cerrarCajonNombre(true);
        mostrarToastM("Clienta actualizada");

    } catch (error) {
        console.error("Error asociando clienta:", error);
        cerrarCajonNombre(false);
        mostrarToastM(error.message || "No se pudo asociar la clienta.", true);
    }
}

// El secreto de las atenciones: doble-tap en el contador gira el
// ticket 180° -el status y el número viven afuera de .ticket-flip,
// pero ya no quedan fijos como ancla visual: se ocultan (ver
// .ticket.girado .stub/.stub-status en ticketm.css) para que el
// dorso use el 100% del espacio del ticket.
let ultimoTapAtenciones = 0;

// Pointer Events: este era el gesto más crítico sin equivalente de
// mouse -"entrar a las atenciones" dependía 100% de acertar un
// doble-tap táctil, imposible en computador (sin eventos touch) y
// propenso a fallar en celular por la ventana de tiempo ajustada.
function inicializarGiroAtenciones() {
    const slot = document.getElementById("ticketmSlot");

    slot.addEventListener("pointerup", (e) => {
        if (!e.target.closest(".atenciones-contador")) return;

        const ahora = Date.now();
        if (ahora - ultimoTapAtenciones < DOBLE_TAP_MS) {
            alternarGiroTicket();
            ultimoTapAtenciones = 0;
        } else {
            ultimoTapAtenciones = ahora;
        }
    });
}

function inicializarCierreAfueraGiro() {
    document.addEventListener("click", (e) => {
        const flip = document.getElementById("ticketFlip");
        if (!flip) return;

        // e.composedPath() (no e.target.closest) a propósito: al
        // seleccionar una clienta/profesional de los resultados, ese
        // mismo click ya disparó antes el handler de selección (en
        // #ticketmSlot, más cerca del target, dispara primero en la
        // fase de bubble) que reemplaza el innerHTML del campo -el
        // nodo donde ocurrió el click queda huérfano del documento.
        // Para cuando este handler (en document, dispara después)
        // corre, e.target.closest(".ticket") ya no encuentra nada
        // porque el nodo no tiene padres -cerraba el giro justo al
        // seleccionar. composedPath() captura la cadena de
        // ancestros tal como era AL MOMENTO del click, antes de que
        // cualquier handler mude el DOM.
        const dentroDelTicket = e.composedPath().some(
            (el) => el.classList && el.classList.contains("ticket")
        );
        if (dentroDelTicket) return;

        // El ingreso de atención es un overlay sobre el ticket ya
        // girado: tocar afuera primero cierra el overlay (vuelve al
        // listado de atenciones) -no además des-gira el ticket en el
        // mismo toque, como se pidió explícitamente.
        if (ingresoAbierto) {
            cerrarIngresoAtencion();
            return;
        }

        if (!flip.classList.contains("girado")) return;

        flip.classList.remove("girado");
        flip.closest(".ticket")?.classList.remove("girado");
        ajustarAltoGiro();
    });
}

// La clase "girado" se refleja también en .ticket (no solo en
// .ticket-flip) para que el CSS pueda esconder los talones de
// status/número y liberar su espacio mientras se ve el dorso -mismo
// criterio que .ticket-ingreso ya aplicaba solo al formulario de
// agregar (ver ticketm.css).
function alternarGiroTicket() {
    const flip = document.getElementById("ticketFlip");
    if (!flip) return;

    const girado = flip.classList.toggle("girado");
    flip.closest(".ticket")?.classList.toggle("girado", girado);
    ajustarAltoGiro();
}

// Contenido real del dorso: lista editable de atenciones + agregar
// una nueva. "Cambio de hora" edita solo booking_end_date -mismo
// criterio ya validado en ticket-profesionales.html: el agendamiento
// original (booking_date) no se toca desde acá. Agregar es un solo
// paso (clienta + profesional + fecha/hora juntos, según lo
// definido) aunque internamente sean 2 llamadas encadenadas.
let dorsoSeleccion = { clienteId: null, clienteNombre: "", profesionalId: null, profesionalNombre: "" };
let dorsoClienteBusquedaTimeout = null;
let dorsoProfesionalBusquedaTimeout = null;

// Catálogo de familias (lindasylunaticas.product_family, ordenado por
// sort) para el selector obligatorio al agendar una atención -se carga
// una sola vez al iniciar la pantalla, no en cada apertura del form.
let familiasDisponibles = [];

async function cargarFamilias() {
    try {
        const response = await fetch(`${API_BASE}/ticket/families`, { headers: authHeadersM() });
        if (response.status === 401) { window.location.href = "login.html"; return; }
        const familias = await response.json();
        familiasDisponibles = Array.isArray(familias) ? familias : [];
    } catch (error) {
        console.error("Error cargando familias:", error);
        familiasDisponibles = [];
    }
}

function opcionesFamiliaHTML(seleccionada) {
    const base = `<option value="">Selecciona una familia...</option>`;
    const resto = familiasDisponibles.map(f => {
        const marcada = f === seleccionada ? " selected" : "";
        return `<option value="${escapeHtmlM(f)}"${marcada}>${escapeHtmlM(f)}</option>`;
    }).join("");
    return base + resto;
}

function poblarSelectFamilias() {
    const select = document.getElementById("dorsoFamiliaSelect");
    if (!select) return;

    select.innerHTML = opcionesFamiliaHTML("");
}

// El ingreso de atención ocupa el ticket completo (tapa status y
// número) en vez de vivir como un formulario angosto dentro del
// dorso -se pidió así explícitamente para que, al ingresar varios
// datos seguidos, el usuario no tenga que buscar el campo siguiente
// con la vista. Confirmar guarda y limpia sin cerrar, para encadenar
// varias atenciones seguidas; solo tocar afuera del ticket cierra.
let ingresoAbierto = false;

function abrirIngresoAtencion() {
    const ingreso = document.getElementById("ticketIngreso");
    if (!ingreso) return;

    ingresoAbierto = true;
    ingreso.hidden = false;
    poblarSelectFamilias();
    limpiarFormularioIngreso();
    ajustarAltoGiro();

    setTimeout(() => {
        const inputClienta = document.getElementById("dorsoClienteInput");
        if (inputClienta) inputClienta.focus();
    }, 50);
}

function cerrarIngresoAtencion() {
    const ingreso = document.getElementById("ticketIngreso");
    if (!ingreso) return;

    ingresoAbierto = false;
    ingreso.hidden = true;
    limpiarFormularioIngreso();
    ajustarAltoGiro();
}

function limpiarFormularioIngreso() {
    dorsoLimpiarCliente();
    dorsoLimpiarProfesional();
    document.getElementById("dorsoFamiliaSelect").value = "";
    document.getElementById("dorsoFechaInput").value = "";
    document.getElementById("dorsoHoraInput").value = "";
    dorsoActualizarBotonConfirmar();
}

function renderDorso() {
    const lista = document.getElementById("dorsoLista");
    if (!lista) return;

    if (!atencionesActuales.length) {
        lista.innerHTML = `<div class="dorso-vacio">Sin atenciones todavía.</div>`;
        ajustarAltoGiro();
        return;
    }

    lista.innerHTML = atencionesActuales.map(a => {
        // La fecha a mostrar depende del estado: Completed/Canceled ya
        // no reflejan nada util en booking_date (eso es lo agendado,
        // no lo que realmente paso), changed_at es el momento real de
        // esa transicion (ver complete_ticket_professional_customer y
        // el cascade de cancelacion en set_ticket_status). Assigned
        // sigue usando booking_date/booking_end_date porque todavia no
        // paso nada que cambiar.
        const esCerrada = a.estado === "Completed" || a.estado === "Canceled";
        const huboCambio = !esCerrada && a.fechaFin && a.fecha
            && new Date(a.fechaFin).getTime() !== new Date(a.fecha).getTime();
        const textoFecha = esCerrada
            ? formatearFechaM(a.cambiadoEl)
            : (huboCambio
                ? `${formatearFechaM(a.fecha)} → ${formatearFechaM(a.fechaFin)}`
                : formatearFechaM(a.fecha));
        const fechaEditor = a.fechaFin || a.fecha;
        const grupoEstado = STATUS_GRUPO_M[a.estado] || "neutral";
        const textoEstado = STATUS_ES[a.estado] || a.estado;

        return `
            <div class="dorso-fila">
                <div class="dorso-fila-info" data-editar-hora="${a.tpcId}">
                    <span class="dorso-fila-clienta">${escapeHtmlM(a.clienta)}</span>
                    <span class="dorso-fila-sep">–</span>
                    <span class="dorso-fila-profesional">${escapeHtmlM(a.profesional)}</span>
                    <span class="dorso-fila-estado grupo-${grupoEstado}">${escapeHtmlM(textoEstado)}</span>
                    <span class="dorso-fila-fecha">${textoFecha}</span>
                </div>
                <button type="button" class="dorso-fila-eliminar" data-eliminar-atencion="${a.tpcId}" aria-label="Eliminar atención">×</button>
            </div>
            <div class="dorso-fila-editor" id="dorsoEditor${a.tpcId}" hidden>
                <input type="date" class="dorso-editor-fecha" id="dorsoEditorFecha${a.tpcId}" value="${fechaEditor ? fechaLocalISOM(new Date(fechaEditor)) : ""}">
                <input type="time" class="dorso-editor-hora" id="dorsoEditorHora${a.tpcId}" value="${fechaEditor ? horaLocalHHMMM(new Date(fechaEditor)) : ""}">
                <select class="dorso-editor-familia" id="dorsoEditorFamilia${a.tpcId}">
                    ${opcionesFamiliaHTML(a.familia)}
                </select>
                <button type="button" class="dorso-editor-guardar" data-guardar-hora="${a.tpcId}" data-tp-id="${a.tpId}">Guardar</button>
            </div>
        `;
    }).join("");

    ajustarAltoGiro();
}

function horaLocalHHMMM(fecha) {
    const horas = String(fecha.getHours()).padStart(2, "0");
    const minutos = String(fecha.getMinutes()).padStart(2, "0");
    return `${horas}:${minutos}`;
}

function inicializarDorsoLista() {
    const slot = document.getElementById("ticketmSlot");

    slot.addEventListener("click", (e) => {
        const fila = e.target.closest("[data-editar-hora]");
        if (fila) {
            const tpcId = fila.dataset.editarHora;
            const editor = document.getElementById(`dorsoEditor${tpcId}`);
            if (editor) editor.hidden = !editor.hidden;
            ajustarAltoGiro();
            return;
        }

        const eliminar = e.target.closest("[data-eliminar-atencion]");
        if (eliminar) {
            eliminarAtencion(eliminar.dataset.eliminarAtencion);
            return;
        }

        const guardar = e.target.closest("[data-guardar-hora]");
        if (guardar) {
            guardarHoraAtencion(guardar.dataset.guardarHora, guardar.dataset.tpId);
        }
    });
}

// Este editor deja elegir una fecha completa, no solo la hora -por
// eso llama a /booking-date (reagendamiento real), no a
// /booking-end-date (que es para corregir la hora dentro del mismo
// turno y deja booking_date intacto, ver set_ticket_professional_
// customer_booking_end_date). Antes llamaba al endpoint equivocado:
// la fecha nunca se grababa, solo la hora.
//
// La familia se guarda aparte (PATCH .../family) solo si se eligió
// una -así no se bloquea corregir la hora de una atención antigua que
// todavía no tiene familia asignada (quedaron en NULL a propósito, no
// son retroactivas).
async function guardarHoraAtencion(tpcId, tpId) {
    const actual = ticketsDelDia[indiceActual];
    const fecha = document.getElementById(`dorsoEditorFecha${tpcId}`).value;
    const hora = document.getElementById(`dorsoEditorHora${tpcId}`).value;
    const familia = document.getElementById(`dorsoEditorFamilia${tpcId}`).value;
    if (!actual || !fecha || !hora) return;

    const bookingDate = `${fecha}T${hora}:00`;

    try {
        const response = await fetch(
            `${API_BASE}/ticket/${actual.ticket_id}/professionals/${tpId}/customers/${tpcId}/booking-date`,
            {
                method: "PATCH",
                headers: { ...authHeadersM(), "Content-Type": "application/json" },
                body: JSON.stringify({ booking_date: bookingDate })
            }
        );

        if (response.status === 401) {
            window.location.href = "login.html";
            return;
        }

        if (!response.ok) {
            const resultado = await response.json().catch(() => null);
            throw new Error(resultado?.detail || "No se pudo actualizar la hora.");
        }

        if (familia) {
            const respFamilia = await fetch(
                `${API_BASE}/ticket/${actual.ticket_id}/professionals/${tpId}/customers/${tpcId}/family`,
                {
                    method: "PATCH",
                    headers: { ...authHeadersM(), "Content-Type": "application/json" },
                    body: JSON.stringify({ family: familia })
                }
            );

            if (respFamilia.status === 401) {
                window.location.href = "login.html";
                return;
            }

            if (!respFamilia.ok) {
                const resultado = await respFamilia.json().catch(() => null);
                throw new Error(resultado?.detail || "No se pudo actualizar la familia.");
            }
        }

        await cargarAtenciones(actual.ticket_id);
        mostrarToastM("Atención actualizada");

    } catch (error) {
        console.error("Error actualizando la atención:", error);
        mostrarToastM(error.message || "No se pudo actualizar la atención.", true);
    }
}

async function eliminarAtencion(tpcId) {
    const actual = ticketsDelDia[indiceActual];
    const atencion = atencionesActuales.find(a => String(a.tpcId) === String(tpcId));
    if (!actual || !atencion) return;

    if (!confirm(`¿Quitar la atención de ${atencion.clienta}?`)) return;

    try {
        const response = await fetch(
            `${API_BASE}/ticket/${actual.ticket_id}/professionals/${atencion.tpId}/customers/${tpcId}`,
            { method: "DELETE", headers: authHeadersM() }
        );

        if (response.status === 401) {
            window.location.href = "login.html";
            return;
        }

        if (!response.ok) {
            const resultado = await response.json().catch(() => null);
            throw new Error(resultado?.detail || "No se pudo quitar la atención.");
        }

        await cargarAtenciones(actual.ticket_id);
        mostrarToastM("Atención quitada");

    } catch (error) {
        console.error("Error quitando atención:", error);
        mostrarToastM(error.message || "No se pudo quitar la atención.", true);
    }
}

function dorsoActualizarBotonConfirmar() {
    const boton = document.getElementById("dorsoConfirmarBtn");
    const familia = document.getElementById("dorsoFamiliaSelect").value;
    const fecha = document.getElementById("dorsoFechaInput").value;
    const hora = document.getElementById("dorsoHoraInput").value;
    boton.disabled = !(dorsoSeleccion.clienteId && dorsoSeleccion.profesionalId && familia && fecha && hora);
}

function dorsoSeleccionarCliente(id, nombre) {
    dorsoSeleccion.clienteId = id;
    dorsoSeleccion.clienteNombre = nombre;

    const campo = document.getElementById("dorsoClienteCampo");
    campo.innerHTML = `<span class="dorso-seleccion">${escapeHtmlM(nombre)} <button type="button" data-limpiar-cliente>cambiar</button></span>`;
    dorsoActualizarBotonConfirmar();
    ajustarAltoGiro();

    // Foco automático al siguiente campo -así el usuario sigue
    // ingresando sin tener que tocar manualmente el campo siguiente.
    const inputProfesional = document.getElementById("dorsoProfesionalInput");
    if (inputProfesional) inputProfesional.focus();
}

function dorsoLimpiarCliente() {
    dorsoSeleccion.clienteId = null;
    dorsoSeleccion.clienteNombre = "";

    const campo = document.getElementById("dorsoClienteCampo");
    campo.innerHTML = `
        <button type="button" class="dorso-usar-titular" id="dorsoUsarTitular">Usar titular</button>
        <input type="text" class="dorso-buscador-input" id="dorsoClienteInput" placeholder="o buscar clienta...">
        <div class="dorso-buscador-resultados" id="dorsoClienteResultados"></div>
    `;
    dorsoActualizarBotonConfirmar();
    ajustarAltoGiro();
}

function dorsoSeleccionarProfesional(id, nombre) {
    dorsoSeleccion.profesionalId = id;
    dorsoSeleccion.profesionalNombre = nombre;

    const campo = document.getElementById("dorsoProfesionalCampo");
    campo.innerHTML = `<span class="dorso-seleccion">${escapeHtmlM(nombre)} <button type="button" data-limpiar-profesional>cambiar</button></span>`;
    dorsoActualizarBotonConfirmar();
    ajustarAltoGiro();

    // Foco automático al campo de fecha -mismo criterio que clienta.
    // showPicker() no está disponible en todos los navegadores; si
    // falla, el focus solo ya deja el campo listo para escribir.
    const inputFecha = document.getElementById("dorsoFechaInput");
    if (inputFecha) {
        inputFecha.focus();
        if (inputFecha.showPicker) {
            try { inputFecha.showPicker(); } catch { /* no soportado, foco basta */ }
        }
    }
}

function dorsoLimpiarProfesional() {
    dorsoSeleccion.profesionalId = null;
    dorsoSeleccion.profesionalNombre = "";

    const campo = document.getElementById("dorsoProfesionalCampo");
    campo.innerHTML = `
        <input type="text" class="dorso-buscador-input" id="dorsoProfesionalInput" placeholder="Buscar profesional...">
        <div class="dorso-buscador-resultados" id="dorsoProfesionalResultados"></div>
    `;
    dorsoActualizarBotonConfirmar();
    ajustarAltoGiro();
}

// Cada vez que cambia el contenido de los resultados hay que volver
// a medir el alto del dorso (ajustarAltoGiro) -.ticket-flip tiene un
// alto explícito fijado en JS, no automático, así que una lista de
// resultados que aparece/crece/desaparece no se nota (queda
// recortada por el overflow del dorso, inalcanzable) a menos que se
// vuelva a medir. Esto se pasó por alto al construir la búsqueda; se
// detectó porque el buscador de profesional "no hacía nada" -en
// realidad sí buscaba, pero el resultado quedaba fuera del alto
// visible.
async function dorsoBuscarClientas(termino) {
    const resultados = document.getElementById("dorsoClienteResultados");
    if (!resultados) return;
    resultados.innerHTML = `<div class="nombre-resultado-vacio">Buscando...</div>`;
    ajustarAltoGiro();

    try {
        const response = await fetch(`${API_BASE}/customer/search?q=${encodeURIComponent(termino)}`, {
            headers: authHeadersM()
        });
        if (response.status === 401) { window.location.href = "login.html"; return; }
        const items = await response.json();

        if (!items || !items.length) {
            resultados.innerHTML = `<div class="nombre-resultado-vacio">No se encontraron clientas.</div>`;
            ajustarAltoGiro();
            return;
        }

        resultados.innerHTML = items.map(c => `
            <div class="nombre-resultado" data-dorso-cliente-id="${c.customer_id}" data-dorso-cliente-nombre="${escapeHtmlM(c.customer_full_name || c.customer_nickname || "")}">
                <span class="nombre-resultado-nombre">${escapeHtmlM(c.customer_full_name || c.customer_nickname || "")}</span>
                <span class="nombre-resultado-meta">${escapeHtmlM(c.customer_mobile || "")}</span>
            </div>
        `).join("");
        ajustarAltoGiro();

    } catch (error) {
        console.error("Error buscando clientas:", error);
        resultados.innerHTML = `<div class="nombre-resultado-vacio">Error al buscar.</div>`;
        ajustarAltoGiro();
    }
}

async function dorsoBuscarProfesionales(termino) {
    const resultados = document.getElementById("dorsoProfesionalResultados");
    if (!resultados) return;
    resultados.innerHTML = `<div class="nombre-resultado-vacio">Buscando...</div>`;
    ajustarAltoGiro();

    try {
        const response = await fetch(`${API_BASE}/professional/search?q=${encodeURIComponent(termino)}`, {
            headers: authHeadersM()
        });
        if (response.status === 401) { window.location.href = "login.html"; return; }
        const items = await response.json();

        if (!items || !items.length) {
            resultados.innerHTML = `<div class="nombre-resultado-vacio">No se encontraron profesionales.</div>`;
            ajustarAltoGiro();
            return;
        }

        resultados.innerHTML = items.map(p => `
            <div class="nombre-resultado" data-dorso-profesional-id="${p.professional_id}" data-dorso-profesional-nombre="${escapeHtmlM(p.professional_name || p.professional_nickname || "")}">
                <span class="nombre-resultado-nombre">${escapeHtmlM(p.professional_name || p.professional_nickname || "")}</span>
            </div>
        `).join("");
        ajustarAltoGiro();

    } catch (error) {
        console.error("Error buscando profesionales:", error);
        resultados.innerHTML = `<div class="nombre-resultado-vacio">Error al buscar.</div>`;
        ajustarAltoGiro();
    }
}

async function dorsoConfirmarAtencion() {
    const actual = ticketsDelDia[indiceActual];
    const familia = document.getElementById("dorsoFamiliaSelect").value;
    const fecha = document.getElementById("dorsoFechaInput").value;
    const hora = document.getElementById("dorsoHoraInput").value;
    if (!actual || !dorsoSeleccion.clienteId || !dorsoSeleccion.profesionalId || !familia || !fecha || !hora) return;

    const bookingDate = `${fecha}T${hora}:00`;

    try {
        const respProfesional = await fetch(`${API_BASE}/ticket/${actual.ticket_id}/professionals`, {
            method: "POST",
            headers: { ...authHeadersM(), "Content-Type": "application/json" },
            body: JSON.stringify({ professional_id: Number(dorsoSeleccion.profesionalId) })
        });
        if (respProfesional.status === 401) { window.location.href = "login.html"; return; }
        if (!respProfesional.ok) {
            const resultado = await respProfesional.json().catch(() => null);
            throw new Error(resultado?.detail || "No se pudo agregar la profesional.");
        }
        const profesionalCreado = await respProfesional.json();

        const respCliente = await fetch(
            `${API_BASE}/ticket/${actual.ticket_id}/professionals/${profesionalCreado.ticket_professional_id}/customers`,
            {
                method: "POST",
                headers: { ...authHeadersM(), "Content-Type": "application/json" },
                body: JSON.stringify({ customer_id: Number(dorsoSeleccion.clienteId), booking_date: bookingDate, family: familia })
            }
        );
        if (respCliente.status === 401) { window.location.href = "login.html"; return; }
        if (!respCliente.ok) {
            const resultado = await respCliente.json().catch(() => null);
            throw new Error(resultado?.detail || "No se pudo agregar la atención.");
        }

        await cargarAtenciones(actual.ticket_id);

        // A diferencia del resto de las acciones del dorso, Confirmar
        // no cierra el ingreso -limpia y deja el foco listo para
        // encadenar la siguiente atención sin salir del ticket.
        limpiarFormularioIngreso();
        mostrarToastM("Atención agregada");

        const inputClienta = document.getElementById("dorsoClienteInput");
        if (inputClienta) inputClienta.focus();

    } catch (error) {
        console.error("Error agregando atención:", error);
        mostrarToastM(error.message || "No se pudo agregar la atención.", true);
    }
}

function inicializarDorsoAgregar() {
    const slot = document.getElementById("ticketmSlot");

    slot.addEventListener("click", (e) => {
        if (e.target.closest("#dorsoAgregarToggle")) {
            abrirIngresoAtencion();
            return;
        }

        if (e.target.closest("#dorsoUsarTitular")) {
            const actual = ticketsDelDia[indiceActual];
            if (!actual || !actual.ticket_customer_id) {
                mostrarToastM("El ticket no tiene clienta titular asignada.", true);
                return;
            }
            dorsoSeleccionarCliente(actual.ticket_customer_id, actual.customer_full_name || actual.customer_nickname || "Titular");
            return;
        }

        if (e.target.closest("[data-limpiar-cliente]")) {
            dorsoLimpiarCliente();
            return;
        }

        if (e.target.closest("[data-limpiar-profesional]")) {
            dorsoLimpiarProfesional();
            return;
        }

        const resultadoCliente = e.target.closest("[data-dorso-cliente-id]");
        if (resultadoCliente) {
            dorsoSeleccionarCliente(resultadoCliente.dataset.dorsoClienteId, resultadoCliente.dataset.dorsoClienteNombre);
            return;
        }

        const resultadoProfesional = e.target.closest("[data-dorso-profesional-id]");
        if (resultadoProfesional) {
            dorsoSeleccionarProfesional(resultadoProfesional.dataset.dorsoProfesionalId, resultadoProfesional.dataset.dorsoProfesionalNombre);
            return;
        }

        if (e.target.closest("#dorsoConfirmarBtn")) {
            dorsoConfirmarAtencion();
        }
    });

    slot.addEventListener("input", (e) => {
        if (e.target.matches("#dorsoClienteInput")) {
            const termino = e.target.value.trim();
            clearTimeout(dorsoClienteBusquedaTimeout);
            if (termino.length < NOMBRE_BUSQUEDA_MIN_CHARS) {
                document.getElementById("dorsoClienteResultados").innerHTML = "";
                return;
            }
            dorsoClienteBusquedaTimeout = setTimeout(() => dorsoBuscarClientas(termino), NOMBRE_BUSQUEDA_DEBOUNCE_MS);
            return;
        }

        if (e.target.matches("#dorsoProfesionalInput")) {
            const termino = e.target.value.trim();
            clearTimeout(dorsoProfesionalBusquedaTimeout);
            if (termino.length < NOMBRE_BUSQUEDA_MIN_CHARS) {
                document.getElementById("dorsoProfesionalResultados").innerHTML = "";
                return;
            }
            dorsoProfesionalBusquedaTimeout = setTimeout(() => dorsoBuscarProfesionales(termino), NOMBRE_BUSQUEDA_DEBOUNCE_MS);
            return;
        }

        if (e.target.matches("#dorsoFechaInput, #dorsoHoraInput")) {
            dorsoActualizarBotonConfirmar();
        }
    });

    slot.addEventListener("change", (e) => {
        if (e.target.matches("#dorsoFamiliaSelect")) {
            dorsoActualizarBotonConfirmar();
            return;
        }

        if (!e.target.matches("#dorsoFechaInput") || !e.target.value) return;

        const inputHora = document.getElementById("dorsoHoraInput");
        if (!inputHora) return;
        inputHora.focus();
        if (inputHora.showPicker) {
            try { inputHora.showPicker(); } catch { /* no soportado, foco basta */ }
        }
    });
}

function construirChipsStatus() {
    const contenedor = document.getElementById("fStatusChips");
    contenedor.innerHTML = "";

    Object.keys(STATUS_ES).forEach(status => {
        const chip = document.createElement("button");
        chip.type = "button";
        chip.className = "ticketm-status-chip";
        chip.textContent = STATUS_ES[status];
        chip.dataset.status = status;
        chip.addEventListener("click", () => {
            chip.classList.toggle("activo");
        });
        contenedor.appendChild(chip);
    });
}

function abrirPanelFiltros() {
    const panel = document.getElementById("panelFiltros");
    const boton = document.getElementById("btnFiltros");

    document.getElementById("fFechaDesde").value = filtroDesde || hoyISOM();
    document.getElementById("fFechaHasta").value = filtroHasta || hoyISOM();

    document.querySelectorAll("#fStatusChips .ticketm-status-chip").forEach(chip => {
        chip.classList.toggle("activo", filtroStatus.includes(chip.dataset.status));
    });

    panel.hidden = false;
    boton.setAttribute("aria-expanded", "true");
}

function cerrarPanelFiltros() {
    document.getElementById("panelFiltros").hidden = true;
    document.getElementById("btnFiltros").setAttribute("aria-expanded", "false");
}

function aplicarFiltros() {
    filtroDesde = document.getElementById("fFechaDesde").value || hoyISOM();
    filtroHasta = document.getElementById("fFechaHasta").value || hoyISOM();
    filtroStatus = Array.from(document.querySelectorAll("#fStatusChips .ticketm-status-chip.activo"))
        .map(chip => chip.dataset.status);

    guardarFiltrosM();
    cerrarPanelFiltros();
    cargarTicketsDelDia();
}

// El botón ⟳ es el único gesto que reinicia los filtros a los valores
// por defecto (hoy, todos los status) -un F5 o un pull-to-refresh del
// navegador, en cambio, deben respetar lo que el usuario dejó elegido.
function reiniciarFiltrosYRecargarM() {
    filtroDesde = hoyISOM();
    filtroHasta = hoyISOM();
    filtroStatus = [];
    guardarFiltrosM();
    cargarTicketsDelDia();
}

document.getElementById("btnRefrescarM").addEventListener("click", reiniciarFiltrosYRecargarM);
document.getElementById("btnFiltros").addEventListener("click", () => {
    const abierto = document.getElementById("panelFiltros").hidden === false;
    if (abierto) cerrarPanelFiltros();
    else abrirPanelFiltros();
});
document.getElementById("btnAplicarFiltrosM").addEventListener("click", aplicarFiltros);

actualizarFechaCabeceraM();
cargarFiltrosGuardadosM();
aplicarParametrosURLSiCorresponde();
construirChipsStatus();
inicializarArrastreNumero();
inicializarArrastreAtencionesLista();
inicializarArrastreStatus();
inicializarCierreAfueraStatus();
inicializarCajonAbono();
inicializarCierreAfueraAbono();
inicializarCajonNombre();
inicializarBusquedaNombre();
inicializarGiroAtenciones();
inicializarCierreAfueraGiro();
inicializarDorsoLista();
inicializarDorsoAgregar();

// Al llegar con un ticket objetivo (ver aplicarParametrosURLSiCorresponde),
// se salta a su posición recién cuando la lista ya está cargada -antes
// de eso ticketsDelDia todavía está vacío.
// cargarFamilias() va encadenado ANTES de cargarTicketsDelDia() (no
// en paralelo, ver llamada suelta más arriba que había antes): esta
// última dispara cargarAtenciones() -> renderDorso(), que arma el
// selector de familia de cada atención con familiasDisponibles en
// ese instante. Si /ticket/families todavía no respondía (carrera de
// red, muy probable en producción), el selector quedaba armado vacío
// para siempre -no se reconstruye solo después. Encadenar en vez de
// lanzar ambas sueltas garantiza que las familias ya estén cargadas
// antes de que exista la primera atención que dibujar.
cargarFamilias().then(() => {
    cargarTicketsDelDia().then(() => {
        const objetivo = leerTicketObjetivoURL();
        if (!objetivo) return;

        const indice = ticketsDelDia.findIndex(t => String(t.ticket_id) === String(objetivo.ticketId));
        if (indice >= 0 && indice !== indiceActual) {
            indiceActual = indice;
            renderActual();
        }
    });
});

window.addEventListener("resize", ajustarNumeroTicket);

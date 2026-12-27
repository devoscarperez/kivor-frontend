const params = new URLSearchParams(window.location.search);
const TICKET_ID = params.get("ticket_id");

let ticketActual = null;
let profesionalesActuales = [];
let toastTimeout = null;

// Mismo agrupamiento y traducción que ya usa ticketm.js -no se
// inventa un lenguaje visual nuevo, se reutiliza el existente.
const STATUS_GRUPO_TP = {
    "Inactive": "error",
    "Assigned": "warning",
    "Started": "info",
    "Canceled": "error",
    "Unserved": "error",
};

const STATUS_ES_TP = {
    "Inactive": "Inactivo",
    "Assigned": "Asignado",
    "Started": "Iniciado",
    "Completed": "Completado",
    "Approved": "Aprobado",
    "Finished": "Finalizado",
    "Canceled": "Cancelado",
    "Unserved": "Sin servicio",
};

// Catálogo de familias (lindasylunaticas.product_family) para el
// selector obligatorio al agregar una clienta a una profesional -se
// carga una sola vez al iniciar la pantalla.
let familiasDisponiblesTp = [];

async function cargarFamiliasTp() {
    try {
        const response = await fetch(`${API_BASE}/ticket/families`, { headers: authHeaders() });
        if (response.status === 401) { window.location.href = "login.html"; return; }
        const familias = await response.json();
        familiasDisponiblesTp = Array.isArray(familias) ? familias : [];
    } catch (error) {
        console.error("Error cargando familias:", error);
        familiasDisponiblesTp = [];
    }
}

function authHeaders() {
    const t = sessionStorage.getItem("access_token");
    return { "Authorization": `Bearer ${t}` };
}

function escapeHtml(valor) {
    if (valor === null || valor === undefined) return "";
    return String(valor)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

function mostrarToast(texto, esError = false) {
    const toast = document.getElementById("toast");
    if (!toast) return;

    toast.textContent = texto;
    toast.classList.toggle("toast-error", esError);
    toast.classList.add("visible");

    if (toastTimeout) clearTimeout(toastTimeout);
    toastTimeout = setTimeout(() => toast.classList.remove("visible"), 3500);
}

async function extraerMensajeError(response, mensajePorDefecto) {
    try {
        const data = await response.json();
        return data.detail || mensajePorDefecto;
    } catch (e) {
        return mensajePorDefecto;
    }
}

function formatearFecha(valor) {
    if (!valor) return "-";
    const fecha = new Date(valor);
    if (isNaN(fecha.getTime())) return "-";
    return fecha.toLocaleString("es-CL", { dateStyle: "short", timeStyle: "short", hour12: false });
}

function fechaLocalISO(fecha) {
    const anio = fecha.getFullYear();
    const mes = String(fecha.getMonth() + 1).padStart(2, "0");
    const dia = String(fecha.getDate()).padStart(2, "0");
    return `${anio}-${mes}-${dia}`;
}

function horaLocalHHMM(fecha) {
    const horas = String(fecha.getHours()).padStart(2, "0");
    const minutos = String(fecha.getMinutes()).padStart(2, "0");
    return `${horas}:${minutos}`;
}

async function cargarTicket() {
    try {
        const response = await fetch(`${API_BASE}/ticket/${TICKET_ID}`, {
            headers: authHeaders()
        });

        if (response.status === 401) {
            window.location.href = "login.html";
            return;
        }

        if (!response.ok) {
            const mensaje = await extraerMensajeError(response, "No se pudo cargar el ticket.");
            throw new Error(mensaje);
        }

        ticketActual = await response.json();
        renderCabecera(ticketActual);

    } catch (error) {
        console.error("Error cargando ticket:", error);
        mostrarToast(error.message || "No se pudo cargar el ticket.", true);
    }
}

function renderCabecera(t) {
    const nombreClienta = t.customer_full_name || t.customer_nickname || "Sin clienta titular asignada";

    document.getElementById("cabeceraTicket").innerHTML = `
        <strong>Ticket #${escapeHtml(t.ticket_id)}</strong> · <strong>${escapeHtml(t.ticket_status)}</strong><br>
        Titular: <strong>${escapeHtml(nombreClienta)}</strong>
    `;
}

async function cargarProfesionales() {
    try {
        const response = await fetch(`${API_BASE}/ticket/${TICKET_ID}/professionals`, {
            headers: authHeaders()
        });

        if (response.status === 401) {
            window.location.href = "login.html";
            return;
        }

        if (!response.ok) {
            const mensaje = await extraerMensajeError(response, "No se pudieron cargar las profesionales.");
            throw new Error(mensaje);
        }

        profesionalesActuales = await response.json();
        renderProfesionales(profesionalesActuales);

    } catch (error) {
        console.error("Error cargando profesionales:", error);
        mostrarToast(error.message || "No se pudieron cargar las profesionales.", true);
    }
}

function renderProfesionales(lista) {
    const contenedor = document.getElementById("listaProfesionales");
    const vacio = document.getElementById("sinProfesionales");

    contenedor.innerHTML = "";

    if (!lista.length) {
        vacio.classList.remove("hidden");
        return;
    }

    vacio.classList.add("hidden");

    lista.forEach(p => {
        const bloque = document.createElement("div");
        bloque.className = "bloque-profesional";

        const chips = p.customers.map(c => {
            const tieneCambioHora = c.ticket_professional_customer_booking_end_date
                && c.ticket_professional_customer_booking_date
                && new Date(c.ticket_professional_customer_booking_end_date).getTime()
                    !== new Date(c.ticket_professional_customer_booking_date).getTime();

            const textoHora = tieneCambioHora
                ? `${formatearFecha(c.ticket_professional_customer_booking_date)} → ${formatearFecha(c.ticket_professional_customer_booking_end_date)}`
                : formatearFecha(c.ticket_professional_customer_booking_date);

            const grupoEstado = STATUS_GRUPO_TP[c.ticket_professional_customer_status] || "neutral";
            const textoEstado = STATUS_ES_TP[c.ticket_professional_customer_status] || c.ticket_professional_customer_status || "";

            return `
            <div class="clienta-item">
                <span class="chip-clienta">
                    ${escapeHtml(c.customer_full_name || c.customer_nickname)}
                    <span class="tpc-estado grupo-${grupoEstado}">${escapeHtml(textoEstado)}</span>
                    <button data-quitar-clienta="${c.ticket_professional_customer_id}" data-tp-id="${p.ticket_professional_id}" aria-label="Quitar clienta">×</button>
                </span>
                <div class="clienta-item-columnas">
                    <div class="clienta-item-columna">
                        <button class="ticket-booking" data-tpc-booking="${c.ticket_professional_customer_id}" data-tp-id="${p.ticket_professional_id}">
                            ${textoHora}
                        </button>
                        <button class="ticket-booking-end" data-tpc-booking-end="${c.ticket_professional_customer_id}" data-tp-id="${p.ticket_professional_id}">
                            Cambio de hora
                        </button>
                    </div>
                    <div class="clienta-item-columna">
                        <span class="clienta-item-valor">${escapeHtml(c.ticket_professional_customer_family || "sin asignar")}</span>
                        <button class="ticket-booking-end" data-tpc-familia="${c.ticket_professional_customer_id}" data-tp-id="${p.ticket_professional_id}">
                            Cambio Familia
                        </button>
                    </div>
                </div>
            </div>
        `;
        }).join("");

        bloque.innerHTML = `
            <div class="bloque-profesional-header">
                <span class="bloque-profesional-nombre">${escapeHtml(p.professional_name || p.professional_nickname)}</span>
                <button class="btn-quitar-profesional" data-quitar-profesional="${p.ticket_professional_id}" aria-label="Quitar profesional">×</button>
            </div>
            <div class="clientas-profesional">
                ${chips}
                <span class="acciones-clienta-profesional">
                    <button class="btn-usar-titular" data-usar-titular="${p.ticket_professional_id}">Usar titular</button>
                    <button class="btn-agregar-clienta" data-agregar-clienta="${p.ticket_professional_id}">+ Agregar clienta</button>
                </span>
            </div>
        `;

        contenedor.appendChild(bloque);
    });

    contenedor.querySelectorAll("[data-quitar-profesional]").forEach(btn => {
        btn.addEventListener("click", () => quitarProfesional(Number(btn.dataset.quitarProfesional)));
    });

    contenedor.querySelectorAll("[data-usar-titular]").forEach(btn => {
        btn.addEventListener("click", () => usarTitular(Number(btn.dataset.usarTitular)));
    });

    contenedor.querySelectorAll("[data-agregar-clienta]").forEach(btn => {
        const ticketProfessionalId = Number(btn.dataset.agregarClienta);
        btn.addEventListener("click", () => {
            abrirSelectorClienta((clienta) => abrirPopupFamilia({ modo: "agregar", ticketProfessionalId, clienta }, null));
        });
    });

    contenedor.querySelectorAll("[data-tpc-familia]").forEach(btn => {
        const ticketProfessionalCustomerId = Number(btn.dataset.tpcFamilia);
        const ticketProfessionalId = Number(btn.dataset.tpId);
        btn.addEventListener("click", () => {
            const profesional = profesionalesActuales.find(p => p.ticket_professional_id === ticketProfessionalId);
            const clienta = profesional
                ? profesional.customers.find(c => c.ticket_professional_customer_id === ticketProfessionalCustomerId)
                : null;

            abrirPopupFamilia(
                { modo: "editar", ticketProfessionalId, ticketProfessionalCustomerId },
                clienta ? clienta.ticket_professional_customer_family : null
            );
        });
    });

    contenedor.querySelectorAll("[data-quitar-clienta]").forEach(btn => {
        const ticketProfessionalCustomerId = Number(btn.dataset.quitarClienta);
        const ticketProfessionalId = Number(btn.dataset.tpId);
        btn.addEventListener("click", () => quitarClienta(ticketProfessionalId, ticketProfessionalCustomerId));
    });

    contenedor.querySelectorAll("[data-tpc-booking]").forEach(btn => {
        const ticketProfessionalCustomerId = Number(btn.dataset.tpcBooking);
        const ticketProfessionalId = Number(btn.dataset.tpId);
        btn.addEventListener("click", () => {
            abrirPopupAgendamientoClienta(ticketProfessionalId, ticketProfessionalCustomerId);
        });
    });

    contenedor.querySelectorAll("[data-tpc-booking-end]").forEach(btn => {
        const ticketProfessionalCustomerId = Number(btn.dataset.tpcBookingEnd);
        const ticketProfessionalId = Number(btn.dataset.tpId);
        btn.addEventListener("click", () => {
            abrirPopupCambioHora(ticketProfessionalId, ticketProfessionalCustomerId);
        });
    });
}

async function agregarProfesional(profesional) {
    // El backend hace upsert (ON CONFLICT ... DO UPDATE): si la
    // profesional ya estaba en el ticket, no se crea un bloque nuevo
    // ni cambia nada -pero antes igual se mostraba "agregada", dando
    // a entender que pasó algo que en realidad no pasó. Se guarda si
    // ya estaba ANTES de la petición para elegir el mensaje correcto.
    const yaEstaba = profesionalesActuales.some(p => p.professional_id === profesional.professional_id);

    try {
        const response = await fetch(`${API_BASE}/ticket/${TICKET_ID}/professionals`, {
            method: "POST",
            headers: { ...authHeaders(), "Content-Type": "application/json" },
            body: JSON.stringify({ professional_id: profesional.professional_id })
        });

        if (response.status === 401) {
            window.location.href = "login.html";
            return;
        }

        if (!response.ok) {
            const mensaje = await extraerMensajeError(response, "No se pudo agregar la profesional.");
            throw new Error(mensaje);
        }

        const datos = await response.json();
        await cargarProfesionales();

        const nombre = profesional.professional_name || profesional.professional_nickname;

        if (yaEstaba) {
            // Si ya estaba, seleccionarla de nuevo no tiene nada más que
            // hacer por sí solo -el usuario casi siempre la busca porque
            // quiere agendarle una atención nueva. Se sigue el flujo
            // directo a elegir clienta (y después familia/fecha/hora)
            // para esa misma profesional, en vez de dejarlo solo con el
            // aviso y sin poder continuar.
            mostrarToast(`${nombre} ya estaba en este ticket`);
            abrirSelectorClienta((clienta) =>
                abrirPopupFamilia({ modo: "agregar", ticketProfessionalId: datos.ticket_professional_id, clienta }, null)
            );
        } else {
            mostrarToast(`${nombre} agregada`);
        }

    } catch (error) {
        console.error("Error agregando profesional:", error);
        mostrarToast(error.message || "No se pudo agregar la profesional.", true);
    }
}

async function quitarProfesional(ticketProfessionalId) {
    if (!confirm("¿Quitar esta profesional del ticket? También se quitan sus clientas asignadas.")) return;

    try {
        const response = await fetch(`${API_BASE}/ticket/${TICKET_ID}/professionals/${ticketProfessionalId}`, {
            method: "DELETE",
            headers: authHeaders()
        });

        if (response.status === 401) {
            window.location.href = "login.html";
            return;
        }

        if (!response.ok) {
            const mensaje = await extraerMensajeError(response, "No se pudo quitar la profesional.");
            throw new Error(mensaje);
        }

        await cargarProfesionales();
        mostrarToast("Profesional quitada");

    } catch (error) {
        console.error("Error quitando profesional:", error);
        mostrarToast(error.message || "No se pudo quitar la profesional.", true);
    }
}

async function agregarClienta(ticketProfessionalId, clienta, family, bookingDate) {
    try {
        const response = await fetch(`${API_BASE}/ticket/${TICKET_ID}/professionals/${ticketProfessionalId}/customers`, {
            method: "POST",
            headers: { ...authHeaders(), "Content-Type": "application/json" },
            body: JSON.stringify({ customer_id: clienta.customer_id, booking_date: bookingDate, family })
        });

        if (response.status === 401) {
            window.location.href = "login.html";
            return;
        }

        if (!response.ok) {
            const mensaje = await extraerMensajeError(response, "No se pudo agregar la clienta.");
            throw new Error(mensaje);
        }

        await cargarProfesionales();
        mostrarToast("Clienta agregada");

    } catch (error) {
        console.error("Error agregando clienta:", error);
        mostrarToast(error.message || "No se pudo agregar la clienta.", true);
    }
}

async function usarTitular(ticketProfessionalId) {
    if (!ticketActual || !ticketActual.ticket_customer_id) {
        mostrarToast("El ticket no tiene clienta titular asignada.", true);
        return;
    }

    abrirPopupFamilia(
        { modo: "agregar", ticketProfessionalId, clienta: { customer_id: ticketActual.ticket_customer_id } },
        null
    );
}

// El mismo modal sirve para dos cosas: elegir la familia al agregar
// una atención nueva ("agregar"), y corregir la familia de una ya
// existente ("editar") -antes esto último no se podía hacer en
// absoluto, la familia quedaba invisible y fija una vez elegida.
// contexto trae lo que hace falta para cada modo; familiaActual
// precarga el <select> cuando se abre para editar (en "agregar"
// siempre es null, no hay nada que precargar todavía).
let contextoFamiliaModal = null;

function abrirPopupFamilia(contexto, familiaActual) {
    contextoFamiliaModal = contexto;

    const select = document.getElementById("familiaSelector");
    select.innerHTML = `<option value="">Selecciona una familia...</option>` +
        familiasDisponiblesTp.map(f => {
            const marcada = f === familiaActual ? " selected" : "";
            return `<option value="${escapeHtml(f)}"${marcada}>${escapeHtml(f)}</option>`;
        }).join("");
    select.value = familiaActual || "";

    // La fecha/hora solo se pide al "agregar" (atencion nueva) -antes
    // agregarClienta() siempre usaba la hora exacta del momento, sin
    // dejar elegir otra. Dos atenciones seguidas a la misma
    // profesional+clienta caian en el mismo minuto y chocaban contra
    // UNIQUE(ticket_professional_id, customer_id, booking_date) -por
    // eso "no dejaba agregar dos veces", a diferencia de ticketm.html
    // que si permite elegir una hora distinta cada vez. Al "editar"
    // no aplica: la fecha de la atencion ya existente se corrige
    // aparte, con el boton "Cambio de hora".
    const fechaHoraWrap = document.getElementById("familiaFechaHoraWrap");
    if (contexto.modo === "agregar") {
        fechaHoraWrap.hidden = false;
        const ahora = new Date();
        document.getElementById("familiaFecha").value = fechaLocalISO(ahora);
        document.getElementById("familiaHora").value = horaLocalHHMM(ahora);
    } else {
        fechaHoraWrap.hidden = true;
    }

    actualizarBotonFamiliaGuardar();

    document.getElementById("familiaModal").classList.add("activa");
    document.body.style.overflow = "hidden";
}

function actualizarBotonFamiliaGuardar() {
    const boton = document.getElementById("familiaGuardar");
    if (!contextoFamiliaModal) { boton.disabled = true; return; }

    const family = document.getElementById("familiaSelector").value;

    if (contextoFamiliaModal.modo === "agregar") {
        const fecha = document.getElementById("familiaFecha").value;
        const hora = document.getElementById("familiaHora").value;
        boton.disabled = !(family && fecha && hora);
    } else {
        boton.disabled = !family;
    }
}

function cerrarPopupFamilia() {
    document.getElementById("familiaModal").classList.remove("activa");
    document.body.style.overflow = "";
    contextoFamiliaModal = null;
}

async function confirmarFamilia() {
    if (!contextoFamiliaModal) return;

    const family = document.getElementById("familiaSelector").value;
    if (!family) return;

    const contexto = contextoFamiliaModal;

    if (contexto.modo === "agregar") {
        const fecha = document.getElementById("familiaFecha").value;
        const hora = document.getElementById("familiaHora").value;
        if (!fecha || !hora) return;

        const bookingDate = `${fecha}T${hora}:00`;
        cerrarPopupFamilia();
        await agregarClienta(contexto.ticketProfessionalId, contexto.clienta, family, bookingDate);
    } else {
        cerrarPopupFamilia();
        await editarFamilia(contexto.ticketProfessionalId, contexto.ticketProfessionalCustomerId, family);
    }
}

async function editarFamilia(ticketProfessionalId, ticketProfessionalCustomerId, family) {
    try {
        const response = await fetch(
            `${API_BASE}/ticket/${TICKET_ID}/professionals/${ticketProfessionalId}/customers/${ticketProfessionalCustomerId}/family`,
            {
                method: "PATCH",
                headers: { ...authHeaders(), "Content-Type": "application/json" },
                body: JSON.stringify({ family })
            }
        );

        if (response.status === 401) {
            window.location.href = "login.html";
            return;
        }

        if (!response.ok) {
            const mensaje = await extraerMensajeError(response, "No se pudo actualizar la familia.");
            throw new Error(mensaje);
        }

        await cargarProfesionales();
        mostrarToast("Familia actualizada");

    } catch (error) {
        console.error("Error actualizando familia:", error);
        mostrarToast(error.message || "No se pudo actualizar la familia.", true);
    }
}

async function quitarClienta(ticketProfessionalId, ticketProfessionalCustomerId) {
    try {
        const response = await fetch(
            `${API_BASE}/ticket/${TICKET_ID}/professionals/${ticketProfessionalId}/customers/${ticketProfessionalCustomerId}`,
            { method: "DELETE", headers: authHeaders() }
        );

        if (response.status === 401) {
            window.location.href = "login.html";
            return;
        }

        if (!response.ok) {
            const mensaje = await extraerMensajeError(response, "No se pudo quitar la clienta.");
            throw new Error(mensaje);
        }

        await cargarProfesionales();
        mostrarToast("Clienta quitada");

    } catch (error) {
        console.error("Error quitando clienta:", error);
        mostrarToast(error.message || "No se pudo quitar la clienta.", true);
    }
}

let tpcContextoEnEdicion = null;

function abrirPopupAgendamientoClienta(ticketProfessionalId, ticketProfessionalCustomerId) {
    tpcContextoEnEdicion = { ticketProfessionalId, ticketProfessionalCustomerId };

    const profesional = profesionalesActuales.find(p => p.ticket_professional_id === ticketProfessionalId);
    const clienta = profesional
        ? profesional.customers.find(c => c.ticket_professional_customer_id === ticketProfessionalCustomerId)
        : null;

    const fecha = clienta && clienta.ticket_professional_customer_booking_date
        ? new Date(clienta.ticket_professional_customer_booking_date)
        : new Date();

    document.getElementById("tpcBookingFecha").value = fechaLocalISO(fecha);
    document.getElementById("tpcBookingHora").value = horaLocalHHMM(fecha);

    document.getElementById("tpcBookingModal").classList.add("activa");
    document.body.style.overflow = "hidden";
}

function cerrarPopupAgendamientoClienta() {
    document.getElementById("tpcBookingModal").classList.remove("activa");
    document.body.style.overflow = "";
    tpcContextoEnEdicion = null;
}

function abrirPopupCambioHora(ticketProfessionalId, ticketProfessionalCustomerId) {
    tpcContextoEnEdicion = { ticketProfessionalId, ticketProfessionalCustomerId };

    const profesional = profesionalesActuales.find(p => p.ticket_professional_id === ticketProfessionalId);
    const clienta = profesional
        ? profesional.customers.find(c => c.ticket_professional_customer_id === ticketProfessionalCustomerId)
        : null;

    const fecha = clienta && clienta.ticket_professional_customer_booking_end_date
        ? new Date(clienta.ticket_professional_customer_booking_end_date)
        : new Date();

    document.getElementById("tpcBookingEndFecha").value = fechaLocalISO(fecha);
    document.getElementById("tpcBookingEndHora").value = horaLocalHHMM(fecha);

    document.getElementById("tpcBookingEndModal").classList.add("activa");
    document.body.style.overflow = "hidden";
}

function cerrarPopupCambioHora() {
    document.getElementById("tpcBookingEndModal").classList.remove("activa");
    document.body.style.overflow = "";
    tpcContextoEnEdicion = null;
}

async function guardarCambioHora() {
    if (!tpcContextoEnEdicion) return;

    const fecha = document.getElementById("tpcBookingEndFecha").value;
    const hora = document.getElementById("tpcBookingEndHora").value;
    if (!fecha || !hora) return;

    const { ticketProfessionalId, ticketProfessionalCustomerId } = tpcContextoEnEdicion;
    const bookingEndDate = `${fecha}T${hora}:00`;

    try {
        const response = await fetch(
            `${API_BASE}/ticket/${TICKET_ID}/professionals/${ticketProfessionalId}/customers/${ticketProfessionalCustomerId}/booking-end-date`,
            {
                method: "PATCH",
                headers: { ...authHeaders(), "Content-Type": "application/json" },
                body: JSON.stringify({ booking_end_date: bookingEndDate })
            }
        );

        if (response.status === 401) {
            window.location.href = "login.html";
            return;
        }

        if (!response.ok) {
            const mensaje = await extraerMensajeError(response, "No se pudo actualizar la hora.");
            throw new Error(mensaje);
        }

        const actualizado = await response.json();

        const profesional = profesionalesActuales.find(p => p.ticket_professional_id === ticketProfessionalId);
        const clienta = profesional
            ? profesional.customers.find(c => c.ticket_professional_customer_id === ticketProfessionalCustomerId)
            : null;
        if (clienta) {
            clienta.ticket_professional_customer_booking_end_date = actualizado.ticket_professional_customer_booking_end_date;
        }

        renderProfesionales(profesionalesActuales);
        mostrarToast("Hora actualizada");
        cerrarPopupCambioHora();

    } catch (error) {
        console.error("Error actualizando la hora:", error);
        mostrarToast(error.message || "No se pudo actualizar la hora.", true);
    }
}

async function guardarAgendamientoClienta() {
    if (!tpcContextoEnEdicion) return;

    const fecha = document.getElementById("tpcBookingFecha").value;
    const hora = document.getElementById("tpcBookingHora").value;
    if (!fecha || !hora) return;

    const { ticketProfessionalId, ticketProfessionalCustomerId } = tpcContextoEnEdicion;
    const bookingDate = `${fecha}T${hora}:00`;

    try {
        const response = await fetch(
            `${API_BASE}/ticket/${TICKET_ID}/professionals/${ticketProfessionalId}/customers/${ticketProfessionalCustomerId}/booking-date`,
            {
                method: "PATCH",
                headers: { ...authHeaders(), "Content-Type": "application/json" },
                body: JSON.stringify({ booking_date: bookingDate })
            }
        );

        if (response.status === 401) {
            window.location.href = "login.html";
            return;
        }

        if (!response.ok) {
            const mensaje = await extraerMensajeError(response, "No se pudo actualizar la fecha de agendamiento.");
            throw new Error(mensaje);
        }

        const actualizado = await response.json();

        const profesional = profesionalesActuales.find(p => p.ticket_professional_id === ticketProfessionalId);
        const clienta = profesional
            ? profesional.customers.find(c => c.ticket_professional_customer_id === ticketProfessionalCustomerId)
            : null;
        if (clienta) {
            clienta.ticket_professional_customer_booking_date = actualizado.ticket_professional_customer_booking_date;
            clienta.ticket_professional_customer_booking_end_date = actualizado.ticket_professional_customer_booking_end_date;
        }

        renderProfesionales(profesionalesActuales);
        mostrarToast("Fecha de agendamiento actualizada");
        cerrarPopupAgendamientoClienta();

    } catch (error) {
        console.error("Error actualizando agendamiento:", error);
        mostrarToast(error.message || "No se pudo actualizar la fecha de agendamiento.", true);
    }
}

let clientaAgendaSeleccionada = null;

function abrirAgendaClienta() {
    clientaAgendaSeleccionada = null;
    document.getElementById("agendaFecha").value = fechaLocalISO(new Date());

    renderChipClientaAgenda();
    cargarAgendaClienta();

    document.getElementById("agendaModal").classList.add("activa");
    document.body.style.overflow = "hidden";
}

function cerrarAgendaClienta() {
    document.getElementById("agendaModal").classList.remove("activa");
    document.body.style.overflow = "";

    const sheet = document.querySelector("#agendaModal .cs-sheet");
    sheet.style.left = "";
    sheet.style.top = "";
    sheet.style.right = "";
    sheet.style.bottom = "";
    sheet.style.transform = "";
    sheet.style.transition = "";
}

let agendaDragState = null;

function iniciarArrastreAgenda(event) {
    if (event.target.closest("#agendaClose")) return;

    const sheet = document.querySelector("#agendaModal .cs-sheet");
    const rect = sheet.getBoundingClientRect();

    sheet.style.transition = "none";
    sheet.style.transform = "none";
    sheet.style.right = "auto";
    sheet.style.bottom = "auto";
    sheet.style.left = `${rect.left}px`;
    sheet.style.top = `${rect.top}px`;

    agendaDragState = {
        sheet,
        startX: event.clientX,
        startY: event.clientY,
        baseLeft: rect.left,
        baseTop: rect.top
    };

    document.body.style.userSelect = "none";
    document.addEventListener("pointermove", moverAgenda);
    document.addEventListener("pointerup", soltarAgenda);
}

function moverAgenda(event) {
    if (!agendaDragState) return;
    const dx = event.clientX - agendaDragState.startX;
    const dy = event.clientY - agendaDragState.startY;
    agendaDragState.sheet.style.left = `${agendaDragState.baseLeft + dx}px`;
    agendaDragState.sheet.style.top = `${agendaDragState.baseTop + dy}px`;
}

function soltarAgenda() {
    if (agendaDragState) agendaDragState.sheet.style.transition = "";
    agendaDragState = null;
    document.body.style.userSelect = "";
    document.removeEventListener("pointermove", moverAgenda);
    document.removeEventListener("pointerup", soltarAgenda);
}

function renderChipClientaAgenda() {
    const contenedor = document.getElementById("agendaClientaContenedor");

    if (!clientaAgendaSeleccionada) {
        contenedor.innerHTML = `
            <button id="btnClientaAgendaPopup" class="ticket-clienta clienta-vacia">+ Seleccionar clienta</button>
        `;
        document.getElementById("btnClientaAgendaPopup").addEventListener("click", () => {
            abrirSelectorClienta((clienta) => {
                clientaAgendaSeleccionada = clienta;
                renderChipClientaAgenda();
                cargarAgendaClienta();
            });
        });
        return;
    }

    const nombre = clientaAgendaSeleccionada.customer_full_name || clientaAgendaSeleccionada.customer_nickname || "(sin nombre)";

    contenedor.innerHTML = `
        <span class="chip-clienta">
            ${escapeHtml(nombre)}
            <button id="btnQuitarClientaAgendaPopup" aria-label="Quitar clienta">×</button>
        </span>
    `;
    document.getElementById("btnQuitarClientaAgendaPopup").addEventListener("click", () => {
        clientaAgendaSeleccionada = null;
        renderChipClientaAgenda();
        cargarAgendaClienta();
    });
}

async function cargarAgendaClienta() {
    const vacia = document.getElementById("agendaVacia");
    const tabla = document.getElementById("tablaAgenda");

    if (!clientaAgendaSeleccionada) {
        tabla.classList.add("hidden");
        vacia.classList.remove("hidden");
        vacia.textContent = "Selecciona una clienta y una fecha para ver sus atenciones.";
        return;
    }

    const fecha = document.getElementById("agendaFecha").value;
    if (!fecha) return;

    try {
        const response = await fetch(
            `${API_BASE}/customer/${clientaAgendaSeleccionada.customer_id}/agenda?date=${fecha}`,
            { headers: authHeaders() }
        );

        if (response.status === 401) {
            window.location.href = "login.html";
            return;
        }

        if (!response.ok) {
            const mensaje = await extraerMensajeError(response, "No se pudo cargar la agenda.");
            throw new Error(mensaje);
        }

        const atenciones = await response.json();
        renderAgendaClienta(atenciones || []);

    } catch (error) {
        console.error("Error cargando agenda:", error);
        mostrarToast(error.message || "No se pudo cargar la agenda.", true);
    }
}

function renderAgendaClienta(atenciones) {
    const vacia = document.getElementById("agendaVacia");
    const tabla = document.getElementById("tablaAgenda");
    const filas = document.getElementById("filasAgenda");

    if (!atenciones.length) {
        tabla.classList.add("hidden");
        vacia.classList.remove("hidden");
        vacia.textContent = "No hay atenciones programadas para esta clienta en esta fecha.";
        return;
    }

    vacia.classList.add("hidden");
    tabla.classList.remove("hidden");

    filas.innerHTML = atenciones.map((a, indice) => {
        const hora = horaLocalHHMM(new Date(a.booking_date));
        const nombre = a.professional_name || a.professional_nickname || "-";

        return `
            <tr>
                <td>${indice + 1}</td>
                <td>${escapeHtml(nombre)}</td>
                <td>${hora}</td>
                <td><a href="ticket-profesionales.html?ticket_id=${a.ticket_id}">#${a.ticket_id}</a></td>
            </tr>
        `;
    }).join("");
}

document.addEventListener("DOMContentLoaded", () => {
    if (!TICKET_ID) {
        mostrarToast("No se indicó el ticket. Volviendo a la lista...", true);
        setTimeout(() => { window.location.href = "ticket.html"; }, 1500);
        return;
    }

    cargarFamiliasTp();
    cargarTicket();
    cargarProfesionales();

    document.getElementById("btnRefrescarTp").addEventListener("click", () => {
        cargarTicket();
        cargarProfesionales();
    });

    document.getElementById("familiaClose").addEventListener("click", cerrarPopupFamilia);
    document.getElementById("familiaBackdrop").addEventListener("click", cerrarPopupFamilia);
    document.getElementById("familiaSelector").addEventListener("change", actualizarBotonFamiliaGuardar);
    document.getElementById("familiaFecha").addEventListener("input", actualizarBotonFamiliaGuardar);
    document.getElementById("familiaHora").addEventListener("input", actualizarBotonFamiliaGuardar);
    document.getElementById("familiaGuardar").addEventListener("click", confirmarFamilia);

    document.getElementById("btnAgregarProfesional").addEventListener("click", () => {
        abrirSelectorProfesionales((profesional) => agregarProfesional(profesional));
    });

    document.getElementById("tpcBookingClose").addEventListener("click", cerrarPopupAgendamientoClienta);
    document.getElementById("tpcBookingBackdrop").addEventListener("click", cerrarPopupAgendamientoClienta);
    document.getElementById("tpcBookingGuardar").addEventListener("click", guardarAgendamientoClienta);

    document.getElementById("tpcBookingEndClose").addEventListener("click", cerrarPopupCambioHora);
    document.getElementById("tpcBookingEndBackdrop").addEventListener("click", cerrarPopupCambioHora);
    document.getElementById("tpcBookingEndGuardar").addEventListener("click", guardarCambioHora);

    document.getElementById("agendaClose").addEventListener("click", cerrarAgendaClienta);
    document.getElementById("agendaBackdrop").addEventListener("click", cerrarAgendaClienta);
    document.getElementById("agendaFecha").addEventListener("change", cargarAgendaClienta);
    document.querySelector("#agendaModal .cs-sheet-header").addEventListener("pointerdown", iniciarArrastreAgenda);
});

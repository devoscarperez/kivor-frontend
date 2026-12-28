// Ticket Chat (profesional) — atenciones de HOY de la profesional
// conectada, en cualquier estado. Reutiliza el lenguaje visual de
// ticket-chat.js (circulo de estado con letra), pero agrega la
// interaccion de cambio de estado Asignado -> Iniciado -> Completado
// (doble tap sobre el circulo + confirmacion). El click en el resto
// de la fila no hace nada todavia (ingreso de servicios queda para
// otra instancia).

const STATUS_GRUPO_CHATP = {
    "Inactive": "error",
    "Assigned": "warning",
    "Started": "info",
    "Canceled": "error",
    "Unserved": "error",
};

const STATUS_ES_CHATP = {
    "Inactive": "Inactivo",
    "Assigned": "Asignado",
    "Started": "Iniciado",
    "Completed": "Completado",
    "Approved": "Aprobado",
    "Finished": "Finalizado",
    "Canceled": "Cancelado",
    "Unserved": "Sin servicio",
};

// Unicos estados con los que la profesional puede interactuar.
// Completado (y cualquier otro estado) queda de solo lectura.
const ESTADOS_INTERACTUABLES_CHATP = ["Assigned", "Started"];
const ARMADO_TIMEOUT_MS = 3000;

function authHeadersChatP() {
    const t = sessionStorage.getItem("access_token");
    return { "Authorization": `Bearer ${t}` };
}

function escapeHtmlChatP(valor) {
    if (valor === null || valor === undefined) return "";
    return String(valor)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

function formatearHoraChatP(valor) {
    if (!valor) return "-";
    const fecha = new Date(valor);
    if (isNaN(fecha.getTime())) return "-";
    return fecha.toLocaleTimeString("es-CL", { hour: "2-digit", minute: "2-digit", hour12: false });
}

function mostrarToastChatP(mensaje, esError = false) {
    const toast = document.getElementById("toastChatP");
    toast.textContent = mensaje;
    toast.classList.toggle("toast-error", esError);
    toast.classList.add("visible");
    clearTimeout(mostrarToastChatP._t);
    mostrarToastChatP._t = setTimeout(() => toast.classList.remove("visible"), 2500);
}

async function cargarAtencionesChatP() {
    const response = await fetch(`${API_BASE}/professional/me/atenciones-hoy`, {
        headers: authHeadersChatP()
    });

    if (response.status === 401) {
        window.location.href = "login.html";
        return [];
    }

    const data = await response.json();
    if (!response.ok || !Array.isArray(data)) {
        throw new Error(data?.detail || "Respuesta inesperada del servidor.");
    }
    return data;
}

function construirFilaHTMLChatP(item) {
    const estado = item.ticket_professional_customer_status;
    const grupo = STATUS_GRUPO_CHATP[estado] || "neutral";
    const textoEstado = STATUS_ES_CHATP[estado] || estado || "";
    const letraEstado = textoEstado.charAt(0).toUpperCase();
    const interactuable = ESTADOS_INTERACTUABLES_CHATP.includes(estado);
    const clienta = item.customer_full_name || item.customer_nickname || "Sin clienta";
    const familia = item.ticket_professional_customer_family || "";
    const hora = formatearHoraChatP(item.ticket_professional_customer_booking_date);

    const navegable = estado === "Started";

    return `
        <div class="chat-fila${navegable ? " chat-fila-navegable" : ""}"
             data-tpc-id="${item.ticket_professional_customer_id}"
             data-ticket-id="${item.ticket_id}"
             data-ticket-professional-id="${item.ticket_professional_id}">
            <span
                class="chat-avatar grupo-${grupo}${interactuable ? " chat-avatar-interactuable" : ""}"
                title="${escapeHtmlChatP(textoEstado)}"
                data-estado="${escapeHtmlChatP(estado)}"
                data-has-products="${item.has_products ? "1" : "0"}"
                ${interactuable ? 'data-interactuable="1"' : ""}
            >${escapeHtmlChatP(letraEstado)}</span>
            <div class="chat-info">
                <div class="chat-linea1">${escapeHtmlChatP(clienta)}</div>
                <div class="chat-linea2">
                    <span class="chat-familia">${escapeHtmlChatP(familia)}</span>
                    <span class="chat-hora">${hora}</span>
                </div>
            </div>
        </div>
    `;
}

// Dos grupos: Asignado+Iniciado primero (ya vienen ordenados por hora
// ascendente desde el backend), despues todo lo demas.
function renderAtencionesChatP(items) {
    const lista = document.getElementById("chatLista");

    if (!items.length) {
        lista.innerHTML = `<div class="chat-vacio">No tienes atenciones agendadas para hoy.</div>`;
        return;
    }

    const grupo1 = items.filter(i => ESTADOS_INTERACTUABLES_CHATP.includes(i.ticket_professional_customer_status));
    const grupo2 = items.filter(i => !ESTADOS_INTERACTUABLES_CHATP.includes(i.ticket_professional_customer_status));

    let html = grupo1.map(construirFilaHTMLChatP).join("");
    if (grupo2.length) {
        html += `<div class="chat-separador">Completadas y otros estados</div>`;
        html += grupo2.map(construirFilaHTMLChatP).join("");
    }

    lista.innerHTML = html;
}

async function cargarYRenderizarChatP() {
    const lista = document.getElementById("chatLista");
    lista.innerHTML = `<div class="chat-vacio">Cargando...</div>`;
    try {
        const items = await cargarAtencionesChatP();
        renderAtencionesChatP(items);
    } catch (error) {
        console.error("Error cargando atenciones:", error);
        lista.innerHTML = `<div class="chat-vacio">No se pudo cargar la lista. Intenta de nuevo.</div>`;
    }
}

let avatarArmadoChatP = null;
let armadoTimeoutChatP = null;

function desarmarChatP() {
    if (avatarArmadoChatP) avatarArmadoChatP.classList.remove("chat-avatar-armado");
    avatarArmadoChatP = null;
    clearTimeout(armadoTimeoutChatP);
}

async function ejecutarCambioEstadoChatP(ticketProfessionalCustomerId, accion) {
    const fila = document.querySelector(`.chat-fila[data-tpc-id="${ticketProfessionalCustomerId}"]`);
    if (!fila) return;

    try {
        const response = await fetch(
            `${API_BASE}/ticket/${fila.dataset.ticketId}/professionals/${fila.dataset.ticketProfessionalId}` +
            `/customers/${ticketProfessionalCustomerId}/${accion}`,
            { method: "PATCH", headers: authHeadersChatP() }
        );

        if (response.status === 401) {
            window.location.href = "login.html";
            return;
        }

        if (!response.ok) {
            const data = await response.json().catch(() => ({}));
            throw new Error(data.detail || "No se pudo actualizar el estado.");
        }

        mostrarToastChatP(accion === "start" ? "Atención iniciada" : "Atención completada");
        await cargarYRenderizarChatP();

    } catch (error) {
        console.error("Error cambiando estado:", error);
        mostrarToastChatP(error.message || "No se pudo actualizar el estado.", true);
    }
}

async function manejarClicAvatarChatP(avatar) {
    if (avatar.dataset.interactuable !== "1") return;

    if (avatarArmadoChatP !== avatar) {
        desarmarChatP();
        avatarArmadoChatP = avatar;
        avatar.classList.add("chat-avatar-armado");
        armadoTimeoutChatP = setTimeout(desarmarChatP, ARMADO_TIMEOUT_MS);
        return;
    }

    desarmarChatP();

    const estado = avatar.dataset.estado;
    const tpcId = avatar.closest(".chat-fila").dataset.tpcId;

    if (estado === "Assigned") {
        if (!confirm("¿Marcar esta atención como Iniciada?")) return;
        await ejecutarCambioEstadoChatP(tpcId, "start");
        return;
    }

    if (estado === "Started") {
        if (avatar.dataset.hasProducts !== "1") {
            mostrarToastChatP("No puedes completar: la atención no tiene servicios registrados.", true);
            return;
        }
        if (!confirm("¿Completar esta atención? No podrás editarla después.")) return;
        await ejecutarCambioEstadoChatP(tpcId, "complete-started");
        return;
    }
}

function inicializarClicAvatarChatP() {
    document.getElementById("chatLista").addEventListener("click", (e) => {
        const avatar = e.target.closest(".chat-avatar");
        if (!avatar) return;
        manejarClicAvatarChatP(avatar);
    });
}

// Clic en el resto de la fila (no en el circulo de estado): entra a
// ingreso de servicios, solo disponible mientras la atencion esta
// Iniciada (unico estado en que se pueden cargar servicios).
function inicializarClicFilaChatP() {
    document.getElementById("chatLista").addEventListener("click", (e) => {
        if (e.target.closest(".chat-avatar")) return;

        const fila = e.target.closest(".chat-fila");
        if (!fila) return;

        const avatar = fila.querySelector(".chat-avatar");
        if (!avatar || avatar.dataset.estado !== "Started") return;

        const params = new URLSearchParams();
        params.append("ticket_id", fila.dataset.ticketId);
        params.append("tp_id", fila.dataset.ticketProfessionalId);
        params.append("tpc_id", fila.dataset.tpcId);

        window.location.href = `ingreso-servicios.html?${params.toString()}`;
    });
}

inicializarClicAvatarChatP();
inicializarClicFilaChatP();
cargarYRenderizarChatP();

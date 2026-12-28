// Ingreso de Servicios — replica del flujo de servicios-profesional.js
// (mismo popup de seleccion en cascada Familia->Nivel2->Nivel3->Nivel4,
// misma logica de agregar/quitar servicio), pero acotado a UNA sola
// atencion (la que llega por querystring desde ticket-chat-p.html),
// en vez de listar el dia completo de la profesional.

let serviciosDisponibles = [];
let servicioSeleccionado = null;
let campoTerminalActivo = null;
let toastTimeout = null;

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

function horaLocalHHMM(fecha) {
    const horas = String(fecha.getHours()).padStart(2, "0");
    const minutos = String(fecha.getMinutes()).padStart(2, "0");
    return `${horas}:${minutos}`;
}

function formatearPrecio(valor) {
    const numero = Math.round(Number(valor) || 0);
    return `$${numero.toLocaleString("es-CL")}`;
}

function parametrosUrl() {
    const params = new URLSearchParams(window.location.search);
    return {
        ticketId: Number(params.get("ticket_id")),
        ticketProfessionalId: Number(params.get("tp_id")),
        ticketProfessionalCustomerId: Number(params.get("tpc_id")),
    };
}

async function cargarAtencion() {
    const { ticketProfessionalCustomerId } = parametrosUrl();

    const response = await fetch(`${API_BASE}/professional/me/atenciones-hoy`, {
        headers: authHeaders()
    });

    if (response.status === 401) {
        window.location.href = "login.html";
        return null;
    }

    if (!response.ok) {
        throw new Error(await extraerMensajeError(response, "No se pudo cargar la atención."));
    }

    const items = await response.json();
    return items.find(i => i.ticket_professional_customer_id === ticketProfessionalCustomerId) || null;
}

function renderAtencion(item) {
    const tarjeta = document.getElementById("isTarjeta");
    const vacia = document.getElementById("isVacia");
    const btnAgregar = document.getElementById("btnAgregarServicioIs");

    if (!item) {
        tarjeta.classList.add("hidden");
        vacia.classList.remove("hidden");
        btnAgregar.disabled = true;
        return;
    }

    vacia.classList.add("hidden");
    tarjeta.classList.remove("hidden");

    const nombre = item.customer_full_name || item.customer_nickname || "(sin nombre)";
    const hora = item.ticket_professional_customer_booking_date
        ? horaLocalHHMM(new Date(item.ticket_professional_customer_booking_date))
        : "-";

    document.getElementById("isClienta").textContent = nombre;
    document.getElementById("isMeta").textContent = `${hora} · Ticket #${item.ticket_id}`;

    // Solo se puede ingresar/quitar servicios mientras la atencion
    // esta Iniciada -en cualquier otro estado queda de solo lectura.
    const puedeEditar = item.ticket_professional_customer_status === "Started";
    btnAgregar.disabled = !puedeEditar;

    const lista = document.getElementById("isListaServicios");

    if (!item.products.length) {
        lista.innerHTML = `<div class="servicio-sp-sin-servicios">Sin servicios asignados aún.</div>`;
        return;
    }

    lista.innerHTML = item.products.map(p => `
        <div class="is-servicio-linea">
            <span>${escapeHtml(p.product_label || p.product_name)}</span>
            <span class="servicio-sp-precio">${formatearPrecio(p.unit_price)}</span>
            ${puedeEditar ? `
                <button class="btn-quitar-servicio-sp" data-tpcp-id="${p.ticket_professional_customer_product_id}" aria-label="Eliminar servicio">✕</button>
            ` : ""}
        </div>
    `).join("");

    if (puedeEditar) {
        lista.querySelectorAll(".btn-quitar-servicio-sp").forEach(btn => {
            btn.addEventListener("click", () => quitarServicio(Number(btn.dataset.tpcpId)));
        });
    }
}

async function cargarYRenderizar() {
    try {
        const item = await cargarAtencion();
        renderAtencion(item);
    } catch (error) {
        console.error("Error cargando atención:", error);
        mostrarToast(error.message || "No se pudo cargar la atención.", true);
    }
}

async function quitarServicio(ticketProfessionalCustomerProductId) {
    if (!confirm("¿Eliminar este servicio?")) return;

    const { ticketId, ticketProfessionalId, ticketProfessionalCustomerId } = parametrosUrl();

    try {
        const response = await fetch(
            `${API_BASE}/ticket/${ticketId}/professionals/${ticketProfessionalId}` +
            `/customers/${ticketProfessionalCustomerId}/products/${ticketProfessionalCustomerProductId}`,
            { method: "DELETE", headers: authHeaders() }
        );

        if (response.status === 401) {
            window.location.href = "login.html";
            return;
        }

        if (!response.ok) {
            throw new Error(await extraerMensajeError(response, "No se pudo eliminar el servicio."));
        }

        await cargarYRenderizar();
        mostrarToast("Servicio eliminado");

    } catch (error) {
        console.error("Error eliminando servicio:", error);
        mostrarToast(error.message || "No se pudo eliminar el servicio.", true);
    }
}

// ---- Selector de servicio: copia 1:1 de la logica en cascada de
// servicios-profesional.js (familia -> nivel2 -> nivel3 -> nivel4). ----

function limpiarSelect(select, placeholder) {
    select.innerHTML = `<option value="">${placeholder}</option>`;
}

function llenarSelect(select, valores) {
    valores.forEach(valor => {
        const opcion = document.createElement("option");
        opcion.value = valor;
        opcion.textContent = valor;
        select.appendChild(opcion);
    });
}

function mostrarCampo(id, mostrar) {
    const el = document.getElementById(id);
    if (el) el.classList.toggle("hidden", !mostrar);
}

function llenarSelectConServicios(select, servicios) {
    servicios.forEach(servicio => {
        const opcion = document.createElement("option");
        opcion.value = servicio.service_master_id;
        opcion.textContent = servicio.nivel_4 || servicio.clave;
        select.appendChild(opcion);
    });
}

const CAMPO_POR_SELECT = {
    servicioNivel2: "campoNivel2",
    servicioNivel3: "campoNivel3",
    servicioNivel4: "campoNivel4",
};

function resolverTerminal(idSelect, servicios) {
    serviciosDisponibles = servicios;
    const select = document.getElementById(idSelect);
    const campo = CAMPO_POR_SELECT[idSelect];

    if (servicios.length === 1) {
        servicioSeleccionado = servicios[0];
        campoTerminalActivo = null;
        mostrarCampo(campo, false);
        document.getElementById("servicioAgregar").disabled = false;
        return;
    }

    campoTerminalActivo = idSelect;
    llenarSelectConServicios(select, servicios);
    select.disabled = false;
    mostrarCampo(campo, true);
}

async function abrirPopupServicio() {
    const selectFamilia = document.getElementById("servicioFamilia");
    const selectNivel2 = document.getElementById("servicioNivel2");
    const selectNivel3 = document.getElementById("servicioNivel3");
    const selectNivel4 = document.getElementById("servicioNivel4");

    limpiarSelect(selectFamilia, "Selecciona...");
    limpiarSelect(selectNivel2, "Selecciona..."); selectNivel2.disabled = true;
    limpiarSelect(selectNivel3, "Selecciona..."); selectNivel3.disabled = true;
    limpiarSelect(selectNivel4, "Selecciona..."); selectNivel4.disabled = true;
    mostrarCampo("campoNivel2", true);
    mostrarCampo("campoNivel3", true);
    mostrarCampo("campoNivel4", true);
    serviciosDisponibles = [];
    servicioSeleccionado = null;
    campoTerminalActivo = null;
    document.getElementById("servicioAgregar").disabled = true;

    document.getElementById("servicioModal").classList.add("activa");
    document.body.style.overflow = "hidden";

    try {
        const opciones = await obtenerOpcionesServicio();
        llenarSelect(selectFamilia, opciones.familias);
    } catch (error) {
        console.error("Error cargando familias:", error);
        mostrarToast(error.message || "No se pudieron cargar los servicios.", true);
    }
}

function cerrarPopupServicio() {
    document.getElementById("servicioModal").classList.remove("activa");
    document.body.style.overflow = "";

    const sheet = document.querySelector("#servicioModal .cs-sheet");
    sheet.style.left = "";
    sheet.style.top = "";
    sheet.style.right = "";
    sheet.style.bottom = "";
    sheet.style.transform = "";
    sheet.style.transition = "";
}

let servicioDragState = null;

function iniciarArrastreServicio(event) {
    if (event.target.closest("#servicioClose")) return;

    const sheet = document.querySelector("#servicioModal .cs-sheet");
    const rect = sheet.getBoundingClientRect();

    sheet.style.transition = "none";
    sheet.style.transform = "none";
    sheet.style.right = "auto";
    sheet.style.bottom = "auto";
    sheet.style.left = `${rect.left}px`;
    sheet.style.top = `${rect.top}px`;

    servicioDragState = {
        sheet,
        startX: event.clientX,
        startY: event.clientY,
        baseLeft: rect.left,
        baseTop: rect.top
    };

    document.body.style.userSelect = "none";
    document.addEventListener("pointermove", moverServicio);
    document.addEventListener("pointerup", soltarServicio);
}

function moverServicio(event) {
    if (!servicioDragState) return;
    const dx = event.clientX - servicioDragState.startX;
    const dy = event.clientY - servicioDragState.startY;
    servicioDragState.sheet.style.left = `${servicioDragState.baseLeft + dx}px`;
    servicioDragState.sheet.style.top = `${servicioDragState.baseTop + dy}px`;
}

function soltarServicio() {
    if (servicioDragState) servicioDragState.sheet.style.transition = "";
    servicioDragState = null;
    document.body.style.userSelect = "";
    document.removeEventListener("pointermove", moverServicio);
    document.removeEventListener("pointerup", soltarServicio);
}

async function obtenerOpcionesServicio() {
    const familia = document.getElementById("servicioFamilia").value;
    const nivel2 = document.getElementById("servicioNivel2").value;
    const nivel3 = document.getElementById("servicioNivel3").value;

    const params = new URLSearchParams();
    if (familia) params.append("familia", familia);
    if (nivel2) params.append("nivel_2", nivel2);
    if (nivel3) params.append("nivel_3", nivel3);

    const response = await fetch(`${API_BASE}/precios-servicios/opciones?${params.toString()}`, {
        headers: authHeaders()
    });

    if (response.status === 401) {
        window.location.href = "login.html";
        throw new Error("Sesión expirada");
    }

    if (!response.ok) {
        throw new Error(await extraerMensajeError(response, "No se pudieron cargar los servicios."));
    }

    return response.json();
}

async function onCambioFamilia() {
    const selectNivel2 = document.getElementById("servicioNivel2");
    const selectNivel3 = document.getElementById("servicioNivel3");
    const selectNivel4 = document.getElementById("servicioNivel4");

    limpiarSelect(selectNivel2, "Selecciona..."); selectNivel2.disabled = true;
    limpiarSelect(selectNivel3, "Selecciona..."); selectNivel3.disabled = true;
    limpiarSelect(selectNivel4, "Selecciona..."); selectNivel4.disabled = true;
    mostrarCampo("campoNivel2", true);
    mostrarCampo("campoNivel3", false);
    mostrarCampo("campoNivel4", false);
    serviciosDisponibles = [];
    servicioSeleccionado = null;
    campoTerminalActivo = null;
    document.getElementById("servicioAgregar").disabled = true;

    const familia = document.getElementById("servicioFamilia").value;
    if (!familia) {
        mostrarCampo("campoNivel2", false);
        return;
    }

    try {
        const opciones = await obtenerOpcionesServicio();

        if (opciones.servicios.length) {
            resolverTerminal("servicioNivel2", opciones.servicios);
            return;
        }

        llenarSelect(selectNivel2, opciones.niveles_2);
        selectNivel2.disabled = false;
    } catch (error) {
        console.error("Error cargando nivel 2:", error);
        mostrarToast(error.message || "No se pudieron cargar los servicios.", true);
    }
}

async function onCambioNivel2() {
    if (campoTerminalActivo === "servicioNivel2") {
        const serviceMasterId = Number(document.getElementById("servicioNivel2").value);
        servicioSeleccionado = serviciosDisponibles.find(s => s.service_master_id === serviceMasterId) || null;
        document.getElementById("servicioAgregar").disabled = !servicioSeleccionado;
        return;
    }

    const selectNivel3 = document.getElementById("servicioNivel3");
    const selectNivel4 = document.getElementById("servicioNivel4");

    limpiarSelect(selectNivel3, "Selecciona..."); selectNivel3.disabled = true;
    limpiarSelect(selectNivel4, "Selecciona..."); selectNivel4.disabled = true;
    mostrarCampo("campoNivel3", true);
    mostrarCampo("campoNivel4", false);
    serviciosDisponibles = [];
    servicioSeleccionado = null;
    document.getElementById("servicioAgregar").disabled = true;

    const nivel2 = document.getElementById("servicioNivel2").value;
    if (!nivel2) {
        mostrarCampo("campoNivel3", false);
        return;
    }

    try {
        const opciones = await obtenerOpcionesServicio();

        if (opciones.servicios.length) {
            resolverTerminal("servicioNivel3", opciones.servicios);
            return;
        }

        llenarSelect(selectNivel3, opciones.niveles_3);
        selectNivel3.disabled = false;
    } catch (error) {
        console.error("Error cargando nivel 3:", error);
        mostrarToast(error.message || "No se pudieron cargar los servicios.", true);
    }
}

async function onCambioNivel3() {
    if (campoTerminalActivo === "servicioNivel3") {
        const serviceMasterId = Number(document.getElementById("servicioNivel3").value);
        servicioSeleccionado = serviciosDisponibles.find(s => s.service_master_id === serviceMasterId) || null;
        document.getElementById("servicioAgregar").disabled = !servicioSeleccionado;
        return;
    }

    const selectNivel4 = document.getElementById("servicioNivel4");

    limpiarSelect(selectNivel4, "Selecciona..."); selectNivel4.disabled = true;
    mostrarCampo("campoNivel4", true);
    serviciosDisponibles = [];
    servicioSeleccionado = null;
    document.getElementById("servicioAgregar").disabled = true;

    const nivel3 = document.getElementById("servicioNivel3").value;
    if (!nivel3) {
        mostrarCampo("campoNivel4", false);
        return;
    }

    try {
        const opciones = await obtenerOpcionesServicio();
        resolverTerminal("servicioNivel4", opciones.servicios);
    } catch (error) {
        console.error("Error cargando nivel 4:", error);
        mostrarToast(error.message || "No se pudieron cargar los servicios.", true);
    }
}

function onCambioNivel4() {
    const serviceMasterId = Number(document.getElementById("servicioNivel4").value);
    servicioSeleccionado = serviciosDisponibles.find(s => s.service_master_id === serviceMasterId) || null;
    document.getElementById("servicioAgregar").disabled = !servicioSeleccionado;
}

async function agregarServicio() {
    if (!servicioSeleccionado) return;

    const servicio = servicioSeleccionado;
    const { ticketId, ticketProfessionalId, ticketProfessionalCustomerId } = parametrosUrl();

    try {
        const response = await fetch(
            `${API_BASE}/ticket/${ticketId}/professionals/${ticketProfessionalId}/customers/${ticketProfessionalCustomerId}/products`,
            {
                method: "POST",
                headers: { ...authHeaders(), "Content-Type": "application/json" },
                body: JSON.stringify({
                    product_id: servicio.service_master_id,
                    product_name: servicio.clave,
                    unit_price: servicio.precio_lista,
                    professional_unit_price: servicio.precio_profesional,
                    quantity: 1,
                })
            }
        );

        if (response.status === 401) {
            window.location.href = "login.html";
            return;
        }

        if (!response.ok) {
            throw new Error(await extraerMensajeError(response, "No se pudo agregar el servicio."));
        }

        await cargarYRenderizar();
        mostrarToast("Servicio agregado");

        servicioSeleccionado = null;
        document.getElementById("servicioAgregar").disabled = true;
        if (campoTerminalActivo) {
            document.getElementById(campoTerminalActivo).value = "";
        }

    } catch (error) {
        console.error("Error agregando servicio:", error);
        mostrarToast(error.message || "No se pudo agregar el servicio.", true);
    }
}

document.addEventListener("DOMContentLoaded", () => {
    cargarYRenderizar();

    document.getElementById("btnRefrescarIs").addEventListener("click", cargarYRenderizar);
    document.getElementById("btnAgregarServicioIs").addEventListener("click", abrirPopupServicio);

    document.getElementById("servicioClose").addEventListener("click", cerrarPopupServicio);
    document.getElementById("servicioBackdrop").addEventListener("click", cerrarPopupServicio);
    document.getElementById("servicioAgregar").addEventListener("click", agregarServicio);
    document.querySelector("#servicioModal .cs-sheet-header").addEventListener("pointerdown", iniciarArrastreServicio);

    document.getElementById("servicioFamilia").addEventListener("change", onCambioFamilia);
    document.getElementById("servicioNivel2").addEventListener("change", onCambioNivel2);
    document.getElementById("servicioNivel3").addEventListener("change", onCambioNivel3);
    document.getElementById("servicioNivel4").addEventListener("change", onCambioNivel4);
});

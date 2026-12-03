// Cliente compartido de la API de Bocadito (sesión JWT, fetch y utilidades de interfaz).
// Se usa como módulo: import { api, ... } from "/src/api.js";

const TOKEN_KEY = "bocadito_token";
const USER_KEY = "bocadito_user";
const PANTRY_KEY = "bocadito-pantry-v1";

export const DEFAULT_RECIPE_IMAGE = "/public/assets/22c57.png";
export const LOGIN_PAGE = "/users/login.html";

// ---------- Sesión ----------
export function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function getUser() {
  try {
    return JSON.parse(localStorage.getItem(USER_KEY));
  } catch {
    return null;
  }
}

export function saveSession(token, user) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  if (user) localStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function clearSession() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}

export function isLoggedIn() {
  return Boolean(getToken());
}

// Para páginas privadas: si no hay token, manda al login y regresa después
export function requireLogin() {
  if (isLoggedIn()) return true;
  const back = encodeURIComponent(window.location.pathname + window.location.search);
  window.location.href = `${LOGIN_PAGE}?next=${back}`;
  return false;
}

// ---------- Peticiones ----------
export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

/**
 * Hace una petición a la API. Inyecta el JWT en el header x-auth si existe.
 * Lanza ApiError con el status y el mensaje del servidor si la respuesta no es 2xx.
 */
export async function api(path, { method = "GET", body, query, keepSession = false } = {}) {
  let url = path;
  if (query) {
    const params = new URLSearchParams();
    Object.entries(query).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== "") params.set(key, value);
    });
    const qs = params.toString();
    if (qs) url += `?${qs}`;
  }

  const headers = {};
  const token = getToken();
  if (token) headers["x-auth"] = token;
  if (body !== undefined) headers["Content-Type"] = "application/json";

  let response;
  try {
    response = await fetch(url, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(0, "No se pudo conectar con el servidor. Revisa tu conexión.");
  }

  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const message = (data && data.message) || `Error ${response.status}`;
    // Token vencido o inválido: se cierra la sesión local
    if (response.status === 401 && token && !keepSession) clearSession();
    throw new ApiError(response.status, message);
  }
  return data;
}

// Mensaje y acción estándar ante errores de API
export function handleApiError(error, notify) {
  if (error.status === 401) {
    notify("Tu sesión terminó. Vuelve a iniciar sesión.");
    window.setTimeout(requireLogin, 1200);
    return;
  }
  if (error.status === 0 || error.status >= 500) {
    showErrorBanner(error.message);
    return;
  }
  notify(error.message);
}

// ---------- Interfaz ----------
export function escapeHtml(value) {
  return String(value === undefined || value === null ? "" : value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// <img> con imagen de respaldo si la URL falla (evento onerror)
export function recipeImg(url, alt, className = "") {
  const src = escapeHtml(url || DEFAULT_RECIPE_IMAGE);
  return `<img class="${className}" src="${src}" alt="${escapeHtml(alt)}" loading="lazy"
    onerror="this.onerror=null;this.src='${DEFAULT_RECIPE_IMAGE}'" />`;
}

// Banner fijo para fallos del servidor o de conexión
export function showErrorBanner(message) {
  let banner = document.querySelector("#api-error-banner");
  if (!banner) {
    banner = document.createElement("div");
    banner.id = "api-error-banner";
    banner.className = "api-error-banner";
    banner.setAttribute("role", "alert");
    banner.innerHTML = '<span></span><button type="button" aria-label="Cerrar aviso">×</button>';
    banner.querySelector("button").addEventListener("click", () => (banner.hidden = true));
    document.body.prepend(banner);
  }
  banner.querySelector("span").textContent = `⚠ ${message}`;
  banner.hidden = false;
}

export function makeToast(element) {
  let timer;
  return (message) => {
    element.textContent = message;
    element.classList.add("show");
    window.clearTimeout(timer);
    timer = window.setTimeout(() => element.classList.remove("show"), 2600);
  };
}

export function debounce(fn, wait = 300) {
  let timer;
  return (...args) => {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => fn(...args), wait);
  };
}

export function initials(name) {
  if (!name) return "?";
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word.charAt(0).toUpperCase())
    .join("");
}

// Controles "Anterior / Siguiente" para una respuesta paginada { page, totalPages }
export function renderPagination(container, { page, totalPages }, onChange) {
  if (!container) return;
  if (!totalPages || totalPages <= 1) {
    container.hidden = true;
    container.innerHTML = "";
    return;
  }
  container.hidden = false;
  container.innerHTML = `
    <button type="button" data-page="${page - 1}" ${page <= 1 ? "disabled" : ""}>← Anterior</button>
    <span>Página ${page} de ${totalPages}</span>
    <button type="button" data-page="${page + 1}" ${page >= totalPages ? "disabled" : ""}>Siguiente →</button>`;
  container.querySelectorAll("button[data-page]").forEach((button) => {
    button.addEventListener("click", () => onChange(Number(button.dataset.page)));
  });
}

// Encabezado: iniciales del usuario, contador de alacena y botón de entrar/salir
export function setupHeader() {
  const user = getUser();
  const avatar = document.querySelector(".site-header .avatar");
  if (avatar) {
    if (user) {
      avatar.textContent = initials(user.nombre);
      avatar.href = "/perfil.html";
      avatar.setAttribute("aria-label", `Abrir perfil de ${user.nombre}`);
    } else {
      avatar.textContent = "Entrar";
      avatar.href = LOGIN_PAGE;
      avatar.classList.add("avatar-login");
      avatar.setAttribute("aria-label", "Iniciar sesión");
    }
  }

  const pantryCount = loadPantry().length;
  document.querySelectorAll(".pantry-button span").forEach((span) => {
    span.innerHTML = `Alacena · <b class="pantry-total">${pantryCount}</b>`;
  });

  const account = document.querySelector(".site-header .account");
  if (account && user && !account.querySelector(".logout-button")) {
    const logout = document.createElement("button");
    logout.type = "button";
    logout.className = "logout-button";
    logout.textContent = "Salir";
    logout.addEventListener("click", async () => {
      try {
        await api("/users/logout", { method: "POST" });
      } catch {
        // aunque falle, la sesión se cierra en el cliente
      }
      clearSession();
      window.location.href = "/index.html";
    });
    account.append(logout);
  }
}

// ---------- Alacena (se guarda en el navegador) ----------
const DEFAULT_PANTRY = [
  { id: 1, category: "Básicos", name: "Pasta", amount: "500 g", image: "/assets/profile-b3c1b.png" },
  { id: 2, category: "Frescos", name: "Tomate", amount: "600 g", image: "/assets/profile-822e9.png" },
  { id: 3, category: "Frescos", name: "Ajo", amount: "1 cabeza", image: "/assets/profile-aa8ce.png" },
  { id: 4, category: "Básicos", name: "Aceite de oliva", amount: "250 ml", image: "/assets/profile-ce856.png" },
  { id: 5, category: "Básicos", name: "Sal", amount: "200 g", image: "/assets/profile-d362b.png" },
  { id: 6, category: "Lácteos", name: "Parmesano", amount: "80 g", image: "/assets/profile-f37c1.png" },
  { id: 7, category: "Frescos", name: "Huevos", amount: "6 unidades", image: "/assets/profile-a654d.png" },
  { id: 8, category: "Lácteos", name: "Leche", amount: "1 l", image: "/assets/profile-a74f8.png" },
];

export function loadPantry() {
  try {
    const saved = JSON.parse(localStorage.getItem(PANTRY_KEY));
    return Array.isArray(saved) ? saved : DEFAULT_PANTRY.map((item) => ({ ...item }));
  } catch {
    return DEFAULT_PANTRY.map((item) => ({ ...item }));
  }
}

export function savePantry(items) {
  localStorage.setItem(PANTRY_KEY, JSON.stringify(items));
}

// Compara nombres sin acentos, mayúsculas ni plural simple ("Tomates" = "tomate")
export function normalizeName(name) {
  return String(name || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim()
    .replace(/(es|s)$/, "");
}

export function pantryHas(pantry, ingredientName) {
  const target = normalizeName(ingredientName);
  return pantry.some((item) => normalizeName(item.name) === target);
}

export function ingredientName(item) {
  const ref = item && item.id_ingrediente;
  return (ref && ref.nombre_ingrediente) || "Ingrediente";
}

export function formatAmount(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return "";
  return n % 1 === 0 ? String(n) : String(Math.round(n * 100) / 100);
}

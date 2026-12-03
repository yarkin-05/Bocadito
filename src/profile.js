// Perfil: cuenta (/users), Mis recetas (/my-recipes, /recipes), etiquetas (/tags) y alacena.
import {
  api,
  requireLogin,
  saveSession,
  setupHeader,
  handleApiError,
  escapeHtml,
  recipeImg,
  makeToast,
  debounce,
  renderPagination,
  initials,
  loadPantry,
  savePantry,
  normalizeName,
  ingredientName,
  formatAmount,
} from "/src/api.js";

const announce = makeToast(document.querySelector("#profile-toast"));
const onError = (error) => handleApiError(error, announce);

// Catálogo de ingredientes del servidor (se comparte entre la alacena y el formulario de recetas)
let catalog = [];
let userTags = [];
let currentUser = null;

if (requireLogin()) {
  setupHeader();
  init();
}

async function init() {
  await Promise.all([loadProfile(), loadCatalog(), loadTags()]);
  renderIngredients();
  await loadMyRecipes();

  // perfil.html?edit=<id> abre directamente el formulario de edición (viene desde receta.html)
  const editId = new URLSearchParams(window.location.search).get("edit");
  if (editId) {
    try {
      const recipe = await api(`/recipes/${editId}`);
      if (recipe.id_usuario && recipe.id_usuario._id === currentUser.id) openRecipeForm(recipe);
      else announce("Solo puedes editar tus propias recetas");
    } catch (error) {
      onError(error);
    }
  }
}

// =====================================================
// CUENTA
// =====================================================
const bioKey = () => `bocadito-bio-${currentUser ? currentUser.id : "anon"}`;

async function loadProfile() {
  try {
    currentUser = await api("/users/profile");
    saveSession(null, currentUser);
    renderProfile();
    setupHeader();
  } catch (error) {
    onError(error);
  }
}

function renderProfile() {
  if (!currentUser) return;
  document.querySelector("#profile-name").textContent = currentUser.nombre;
  document.querySelector("#profile-email").textContent = currentUser.correo;
  document.querySelector("#profile-initial").textContent = initials(currentUser.nombre);
  const bio = localStorage.getItem(bioKey());
  if (bio !== null) document.querySelector("#profile-bio").textContent = bio;
}

const dialog = document.querySelector("#profile-dialog");
const profileForm = document.querySelector("#profile-form");

document.querySelector("#edit-profile").addEventListener("click", () => {
  if (!currentUser) return;
  profileForm.reset();
  document.querySelector("#profile-name-input").value = currentUser.nombre;
  document.querySelector("#profile-bio-input").value =
    document.querySelector("#profile-bio").textContent.trim();
  dialog.showModal();
});

profileForm.addEventListener("submit", async (event) => {
  if (event.submitter && event.submitter.value === "cancel") return;
  event.preventDefault();

  const nameInput = document.querySelector("#profile-name-input");
  const name = nameInput.value.trim();
  const bio = document.querySelector("#profile-bio-input").value.trim();
  const currentPassword = document.querySelector("#current-password").value;
  const newPassword = document.querySelector("#new-password").value;

  // Validación en el cliente antes de llamar a la API
  if (name.length < 2 || name.length > 60) {
    announce("El nombre debe tener entre 2 y 60 caracteres");
    nameInput.focus();
    return;
  }
  const changingPassword = currentPassword || newPassword;
  if (changingPassword && (!currentPassword || newPassword.length < 6)) {
    announce("Para cambiar la contraseña escribe la actual y una nueva de mínimo 6 caracteres");
    return;
  }

  try {
    if (name !== currentUser.nombre) {
      const result = await api("/users/profile", { method: "PUT", body: { nombre: name } });
      currentUser = result.user;
      saveSession(result.token, result.user);
    }
    if (changingPassword) {
      await api("/users/password", {
        method: "PUT",
        body: { currentPassword, newPassword },
        keepSession: true, // un 401 aquí es contraseña incorrecta, no sesión vencida
      });
    }
    localStorage.setItem(bioKey(), bio);
    renderProfile();
    setupHeader();
    dialog.close();
    announce(changingPassword ? "Perfil y contraseña actualizados" : "Tu perfil se actualizó");
  } catch (error) {
    // 401 aquí significa contraseña actual incorrecta, no sesión vencida
    if (error.status === 401 && changingPassword && error.message.includes("contraseña")) {
      announce(error.message);
      return;
    }
    onError(error);
  }
});

// =====================================================
// CATÁLOGO DE INGREDIENTES
// =====================================================
async function loadCatalog() {
  try {
    catalog = await api("/ingredients");
  } catch (error) {
    catalog = [];
    onError(error);
  }
  document.querySelector("#ingredient-catalog").innerHTML = catalog
    .map((item) => `<option value="${escapeHtml(item.nombre_ingrediente)}"></option>`)
    .join("");
}

function findInCatalog(name) {
  const target = normalizeName(name);
  return catalog.find((item) => normalizeName(item.nombre_ingrediente) === target);
}

// Devuelve el ingrediente del catálogo; si no existe lo crea con POST /ingredients
async function ensureIngredient(name) {
  const found = findInCatalog(name);
  if (found) return found;
  try {
    const created = await api("/ingredients", { method: "POST", body: { nombre_ingrediente: name } });
    catalog.push(created);
    return created;
  } catch (error) {
    // Si otro usuario lo creó al mismo tiempo, se recarga el catálogo y se busca de nuevo
    if (error.status === 400) {
      await loadCatalog();
      const retry = findInCatalog(name);
      if (retry) return retry;
    }
    throw error;
  }
}

// =====================================================
// ALACENA (se guarda en este navegador)
// =====================================================
let ingredients = loadPantry();
const grid = document.querySelector("#ingredient-grid");
const filters = Array.from(document.querySelectorAll("#inventory-filters button"));
const sort = document.querySelector("#inventory-sort");
let activeCategory = "Todos";

function updateCounts() {
  ["Todos", "Frescos", "Básicos", "Lácteos"].forEach((category) => {
    const button = filters.find((item) => item.dataset.category === category);
    const count =
      category === "Todos"
        ? ingredients.length
        : ingredients.filter((item) => item.category === category).length;
    button.querySelector("b").textContent = count;
  });
  document.querySelectorAll(".pantry-total").forEach((total) => {
    total.textContent = ingredients.length;
  });
}

function persistPantry() {
  savePantry(ingredients);
  renderIngredients();
}

function renderIngredients() {
  const visible =
    activeCategory === "Todos"
      ? [...ingredients]
      : ingredients.filter((item) => item.category === activeCategory);

  if (sort.value === "name") {
    visible.sort((a, b) => a.name.localeCompare(b.name, "es"));
  }

  grid.innerHTML = visible
    .map(
      (item) => `
        <article class="ingredient-card" data-id="${item.id}">
          <header>
            <small>${escapeHtml(item.category.toUpperCase())}</small>
            <button class="delete-ingredient" type="button" aria-label="Eliminar ${escapeHtml(item.name)}">
              <img src="/assets/profile-ab365.svg" alt="" width="15" height="15" />
            </button>
          </header>
          <img class="ingredient-photo" src="${escapeHtml(item.image)}" alt="${escapeHtml(item.name)}"
            onerror="this.onerror=null;this.src='/assets/profile-b3c1b.png'" />
          <h3>${escapeHtml(item.name)}</h3>
          <button class="edit-amount" type="button" aria-label="Editar cantidad de ${escapeHtml(item.name)}">
            <span>${escapeHtml(item.amount)}</span>
            <img src="/assets/profile-166ef.svg" alt="" width="14" height="14" />
          </button>
        </article>`,
    )
    .join("");

  if (!visible.length) {
    grid.innerHTML = '<p class="inventory-empty">No hay ingredientes en esta categoría.</p>';
  }
  updateCounts();
}

filters.forEach((button) => {
  button.addEventListener("click", () => {
    activeCategory = button.dataset.category;
    filters.forEach((item) => item.classList.toggle("active", item === button));
    renderIngredients();
  });
});

sort.addEventListener("change", renderIngredients);

grid.addEventListener("click", (event) => {
  const card = event.target.closest(".ingredient-card");
  if (!card) return;
  const ingredient = ingredients.find((item) => String(item.id) === card.dataset.id);
  if (!ingredient) return;

  if (event.target.closest(".delete-ingredient")) {
    ingredients = ingredients.filter((item) => item.id !== ingredient.id);
    persistPantry();
    announce(`${ingredient.name} se quitó de tu alacena`);
  }

  if (event.target.closest(".edit-amount")) {
    const value = window.prompt(`Nueva cantidad para ${ingredient.name}:`, ingredient.amount);
    if (value && value.trim() !== "") {
      ingredient.amount = value.trim().slice(0, 30);
      persistPantry();
      announce(`Cantidad de ${ingredient.name} actualizada`);
    }
  }
});

document.querySelector("#ingredient-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.target;
  const rawName = document.querySelector("#ingredient-name").value.trim();
  const amount = document.querySelector("#ingredient-amount").value.trim().replace(",", ".");
  const unit = document.querySelector("#ingredient-unit").value;
  const category = document.querySelector("#ingredient-category").value;

  if (!rawName || !category) {
    form.reportValidity();
    return;
  }
  if (!(Number(amount) > 0)) {
    announce("La cantidad debe ser un número mayor a 0");
    return;
  }

  // El ingrediente se registra en el catálogo general para poder usarlo en recetas
  let name = rawName;
  try {
    name = (await ensureIngredient(rawName)).nombre_ingrediente;
  } catch (error) {
    onError(error);
    return;
  }

  const existing = ingredients.find((item) => normalizeName(item.name) === normalizeName(name));
  if (existing) {
    existing.amount = `${amount} ${unit}`;
    announce(`${existing.name} se actualizó en tu alacena`);
  } else {
    ingredients.push({
      id: Date.now(),
      category,
      name,
      amount: `${amount} ${unit}`,
      image: "/assets/profile-b3c1b.png",
    });
    announce(`${name} se añadió a tu alacena`);
  }
  form.reset();
  activeCategory = "Todos";
  filters.forEach((item) => item.classList.toggle("active", item.dataset.category === "Todos"));
  persistPantry();
});

// =====================================================
// MIS RECETAS (API)
// =====================================================
const PAGE_SIZE = 6;
const recipeGrid = document.querySelector("#my-recipes-grid");
const recipeDialog = document.querySelector("#recipe-dialog");
const recipeForm = document.querySelector("#recipe-form");
const recipeDetail = document.querySelector("#recipe-detail-panel");
const recipeSearch = document.querySelector("#recipe-search-profile");
const recipePagination = document.querySelector("#my-recipes-pagination");
const recipeState = { search: "", page: 1, total: 0 };
let pageRecipes = new Map();
let editingRecipeId = null;

async function loadMyRecipes() {
  try {
    const result = await api("/my-recipes", {
      query: { search: recipeState.search, page: recipeState.page, limit: PAGE_SIZE },
    });
    // Si se borró la última receta de una página, regresa a la anterior
    if (!result.data.length && recipeState.page > 1) {
      recipeState.page -= 1;
      return loadMyRecipes();
    }
    recipeState.total = result.total;
    pageRecipes = new Map(result.data.map((recipe) => [recipe._id, recipe]));
    renderPersonalRecipes(result.data);
    renderPagination(recipePagination, result, (page) => {
      recipeState.page = page;
      loadMyRecipes();
      document.querySelector("#mis-recetas").scrollIntoView({ behavior: "smooth" });
    });
  } catch (error) {
    recipeGrid.innerHTML = '<p class="recipes-empty">No pudimos cargar tus recetas. Intenta de nuevo más tarde.</p>';
    onError(error);
  }
}

function renderPersonalRecipes(recipes) {
  const total = recipeState.total;
  document.querySelector("#my-recipes-count").textContent =
    `${total} ${total === 1 ? "receta" : "recetas"}`;

  if (!recipes.length) {
    recipeGrid.innerHTML = recipeState.search
      ? '<p class="recipes-empty">No encontramos recetas con esa búsqueda. Prueba con otra palabra. 🌷</p>'
      : '<div class="recipes-empty"><span>🍓</span><h3>Tu recetario empieza aquí</h3><p>Aún no has guardado recetas. Crea la primera y aparecerá en este espacio.</p><button class="add-ingredient" type="button" data-action="create">＋ Crear mi primera receta</button></div>';
    return;
  }

  recipeGrid.innerHTML = recipes
    .map((recipe) => {
      const firstTag = (recipe.etiquetas || []).find(Boolean);
      return `
    <article class="personal-recipe-card">
      <div class="personal-recipe-art">${recipeImg(recipe.imagen_url, recipe.nombre_receta)}</div>
      <div class="personal-recipe-copy">
        <span class="personal-recipe-tag">${
          firstTag ? `#${escapeHtml(firstTag.nombre_etiqueta.toUpperCase())}` : "RECETA PERSONAL"
        }</span>
        <h3>${escapeHtml(recipe.nombre_receta)}</h3>
        <p>${escapeHtml(recipe.descripcion)}</p>
        <div class="personal-recipe-meta"><span>◷ ${recipe.tiempo_preparacion} min</span><span>♧ ${recipe.porciones_base} porciones</span><span>🥕 ${recipe.ingredientes.length} ingredientes</span></div>
        <div class="personal-recipe-actions">
          <button type="button" class="recipe-view-button" data-action="view" data-id="${recipe._id}">Ver receta</button>
          <button type="button" class="recipe-edit-button" data-action="edit" data-id="${recipe._id}">Editar</button>
          <button type="button" class="recipe-delete-button" data-action="delete" data-id="${recipe._id}" aria-label="Eliminar ${escapeHtml(recipe.nombre_receta)}">×</button>
        </div>
      </div>
    </article>`;
    })
    .join("");
}

function fillTagSelect(selectedId = "") {
  const select = document.querySelector("#recipe-tag-input");
  select.innerHTML =
    '<option value="">Sin etiqueta</option>' +
    userTags
      .map(
        (tag) =>
          `<option value="${tag._id}" ${tag._id === selectedId ? "selected" : ""}>${escapeHtml(tag.nombre_etiqueta)}</option>`,
      )
      .join("");
}

function resetRecipeForm() {
  recipeForm.reset();
  editingRecipeId = null;
  fillTagSelect();
  document.querySelector("#recipe-dialog-title").textContent = "Crear receta";
}

function ingredientLine(item) {
  const unit = item.unidad && item.unidad !== "pieza" ? `${item.unidad} de ` : "";
  return `${formatAmount(item.cantidad)} ${unit}${ingredientName(item)}`;
}

function openRecipeForm(recipe = null) {
  resetRecipeForm();
  if (recipe) {
    editingRecipeId = recipe._id;
    const firstTag = (recipe.etiquetas || []).find(Boolean);
    fillTagSelect(firstTag ? firstTag._id : "");
    document.querySelector("#recipe-dialog-title").textContent = "Editar receta";
    document.querySelector("#recipe-title-input").value = recipe.nombre_receta;
    document.querySelector("#recipe-time-input").value = recipe.tiempo_preparacion;
    document.querySelector("#recipe-servings-input").value = recipe.porciones_base;
    document.querySelector("#recipe-description-input").value = recipe.descripcion;
    document.querySelector("#recipe-image-input").value =
      recipe.imagen_url && /^https?:\/\//.test(recipe.imagen_url) ? recipe.imagen_url : "";
    document.querySelector("#recipe-ingredients-input").value = recipe.ingredientes
      .map(ingredientLine)
      .join("\n");
    document.querySelector("#recipe-steps-input").value = recipe.instrucciones;
  }
  recipeDialog.showModal();
}

async function showRecipeDetail(id) {
  try {
    const recipe = await api(`/recipes/${id}`);
    recipeDetail.hidden = false;
    recipeDetail.innerHTML = `
    <button class="recipe-back-button" type="button" data-action="back">← Volver a mis recetas</button>
    <div class="recipe-detail-inner">
      <span class="personal-recipe-tag">TU RECETA</span>
      <h3>${escapeHtml(recipe.nombre_receta)}</h3>
      <div class="recipe-detail-image">${recipeImg(recipe.imagen_url, recipe.nombre_receta)}</div>
      <p class="recipe-detail-description">${escapeHtml(recipe.descripcion)}</p>
      <div class="personal-recipe-meta"><span>◷ ${recipe.tiempo_preparacion} min</span><span>♧ ${recipe.porciones_base} porciones</span></div>
      <div class="recipe-detail-columns">
        <section><h4>🥕 Ingredientes</h4><ul>${recipe.ingredientes
          .map((item) => `<li>${escapeHtml(ingredientLine(item))}</li>`)
          .join("")}</ul></section>
        <section><h4>👩‍🍳 Preparación</h4><div class="recipe-detail-steps">${escapeHtml(
          recipe.instrucciones,
        ).replace(/\n/g, "<br>")}</div></section>
      </div>
      <button class="recipe-edit-button" type="button" data-action="edit" data-id="${recipe._id}">Editar receta</button>
      <a class="recipe-view-button" href="/receta.html?id=${recipe._id}">Abrir página de la receta →</a>
    </div>`;
    pageRecipes.set(recipe._id, recipe);
    recipeDetail.scrollIntoView({ behavior: "smooth", block: "start" });
  } catch (error) {
    onError(error);
  }
}

async function deleteRecipe(id) {
  const recipe = pageRecipes.get(id);
  const name = recipe ? recipe.nombre_receta : "esta receta";
  if (!window.confirm(`¿Quieres eliminar "${name}" de tu recetario?`)) return;
  try {
    await api(`/recipes/${id}`, { method: "DELETE" });
    recipeDetail.hidden = true;
    announce("La receta se eliminó de tu recetario");
    await loadMyRecipes();
  } catch (error) {
    onError(error);
  }
}

document.querySelector("#create-recipe-button").addEventListener("click", () => openRecipeForm());
recipeSearch.addEventListener(
  "input",
  debounce(() => {
    recipeState.search = recipeSearch.value.trim();
    recipeState.page = 1;
    loadMyRecipes();
  }, 350),
);

recipeGrid.addEventListener("click", (event) => {
  const button = event.target.closest("[data-action]");
  if (!button) return;
  const { action, id } = button.dataset;

  if (action === "create") openRecipeForm();
  if (action === "view") showRecipeDetail(id);
  if (action === "edit" && pageRecipes.has(id)) openRecipeForm(pageRecipes.get(id));
  if (action === "delete") deleteRecipe(id);
});

recipeDetail.addEventListener("click", (event) => {
  const button = event.target.closest("[data-action]");
  if (!button) return;
  if (button.dataset.action === "back") {
    recipeDetail.hidden = true;
    document.querySelector("#mis-recetas").scrollIntoView({ behavior: "smooth" });
  }
  if (button.dataset.action === "edit" && pageRecipes.has(button.dataset.id)) {
    openRecipeForm(pageRecipes.get(button.dataset.id));
  }
});

// ---------- Lectura de ingredientes escritos a mano ----------
const UNITS = [
  "g", "gr", "gramo", "gramos", "kg", "kilo", "kilos", "mg", "ml", "l", "lt", "litro", "litros",
  "taza", "tazas", "cda", "cdas", "cucharada", "cucharadas", "cdta", "cdtas", "cucharadita",
  "cucharaditas", "pieza", "piezas", "pz", "pzas", "diente", "dientes", "hoja", "hojas", "pizca",
  "pizcas", "lata", "latas", "rebanada", "rebanadas", "unidad", "unidades", "cabeza", "cabezas",
  "manojo", "manojos", "ramita", "ramitas", "oz", "lb", "paquete", "paquetes", "sobre", "sobres",
];

function parseQuantity(text) {
  if (text.includes("/")) {
    const [a, b] = text.split("/").map(Number);
    return b ? a / b : NaN;
  }
  return Number(text.replace(",", "."));
}

// "200 g de pasta" → { cantidad: 200, unidad: "g", nombre: "Pasta" }
function parseIngredientLine(line) {
  const match = line.match(/^(\d+(?:[.,]\d+)?|\d+\/\d+)\s*(.*)$/);
  let cantidad = 1;
  let unidad = "pieza";
  let rest = line;

  if (match) {
    cantidad = parseQuantity(match[1]);
    rest = match[2].trim();
    const [firstWord] = rest.split(/\s+/);
    const candidate = (firstWord || "").toLowerCase().replace(/\.$/, "");
    if (UNITS.includes(candidate)) {
      unidad = candidate;
      rest = rest.slice(firstWord.length).trim();
    }
  }
  rest = rest.replace(/^de\s+/i, "").trim();
  const nombre = rest.charAt(0).toUpperCase() + rest.slice(1);
  return { cantidad, unidad, nombre };
}

function isValidImageUrl(value) {
  if (!value) return true;
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

recipeForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!recipeForm.checkValidity()) {
    recipeForm.reportValidity();
    return;
  }

  const lines = document
    .querySelector("#recipe-ingredients-input")
    .value.split("\n")
    .map((item) => item.trim())
    .filter(Boolean);
  if (!lines.length) {
    announce("Añade al menos un ingrediente a tu receta");
    return;
  }

  const parsed = lines.map(parseIngredientLine);
  const invalid = parsed.findIndex((item) => !item.nombre || !(item.cantidad > 0));
  if (invalid !== -1) {
    announce(`Revisa la línea ${invalid + 1} de ingredientes: «${lines[invalid]}»`);
    return;
  }

  const image = document.querySelector("#recipe-image-input").value.trim();
  if (!isValidImageUrl(image)) {
    announce("La imagen debe ser una URL que empiece con http:// o https://");
    return;
  }

  const submitButton = recipeForm.querySelector('button[type="submit"]');
  submitButton.disabled = true;

  try {
    const ingredientes = [];
    for (const item of parsed) {
      const ingredient = await ensureIngredient(item.nombre);
      ingredientes.push({ id_ingrediente: ingredient._id, cantidad: item.cantidad, unidad: item.unidad });
    }

    const tagId = document.querySelector("#recipe-tag-input").value;
    const body = {
      nombre_receta: document.querySelector("#recipe-title-input").value.trim(),
      descripcion: document.querySelector("#recipe-description-input").value.trim(),
      instrucciones: document.querySelector("#recipe-steps-input").value.trim(),
      tiempo_preparacion: Number(document.querySelector("#recipe-time-input").value),
      porciones_base: Number(document.querySelector("#recipe-servings-input").value),
      ingredientes,
      etiquetas: tagId ? [tagId] : [],
    };
    // Al editar, si la imagen queda vacía se conserva la que ya tenía (salvo que fuera una URL externa borrada)
    if (image) body.imagen_url = image;
    else if (!editingRecipeId) body.imagen_url = null;
    else {
      const old = pageRecipes.get(editingRecipeId);
      if (old && /^https?:\/\//.test(old.imagen_url || "")) body.imagen_url = null;
    }

    const wasEditing = editingRecipeId !== null;
    if (wasEditing) {
      await api(`/recipes/${editingRecipeId}`, { method: "PUT", body });
    } else {
      await api("/recipes", { method: "POST", body });
      recipeState.page = 1;
    }

    recipeDialog.close();
    resetRecipeForm();
    recipeDetail.hidden = true;
    await loadMyRecipes();
    announce(wasEditing ? "Tu receta se actualizó" : "¡Tu receta se guardó en Mis recetas! ♡");
  } catch (error) {
    onError(error);
  } finally {
    submitButton.disabled = false;
  }
});

function closeRecipeDialog() {
  recipeDialog.close();
  resetRecipeForm();
}

document.querySelector("#close-recipe-dialog").addEventListener("click", closeRecipeDialog);
document.querySelector("#cancel-recipe-dialog").addEventListener("click", closeRecipeDialog);

// =====================================================
// ETIQUETAS (API)
// =====================================================
const tagsGrid = document.querySelector("#tags-grid");
const tagForm = document.querySelector("#tag-form");

async function loadTags() {
  try {
    userTags = await api("/tags");
  } catch (error) {
    userTags = [];
    onError(error);
  }
  renderTags();
  fillTagSelect();
}

function renderTags() {
  if (!userTags.length) {
    tagsGrid.innerHTML = '<p class="inventory-empty">No hay etiquetas creadas.</p>';
    return;
  }
  tagsGrid.innerHTML = userTags
    .map(
      (tag) => `
    <article class="ingredient-card tag-card">
      <h3>#${escapeHtml(tag.nombre_etiqueta)}</h3>
      <div class="tag-actions">
        <button type="button" class="edit-tag" data-id="${tag._id}" aria-label="Renombrar ${escapeHtml(tag.nombre_etiqueta)}">✎</button>
        <button type="button" class="delete-tag" data-id="${tag._id}" aria-label="Eliminar ${escapeHtml(tag.nombre_etiqueta)}">×</button>
      </div>
    </article>`,
    )
    .join("");
}

tagForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const input = document.querySelector("#tag-name-input");
  const name = input.value.trim();
  if (!name) {
    tagForm.reportValidity();
    return;
  }
  if (name.length > 40) {
    announce("La etiqueta no puede tener más de 40 caracteres");
    return;
  }
  try {
    await api("/tags", { method: "POST", body: { nombre_etiqueta: name } });
    input.value = "";
    await loadTags();
    announce("Etiqueta creada exitosamente");
  } catch (error) {
    onError(error);
  }
});

tagsGrid.addEventListener("click", async (event) => {
  const button = event.target.closest("button[data-id]");
  if (!button) return;
  const tag = userTags.find((item) => item._id === button.dataset.id);
  if (!tag) return;

  try {
    if (button.classList.contains("edit-tag")) {
      const value = window.prompt("Nuevo nombre de la etiqueta:", tag.nombre_etiqueta);
      if (!value || !value.trim() || value.trim() === tag.nombre_etiqueta) return;
      await api(`/tags/${tag._id}`, { method: "PUT", body: { nombre_etiqueta: value.trim() } });
      announce("Etiqueta actualizada");
    }
    if (button.classList.contains("delete-tag")) {
      if (!window.confirm(`¿Eliminar la etiqueta #${tag.nombre_etiqueta}? Se quitará de tus recetas.`)) return;
      await api(`/tags/${tag._id}`, { method: "DELETE" });
      announce("Etiqueta eliminada");
    }
    await loadTags();
    await loadMyRecipes();
  } catch (error) {
    onError(error);
  }
});

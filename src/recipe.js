// Detalle de receta: GET /recipes/:id y recálculo con GET /recipes/:id/portions
import {
  api,
  getUser,
  setupHeader,
  handleApiError,
  escapeHtml,
  makeToast,
  loadPantry,
  pantryHas,
  normalizeName,
  ingredientName,
  formatAmount,
  DEFAULT_RECIPE_IMAGE,
} from "/src/api.js";

const announce = makeToast(document.querySelector("#recipe-toast"));
const recipeId = new URLSearchParams(window.location.search).get("id");
const pantry = loadPantry();
const MAX_PORTIONS = 50;

// Fotos disponibles para algunos ingredientes; el resto usa un ícono
const INGREDIENT_PHOTOS = {
  pasta: "/public/assets/recipe-f637f.png",
  tomate: "/public/assets/recipe-0d3c1.png",
  ajo: "/public/assets/recipe-85e87.png",
  "aceite de oliva": "/public/assets/recipe-5f83b.png",
  sal: "/public/assets/recipe-8a1eb.png",
  parmesano: "/public/assets/recipe-787be.png",
  albahaca: "/public/assets/recipe-e7223.png",
  pimienta: "/public/assets/recipe-095e8.png",
};

let recipe = null;
let portions = 1;

setupHeader();
init();

async function init() {
  if (!recipeId) {
    showNotFound("No indicaste qué receta quieres ver.");
    return;
  }
  try {
    recipe = await api(`/recipes/${recipeId}`);
  } catch (error) {
    if (error.status === 404 || error.status === 400) showNotFound("Esta receta no existe o fue eliminada.");
    else handleApiError(error, announce);
    return;
  }
  portions = recipe.porciones_base;
  renderHeader();
  renderIngredients(recipe.ingredientes);
  renderSteps();
}

function showNotFound(message) {
  document.title = "Receta no encontrada · bocadito.";
  document.querySelector("main").innerHTML = `
    <section class="empty-state not-found">
      <p class="recipe-eyebrow">ERROR 404</p>
      <h1>Receta no encontrada</h1>
      <p>${escapeHtml(message)}</p>
      <a class="primary-button" href="/index.html">← Volver al recetario</a>
    </section>`;
}

function photoFor(name) {
  return INGREDIENT_PHOTOS[normalizeName(name)] || INGREDIENT_PHOTOS[String(name).toLowerCase()] || "";
}

function renderHeader() {
  const tags = (recipe.etiquetas || []).filter(Boolean).map((tag) => tag.nombre_etiqueta.toUpperCase());
  const author = recipe.id_usuario ? recipe.id_usuario.nombre : "Anónimo";

  document.title = `${recipe.nombre_receta} · bocadito.`;
  document.querySelector("#breadcrumb-title").textContent = recipe.nombre_receta;
  document.querySelector("#recipe-title").textContent = recipe.nombre_receta;
  document.querySelector("#recipe-eyebrow").textContent = tags.length ? tags.join(" · ") : "RECETA";
  document.querySelector("#recipe-description").textContent = recipe.descripcion;
  document.querySelector("#recipe-meta").innerHTML = `
    <span><img src="/public/assets/recipe-fdbc4.svg" alt="" width="17" height="17" />${recipe.tiempo_preparacion} minutos</span>
    <span>${recipe.ingredientes.length} ingredientes</span>
    <span>Por ${escapeHtml(author)}</span>`;

  const image = document.querySelector("#recipe-image");
  image.src = recipe.imagen_url || DEFAULT_RECIPE_IMAGE;
  image.alt = recipe.nombre_receta;
  document.querySelector("#recipe-author").textContent = `Receta de ${author}`;

  // Controles de edición/eliminación solo para el dueño
  const user = getUser();
  if (user && recipe.id_usuario && recipe.id_usuario._id === user.id) {
    const edit = document.querySelector("#edit-recipe");
    edit.href = `/perfil.html?edit=${recipe._id}#mis-recetas`;
    edit.hidden = false;
    document.querySelector("#delete-recipe").hidden = false;
  }
}

function renderIngredients(items) {
  document.querySelector("#portion-count").textContent = portions;
  const missing = items.filter((item) => !pantryHas(pantry, ingredientName(item)));

  document.querySelector("#ingredient-list").innerHTML = items
    .map((item) => {
      const name = ingredientName(item);
      const have = pantryHas(pantry, name);
      const photo = photoFor(name);
      const amount = `${formatAmount(item.cantidad)} ${escapeHtml(item.unidad || "")}`;
      return `
      <article class="recipe-ingredient ${have ? "" : "missing"}">
        <p class="stock-status"><img src="/public/assets/${have ? "recipe-7bfb6.svg" : "recipe-7910d.svg"}" alt="" />${
          have ? "Tienes" : "Te falta"
        }</p>
        ${
          photo
            ? `<img class="recipe-ingredient-photo" src="${photo}" alt="${escapeHtml(name)}" />`
            : '<span class="recipe-ingredient-photo ingredient-emoji" aria-hidden="true">🥄</span>'
        }
        <h3>${escapeHtml(name)}</h3>
        <strong>${amount} para la receta</strong>
        <span>${have ? "En tu alacena" : `Comprar ${amount}`}</span>
      </article>`;
    })
    .join("");

  const total = items.length;
  const summary = document.querySelector("#availability-summary");
  summary.innerHTML = missing.length
    ? `<strong>Tu alacena ya tiene ${total - missing.length} de los ${total} ingredientes.</strong>
       <span>Te falta: ${missing.map((item) => escapeHtml(ingredientName(item))).join(", ")}.</span>`
    : `<strong>¡Tienes los ${total} ingredientes en tu alacena!</strong>`;

  const shopping = document.querySelector("#shopping-list");
  shopping.hidden = missing.length === 0;
  document.querySelector("#shopping-summary").textContent =
    `${missing.length} ${missing.length === 1 ? "ingrediente" : "ingredientes"} y ya estás a un plato de tu próxima comida favorita.`;
  document.querySelector("#shopping-items").innerHTML = missing
    .map((item) => {
      const name = ingredientName(item);
      const photo = photoFor(name);
      return `
      <div class="shopping-item">
        ${photo ? `<img src="${photo}" alt="${escapeHtml(name)}" />` : ""}
        <div>
          <strong>${escapeHtml(name)}</strong>
          <span>Te falta · <b>${formatAmount(item.cantidad)}</b> ${escapeHtml(item.unidad || "")}</span>
        </div>
      </div>`;
    })
    .join("");
}

function renderSteps() {
  const steps = recipe.instrucciones
    .split("\n")
    .map((line) => line.trim().replace(/^\d+[.)-]\s*/, ""))
    .filter(Boolean);

  document.querySelector("#cooking-steps").innerHTML = steps
    .map(
      (step, index) => `
      <li>
        <span>${String(index + 1).padStart(2, "0")}</span>
        <div>
          <header><h3>Paso ${index + 1}</h3></header>
          <p>${escapeHtml(step)}</p>
        </div>
      </li>`,
    )
    .join("");
}

// El recálculo lo hace el servidor: (cantidad_base / porciones_base) * porciones
async function changePortions(next) {
  if (!recipe || next < 1 || next > MAX_PORTIONS) return;
  try {
    const scaled = await api(`/recipes/${recipe._id}/portions`, { query: { portions: next } });
    portions = next;
    renderIngredients(scaled.ingredientes);
  } catch (error) {
    handleApiError(error, announce);
  }
}

document.querySelector("#less-portions").addEventListener("click", () => changePortions(portions - 1));
document.querySelector("#more-portions").addEventListener("click", () => changePortions(portions + 1));

document.querySelector("#delete-recipe").addEventListener("click", async () => {
  if (!recipe || !window.confirm(`¿Eliminar "${recipe.nombre_receta}"? Esta acción no se puede deshacer.`)) return;
  try {
    await api(`/recipes/${recipe._id}`, { method: "DELETE" });
    announce("Receta eliminada");
    window.setTimeout(() => (window.location.href = "/perfil.html#mis-recetas"), 900);
  } catch (error) {
    handleApiError(error, announce);
  }
});

document.querySelector("#share-recipe").addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(window.location.href);
    announce("Enlace copiado al portapapeles");
  } catch {
    announce("No se pudo copiar el enlace");
  }
});

document.querySelector("#add-shopping").addEventListener("click", (event) => {
  const button = event.currentTarget;
  const added = button.classList.toggle("added");
  button.querySelector("span").textContent = added ? "Añadidos a mi lista ✓" : "Añadir a mi lista";
  announce(added ? "Ingredientes añadidos a tu lista" : "Ingredientes eliminados de tu lista");
});

document.querySelector("#cooking-mode").addEventListener("click", (event) => {
  const enabled = document.body.classList.toggle("cooking-mode");
  event.currentTarget.querySelector("span").textContent = enabled ? "Salir del modo cocina" : "Modo cocina";
  if (enabled) {
    document.querySelector("#preparation-title").scrollIntoView({ behavior: "smooth" });
  }
});

document.querySelector("#mark-cooked").addEventListener("click", (event) => {
  const button = event.currentTarget;
  const cooked = button.classList.toggle("cooked");
  button.querySelector("span").textContent = cooked ? "Receta cocinada ✓" : "Marcar como cocinada";
  announce(cooked ? "¡Buen provecho!" : "La receta volvió a quedar pendiente");
});

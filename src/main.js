// Página de inicio: búsqueda, filtros combinados y paginación contra GET /recipes
import {
  api,
  getUser,
  isLoggedIn,
  setupHeader,
  escapeHtml,
  recipeImg,
  debounce,
  renderPagination,
  showErrorBanner,
  loadPantry,
  pantryHas,
  ingredientName,
} from "/src/api.js";

const PAGE_SIZE = 6;
const VISIBLE_CHIPS = 8;

const list = document.querySelector("#recipe-list");
const search = document.querySelector("#recipe-search");
const sort = document.querySelector("#recipe-sort");
const filterRow = document.querySelector("#filter-row");
const resultCount = document.querySelector("#result-count");
const emptyState = document.querySelector("#empty-state");
const pagination = document.querySelector("#pagination");
const moreFilters = document.querySelector(".more-filters");

const state = {
  search: "",
  ingredients: new Set(),
  tags: new Set(),
  sort: "recientes",
  page: 1,
};
const pantry = loadPantry();
let showAllChips = false;
let requestId = 0;

setupHeader();
const user = getUser();
if (user) document.querySelector("#hero-name").textContent = `, ${user.nombre.split(" ")[0]}`;

// ---------- Filtros ----------
async function loadFilters() {
  const [ingredients, tags] = await Promise.all([
    api("/ingredients").catch(() => []),
    isLoggedIn() ? api("/tags").catch(() => []) : Promise.resolve([]),
  ]);

  const ingredientChips = ingredients
    .map(
      (item, index) => `
      <button class="filter" type="button" data-ingredient="${item._id}"
        ${index >= VISIBLE_CHIPS ? 'data-extra="true" hidden' : ""}>
        ${escapeHtml(item.nombre_ingrediente)}
      </button>`,
    )
    .join("");

  const tagChips = tags
    .map(
      (tag) => `
      <button class="filter" type="button" data-tag="${tag._id}">#${escapeHtml(tag.nombre_etiqueta)}</button>`,
    )
    .join("");

  filterRow.innerHTML = `
    <button class="filter active" data-clear="true" type="button">Todas</button>
    ${tagChips ? `<span class="filter-label">Mis etiquetas:</span>${tagChips}` : ""}
    ${ingredientChips ? `<span class="filter-label">Con ingredientes:</span>${ingredientChips}` : ""}`;
}

function updateChipStates() {
  const noFilters = !state.ingredients.size && !state.tags.size;
  filterRow.querySelectorAll(".filter").forEach((chip) => {
    let active = false;
    if (chip.dataset.clear) active = noFilters;
    if (chip.dataset.ingredient) active = state.ingredients.has(chip.dataset.ingredient);
    if (chip.dataset.tag) active = state.tags.has(chip.dataset.tag);
    chip.classList.toggle("active", active);
    chip.setAttribute("aria-pressed", String(active));
    if (chip.dataset.extra) chip.hidden = !showAllChips && !active;
  });
}

// Delegación de eventos: un solo listener para todos los chips
filterRow.addEventListener("click", (event) => {
  const chip = event.target.closest(".filter");
  if (!chip) return;
  if (chip.dataset.clear) {
    state.ingredients.clear();
    state.tags.clear();
  } else if (chip.dataset.ingredient) {
    toggle(state.ingredients, chip.dataset.ingredient);
  } else if (chip.dataset.tag) {
    toggle(state.tags, chip.dataset.tag);
  }
  state.page = 1;
  updateChipStates();
  loadRecipes();
});

function toggle(set, value) {
  if (set.has(value)) set.delete(value);
  else set.add(value);
}

moreFilters.addEventListener("click", () => {
  showAllChips = !showAllChips;
  filterRow.classList.toggle("expanded", showAllChips);
  updateChipStates();
});

search.addEventListener(
  "input",
  debounce(() => {
    state.search = search.value.trim();
    state.page = 1;
    loadRecipes();
  }, 350),
);

sort.addEventListener("change", () => {
  state.sort = sort.value;
  state.page = 1;
  loadRecipes();
});

// ---------- Recetas ----------
function recipeCard(recipe) {
  const ingredients = recipe.ingredientes || [];
  const have = ingredients.filter((item) => pantryHas(pantry, ingredientName(item))).length;
  const missing = ingredients
    .filter((item) => !pantryHas(pantry, ingredientName(item)))
    .map(ingredientName);
  const tags = (recipe.etiquetas || []).filter(Boolean);
  const author = recipe.id_usuario && recipe.id_usuario.nombre;

  let availability = "Te faltan varios";
  if (ingredients.length && have === ingredients.length) availability = "✓ Tienes todo";
  else if (missing.length <= 2) availability = "Casi lista";

  return `
    <a class="recipe-card recipe-item" href="receta.html?id=${recipe._id}">
      <div class="dish-art cream-art">
        ${recipeImg(recipe.imagen_url, recipe.nombre_receta, "dish")}
        <span class="availability">${availability}</span>
      </div>
      <div class="card-copy">
        <small>${author ? `POR ${escapeHtml(author.toUpperCase())}` : "RECETA"}</small>
        <h3>${escapeHtml(recipe.nombre_receta)}</h3>
        <p>${recipe.tiempo_preparacion} min · ${recipe.porciones_base} ${
          recipe.porciones_base === 1 ? "porción" : "porciones"
        }</p>
        <strong>${have} de ${ingredients.length} ingredientes</strong>
        ${
          missing.length && missing.length <= 3
            ? `<p>Te falta: ${missing.map(escapeHtml).join(", ")}</p>`
            : ""
        }
        ${
          tags.length
            ? `<div class="tag-list">${tags
                .map((tag) => `<span>#${escapeHtml(tag.nombre_etiqueta)}</span>`)
                .join("")}</div>`
            : ""
        }
      </div>
    </a>`;
}

async function loadRecipes() {
  const current = ++requestId;
  list.setAttribute("aria-busy", "true");

  try {
    const result = await api("/recipes", {
      query: {
        search: state.search,
        ingredients: [...state.ingredients].join(","),
        tags: [...state.tags].join(","),
        sort: state.sort,
        page: state.page,
        limit: PAGE_SIZE,
      },
    });
    if (current !== requestId) return; // llegó una respuesta más nueva

    resultCount.textContent = result.total;
    emptyState.hidden = result.total !== 0;
    list.innerHTML = result.data.map(recipeCard).join("");
    renderPagination(pagination, result, (page) => {
      state.page = page;
      loadRecipes();
      document.querySelector("#recetas").scrollIntoView({ behavior: "smooth" });
    });
  } catch (error) {
    if (current !== requestId) return;
    list.innerHTML = "";
    resultCount.textContent = 0;
    emptyState.hidden = true;
    pagination.hidden = true;
    showErrorBanner(error.message || "No se pudieron cargar las recetas.");
  } finally {
    list.removeAttribute("aria-busy");
  }
}

loadFilters().then(updateChipStates);
loadRecipes();

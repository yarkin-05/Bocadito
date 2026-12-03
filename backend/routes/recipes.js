// Módulo de Recetas: /recipes (búsqueda pública + creación/edición/eliminación privada)
const express = require('express');
const Recipe = require('../models/Recipe');
const Ingredient = require('../models/Ingredient');
const Tag = require('../models/Tag');
const HttpError = require('../utils/HttpError');
const { auth } = require('../middleware/auth');
const ownership = require('../middleware/ownership');
const {
    isValidId,
    isNonEmptyString,
    parseIdList,
    escapeRegex,
    validateRecipeBody
} = require('../utils/validators');

const router = express.Router();

const DEFAULT_LIMIT = 6;
const MAX_LIMIT = 50;

// populate que se usa en todas las respuestas de recetas
const POPULATE = [
    { path: 'ingredientes.id_ingrediente', select: 'nombre_ingrediente' },
    { path: 'etiquetas', select: 'nombre_etiqueta' },
    { path: 'id_usuario', select: 'nombre' }
];

function readPositiveInt(value, name, fallback) {
    if (value === undefined || value === '') return fallback;
    const n = Number(value);
    if (!Number.isInteger(n) || n < 1) throw new HttpError(400, `${name} debe ser un entero mayor o igual a 1.`);
    return n;
}

// Verifica que los ingredientes existan en el catálogo y que las etiquetas sean del usuario
async function checkReferences(data, userId) {
    if (data.ingredientes) {
        const ids = [...new Set(data.ingredientes.map((i) => i.id_ingrediente))];
        const found = await Ingredient.countDocuments({ _id: { $in: ids } });
        if (found !== ids.length) throw new HttpError(400, 'Uno o más ingredientes no existen en el catálogo.');
    }
    if (data.etiquetas && data.etiquetas.length) {
        const found = await Tag.countDocuments({ _id: { $in: data.etiquetas }, id_usuario: userId });
        if (found !== data.etiquetas.length) {
            throw new HttpError(400, 'Una o más etiquetas no existen o no te pertenecen.');
        }
    }
}

/**
 * Construye el filtro de búsqueda a partir de los query params:
 *   search       texto en nombre, descripción o nombre de algún ingrediente
 *   ingredients  id1,id2  → recetas que contienen TODOS esos ingredientes
 *   tags         id1,id2  → recetas que tienen TODAS esas etiquetas
 */
async function buildFilter(query, baseFilter = {}) {
    const filter = { ...baseFilter };

    const ingredientIds = parseIdList(query.ingredients, 'ingredients');
    if (ingredientIds.length) filter['ingredientes.id_ingrediente'] = { $all: ingredientIds };

    const tagIds = parseIdList(query.tags, 'tags');
    if (tagIds.length) filter.etiquetas = { $all: tagIds };

    if (isNonEmptyString(query.search)) {
        const regex = { $regex: escapeRegex(query.search.trim()), $options: 'i' };
        const matchingIngredients = await Ingredient.find({ nombre_ingrediente: regex }, '_id');
        filter.$or = [
            { nombre_receta: regex },
            { descripcion: regex },
            { 'ingredientes.id_ingrediente': { $in: matchingIngredients.map((i) => i._id) } }
        ];
    }
    return filter;
}

// ?sort=recientes (default) | rapidas (menor tiempo) | nombre (A-Z)
const SORTS = {
    recientes: { createdAt: -1 },
    rapidas: { tiempo_preparacion: 1, createdAt: -1 },
    nombre: { nombre_receta: 1 }
};

async function paginatedSearch(query, baseFilter) {
    const page = readPositiveInt(query.page, 'page', 1);
    const limit = Math.min(readPositiveInt(query.limit, 'limit', DEFAULT_LIMIT), MAX_LIMIT);
    const sortKey = query.sort || 'recientes';
    if (!SORTS[sortKey]) throw new HttpError(400, `sort debe ser uno de: ${Object.keys(SORTS).join(', ')}.`);
    const filter = await buildFilter(query, baseFilter);

    const [data, total] = await Promise.all([
        Recipe.find(filter)
            .sort(SORTS[sortKey])
            .skip((page - 1) * limit)
            .limit(limit)
            .populate(POPULATE),
        Recipe.countDocuments(filter)
    ]);

    return { data, total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) };
}

async function findRecipeOr404(id) {
    if (!isValidId(id)) throw new HttpError(400, 'El ID de la receta no es válido.');
    const recipe = await Recipe.findById(id).populate(POPULATE);
    if (!recipe) throw new HttpError(404, 'No se encontró la receta.');
    return recipe;
}

// ---------- Rutas públicas ----------

// GET /recipes?search=pasta&ingredients=id1,id2&tags=id3&page=1&limit=6
router.get('/', async (req, res) => {
    res.json(await paginatedSearch(req.query));
});

// GET /recipes/:id/portions?portions=4
router.get('/:id/portions', async (req, res) => {
    const portions = Number(req.query.portions);
    if (req.query.portions === undefined || !Number.isFinite(portions) || portions < 1) {
        throw new HttpError(400, 'portions debe ser un número mayor o igual a 1.');
    }
    if (portions > 1000) throw new HttpError(400, 'portions no puede ser mayor a 1000.');

    const recipe = (await findRecipeOr404(req.params.id)).toObject();
    const factor = portions / recipe.porciones_base;

    recipe.porciones = portions;
    recipe.ingredientes = recipe.ingredientes.map((item) => ({
        ...item,
        cantidad_base: item.cantidad,
        // (cantidad_base / porciones_base) * portions, redondeado a 2 decimales
        cantidad: Math.round(item.cantidad * factor * 100) / 100
    }));

    res.json(recipe);
});

// GET /recipes/:id
router.get('/:id', async (req, res) => {
    res.json(await findRecipeOr404(req.params.id));
});

// ---------- Rutas privadas ----------

// POST /recipes
router.post('/', auth, async (req, res) => {
    const data = validateRecipeBody(req.body);
    await checkReferences(data, req.user.id);

    const recipe = await Recipe.create({ ...data, id_usuario: req.user.id });
    await recipe.populate(POPULATE);
    res.status(201).json(recipe);
});

// PUT /recipes/:id  (sólo el dueño)
router.put('/:id', auth, ownership(Recipe, 'la receta'), async (req, res) => {
    const data = validateRecipeBody(req.body, { partial: true });
    if (!Object.keys(data).length) throw new HttpError(400, 'No se enviaron campos para actualizar.');
    await checkReferences(data, req.user.id);

    if ('imagen_url' in data && !data.imagen_url) data.imagen_url = Recipe.DEFAULT_IMAGE;

    req.resource.set(data);
    await req.resource.save();
    await req.resource.populate(POPULATE);
    res.json(req.resource);
});

// DELETE /recipes/:id  (sólo el dueño)
router.delete('/:id', auth, ownership(Recipe, 'la receta'), async (req, res) => {
    await req.resource.deleteOne();
    res.json({ status: 'success', message: 'Receta eliminada.', id: String(req.resource._id) });
});

module.exports = router;
module.exports.paginatedSearch = paginatedSearch;

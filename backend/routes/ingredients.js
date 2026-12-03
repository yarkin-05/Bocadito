// Catálogo de Ingredientes: /ingredients
const express = require('express');
const Ingredient = require('../models/Ingredient');
const HttpError = require('../utils/HttpError');
const { auth } = require('../middleware/auth');
const { isNonEmptyString, escapeRegex } = require('../utils/validators');

const router = express.Router();
const COLLATION = { locale: 'es', strength: 1 };

// GET /ingredients  (público; ?search=tom filtra por nombre)
router.get('/', async (req, res) => {
    const filter = {};
    if (isNonEmptyString(req.query.search)) {
        filter.nombre_ingrediente = { $regex: escapeRegex(req.query.search.trim()), $options: 'i' };
    }
    const ingredients = await Ingredient.find(filter, 'nombre_ingrediente')
        .collation(COLLATION)
        .sort({ nombre_ingrediente: 1 });
    res.json(ingredients);
});

// POST /ingredients
router.post('/', auth, async (req, res) => {
    const { nombre_ingrediente } = req.body || {};
    if (!isNonEmptyString(nombre_ingrediente)) {
        throw new HttpError(400, 'El nombre del ingrediente es obligatorio.');
    }

    const nombre = nombre_ingrediente.trim();
    const exists = await Ingredient.findOne({ nombre_ingrediente: nombre }).collation(COLLATION);
    if (exists) throw new HttpError(400, `El ingrediente "${exists.nombre_ingrediente}" ya existe en el catálogo.`);

    const ingredient = await Ingredient.create({ nombre_ingrediente: nombre });
    res.status(201).json(ingredient);
});

module.exports = router;

// Etiquetas personalizadas del usuario (privado): /tags
const express = require('express');
const Tag = require('../models/Tag');
const Recipe = require('../models/Recipe');
const HttpError = require('../utils/HttpError');
const { auth } = require('../middleware/auth');
const ownership = require('../middleware/ownership');
const { isNonEmptyString } = require('../utils/validators');

const router = express.Router();
const COLLATION = { locale: 'es', strength: 1 };

router.use(auth);

function readName(body) {
    const { nombre_etiqueta } = body || {};
    if (!isNonEmptyString(nombre_etiqueta)) throw new HttpError(400, 'El nombre de la etiqueta es obligatorio.');
    const nombre = nombre_etiqueta.trim();
    if (nombre.length > 40) throw new HttpError(400, 'La etiqueta no puede tener más de 40 caracteres.');
    return nombre;
}

async function ensureUnique(userId, nombre, exceptId) {
    const filter = { id_usuario: userId, nombre_etiqueta: nombre };
    if (exceptId) filter._id = { $ne: exceptId };
    const exists = await Tag.findOne(filter).collation(COLLATION);
    if (exists) throw new HttpError(400, `Ya tienes una etiqueta llamada "${exists.nombre_etiqueta}".`);
}

// GET /tags
router.get('/', async (req, res) => {
    const tags = await Tag.find({ id_usuario: req.user.id }).collation(COLLATION).sort({ nombre_etiqueta: 1 });
    res.json(tags);
});

// POST /tags
router.post('/', async (req, res) => {
    const nombre = readName(req.body);
    await ensureUnique(req.user.id, nombre);
    const tag = await Tag.create({ nombre_etiqueta: nombre, id_usuario: req.user.id });
    res.status(201).json(tag);
});

// PUT /tags/:id  (renombrar)
router.put('/:id', ownership(Tag, 'la etiqueta'), async (req, res) => {
    const nombre = readName(req.body);
    await ensureUnique(req.user.id, nombre, req.resource._id);
    req.resource.nombre_etiqueta = nombre;
    await req.resource.save();
    res.json(req.resource);
});

// DELETE /tags/:id  (también la quita de las recetas que la usaban)
router.delete('/:id', ownership(Tag, 'la etiqueta'), async (req, res) => {
    await Recipe.updateMany({ etiquetas: req.resource._id }, { $pull: { etiquetas: req.resource._id } });
    await req.resource.deleteOne();
    res.json({ status: 'success', message: 'Etiqueta eliminada.', id: String(req.resource._id) });
});

module.exports = router;

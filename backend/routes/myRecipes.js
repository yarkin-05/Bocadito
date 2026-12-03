// Mis Recetas (privado): /my-recipes
// Acepta los mismos filtros y paginación que GET /recipes, pero sólo devuelve las recetas del usuario del token.
const express = require('express');
const { auth } = require('../middleware/auth');
const { paginatedSearch } = require('./recipes');

const router = express.Router();

// GET /my-recipes?search=&ingredients=&tags=&page=1&limit=6
router.get('/', auth, async (req, res) => {
    res.json(await paginatedSearch(req.query, { id_usuario: req.user.id }));
});

module.exports = router;

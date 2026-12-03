// Configuración de la aplicación Express (sin conectar a la base ni escuchar puerto)
const path = require('path');
const fs = require('fs');
const express = require('express');
const cors = require('cors');

const usersRouter = require('./routes/users');
const recipesRouter = require('./routes/recipes');
const myRecipesRouter = require('./routes/myRecipes');
const ingredientsRouter = require('./routes/ingredients');
const tagsRouter = require('./routes/tags');
const errorHandler = require('./middleware/errorHandler');
const HttpError = require('./utils/HttpError');

const app = express();
const FRONTEND_DIR = path.join(__dirname, '..');

// ---------- Middlewares globales ----------
// CORS: CORS_ORIGIN puede ser una lista separada por comas; si no se define se permite cualquier origen.
const allowedOrigins = (process.env.CORS_ORIGIN || '').split(',').map((o) => o.trim()).filter(Boolean);
app.use(cors({
    origin: allowedOrigins.length ? allowedOrigins : true,
    allowedHeaders: ['Content-Type', 'x-auth', 'Authorization'],
    exposedHeaders: ['x-auth']
}));
app.use(express.json({ limit: '1mb' }));

// Log sencillo de cada petición (útil al probar con Postman)
app.use((req, res, next) => {
    if (process.env.NODE_ENV !== 'test') console.log(`${req.method} ${req.originalUrl}`);
    next();
});

// ---------- API REST ----------
app.get('/api/health', (req, res) => res.json({ status: 'ok' }));
app.use('/users', usersRouter);
app.use('/recipes', recipesRouter);
app.use('/my-recipes', myRecipesRouter);
app.use('/ingredients', ingredientsRouter);
app.use('/tags', tagsRouter);

// ---------- Front-end estático ----------
// Nunca se sirve el código del backend (ni su .env) como archivo estático
app.use(['/backend', '/node_modules'], (req, res, next) => next(new HttpError(404, 'Ruta no encontrada.')));
// profile.js usa "/assets/..." así que se expone también ese alias de public/assets
app.use('/assets', express.static(path.join(FRONTEND_DIR, 'public', 'assets')));
app.use(express.static(FRONTEND_DIR, { dotfiles: 'ignore', extensions: ['html'] }));

// ---------- 404 ----------
const notFoundPage = path.join(FRONTEND_DIR, '404.html');
app.use((req, res, next) => {
    // Navegador pidiendo una página → página 404 del front (si existe); peticiones de API → JSON
    if (req.method === 'GET' && req.accepts(['json', 'html']) === 'html' && fs.existsSync(notFoundPage)) {
        return res.status(404).sendFile(notFoundPage);
    }
    next(new HttpError(404, `Ruta no encontrada: ${req.method} ${req.originalUrl}`));
});

// ---------- Errores (siempre al final) ----------
app.use(errorHandler);

module.exports = app;

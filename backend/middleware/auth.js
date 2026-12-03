// Middleware de autenticación: lee el JWT del header "x-auth", lo verifica y deja el payload en req.user.
const jwt = require('jsonwebtoken');
const HttpError = require('../utils/HttpError');

function auth(req, res, next) {
    let token = req.get('x-auth');

    // Por compatibilidad también se acepta "Authorization: Bearer <token>"
    const authorization = req.get('authorization');
    if (!token && authorization && authorization.startsWith('Bearer ')) {
        token = authorization.slice(7);
    }

    if (!token) {
        return next(new HttpError(401, 'No se proporcionó un token de autenticación.'));
    }

    try {
        const payload = jwt.verify(token, process.env.JWT_SECRET);
        req.user = { id: payload.id, nombre: payload.nombre, correo: payload.correo, rol: payload.rol };
        return next();
    } catch (err) {
        const message = err.name === 'TokenExpiredError'
            ? 'La sesión expiró, vuelve a iniciar sesión.'
            : 'Token inválido.';
        return next(new HttpError(401, message));
    }
}

function signToken(user) {
    return jwt.sign(
        { id: String(user._id), nombre: user.nombre, correo: user.correo, rol: user.rol },
        process.env.JWT_SECRET,
        { expiresIn: process.env.JWT_EXPIRES_IN || '2h' }
    );
}

module.exports = { auth, signToken };

// Módulo de Usuarios y Autenticación: /users/*
const express = require('express');
const User = require('../models/User');
const HttpError = require('../utils/HttpError');
const { hashPassword, verifyPassword } = require('../utils/password');
const { auth, signToken } = require('../middleware/auth');
const { EMAIL_REGEX, MIN_PASSWORD, isNonEmptyString } = require('../utils/validators');

const router = express.Router();

function publicUser(user) {
    return { id: String(user._id), nombre: user.nombre, correo: user.correo, rol: user.rol };
}

// POST /users/register
router.post('/register', async (req, res) => {
    const { nombre, correo, password } = req.body || {};

    const errors = [];
    if (!isNonEmptyString(nombre) || nombre.trim().length < 2) errors.push('El nombre debe tener al menos 2 caracteres.');
    if (!isNonEmptyString(correo) || !EMAIL_REGEX.test(correo.trim())) errors.push('El correo no tiene un formato válido.');
    if (typeof password !== 'string' || password.length < MIN_PASSWORD) {
        errors.push(`La contraseña debe tener al menos ${MIN_PASSWORD} caracteres.`);
    }
    if (errors.length) throw new HttpError(400, errors.join(' '));

    const email = correo.trim().toLowerCase();
    const exists = await User.findOne({ correo: email });
    if (exists) throw new HttpError(400, 'Ese correo ya está registrado.');

    const user = await User.create({
        nombre: nombre.trim(),
        correo: email,
        password: await hashPassword(password)
    });

    res.status(201).json({ status: 'success', message: 'Usuario registrado con éxito.', user: publicUser(user) });
});

// POST /users/login
router.post('/login', async (req, res) => {
    const { correo, password } = req.body || {};
    if (!isNonEmptyString(correo) || typeof password !== 'string' || !password) {
        throw new HttpError(400, 'Correo y contraseña son obligatorios.');
    }

    const user = await User.findOne({ correo: correo.trim().toLowerCase() }).select('+password');
    if (!user || !(await verifyPassword(password, user.password))) {
        throw new HttpError(401, 'Correo o contraseña incorrectos.');
    }

    res.json({ token: signToken(user), user: publicUser(user) });
});

// POST /users/logout  (JWT es stateless: el cliente borra su token)
router.post('/logout', auth, (req, res) => {
    res.json({ status: 'success', message: 'Sesión cerrada. Elimina el token en el cliente.' });
});

// GET /users/profile
router.get('/profile', auth, async (req, res) => {
    const user = await User.findById(req.user.id);
    if (!user) throw new HttpError(401, 'El usuario del token ya no existe.');
    res.json(publicUser(user));
});

// PUT /users/profile
router.put('/profile', auth, async (req, res) => {
    const { nombre } = req.body || {};
    if (!isNonEmptyString(nombre) || nombre.trim().length < 2 || nombre.trim().length > 60) {
        throw new HttpError(400, 'El nombre debe tener entre 2 y 60 caracteres.');
    }

    const user = await User.findOneAndUpdate(
        { _id: req.user.id },
        { nombre: nombre.trim() },
        { returnDocument: 'after', runValidators: true }
    );
    if (!user) throw new HttpError(404, 'Usuario no encontrado.');

    // Se regresa un token nuevo porque el nombre viaja dentro del payload
    res.json({ status: 'success', message: 'Perfil actualizado.', user: publicUser(user), token: signToken(user) });
});

// PUT /users/password
router.put('/password', auth, async (req, res) => {
    const { currentPassword, newPassword } = req.body || {};
    if (typeof currentPassword !== 'string' || !currentPassword) {
        throw new HttpError(400, 'currentPassword es obligatorio.');
    }
    if (typeof newPassword !== 'string' || newPassword.length < MIN_PASSWORD) {
        throw new HttpError(400, `La nueva contraseña debe tener al menos ${MIN_PASSWORD} caracteres.`);
    }

    const user = await User.findById(req.user.id).select('+password');
    if (!user) throw new HttpError(404, 'Usuario no encontrado.');
    if (!(await verifyPassword(currentPassword, user.password))) {
        throw new HttpError(401, 'La contraseña actual es incorrecta.');
    }

    user.password = await hashPassword(newPassword);
    await user.save();
    res.json({ status: 'success', message: 'Contraseña actualizada.' });
});

module.exports = router;

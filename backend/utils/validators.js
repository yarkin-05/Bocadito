// Validaciones manuales que se ejecutan ANTES de escribir en la base de datos.
const mongoose = require('mongoose');
const HttpError = require('./HttpError');

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD = 6;

function isValidId(id) {
    return typeof id === 'string' && mongoose.isValidObjectId(id) && /^[a-f\d]{24}$/i.test(id);
}

function isNonEmptyString(value) {
    return typeof value === 'string' && value.trim().length > 0;
}

function isPositiveNumber(value) {
    return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

// Convierte "id1,id2" (o un arreglo) en una lista de ObjectId válidos; lanza 400 si alguno no lo es
function parseIdList(value, fieldName) {
    if (value === undefined || value === null || value === '') return [];
    const list = Array.isArray(value) ? value : String(value).split(',');
    const ids = list.map((id) => String(id).trim()).filter(Boolean);
    const invalid = ids.filter((id) => !isValidId(id));
    if (invalid.length) {
        throw new HttpError(400, `${fieldName} contiene IDs inválidos: ${invalid.join(', ')}`);
    }
    return ids;
}

// Escapa caracteres especiales para usar texto del usuario dentro de un RegExp
function escapeRegex(text) {
    return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Valida el cuerpo de una receta.
 * partial = true para PUT (sólo se validan los campos que vienen).
 * Devuelve un objeto limpio sólo con los campos permitidos.
 */
function validateRecipeBody(body, { partial = false } = {}) {
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
        throw new HttpError(400, 'El cuerpo de la petición debe ser un objeto JSON.');
    }

    const errors = [];
    const clean = {};
    const has = (field) => body[field] !== undefined;

    const textFields = ['nombre_receta', 'descripcion', 'instrucciones'];
    textFields.forEach((field) => {
        if (has(field)) {
            if (!isNonEmptyString(body[field])) errors.push(`${field} no puede estar vacío.`);
            else clean[field] = body[field].trim();
        } else if (!partial) {
            errors.push(`${field} es obligatorio.`);
        }
    });

    ['tiempo_preparacion', 'porciones_base'].forEach((field) => {
        if (has(field)) {
            const n = Number(body[field]);
            if (body[field] === '' || body[field] === null || !isPositiveNumber(n)) {
                errors.push(`${field} debe ser un número mayor a 0.`);
            } else {
                clean[field] = n;
            }
        } else if (!partial) {
            errors.push(`${field} es obligatorio.`);
        }
    });

    if (has('imagen_url')) {
        if (body.imagen_url === null || body.imagen_url === '') {
            clean.imagen_url = undefined; // se usará la imagen por defecto
        } else if (typeof body.imagen_url !== 'string' || !/^(https?:\/\/|\/)/i.test(body.imagen_url.trim())) {
            errors.push('imagen_url debe ser una URL http(s) o una ruta que empiece con "/".');
        } else {
            clean.imagen_url = body.imagen_url.trim();
        }
    }

    if (has('ingredientes')) {
        if (!Array.isArray(body.ingredientes) || body.ingredientes.length === 0) {
            errors.push('La receta debe tener al menos un ingrediente.');
        } else {
            clean.ingredientes = [];
            body.ingredientes.forEach((item, i) => {
                if (!item || typeof item !== 'object') {
                    errors.push(`ingredientes[${i}] debe ser un objeto.`);
                    return;
                }
                const cantidad = Number(item.cantidad);
                if (!isValidId(String(item.id_ingrediente || ''))) {
                    errors.push(`ingredientes[${i}].id_ingrediente no es un ID válido.`);
                }
                if (item.cantidad === '' || item.cantidad === null || !isPositiveNumber(cantidad)) {
                    errors.push(`ingredientes[${i}].cantidad debe ser un número mayor a 0.`);
                }
                if (item.unidad !== undefined && typeof item.unidad !== 'string') {
                    errors.push(`ingredientes[${i}].unidad debe ser texto.`);
                }
                clean.ingredientes.push({
                    id_ingrediente: String(item.id_ingrediente),
                    cantidad,
                    unidad: isNonEmptyString(item.unidad) ? item.unidad.trim() : undefined
                });
            });
        }
    } else if (!partial) {
        errors.push('La receta debe tener al menos un ingrediente.');
    }

    if (has('etiquetas')) {
        if (!Array.isArray(body.etiquetas)) {
            errors.push('etiquetas debe ser un arreglo de IDs.');
        } else {
            const invalid = body.etiquetas.filter((id) => !isValidId(String(id)));
            if (invalid.length) errors.push('etiquetas contiene IDs inválidos.');
            else clean.etiquetas = [...new Set(body.etiquetas.map(String))];
        }
    }

    if (errors.length) throw new HttpError(400, errors.join(' '));
    return clean;
}

module.exports = {
    EMAIL_REGEX,
    MIN_PASSWORD,
    isValidId,
    isNonEmptyString,
    parseIdList,
    escapeRegex,
    validateRecipeBody
};

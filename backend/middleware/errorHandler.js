// Manejo centralizado de errores. Siempre responde { status: "error", message }.
const mongoose = require('mongoose');

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
    let statusCode = err.statusCode || 500;
    let message = err.message || 'Error interno del servidor.';

    // JSON mal formado en el body
    if (err.type === 'entity.parse.failed' || (err instanceof SyntaxError && 'body' in err)) {
        statusCode = 400;
        message = 'El cuerpo de la petición no es un JSON válido.';
    }
    // Errores de validación de los Schemas de Mongoose
    else if (err instanceof mongoose.Error.ValidationError) {
        statusCode = 400;
        message = Object.values(err.errors).map((e) => e.message).join(' ');
    }
    // ObjectId con formato inválido u otro error de tipo
    else if (err instanceof mongoose.Error.CastError) {
        statusCode = 400;
        message = `Valor inválido para ${err.path}.`;
    }
    // Índice único duplicado (correo, ingrediente o etiqueta repetida)
    else if (err.code === 11000) {
        statusCode = 400;
        const field = Object.keys(err.keyValue || err.keyPattern || {})
            .filter((k) => k !== 'id_usuario')[0] || 'campo';
        message = `Ya existe un registro con ese valor de ${field}.`;
    }

    if (statusCode >= 500) {
        console.error(err);
        // En producción no se filtran detalles internos ni stack traces
        if (process.env.NODE_ENV === 'production') message = 'Error interno del servidor.';
    }

    res.status(statusCode).json({ status: 'error', message });
}

module.exports = errorHandler;

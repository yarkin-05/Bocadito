// Middleware de verificación de propiedad.
// Busca el documento por :id, responde 404 si no existe y 403 si su id_usuario no es el del token.
// Si todo está bien, deja el documento en req.resource para que la ruta lo use.
const HttpError = require('../utils/HttpError');
const { isValidId } = require('../utils/validators');

function ownership(Model, label = 'recurso') {
    return async (req, res, next) => {
        const { id } = req.params;
        if (!isValidId(id)) {
            throw new HttpError(400, `El ID de ${label} no es válido.`);
        }

        const doc = await Model.findById(id);
        if (!doc) {
            throw new HttpError(404, `No se encontró ${label}.`);
        }

        if (String(doc.id_usuario) !== String(req.user.id)) {
            throw new HttpError(403, `No tienes permiso para modificar ${label}.`);
        }

        req.resource = doc;
        next();
    };
}

module.exports = ownership;

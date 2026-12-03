// Error con código HTTP. Lánzalo en cualquier ruta (throw new HttpError(404, '...'))
// y el middleware global de errores lo convierte en { status: "error", message }.
class HttpError extends Error {
    constructor(statusCode, message) {
        super(message);
        this.statusCode = statusCode;
    }
}

module.exports = HttpError;

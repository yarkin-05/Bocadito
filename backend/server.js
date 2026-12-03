// Punto de entrada: carga variables de entorno, conecta a MongoDB Atlas y levanta el servidor.
require('dotenv').config();
const mongoose = require('mongoose');

const REQUIRED_ENV = ['MONGO_URI', 'JWT_SECRET'];
const missing = REQUIRED_ENV.filter((name) => !process.env[name]);
if (missing.length) {
    console.error(`Faltan variables de entorno: ${missing.join(', ')}. Revisa backend/.env (usa .env.example como guía).`);
    process.exit(1);
}

const app = require('./app');
const port = process.env.PORT || 3000;

mongoose.connect(process.env.MONGO_URI)
    .then(() => {
        console.log('Conectado a MongoDB');
        app.listen(port, () => {
            console.log(`Bocadito escuchando en el puerto ${port}`);
        });
    })
    .catch((err) => {
        console.error('Error al conectar con MongoDB:', err.message);
        process.exit(1);
    });

// Evita que un error no controlado tire el proceso sin dejar rastro
process.on('unhandledRejection', (reason) => {
    console.error('Promesa rechazada sin manejar:', reason);
});

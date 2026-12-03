const mongoose = require('mongoose');

const tagSchema = new mongoose.Schema(
    {
        nombre_etiqueta: {
            type: String,
            required: [true, 'El nombre de la etiqueta es obligatorio.'],
            trim: true,
            maxlength: [40, 'La etiqueta no puede tener más de 40 caracteres.']
        },
        id_usuario: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            required: true
        }
    },
    { timestamps: true }
);

// Un mismo usuario no puede repetir el nombre de una etiqueta
tagSchema.index(
    { id_usuario: 1, nombre_etiqueta: 1 },
    { unique: true, collation: { locale: 'es', strength: 1 } }
);

module.exports = mongoose.model('Tag', tagSchema);

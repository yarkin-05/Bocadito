const mongoose = require('mongoose');

const ingredientSchema = new mongoose.Schema(
    {
        nombre_ingrediente: {
            type: String,
            required: [true, 'El nombre del ingrediente es obligatorio.'],
            trim: true,
            maxlength: [60, 'El nombre del ingrediente no puede tener más de 60 caracteres.']
        }
    },
    { timestamps: true }
);

// Único en el catálogo sin importar mayúsculas/minúsculas ni acentos ("Ajo" = "ajo")
ingredientSchema.index(
    { nombre_ingrediente: 1 },
    { unique: true, collation: { locale: 'es', strength: 1 } }
);

module.exports = mongoose.model('Ingredient', ingredientSchema);

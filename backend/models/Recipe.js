const mongoose = require('mongoose');

const DEFAULT_IMAGE = '/public/assets/22c57.png';

// Subdocumento embebido: ingrediente + cantidad para las porciones base
const recipeIngredientSchema = new mongoose.Schema(
    {
        id_ingrediente: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Ingredient',
            required: [true, 'Cada ingrediente necesita id_ingrediente.']
        },
        cantidad: {
            type: Number,
            required: [true, 'Cada ingrediente necesita una cantidad.'],
            min: [0, 'La cantidad no puede ser negativa.']
        },
        unidad: {
            type: String,
            trim: true,
            default: 'pieza',
            maxlength: [20, 'La unidad no puede tener más de 20 caracteres.']
        }
    },
    { _id: false }
);

const recipeSchema = new mongoose.Schema(
    {
        nombre_receta: {
            type: String,
            required: [true, 'El nombre de la receta es obligatorio.'],
            trim: true,
            maxlength: [100, 'El nombre de la receta no puede tener más de 100 caracteres.']
        },
        descripcion: {
            type: String,
            required: [true, 'La descripción es obligatoria.'],
            trim: true,
            maxlength: [500, 'La descripción no puede tener más de 500 caracteres.']
        },
        instrucciones: {
            type: String,
            required: [true, 'Las instrucciones son obligatorias.'],
            trim: true
        },
        tiempo_preparacion: {
            type: Number,
            required: [true, 'El tiempo de preparación es obligatorio.'],
            min: [1, 'El tiempo de preparación debe ser de al menos 1 minuto.']
        },
        porciones_base: {
            type: Number,
            required: [true, 'Las porciones base son obligatorias.'],
            min: [1, 'Las porciones base deben ser al menos 1.']
        },
        id_usuario: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            required: true
        },
        imagen_url: {
            type: String,
            trim: true,
            default: DEFAULT_IMAGE,
            validate: {
                validator: (v) => !v || /^(https?:\/\/|\/)/i.test(v),
                message: 'imagen_url debe ser una URL http(s) o una ruta que empiece con "/".'
            }
        },
        ingredientes: {
            type: [recipeIngredientSchema],
            validate: {
                validator: (arr) => Array.isArray(arr) && arr.length > 0,
                message: 'La receta debe tener al menos un ingrediente.'
            }
        },
        etiquetas: [
            {
                type: mongoose.Schema.Types.ObjectId,
                ref: 'Tag'
            }
        ]
    },
    { timestamps: true }
);

// Índices para las búsquedas y filtros más comunes
recipeSchema.index({ id_usuario: 1, createdAt: -1 });
recipeSchema.index({ 'ingredientes.id_ingrediente': 1 });
recipeSchema.index({ etiquetas: 1 });

const Recipe = mongoose.model('Recipe', recipeSchema);
Recipe.DEFAULT_IMAGE = DEFAULT_IMAGE;

module.exports = Recipe;

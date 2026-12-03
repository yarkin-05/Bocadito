// Carga datos de ejemplo: catálogo de ingredientes, un usuario demo, sus etiquetas y 6 recetas.
// Uso: npm run seed   (no borra nada; si algo ya existe lo reutiliza)
require('dotenv').config();
const mongoose = require('mongoose');
const User = require('./models/User');
const Ingredient = require('./models/Ingredient');
const Tag = require('./models/Tag');
const Recipe = require('./models/Recipe');
const { hashPassword } = require('./utils/password');

const DEMO_EMAIL = 'demo@bocadito.com';
const DEMO_PASSWORD = process.env.SEED_PASSWORD || 'bocadito123';

const INGREDIENTS = [
    'Pasta', 'Tomate', 'Ajo', 'Aceite de oliva', 'Sal', 'Pimienta', 'Albahaca', 'Parmesano',
    'Huevos', 'Leche', 'Harina', 'Azúcar', 'Mantequilla', 'Cebolla', 'Champiñones', 'Crema',
    'Burrata', 'Lechuga', 'Polvo para hornear'
];

const TAGS = ['Rápidas', 'Vegetariana', 'Desayunos'];

const RECIPES = [
    {
        nombre_receta: 'Pasta con tomate y albahaca',
        descripcion: 'Una pasta sencilla y fresca con salsa de tomate casera y albahaca.',
        instrucciones: '1. Cuece la pasta en agua con sal.\n2. Sofríe el ajo en aceite de oliva.\n3. Agrega el tomate picado y cocina 10 minutos.\n4. Mezcla con la pasta y termina con albahaca y parmesano.',
        tiempo_preparacion: 25, porciones_base: 2, imagen_url: '/public/assets/22c57.png',
        ingredientes: [['Pasta', 200, 'g'], ['Tomate', 300, 'g'], ['Ajo', 2, 'dientes'], ['Aceite de oliva', 2, 'cdas'], ['Albahaca', 6, 'hojas'], ['Parmesano', 30, 'g']],
        etiquetas: ['Rápidas', 'Vegetariana']
    },
    {
        nombre_receta: 'Tortilla de parmesano',
        descripcion: 'Tortilla esponjosa de huevo con parmesano rallado.',
        instrucciones: '1. Bate los huevos con sal y pimienta.\n2. Agrega el parmesano.\n3. Cocina a fuego bajo en mantequilla hasta cuajar.',
        tiempo_preparacion: 10, porciones_base: 1, imagen_url: '/public/assets/71ee2.png',
        ingredientes: [['Huevos', 2, 'piezas'], ['Parmesano', 20, 'g'], ['Mantequilla', 10, 'g'], ['Sal', 1, 'pizca']],
        etiquetas: ['Rápidas', 'Desayunos']
    },
    {
        nombre_receta: 'Crema de tomate asado',
        descripcion: 'Crema suave de tomates rostizados con ajo y cebolla.',
        instrucciones: '1. Hornea tomate, cebolla y ajo con aceite 30 minutos.\n2. Licúa con un poco de agua.\n3. Calienta, agrega crema y sazona.',
        tiempo_preparacion: 45, porciones_base: 4, imagen_url: '/public/assets/181ab.png',
        ingredientes: [['Tomate', 800, 'g'], ['Cebolla', 1, 'pieza'], ['Ajo', 3, 'dientes'], ['Crema', 100, 'ml'], ['Aceite de oliva', 2, 'cdas']],
        etiquetas: ['Vegetariana']
    },
    {
        nombre_receta: 'Pancakes de domingo',
        descripcion: 'Pancakes esponjosos para un desayuno sin prisa.',
        instrucciones: '1. Mezcla harina, azúcar y polvo para hornear.\n2. Agrega leche, huevo y mantequilla derretida.\n3. Cocina porciones en un sartén caliente.',
        tiempo_preparacion: 20, porciones_base: 4, imagen_url: '/public/assets/ec779.png',
        ingredientes: [['Harina', 200, 'g'], ['Leche', 250, 'ml'], ['Huevos', 1, 'pieza'], ['Azúcar', 2, 'cdas'], ['Mantequilla', 30, 'g'], ['Polvo para hornear', 2, 'cdtas']],
        etiquetas: ['Desayunos']
    },
    {
        nombre_receta: 'Pasta cremosa con setas',
        descripcion: 'Pasta en salsa cremosa de champiñones y parmesano.',
        instrucciones: '1. Cuece la pasta.\n2. Saltea champiñones con ajo y mantequilla.\n3. Agrega crema y parmesano.\n4. Mezcla con la pasta.',
        tiempo_preparacion: 30, porciones_base: 2, imagen_url: '/public/assets/dc10f.png',
        ingredientes: [['Pasta', 200, 'g'], ['Champiñones', 250, 'g'], ['Crema', 150, 'ml'], ['Parmesano', 40, 'g'], ['Ajo', 2, 'dientes']],
        etiquetas: ['Vegetariana']
    },
    {
        nombre_receta: 'Ensalada de burrata',
        descripcion: 'Ensalada fresca de tomate, burrata y albahaca.',
        instrucciones: '1. Corta los tomates.\n2. Coloca la burrata al centro.\n3. Sazona con aceite, sal, pimienta y albahaca.',
        tiempo_preparacion: 10, porciones_base: 2, imagen_url: '/public/assets/e9a4d.png',
        ingredientes: [['Burrata', 1, 'pieza'], ['Tomate', 300, 'g'], ['Albahaca', 6, 'hojas'], ['Aceite de oliva', 2, 'cdas'], ['Lechuga', 100, 'g']],
        etiquetas: ['Rápidas', 'Vegetariana']
    }
];

async function upsert(Model, filter, data) {
    const existing = await Model.findOne(filter);
    return existing || Model.create(data);
}

async function main() {
    if (!process.env.MONGO_URI) throw new Error('Falta MONGO_URI en backend/.env');
    await mongoose.connect(process.env.MONGO_URI);
    await Promise.all([Ingredient.syncIndexes(), Tag.syncIndexes(), User.syncIndexes(), Recipe.syncIndexes()]);

    const ingredients = {};
    for (const nombre of INGREDIENTS) {
        ingredients[nombre] = await upsert(Ingredient, { nombre_ingrediente: nombre }, { nombre_ingrediente: nombre });
    }

    const user = await upsert(User, { correo: DEMO_EMAIL }, {
        nombre: 'Demo Bocadito',
        correo: DEMO_EMAIL,
        password: await hashPassword(DEMO_PASSWORD)
    });

    const tags = {};
    for (const nombre of TAGS) {
        tags[nombre] = await upsert(Tag, { id_usuario: user._id, nombre_etiqueta: nombre }, { id_usuario: user._id, nombre_etiqueta: nombre });
    }

    let created = 0;
    for (const r of RECIPES) {
        const exists = await Recipe.findOne({ nombre_receta: r.nombre_receta, id_usuario: user._id });
        if (exists) continue;
        await Recipe.create({
            ...r,
            id_usuario: user._id,
            ingredientes: r.ingredientes.map(([nombre, cantidad, unidad]) => ({
                id_ingrediente: ingredients[nombre]._id, cantidad, unidad
            })),
            etiquetas: r.etiquetas.map((nombre) => tags[nombre]._id)
        });
        created += 1;
    }

    console.log(`Listo: ${INGREDIENTS.length} ingredientes, ${TAGS.length} etiquetas y ${created} recetas nuevas.`);
    console.log(`Usuario demo: ${DEMO_EMAIL} (contraseña: la de SEED_PASSWORD o la predeterminada del script)`);
}

main()
    .catch((err) => {
        console.error('Error en el seed:', err.message);
        process.exitCode = 1;
    })
    .finally(() => mongoose.disconnect());

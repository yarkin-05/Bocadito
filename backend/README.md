# Bocadito · Backend

API REST en **Node.js + Express 5 + MongoDB Atlas (Mongoose) + JWT**. El mismo servidor sirve el front-end estático (la raíz del repo), así que en Render basta un solo servicio.

## Correr en local

```bash
cd backend
npm install
cp .env.example .env    # y llena MONGO_URI y JWT_SECRET
npm run seed            # opcional: ingredientes, usuario demo y 6 recetas
npm run dev
```

Abre `http://localhost:3000` para el front y prueba la API con Postman.

## Estructura

```
backend/
├── server.js            # carga .env, conecta a MongoDB y levanta el servidor
├── app.js               # middlewares globales, rutas, estáticos, 404 y errores
├── seed.js              # datos de ejemplo
├── models/              # User, Recipe, Ingredient, Tag (Schemas de Mongoose)
├── routes/              # users, recipes, myRecipes, ingredients, tags (express.Router)
├── middleware/
│   ├── auth.js          # verifica el JWT del header x-auth → req.user
│   ├── ownership.js     # 404 si no existe, 403 si no eres el dueño
│   └── errorHandler.js  # responde siempre { status: "error", message }
└── utils/               # HttpError, validaciones, cifrado de contraseñas
```

## Variables de entorno

| Variable | Descripción |
|---|---|
| `PORT` | Puerto (Render lo pone solo) |
| `MONGO_URI` | Cadena de conexión de MongoDB Atlas |
| `JWT_SECRET` | Clave para firmar los tokens |
| `JWT_EXPIRES_IN` | Duración del token (por defecto `2h`) |
| `CORS_ORIGIN` | Orígenes permitidos separados por coma (vacío = todos) |
| `NODE_ENV` | `production` en Render (oculta detalles de errores 500) |

## Autenticación

Las rutas privadas requieren el header `x-auth: <token>` (el que regresa `POST /users/login`). Sin token, o con uno inválido o vencido → `401`.

Todos los errores tienen la forma:

```json
{ "status": "error", "message": "Descripción del problema" }
```

## Endpoints

🔒 = requiere `x-auth`

### Usuarios

| Método | Ruta | Body | Respuestas |
|---|---|---|---|
| POST | `/users/register` | `{ nombre, correo, password }` | 201, 400 (correo repetido / validación) |
| POST | `/users/login` | `{ correo, password }` | 200 `{ token, user: { id, nombre, correo, rol } }`, 400, 401 |
| POST | `/users/logout` 🔒 | — | 200 |
| GET | `/users/profile` 🔒 | — | 200 `{ id, nombre, correo, rol }`, 401 |
| PUT | `/users/profile` 🔒 | `{ nombre }` | 200 `{ user, token }`, 400 |
| PUT | `/users/password` 🔒 | `{ currentPassword, newPassword }` | 200, 400, 401 |

Contraseñas: mínimo 6 caracteres, se guardan cifradas con `scrypt` (módulo `crypto` nativo de Node).

### Recetas

| Método | Ruta | Respuestas |
|---|---|---|
| GET | `/recipes?search=&ingredients=id1,id2&tags=id3&sort=recientes&page=1&limit=6` | 200 `{ data, total, page, limit, totalPages }`, 400 |
| GET | `/recipes/:id` | 200 (con populate de ingredientes, etiquetas y autor), 400, 404 |
| GET | `/recipes/:id/portions?portions=4` | 200 (cantidades recalculadas), 400, 404 |
| POST | `/recipes` 🔒 | 201, 400, 401 |
| PUT | `/recipes/:id` 🔒 | 200, 400, 401, 403, 404 |
| DELETE | `/recipes/:id` 🔒 | 200, 401, 403, 404 |
| GET | `/my-recipes` 🔒 (mismos filtros y paginación) | 200, 401 |

- `search` busca en nombre, descripción y nombre de los ingredientes (sin distinguir mayúsculas).
- `ingredients` y `tags` devuelven recetas que contienen **todos** los IDs indicados.
- `limit` máximo 50. `sort`: `recientes` (default), `rapidas` o `nombre`.
- Porciones: `cantidad = (cantidad_base / porciones_base) * portions`, redondeado a 2 decimales. Cada ingrediente trae también `cantidad_base`.
- En `PUT` se pueden mandar sólo los campos que cambian.

Body de `POST /recipes`:

```json
{
  "nombre_receta": "Pasta con tomate",
  "descripcion": "Pasta sencilla",
  "instrucciones": "1. Cuece la pasta...",
  "tiempo_preparacion": 25,
  "porciones_base": 2,
  "imagen_url": "/public/assets/22c57.png",
  "ingredientes": [{ "id_ingrediente": "<id>", "cantidad": 200, "unidad": "g" }],
  "etiquetas": ["<id de una etiqueta tuya>"]
}
```

Validaciones: `nombre_receta`, `descripcion` e `instrucciones` no vacíos; `tiempo_preparacion` y `porciones_base` > 0; al menos un ingrediente que exista en el catálogo; las etiquetas deben ser del usuario; `imagen_url` debe ser `http(s)://...` o una ruta `/...` (si no se manda se usa una imagen por defecto).

### Ingredientes

| Método | Ruta | Body | Respuestas |
|---|---|---|---|
| GET | `/ingredients?search=` | — | 200 (catálogo ordenado) |
| POST | `/ingredients` 🔒 | `{ nombre_ingrediente }` | 201, 400 (vacío o duplicado), 401 |

### Etiquetas (todas 🔒)

| Método | Ruta | Body | Respuestas |
|---|---|---|---|
| GET | `/tags` | — | 200 (sólo las del usuario) |
| POST | `/tags` | `{ nombre_etiqueta }` | 201, 400 |
| PUT | `/tags/:id` | `{ nombre_etiqueta }` | 200, 400, 403, 404 |
| DELETE | `/tags/:id` | — | 200, 403, 404 (también se quita de las recetas) |

## Despliegue en Render

1. New → **Web Service** → conecta el repo de GitHub.
2. **Root Directory**: `backend` · **Build Command**: `npm install` · **Start Command**: `npm start`.
3. En *Environment* agrega `MONGO_URI`, `JWT_SECRET` y `NODE_ENV=production`.
4. En MongoDB Atlas → *Network Access* permite `0.0.0.0/0` para que Render pueda conectarse.

El front se sirve desde la misma URL, así que los `fetch('/users/login')` relativos funcionan sin cambios ni referencias a `localhost`.

// Cifrado de contraseñas con scrypt (módulo crypto nativo de Node, sin dependencias extra).
// Se guarda como "salt:hash" en hexadecimal.
const crypto = require('crypto');
const { promisify } = require('util');

const scrypt = promisify(crypto.scrypt);
const KEY_LENGTH = 64;

async function hashPassword(plain) {
    const salt = crypto.randomBytes(16).toString('hex');
    const derived = await scrypt(plain, salt, KEY_LENGTH);
    return `${salt}:${derived.toString('hex')}`;
}

async function verifyPassword(plain, stored) {
    if (!stored || !stored.includes(':')) return false;
    const [salt, hash] = stored.split(':');
    const expected = Buffer.from(hash, 'hex');
    const derived = await scrypt(plain, salt, expected.length);
    return crypto.timingSafeEqual(expected, derived);
}

module.exports = { hashPassword, verifyPassword };

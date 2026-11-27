(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.WheatFixedList = api;
})(globalThis, function (root) {
  'use strict';
  const format = 'wheat-fixed-list-v1';
  const maxBytes = 24 * 1024 * 1024;

  function base64(bytes) {
    const parts = [];
    for (let offset = 0; offset < bytes.length; offset += 16384) {
      parts.push(String.fromCharCode(...bytes.subarray(offset, offset + 16384)));
    }
    return root.btoa(parts.join(''));
  }

  function fromBase64(value, limit) {
    if (typeof value !== 'string' || value.length > Math.ceil(limit / 3) * 4) {
      throw new Error('Arquivo da lista fixa inválido.');
    }
    return Uint8Array.from(root.atob(value), char => char.charCodeAt(0));
  }

  function webCrypto() {
    if (!root.crypto?.subtle) throw new Error('Abra a aplicação por HTTPS em um navegador compatível.');
    return root.crypto;
  }

  async function keyFromPassword(password, salt, usage) {
    const { subtle } = webCrypto();
    const material = await subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
    return subtle.deriveKey(
      { name: 'PBKDF2', salt, iterations: 600000, hash: 'SHA-256' },
      material,
      { name: 'AES-GCM', length: 256 },
      false,
      [usage]
    );
  }

  async function seal(state, password) {
    const crypto = webCrypto();
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const data = new TextEncoder().encode(JSON.stringify(state));
    if (data.length > maxBytes) throw new Error('A lista fixa excede o tamanho aceito.');
    const key = await keyFromPassword(password, salt, 'encrypt');
    const encrypted = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, data);
    return { format, salt: base64(salt), iv: base64(iv), ciphertext: base64(new Uint8Array(encrypted)) };
  }

  async function open(payload, password) {
    if (payload?.format !== format) throw new Error('Arquivo da lista fixa inválido.');
    const salt = fromBase64(payload.salt, 16);
    const iv = fromBase64(payload.iv, 12);
    const bytes = fromBase64(payload.ciphertext, maxBytes + 16);
    if (salt.length !== 16 || iv.length !== 12 || bytes.length < 17 || bytes.length > maxBytes + 16) {
      throw new Error('Arquivo da lista fixa inválido.');
    }
    const key = await keyFromPassword(password, salt, 'decrypt');
    let decrypted;
    try {
      decrypted = await webCrypto().subtle.decrypt({ name: 'AES-GCM', iv }, key, bytes);
    } catch {
      throw new Error('Senha incorreta ou arquivo da lista inválido.');
    }
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(decrypted));
  }
  return { seal, open };
});

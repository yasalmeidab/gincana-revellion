/* ============================================================
   Gincana Revellion — segurança (hash de palavra-chave)
   ============================================================ */
(function (global) {
  'use strict';

  const K = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
  ];

  function girar(x, n) {
    return (x >>> n) | (x << (32 - n));
  }

  function sha256Bytes(bytes) {
    const H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
    const tamanho = bytes.length;
    const bits = tamanho * 8;
    const total = (((tamanho + 9 + 63) >> 6) << 6);
    const buffer = new Uint8Array(total);
    buffer.set(bytes);
    buffer[tamanho] = 0x80;
    const visao = new DataView(buffer.buffer);
    visao.setUint32(total - 4, bits >>> 0);
    visao.setUint32(total - 8, Math.floor(bits / 4294967296));

    const w = new Uint32Array(64);
    for (let bloco = 0; bloco < total; bloco += 64) {
      for (let t = 0; t < 16; t++) w[t] = visao.getUint32(bloco + t * 4);
      for (let t = 16; t < 64; t++) {
        const s0 = girar(w[t - 15], 7) ^ girar(w[t - 15], 18) ^ (w[t - 15] >>> 3);
        const s1 = girar(w[t - 2], 17) ^ girar(w[t - 2], 19) ^ (w[t - 2] >>> 10);
        w[t] = (w[t - 16] + s0 + w[t - 7] + s1) >>> 0;
      }
      let a = H[0], b = H[1], c = H[2], d = H[3], e = H[4], f = H[5], g = H[6], h = H[7];
      for (let t = 0; t < 64; t++) {
        const S1 = girar(e, 6) ^ girar(e, 11) ^ girar(e, 25);
        const ch = (e & f) ^ (~e & g);
        const t1 = (h + S1 + ch + K[t] + w[t]) >>> 0;
        const S0 = girar(a, 2) ^ girar(a, 13) ^ girar(a, 22);
        const maj = (a & b) ^ (a & c) ^ (b & c);
        const t2 = (S0 + maj) >>> 0;
        h = g; g = f; f = e; e = (d + t1) >>> 0;
        d = c; c = b; b = a; a = (t1 + t2) >>> 0;
      }
      H[0] = (H[0] + a) >>> 0; H[1] = (H[1] + b) >>> 0; H[2] = (H[2] + c) >>> 0; H[3] = (H[3] + d) >>> 0;
      H[4] = (H[4] + e) >>> 0; H[5] = (H[5] + f) >>> 0; H[6] = (H[6] + g) >>> 0; H[7] = (H[7] + h) >>> 0;
    }

    const saida = new Uint8Array(32);
    const visaoSaida = new DataView(saida.buffer);
    H.forEach((valor, i) => visaoSaida.setUint32(i * 4, valor));
    return saida;
  }

  function paraBase64(bytes) {
    let texto = '';
    bytes.forEach(b => { texto += String.fromCharCode(b); });
    return global.btoa(texto);
  }

  function deBase64(texto) {
    const bruto = global.atob(texto);
    const bytes = new Uint8Array(bruto.length);
    for (let i = 0; i < bruto.length; i++) bytes[i] = bruto.charCodeAt(i);
    return bytes;
  }

  function paraHex(bytes) {
    let texto = '';
    bytes.forEach(b => { texto += b.toString(16).padStart(2, '0'); });
    return texto;
  }

  function aleatorio(tamanho) {
    const bytes = new Uint8Array(tamanho);
    if (global.crypto && global.crypto.getRandomValues) {
      global.crypto.getRandomValues(bytes);
    } else {
      for (let i = 0; i < tamanho; i++) bytes[i] = Math.floor(Math.random() * 256);
    }
    return bytes;
  }

  function suportaWebCrypto() {
    return !!(global.crypto && global.crypto.subtle && global.TextEncoder);
  }

  async function derivar(senha, saltBase64, iteracoes, algoritmo) {
    const codificador = new TextEncoder();
    if (algoritmo === 'pbkdf2-sha256' && suportaWebCrypto()) {
      const chave = await global.crypto.subtle.importKey(
        'raw', codificador.encode(senha), 'PBKDF2', false, ['deriveBits']
      );
      const bits = await global.crypto.subtle.deriveBits(
        { name: 'PBKDF2', salt: deBase64(saltBase64), iterations: iteracoes, hash: 'SHA-256' },
        chave, 256
      );
      return paraBase64(new Uint8Array(bits));
    }
    /* Reserva: SHA-256 iterado, usado quando o navegador não oferece Web Crypto
       (por exemplo, ao abrir o site diretamente por file:// em navegadores antigos). */
    let estado = paraHex(deBase64(saltBase64));
    const senhaHex = paraHex(codificador.encode(senha));
    for (let i = 0; i < iteracoes; i++) {
      estado = paraHex(sha256Bytes(codificador.encode(estado + senhaHex + ':' + i)));
    }
    return estado;
  }

  function compararSeguro(a, b) {
    if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
    let diferenca = 0;
    for (let i = 0; i < a.length; i++) diferenca |= a.charCodeAt(i) ^ b.charCodeAt(i);
    return diferenca === 0;
  }

  async function criarCredencial(senha) {
    const algoritmo = suportaWebCrypto() ? 'pbkdf2-sha256' : 'sha256-iterado';
    const iteracoes = algoritmo === 'pbkdf2-sha256' ? 150000 : 60000;
    const salt = paraBase64(aleatorio(16));
    const hash = await derivar(senha, salt, iteracoes, algoritmo);
    return { algoritmo, iteracoes, salt, hash };
  }

  async function conferirCredencial(senha, credencial) {
    if (!credencial || !credencial.hash) return false;
    const hash = await derivar(senha, credencial.salt, credencial.iteracoes, credencial.algoritmo);
    return compararSeguro(hash, credencial.hash);
  }

  global.Seguranca = {
    criarCredencial,
    conferirCredencial,
    sha256Hex: (texto) => paraHex(sha256Bytes(new TextEncoder().encode(texto))),
    suportaWebCrypto
  };
})(typeof window !== 'undefined' ? window : globalThis);

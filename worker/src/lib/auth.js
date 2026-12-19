// ============================================================
// Auth utilities — Web Crypto API (Cloudflare Workers & Node 22 compatible)
// - PBKDF2-SHA256 (salted, 100k iterations) for user passwords
// - SHA-256 indexed digest for high-entropy 256-bit API secret keys
// - HMAC-SHA256 JWT signing/verification
// ============================================================

const encoder = new TextEncoder();

export function timingSafeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const bytesA = encoder.encode(a);
  const bytesB = encoder.encode(b);
  const maxLen = Math.max(bytesA.length, bytesB.length);
  let diff = bytesA.length ^ bytesB.length;
  for (let i = 0; i < maxLen; i++) {
    diff |= (bytesA[i] || 0) ^ (bytesB[i] || 0);
  }
  return diff === 0;
}

// ---------------------------------------------------------------------------
// JWT (HMAC SHA-256)
// ---------------------------------------------------------------------------

function base64UrlEncode(data) {
  const str = typeof data === 'string' ? data : new TextDecoder().decode(data);
  return btoa(str).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlDecode(str) {
  str = str.replace(/-/g, '+').replace(/_/g, '/');
  while (str.length % 4) str += '=';
  return atob(str);
}

async function getHmacKey(secret) {
  if (!secret || typeof secret !== 'string') {
    throw new Error('Signing secret is not configured');
  }
  return crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify']
  );
}

export async function signToken(payload, secret) {
  const header = { alg: 'HS256', typ: 'JWT' };
  const now = Math.floor(Date.now() / 1000);
  const fullPayload = { ...payload, iat: now, exp: now + 7 * 24 * 60 * 60 }; // 7 days

  const headerB64 = base64UrlEncode(JSON.stringify(header));
  const payloadB64 = base64UrlEncode(JSON.stringify(fullPayload));
  const signingInput = `${headerB64}.${payloadB64}`;

  const key = await getHmacKey(secret);
  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(signingInput));
  const sigB64 = base64UrlEncode(
    Array.from(new Uint8Array(signature), (b) => String.fromCharCode(b)).join('')
  );

  return `${signingInput}.${sigB64}`;
}

export async function verifyToken(token, secret) {
  const parts = token.split('.');
  if (parts.length !== 3) throw new Error('Invalid token format');

  const [headerB64, payloadB64, sigB64] = parts;
  const signingInput = `${headerB64}.${payloadB64}`;

  const key = await getHmacKey(secret);
  const sigDecoded = base64UrlDecode(sigB64);
  const sigBytes = new Uint8Array(sigDecoded.length);
  for (let i = 0; i < sigDecoded.length; i++) {
    sigBytes[i] = sigDecoded.charCodeAt(i);
  }

  const valid = await crypto.subtle.verify('HMAC', key, sigBytes, encoder.encode(signingInput));
  if (!valid) throw new Error('Invalid token signature');

  const payload = JSON.parse(base64UrlDecode(payloadB64));
  const now = Math.floor(Date.now() / 1000);
  if (payload.exp && payload.exp < now) throw new Error('Token expired');

  return payload;
}

// ---------------------------------------------------------------------------
// Password hashing (PBKDF2-SHA256 with random 16-byte salt)
// ---------------------------------------------------------------------------

function bytesToHex(bytes) {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function hashPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    encoder.encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const hashBuffer = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations: 100000, hash: 'SHA-256' },
    keyMaterial,
    256
  );
  return `${bytesToHex(salt)}:${bytesToHex(new Uint8Array(hashBuffer))}`;
}

export async function verifyPassword(password, stored) {
  if (typeof stored !== 'string' || !stored.includes(':')) return false;
  const [saltHex, hashHex] = stored.split(':');
  if (!saltHex || !hashHex) return false;
  const saltPairs = saltHex.match(/.{2}/g);
  if (!saltPairs) return false;

  const salt = new Uint8Array(saltPairs.map((b) => parseInt(b, 16)));
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    encoder.encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const hashBuffer = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations: 100000, hash: 'SHA-256' },
    keyMaterial,
    256
  );
  return timingSafeEqual(bytesToHex(new Uint8Array(hashBuffer)), hashHex);
}

export async function comparePassword(password, hash) {
  return verifyPassword(password, hash);
}

// ---------------------------------------------------------------------------
// API Key generation & O(1) SHA-256 hashing (safe for 256-bit random keys)
// ---------------------------------------------------------------------------

function randomHex(bytes) {
  const arr = new Uint8Array(bytes);
  crypto.getRandomValues(arr);
  return bytesToHex(arr);
}

export function generateApiKeys() {
  const publicKey = 'pk_live_' + randomHex(24);
  const secretKey = 'sk_live_' + randomHex(32);
  return { publicKey, secretKey };
}

export async function hashApiKey(key) {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(key));
  return `sha256:${bytesToHex(new Uint8Array(digest))}`;
}

// ---------------------------------------------------------------------------
// Transaction ID & HMAC integrity hash
// ---------------------------------------------------------------------------

export function generateTransactionId() {
  const date = new Date().toISOString().split('T')[0].replace(/-/g, '');
  const random = randomHex(4).toUpperCase();
  return `TXN_${date}_${random}`;
}

export async function generateTransactionHash(merchantId, amount, orderId, transactionId, timestamp, secret) {
  const data = `${merchantId}|${amount}|${orderId}|${transactionId}|${timestamp}`;
  const key = await getHmacKey(secret);
  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(data));
  return bytesToHex(new Uint8Array(signature));
}

// ---------------------------------------------------------------------------
// UPI Intent URLs
// ---------------------------------------------------------------------------

export function generateUPIIntentURLs(vpa, payeeName, amountPaise, orderId, txnRef) {
  const amountStr = (amountPaise / 100).toFixed(2);
  const encodePa = (v) => encodeURIComponent(v).replace(/%40/g, '@');
  const cleanName = payeeName.replace(/[^a-zA-Z0-9]/g, '');
  const cleanOrderId = orderId.replace(/[^a-zA-Z0-9\-]/g, '').slice(0, 31);
  const tn = `Payment for Order ${cleanOrderId}`.slice(0, 50);
  const cleanTxnRef = txnRef.replace(/[^a-zA-Z0-9]/g, '');

  const params = [
    `pa=${encodePa(vpa)}`,
    `pn=${cleanName}`,
    `am=${amountStr}`,
    `cu=INR`,
    `tn=${encodeURIComponent(tn)}`,
    `tr=${cleanTxnRef}`,
    `mc=0000`,
    `mode=00`,
    `purpose=00`,
  ].join('&');

  return {
    generic: `upi://pay?${params}`,
  };
}

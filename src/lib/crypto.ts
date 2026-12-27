export interface PublicKeyJwk {
  kty: 'EC';
  crv: 'P-256';
  x: string;
  y: string;
  ext?: boolean;
  key_ops?: string[];
}

export interface IdentityKeyBundle {
  publicKeyJwk: PublicKeyJwk;
  privateKeyJwk: JsonWebKey;
  fingerprint: string;
}

const STORAGE_PREFIX = 'vaarta_e2ee_key_v1_';

function toBase64(bytes: ArrayBuffer | Uint8Array): string {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < u8.length; i += chunk) {
    binary += String.fromCharCode(...u8.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function fromBase64(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function normalizePublicJwk(jwk: JsonWebKey): PublicKeyJwk {
  return {
    kty: 'EC',
    crv: 'P-256',
    x: jwk.x || '',
    y: jwk.y || '',
  };
}

export async function computeFingerprint(pubJwk: PublicKeyJwk): Promise<string> {
  const canonical = JSON.stringify({ kty: pubJwk.kty, crv: pubJwk.crv, x: pubJwk.x, y: pubJwk.y });
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(canonical));
  const bytes = new Uint8Array(digest);
  return Array.from(bytes.slice(0, 16), (b) => b.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase()
    .match(/.{1,4}/g)!
    .join(' ');
}

export async function computeSafetyNumber(pubA: PublicKeyJwk, pubB: PublicKeyJwk): Promise<string[]> {
  const items = [
    JSON.stringify({ kty: pubA.kty, crv: pubA.crv, x: pubA.x, y: pubA.y }),
    JSON.stringify({ kty: pubB.kty, crv: pubB.crv, x: pubB.x, y: pubB.y }),
  ].sort();
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(items.join('|')));
  const bytes = new Uint8Array(digest);
  const blocks: string[] = [];
  for (let i = 0; i < 12; i++) {
    const num = ((bytes[i * 2] << 8) | bytes[i * 2 + 1]) % 100000;
    blocks.push(String(num).padStart(5, '0'));
  }
  return blocks;
}

export function loadStoredIdentityKeys(uid: string): IdentityKeyBundle | null {
  try {
    const raw = localStorage.getItem(`${STORAGE_PREFIX}${uid}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as IdentityKeyBundle;
    if (!parsed?.publicKeyJwk?.x || !parsed?.privateKeyJwk?.d) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveStoredIdentityKeys(uid: string, bundle: IdentityKeyBundle): void {
  localStorage.setItem(`${STORAGE_PREFIX}${uid}`, JSON.stringify(bundle));
}

export async function ensureIdentityKeys(uid: string, regenerate = false): Promise<IdentityKeyBundle> {
  if (!regenerate) {
    const existing = loadStoredIdentityKeys(uid);
    if (existing) return existing;
  }
  const keyPair = await crypto.subtle.generateKey(
    { name: 'ECDH', namedCurve: 'P-256' },
    true,
    ['deriveKey', 'deriveBits']
  );
  const rawPub = await crypto.subtle.exportKey('jwk', keyPair.publicKey);
  const privateKeyJwk = await crypto.subtle.exportKey('jwk', keyPair.privateKey);
  const publicKeyJwk = normalizePublicJwk(rawPub);
  const fingerprint = await computeFingerprint(publicKeyJwk);
  const bundle: IdentityKeyBundle = { publicKeyJwk, privateKeyJwk, fingerprint };
  saveStoredIdentityKeys(uid, bundle);
  return bundle;
}

export async function deriveSharedAesKey(
  myPrivateJwk: JsonWebKey,
  peerPublicJwk: PublicKeyJwk
): Promise<CryptoKey> {
  const privKey = await crypto.subtle.importKey(
    'jwk',
    myPrivateJwk,
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    ['deriveBits']
  );
  const pubKey = await crypto.subtle.importKey(
    'jwk',
    normalizePublicJwk(peerPublicJwk),
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    []
  );
  const sharedBits = await crypto.subtle.deriveBits(
    { name: 'ECDH', public: pubKey },
    privKey,
    256
  );
  const hkdfKey = await crypto.subtle.importKey('raw', sharedBits, 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    {
      name: 'HKDF',
      hash: 'SHA-256',
      salt: new TextEncoder().encode('vaarta-e2ee-v1-salt'),
      info: new TextEncoder().encode('vaarta-message-key'),
    },
    hkdfKey,
    { name: 'AES-GCM', length: 256 },
    true,
    ['encrypt', 'decrypt']
  );
}

export async function generateGroupAesKey(): Promise<CryptoKey> {
  return crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
}

export async function wrapGroupKeyForMember(
  groupKey: CryptoKey,
  myPrivateJwk: JsonWebKey,
  memberPublicJwk: PublicKeyJwk
): Promise<{ wrappedKey: string; wrappedKeyIv: string }> {
  const kek = await deriveSharedAesKey(myPrivateJwk, memberPublicJwk);
  const rawGroupKey = await crypto.subtle.exportKey('raw', groupKey);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, kek, rawGroupKey);
  return {
    wrappedKey: toBase64(encrypted),
    wrappedKeyIv: toBase64(iv),
  };
}

export async function unwrapGroupKey(
  wrappedKeyB64: string,
  wrappedKeyIvB64: string,
  myPrivateJwk: JsonWebKey,
  distributorPublicJwk: PublicKeyJwk
): Promise<CryptoKey> {
  const kek = await deriveSharedAesKey(myPrivateJwk, distributorPublicJwk);
  const iv = fromBase64(wrappedKeyIvB64);
  const wrapped = fromBase64(wrappedKeyB64);
  const rawGroupKey = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: iv as BufferSource },
    kek,
    wrapped as BufferSource
  );
  return crypto.subtle.importKey('raw', rawGroupKey, { name: 'AES-GCM', length: 256 }, true, [
    'encrypt',
    'decrypt',
  ]);
}

export async function encryptJson(
  key: CryptoKey,
  payload: unknown
): Promise<{ ciphertext: string; iv: string }> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encoded = new TextEncoder().encode(JSON.stringify(payload));
  const encrypted = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoded);
  return {
    ciphertext: toBase64(encrypted),
    iv: toBase64(iv),
  };
}

export async function decryptJson<T>(
  key: CryptoKey,
  ciphertext: string,
  iv: string
): Promise<T> {
  const decrypted = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: fromBase64(iv) as BufferSource },
    key,
    fromBase64(ciphertext) as BufferSource
  );
  return JSON.parse(new TextDecoder().decode(decrypted)) as T;
}

export async function encryptBinary(
  key: CryptoKey,
  base64Data: string
): Promise<{ ciphertext: string; iv: string }> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const plainBytes = fromBase64(base64Data);
  const encrypted = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    plainBytes as BufferSource
  );
  return {
    ciphertext: toBase64(encrypted),
    iv: toBase64(iv),
  };
}

export async function decryptBinary(
  key: CryptoKey,
  ciphertext: string,
  iv: string
): Promise<string> {
  const decrypted = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: fromBase64(iv) as BufferSource },
    key,
    fromBase64(ciphertext) as BufferSource
  );
  return toBase64(decrypted);
}

// Passphrase-protected encrypted identity key backup for cross-device restore
export async function exportEncryptedKeyBackup(
  bundle: IdentityKeyBundle,
  passphrase: string
): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const baseKey = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  const aesKey = await crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: 100000, hash: 'SHA-256' },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt']
  );
  const encrypted = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    aesKey,
    new TextEncoder().encode(JSON.stringify(bundle))
  );
  return JSON.stringify({
    format: 'vaarta-e2ee-backup-v1',
    salt: toBase64(salt),
    iv: toBase64(iv),
    ciphertext: toBase64(encrypted),
  });
}

export async function importEncryptedKeyBackup(
  backupJson: string,
  passphrase: string
): Promise<IdentityKeyBundle> {
  const parsed = JSON.parse(backupJson);
  if (parsed?.format !== 'vaarta-e2ee-backup-v1') {
    throw new Error('Invalid Vaarta key backup format.');
  }
  const salt = fromBase64(parsed.salt);
  const iv = fromBase64(parsed.iv);
  const ciphertext = fromBase64(parsed.ciphertext);
  const baseKey = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  const aesKey = await crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: salt as BufferSource, iterations: 100000, hash: 'SHA-256' },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['decrypt']
  );
  const decrypted = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: iv as BufferSource },
    aesKey,
    ciphertext as BufferSource
  );
  const bundle = JSON.parse(new TextDecoder().decode(decrypted)) as IdentityKeyBundle;
  if (!bundle?.publicKeyJwk?.x || !bundle?.privateKeyJwk?.d) {
    throw new Error('Decrypted backup is missing key material.');
  }
  return bundle;
}

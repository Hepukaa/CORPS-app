/**
 * Lightweight End-to-End Encryption (ECDH P-256 + AES-GCM 256) using the browser Web Crypto API.
 * Private keys stay strictly in local device storage; only public JWKs and AES-GCM ciphertexts
 * are ever written to Firestore.
 */

const KEY_STORAGE_PREFIX = 'corps_e2e_keypair_v1_';

export interface LocalE2EIdentity {
  uid: string;
  publicKeyJwk: string;
  privateKeyJwk: JsonWebKey;
  fingerprint: string;
}

export interface EncryptedPayload {
  ciphertext: string;
  iv: string;
  senderPubKeyJwk: string;
  recipientPubKeyJwk: string;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const buf = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buf).set(bytes);
  return buf;
}

export function isWebCryptoAvailable(): boolean {
  return typeof window !== 'undefined' && Boolean(window.crypto && window.crypto.subtle);
}

export async function computeKeyFingerprint(publicKeyJwkStr: string): Promise<string> {
  if (!isWebCryptoAvailable()) return 'UNAVAILABLE';
  const encoded = new TextEncoder().encode(publicKeyJwkStr);
  const hash = new Uint8Array(await window.crypto.subtle.digest('SHA-256', encoded));
  const hex = Array.from(hash.slice(0, 8))
    .map((b) => b.toString(16).padStart(2, '0').toUpperCase())
    .join('');
  return `${hex.slice(0, 4)}-${hex.slice(4, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}`;
}

function canonicalPublicJwkString(jwk: JsonWebKey): string {
  return JSON.stringify({
    crv: jwk.crv || 'P-256',
    kty: jwk.kty || 'EC',
    x: jwk.x || '',
    y: jwk.y || '',
  });
}

export async function getOrCreateLocalIdentity(uid: string): Promise<LocalE2EIdentity> {
  if (!isWebCryptoAvailable()) {
    throw new Error('Web Crypto API is unavailable in this browser context.');
  }
  const storageKey = `${KEY_STORAGE_PREFIX}${uid}`;
  try {
    const raw = localStorage.getItem(storageKey);
    if (raw) {
      const parsed = JSON.parse(raw) as {
        publicKeyJwk?: string;
        privateKeyJwk?: JsonWebKey;
        fingerprint?: string;
      };
      if (parsed.publicKeyJwk && parsed.privateKeyJwk && parsed.fingerprint) {
        // Verify private key still imports cleanly
        await window.crypto.subtle.importKey(
          'jwk',
          parsed.privateKeyJwk,
          { name: 'ECDH', namedCurve: 'P-256' },
          false,
          ['deriveKey']
        );
        return {
          uid,
          publicKeyJwk: parsed.publicKeyJwk,
          privateKeyJwk: parsed.privateKeyJwk,
          fingerprint: parsed.fingerprint,
        };
      }
    }
  } catch {
    // regenerate if corrupt
  }

  const kp = await window.crypto.subtle.generateKey(
    { name: 'ECDH', namedCurve: 'P-256' },
    true,
    ['deriveKey']
  );
  const pubJwk = await window.crypto.subtle.exportKey('jwk', kp.publicKey);
  const privJwk = await window.crypto.subtle.exportKey('jwk', kp.privateKey);
  const publicKeyJwk = canonicalPublicJwkString(pubJwk);
  const fingerprint = await computeKeyFingerprint(publicKeyJwk);

  try {
    localStorage.setItem(
      storageKey,
      JSON.stringify({ publicKeyJwk, privateKeyJwk: privJwk, fingerprint })
    );
  } catch {
    // ignore storage quota
  }

  return {
    uid,
    publicKeyJwk,
    privateKeyJwk: privJwk,
    fingerprint,
  };
}

async function deriveSharedAesKey(
  myPrivateKeyJwk: JsonWebKey,
  peerPublicKeyJwkStr: string
): Promise<CryptoKey> {
  const peerJwk = JSON.parse(peerPublicKeyJwkStr) as JsonWebKey;
  const myPrivKey = await window.crypto.subtle.importKey(
    'jwk',
    myPrivateKeyJwk,
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    ['deriveKey']
  );
  const peerPubKey = await window.crypto.subtle.importKey(
    'jwk',
    {
      kty: peerJwk.kty || 'EC',
      crv: peerJwk.crv || 'P-256',
      x: peerJwk.x,
      y: peerJwk.y,
      ext: true,
    },
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    []
  );
  return window.crypto.subtle.deriveKey(
    { name: 'ECDH', public: peerPubKey },
    myPrivKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function encryptDirectMessage(
  identity: LocalE2EIdentity,
  recipientPubKeyJwkStr: string,
  plaintext: string
): Promise<EncryptedPayload> {
  const aesKey = await deriveSharedAesKey(identity.privateKeyJwk, recipientPubKeyJwkStr);
  const ivBytes = window.crypto.getRandomValues(new Uint8Array(12));
  const encoded = new TextEncoder().encode(plaintext);
  const cipherBuf = await window.crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: toArrayBuffer(ivBytes) },
    aesKey,
    encoded
  );
  return {
    ciphertext: bytesToBase64(new Uint8Array(cipherBuf)),
    iv: bytesToBase64(ivBytes),
    senderPubKeyJwk: identity.publicKeyJwk,
    recipientPubKeyJwk: recipientPubKeyJwkStr,
  };
}

export async function decryptDirectMessage(
  identity: LocalE2EIdentity,
  msg: {
    senderId: string;
    ciphertext: string;
    iv: string;
    senderPubKeyJwk: string;
    recipientPubKeyJwk: string;
  }
): Promise<{ ok: boolean; text: string }> {
  try {
    const peerPubJwk =
      msg.senderId === identity.uid ? msg.recipientPubKeyJwk : msg.senderPubKeyJwk;
    const aesKey = await deriveSharedAesKey(identity.privateKeyJwk, peerPubJwk);
    const ivBytes = base64ToBytes(msg.iv);
    const cipherBytes = base64ToBytes(msg.ciphertext);
    const plainBuf = await window.crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: toArrayBuffer(ivBytes) },
      aesKey,
      toArrayBuffer(cipherBytes)
    );
    return {
      ok: true,
      text: new TextDecoder().decode(plainBuf),
    };
  } catch {
    return {
      ok: false,
      text: '[Encrypted with a different device key — unable to decrypt on this device]',
    };
  }
}

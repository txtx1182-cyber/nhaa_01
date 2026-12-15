import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { env } from '../config/env.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const EXPORTS_DIR = path.resolve(__dirname, '../../storage/exports');
export const AUDIO_DIR = path.resolve(__dirname, '../../storage/audio');

function getKeyBuffer() {
  const raw = env.fileEncryptionKey || '';
  if (/^[0-9a-fA-F]{64}$/.test(raw)) {
    return Buffer.from(raw, 'hex');
  }
  return crypto.createHash('sha256').update(raw).digest();
}

export function encryptBuffer(plainBuffer) {
  const key = getKeyBuffer();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plainBuffer), cipher.final()]);
  const tag = cipher.getAuthTag();
  const sha256 = crypto.createHash('sha256').update(plainBuffer).digest('hex');

  return {
    encryptedBuffer: encrypted,
    ivHex: iv.toString('hex'),
    tagHex: tag.toString('hex'),
    sha256,
  };
}

export function decryptBuffer(encryptedBuffer, ivHex, tagHex) {
  const key = getKeyBuffer();
  const iv = Buffer.from(ivHex, 'hex');
  const tag = Buffer.from(tagHex, 'hex');
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(encryptedBuffer), decipher.final()]);
}

export function saveEncryptedFile(dir, filename, plainBuffer) {
  fs.mkdirSync(dir, { recursive: true });
  const safeName = path.basename(filename).replace(/[^a-zA-Z0-9._-]/g, '_');
  const fullPath = path.join(dir, `${safeName}.enc`);
  const { encryptedBuffer, ivHex, tagHex, sha256 } = encryptBuffer(plainBuffer);
  fs.writeFileSync(fullPath, encryptedBuffer);
  return {
    filePath: fullPath,
    ivHex,
    tagHex,
    sha256,
  };
}

export function readEncryptedFile(filePath, ivHex, tagHex) {
  const encryptedBuffer = fs.readFileSync(filePath);
  return decryptBuffer(encryptedBuffer, ivHex, tagHex);
}

export function deleteStoredFileIfExists(filePath) {
  if (filePath && fs.existsSync(filePath)) {
    fs.unlinkSync(filePath);
    return true;
  }
  return false;
}

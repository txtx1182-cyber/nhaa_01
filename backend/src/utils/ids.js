import { v4 as uuidv4 } from 'uuid';
import crypto from 'crypto';

export function generateUuid() {
  return uuidv4();
}

export function generateCaseNumber() {
  const year = new Date().getFullYear();
  const suffix = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `NHAA-${year}-${suffix}`;
}

export function generateSessionCode() {
  const suffix = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `SES-${suffix}`;
}

import express, { Request, Response, NextFunction } from 'express';
import crypto from 'node:crypto';
import dotenv from 'dotenv';

dotenv.config();

export const SECRET_KEY = process.env.AUTH_TOKEN || 'mcp_live_6w3hnQ1FE1o4hKgr7OfCw';
export const ACCESS_TOKEN_TTL_SEC = 3600; // 1 hour access token
export const REFRESH_TOKEN_TTL_SEC = 30 * 24 * 3600; // 30 days refresh token

interface TokenPayload {
  type: 'access' | 'refresh';
  exp: number;
  nonce: string;
}

function signData(payloadStr: string): string {
  return crypto.createHmac('sha256', SECRET_KEY).update(payloadStr).digest('hex');
}

export function generateTokenPair() {
  const now = Math.floor(Date.now() / 1000);
  
  const accessPayload: TokenPayload = {
    type: 'access',
    exp: now + ACCESS_TOKEN_TTL_SEC,
    nonce: crypto.randomBytes(8).toString('hex')
  };
  const accessPayloadStr = Buffer.from(JSON.stringify(accessPayload)).toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
  const accessToken = `${accessPayloadStr}.${signData(accessPayloadStr)}`;

  const refreshPayload: TokenPayload = {
    type: 'refresh',
    exp: now + REFRESH_TOKEN_TTL_SEC,
    nonce: crypto.randomBytes(16).toString('hex')
  };
  const refreshPayloadStr = Buffer.from(JSON.stringify(refreshPayload)).toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
  const refreshToken = `${refreshPayloadStr}.${signData(refreshPayloadStr)}`;

  return {
    accessToken,
    refreshToken,
    expiresIn: ACCESS_TOKEN_TTL_SEC
  };
}

export function verifySignedToken(token: string, expectedType: 'access' | 'refresh' = 'access'): boolean {
  if (!token) return false;
  
  // Allow legacy static AUTH_TOKEN for backwards compatibility if needed
  if (token === SECRET_KEY) return true;

  const parts = token.split('.');
  if (parts.length !== 2) return false;

  const [payloadStr, signature] = parts;
  const expectedSig = signData(payloadStr);

  if (!crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expectedSig))) {
    return false;
  }

  try {
    const base64 = payloadStr.replace(/-/g, '+').replace(/_/g, '/');
    const payload: TokenPayload = JSON.parse(Buffer.from(base64, 'base64').toString('utf8'));
    const now = Math.floor(Date.now() / 1000);

    if (payload.type !== expectedType) return false;
    if (payload.exp < now) return false;

    return true;
  } catch {
    return false;
  }
}

export function authenticateBearerToken(req: Request, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.setHeader('WWW-Authenticate', 'Bearer realm="mcp-server"');
    res.status(401).json({ error: 'Unauthorized: Missing or invalid Authorization header' });
    return;
  }

  const token = authHeader.substring(7).trim();
  if (!verifySignedToken(token, 'access')) {
    res.status(401).json({ error: 'Unauthorized: Invalid or expired Bearer token' });
    return;
  }

  next();
}

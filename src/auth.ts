import express, { Request, Response, NextFunction } from 'express';
import dotenv from 'dotenv';

dotenv.config();

export const AUTH_TOKEN = process.env.AUTH_TOKEN || 'super-secret-mcp-bearer-token-12345';

export function authenticateBearerToken(req: Request, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Unauthorized: Missing or invalid Authorization header' });
    return;
  }

  const token = authHeader.substring(7).trim();
  if (token !== AUTH_TOKEN) {
    res.status(401).json({ error: 'Unauthorized: Invalid Bearer token' });
    return;
  }

  next();
}

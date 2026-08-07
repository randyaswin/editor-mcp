import fs from 'fs';
import path from 'path';

export function logAudit(action: string, details: Record<string, any>): void {
  const logDir = path.join(process.cwd(), 'logs');
  if (!fs.existsSync(logDir)) {
    fs.mkdirSync(logDir, { recursive: true });
  }

  const logFile = path.join(logDir, 'audit.log');
  const entry = {
    timestamp: new Date().toISOString(),
    action,
    ...details
  };

  fs.appendFileSync(logFile, JSON.stringify(entry) + '\n', 'utf-8');
}

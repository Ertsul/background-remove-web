import type { LogEntry, LogLevel } from '../types';

const MAX_LOG_ENTRIES = 200;
const logBuffer: LogEntry[] = [];

function shouldLog(level: LogLevel): boolean {
  const levels: LogLevel[] = ['debug', 'info', 'warn', 'error'];
  const minLevel: LogLevel =
    typeof import.meta !== 'undefined' && import.meta.env?.DEV ? 'debug' : 'info';
  return levels.indexOf(level) >= levels.indexOf(minLevel);
}

function writeLog(entry: LogEntry): void {
  logBuffer.push(entry);
  if (logBuffer.length > MAX_LOG_ENTRIES) {
    logBuffer.shift();
  }

  const prefix = `[${entry.context ?? 'App'}]`;
  const args = entry.data !== undefined ? [prefix, entry.message, entry.data] : [prefix, entry.message];

  switch (entry.level) {
    case 'debug':
      console.debug(...args);
      break;
    case 'info':
      console.info(...args);
      break;
    case 'warn':
      console.warn(...args);
      break;
    case 'error':
      console.error(...args);
      break;
  }
}

function log(level: LogLevel, message: string, context?: string, data?: unknown): void {
  if (!shouldLog(level)) return;
  writeLog({
    level,
    message,
    context,
    data,
    timestamp: Date.now(),
  });
}

export const logger = {
  debug: (message: string, context?: string, data?: unknown) =>
    log('debug', message, context, data),
  info: (message: string, context?: string, data?: unknown) =>
    log('info', message, context, data),
  warn: (message: string, context?: string, data?: unknown) =>
    log('warn', message, context, data),
  error: (message: string, context?: string, data?: unknown) =>
    log('error', message, context, data),
  getEntries: (): readonly LogEntry[] => [...logBuffer],
  clear: (): void => {
    logBuffer.length = 0;
  },
};

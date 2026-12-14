/**
 * N9-6: dev-only логгер. В production (import.meta.dev = false) все методы
 * молчат — служебные сообщения не попадают в консоль пользователей.
 * Реальные фатальные ошибки (error-handler) остаются на console.error.
 */

export interface Logger {
  info(...args: unknown[]): void;
  warn(...args: unknown[]): void;
  error(...args: unknown[]): void;
}

/** Фабрика для тестов: логгер с явным признаком dev-режима. */
export function createLogger(isDev: boolean): Logger {
  return {
    info(...args: unknown[]): void {
      if (isDev) console.info(...args);
    },
    warn(...args: unknown[]): void {
      if (isDev) console.warn(...args);
    },
    error(...args: unknown[]): void {
      if (isDev) console.error(...args);
    },
  };
}

export const logger: Logger = createLogger(import.meta.dev);
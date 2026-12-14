import { describe, expect, it, vi } from 'vitest';
import { createLogger, logger } from '../../../app/utils/logger';

describe('logger (N9-6): dev-only', () => {
  it('dev-логгер пропускает сообщения в console', () => {
    const info = vi.spyOn(console, 'info').mockImplementation(() => {});
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const devLogger = createLogger(true);
    devLogger.info('a');
    devLogger.warn('b');
    devLogger.error('c');
    expect(info).toHaveBeenCalledWith('a');
    expect(warn).toHaveBeenCalledWith('b');
    expect(error).toHaveBeenCalledWith('c');
    vi.restoreAllMocks();
  });

  it('production-логгер молчит', () => {
    const info = vi.spyOn(console, 'info').mockImplementation(() => {});
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const prodLogger = createLogger(false);
    prodLogger.info('a');
    prodLogger.warn('b');
    prodLogger.error('c');
    expect(info).not.toHaveBeenCalled();
    expect(warn).not.toHaveBeenCalled();
    expect(error).not.toHaveBeenCalled();
    vi.restoreAllMocks();
  });

  it('экспортируемый logger существует и не бросает (vitest node: dev не определён → тихий)', () => {
    expect(typeof logger.info).toBe('function');
    expect(() => logger.info('silence check')).not.toThrow();
  });
});
/**
 * Mock-паритет filesRepository (backend /tenant/files, фаза 4):
 *  - upload: валидация размер→MIME (413 FILE_TOO_LARGE / 415 FILE_TYPE_INVALID),
 *    успех — запись реестра с data URL (tenantSlug наружу не отдаётся);
 *  - list: фильтр тенанта и категории;
 *  - getUsage: суммарные байты + число файлов;
 *  - remove: успех {deleted:true}, чужой/нет → MockNotFoundError (404);
 *  - resolveUrl (imageId товара): живый файл → URL, нет/чужой → 422 {imageId}.
 *
 * Реестр — module-level массив; в Node sessionStorage отсутствует,
 * персистентность отключается (см. implementацию). Тесты изолированы
 * уникальными tenantSlug.
 */
import { describe, expect, it } from 'vitest';
import { filesRepository } from '../../../app/services/mock/repositories/filesRepository';
import { MockNotFoundError } from '../../../app/services/mock/mockMode';

/** Файл с заданными MIME и размером (Node 20+: File — глобал). */
function makeFile(name: string, type: string, sizeBytes: number): File {
  return new File([new Uint8Array(sizeBytes)], name, { type });
}

/** Ошибка mock-репозитория (форма ApiError: code/status/details). */
async function expectMockError(
  promise: Promise<unknown>,
): Promise<Error & { code: string; status?: number; details?: unknown }> {
  try {
    await promise;
  } catch (error) {
    return error as Error & { code: string; status?: number; details?: unknown };
  }
  throw new Error('Ожидалась ошибка mock-репозитория');
}

describe('filesRepository.upload', () => {
  it('валидный PNG → запись реестра: data URL, категория, размер, имя', async () => {
    const record = await filesRepository.upload('t-upload', makeFile('photo.png', 'image/png', 17), 'menu');
    expect(record.category).toBe('menu');
    expect(record.contentType).toBe('image/png');
    expect(record.sizeBytes).toBe(17);
    expect(record.originalName).toBe('photo.png');
    expect(record.url).toMatch(/^data:image\/png;base64,/);
    expect(record.id).toBeTruthy();
    expect(record.createdAt).toBeTruthy();
    // tenantSlug — внутреннее поле записи; наружу (паритет FileRecord) не уходит.
    expect(record).not.toHaveProperty('tenantSlug');
  });

  it('файл >5 МБ → FILE_TOO_LARGE 413', async () => {
    const error = await expectMockError(
      filesRepository.upload('t-big', makeFile('big.png', 'image/png', 5 * 1024 * 1024 + 1), 'menu'),
    );
    expect(error.status).toBe(413);
    expect(error.code).toBe('FILE_TOO_LARGE');
  });

  it('MIME вне whitelist → FILE_TYPE_INVALID 415', async () => {
    const error = await expectMockError(
      filesRepository.upload('t-mime', makeFile('a.gif', 'image/gif', 16), 'menu'),
    );
    expect(error.status).toBe(415);
    expect(error.code).toBe('FILE_TYPE_INVALID');
  });
});

describe('filesRepository.list / getUsage', () => {
  it('фильтр по тенанту и категории; usage суммирует только файлы тенанта', async () => {
    await filesRepository.upload('t-list', makeFile('a.png', 'image/png', 100), 'menu');
    await filesRepository.upload('t-list', makeFile('b.png', 'image/png', 200), 'banner');
    await filesRepository.upload('t-other', makeFile('c.png', 'image/png', 300), 'menu');

    const all = await filesRepository.list('t-list');
    expect(all).toHaveLength(2);
    expect(all.every((file) => file.originalName !== 'c.png')).toBe(true);

    const menus = await filesRepository.list('t-list', 'menu');
    expect(menus).toHaveLength(1);
    expect(menus[0]?.originalName).toBe('a.png');

    const usage = await filesRepository.getUsage('t-list');
    expect(usage).toEqual({ usedBytes: 300, fileCount: 2 });
  });
});

describe('filesRepository.remove', () => {
  it('удаляет файл → { deleted: true }, файл исчезает из списка', async () => {
    const record = await filesRepository.upload('t-remove', makeFile('x.png', 'image/png', 10), 'other');
    expect(await filesRepository.remove('t-remove', record.id)).toEqual({ deleted: true });
    expect(await filesRepository.list('t-remove')).toHaveLength(0);
  });

  it('нет файла / чужой файл → MockNotFoundError (404)', async () => {
    const record = await filesRepository.upload('t-404', makeFile('y.png', 'image/png', 10), 'other');
    expect(await expectMockError(filesRepository.remove('t-404', 'no-such-id'))).toBeInstanceOf(MockNotFoundError);
    expect(await expectMockError(filesRepository.remove('t-enemy', record.id))).toBeInstanceOf(MockNotFoundError);
  });
});

describe('filesRepository.resolveUrl (imageId товара)', () => {
  it('живой файл тенанта → его URL', async () => {
    const record = await filesRepository.upload('t-resolve', makeFile('z.png', 'image/png', 10), 'menu');
    expect(await filesRepository.resolveUrl('t-resolve', record.id)).toBe(record.url);
  });

  it('нет / чужой → VALIDATION_ERROR 422 с details.imageId', async () => {
    const error = await expectMockError(filesRepository.resolveUrl('t-resolve', 'no-such-id'));
    expect(error.code).toBe('VALIDATION_ERROR');
    expect(error.status).toBe(422);
    expect(error.details).toEqual({ imageId: 'no-such-id' });
  });
});
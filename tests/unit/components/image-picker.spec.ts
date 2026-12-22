// @vitest-environment happy-dom
import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ImagePicker from '../../../app/components/domain/files/ImagePicker.vue';
import { filesApi } from '../../../app/services/api/endpoints/files';
import type { FileRecord } from '../../../app/types/domains/files';

/**
 * ImagePicker (фаза 4): выбор файла → загрузка через filesApi.upload →
 * эмит `selected` (запись реестра) либо `error` (текст ошибки backend/mock).
 * filesApi мок — проверяется контракт компонента, не репозиторий
 * (паритет репозитория покрыт mock-files.spec.ts, UI — e2e admin-files).
 */
vi.mock('../../../app/services/api/endpoints/files', () => ({
  filesApi: { upload: vi.fn() },
}));

const PNG_1PX = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
]);

function makePng(name = 'photo.png'): File {
  return new File([PNG_1PX], name, { type: 'image/png' });
}

const record: FileRecord = {
  id: 'f-1',
  category: 'menu',
  url: 'data:image/png;base64,iVBORw0KGgo=',
  contentType: 'image/png',
  sizeBytes: 16,
  originalName: 'photo.png',
  createdAt: '2026-01-01T00:00:00.000Z',
};

function mountPicker(props: { tenantSlug?: string; category?: FileRecord['category']; inputTestId?: string } = {}) {
  return mount(ImagePicker, {
    props: { tenantSlug: 'demo-shaurma', ...props },
  });
}

/** Подставить файл в инпут (happy-dom: files не присваивается напрямую). */
async function selectFile(wrapper: ReturnType<typeof mountPicker>, file: File | null): Promise<void> {
  const input = wrapper.get('[data-testid="image-picker-input"]').element as HTMLInputElement;
  Object.defineProperty(input, 'files', { value: file ? [file] : [], configurable: true });
  await wrapper.get('[data-testid="image-picker-input"]').trigger('change');
  await flushPromises();
}

describe('ImagePicker', () => {
  beforeEach(() => {
    vi.mocked(filesApi.upload).mockReset();
  });

  it('инпут принимает jpeg/png/webp и testid из пропа', () => {
    const wrapper = mountPicker();
    expect(wrapper.get('[data-testid="image-picker-input"]').attributes('accept')).toBe(
      'image/png,image/jpeg,image/webp',
    );
    const custom = mountPicker({ inputTestId: 'product-photo' });
    expect(custom.find('[data-testid="image-picker-input"]').exists()).toBe(false);
    expect(custom.get('[data-testid="product-photo"]').attributes('type')).toBe('file');
  });

  it('выбор файла → upload(tenant, file, категория по умолчанию menu) → эмит selected', async () => {
    vi.mocked(filesApi.upload).mockResolvedValue(record);
    const wrapper = mountPicker();

    await selectFile(wrapper, makePng());
    expect(filesApi.upload).toHaveBeenCalledWith('demo-shaurma', expect.any(File), 'menu');
    expect(wrapper.emitted('selected')?.[0]).toEqual([record]);
    // Единственный эмит ошибки — сброс (null) перед успешной загрузкой.
    expect(wrapper.emitted('error')).toEqual([[null]]);
  });

  it('категория из пропа уходит в upload', async () => {
    vi.mocked(filesApi.upload).mockResolvedValue(record);
    const wrapper = mountPicker({ category: 'banner' });

    await selectFile(wrapper, makePng());
    expect(filesApi.upload).toHaveBeenCalledWith('demo-shaurma', expect.any(File), 'banner');
  });

  it('ошибка загрузки → эмит error с текстом (предварительно null)', async () => {
    vi.mocked(filesApi.upload).mockRejectedValue(new Error('Файл больше 5 МБ'));
    const wrapper = mountPicker();

    await selectFile(wrapper, makePng());
    expect(wrapper.emitted('selected')).toBeUndefined();
    expect(wrapper.emitted('error')).toEqual([[null], ['Файл больше 5 МБ']]);
  });

  it('отмена диалога (пустой выбор) → ничего не эмитится', async () => {
    const wrapper = mountPicker();

    await selectFile(wrapper, null);
    expect(filesApi.upload).not.toHaveBeenCalled();
    expect(wrapper.emitted('selected')).toBeUndefined();
    expect(wrapper.emitted('error')).toBeUndefined();
  });
});
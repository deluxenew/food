import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it } from 'vitest';
import { useUiStore } from '../../../app/stores/ui';

describe('ui store (N9-3): toast id через safeUUID', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  it('addToast выдаёт id вида toast-<uuid>, уникальные между вызовами', () => {
    const store = useUiStore();
    const id1 = store.addToast('Первый');
    const id2 = store.addToast('Второй');
    expect(id1).toMatch(/^toast-[0-9a-f-]{8,}$/);
    expect(id2).toMatch(/^toast-[0-9a-f-]{8,}$/);
    expect(id1).not.toBe(id2);
    expect(store.toasts).toHaveLength(2);
  });

  it('removeToast удаляет по id', () => {
    const store = useUiStore();
    const id = store.addToast('Удалить');
    store.removeToast(id);
    expect(store.toasts).toHaveLength(0);
  });
});
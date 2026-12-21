import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { useCourierStore } from '../../../app/stores/courier';
import type { CourierTask } from '../../../app/types/domains/delivery';

/**
 * F7 (C3): accept/advance больше не падают молча — стор выставляет error
 * и тост; 409 «задание уже занято» → перезагрузка ленты; при неудаче
 * экшены возвращают null (страницы не глотают ошибку пустым catch).
 */
const { courierApiMock, uiToastSpy } = vi.hoisted(() => ({
  courierApiMock: {
    listTasks: vi.fn(),
    detail: vi.fn(),
    accept: vi.fn(),
    updateStatus: vi.fn(),
    earnings: vi.fn(),
  },
  uiToastSpy: vi.fn(),
}));

vi.mock('../../../app/services/api/endpoints/courier', () => ({ courierApi: courierApiMock }));
vi.mock('../../../app/stores/auth', () => ({
  useAuthStore: () => ({ user: { id: 'usr-courier', tenantSlug: 'demo-shaurma' } }),
}));
vi.mock('../../../app/stores/ui', () => ({ useUiStore: () => ({ addToast: uiToastSpy }) }));

const TASK: CourierTask = {
  deliveryId: 'mct-3',
  orderId: 'ord-c3',
  status: 'assigned',
  customerName: 'Вера Клиент',
  customerPhone: '+79003334455',
  addressText: 'ул. Мира, 7',
  lat: 55.74,
  lon: 37.6,
  amount: 50000,
  tariff: 18000,
  createdAt: new Date().toISOString(),
};

function conflictError(status: number, message: string): Error {
  const error = new Error(message) as Error & { status: number };
  error.status = status;
  return error;
}

describe('courier store — действия accept/advance (F7)', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    courierApiMock.listTasks.mockResolvedValue([]);
    courierApiMock.accept.mockReset();
    courierApiMock.updateStatus.mockReset();
    uiToastSpy.mockReset();
  });

  it('accept успех: задача в ленте, без ошибки и тоста', async () => {
    courierApiMock.accept.mockResolvedValue(TASK);
    const courier = useCourierStore();

    const accepted = await courier.accept('mct-3');

    expect(accepted).toEqual(TASK);
    expect(courier.tasks).toHaveLength(1);
    expect(courier.error).toBeNull();
    expect(uiToastSpy).not.toHaveBeenCalled();
  });

  it('accept 409 «Задание уже занято»: ошибка + тост + перезагрузка ленты', async () => {
    courierApiMock.accept.mockRejectedValue(conflictError(409, 'Задание уже занято'));
    const courier = useCourierStore();

    const accepted = await courier.accept('mct-3');

    expect(accepted).toBeNull();
    expect(courier.error).toBe('Задание уже занято');
    expect(uiToastSpy).toHaveBeenCalledWith('Задание уже занято', 'danger');
    expect(courierApiMock.listTasks).toHaveBeenCalled();
  });

  it('advance 409 (недопустимый переход): ошибка видна, лента перезагружена', async () => {
    courierApiMock.updateStatus.mockRejectedValue(
      conflictError(409, 'Недопустимый переход доставки: assigned → delivered'),
    );
    const courier = useCourierStore();
    courier.tasks = [{ ...TASK, status: 'assigned' }];

    const updated = await courier.advance('mct-3');

    expect(updated).toBeNull();
    expect(courier.error).toContain('Недопустимый переход');
    expect(uiToastSpy).toHaveBeenCalledWith('Недопустимый переход доставки: assigned → delivered', 'danger');
    expect(courierApiMock.listTasks).toHaveBeenCalled();
  });

  it('сетевая ошибка не-409: сообщение из ошибки, лента не перезагружается', async () => {
    courierApiMock.accept.mockRejectedValue(new Error('Сеть недоступна'));
    const courier = useCourierStore();

    const accepted = await courier.accept('mct-3');

    expect(accepted).toBeNull();
    expect(courier.error).toBe('Сеть недоступна');
    expect(uiToastSpy).toHaveBeenCalledWith('Сеть недоступна', 'danger');
    expect(courierApiMock.listTasks).not.toHaveBeenCalled();
  });

  it('ошибка в виде ApiError (plain-объект): message берётся из конверта', async () => {
    courierApiMock.accept.mockRejectedValue({ code: 'HTTP_409', message: 'Занято', status: 409 });
    const courier = useCourierStore();

    await courier.accept('mct-3');

    expect(courier.error).toBe('Занято');
    expect(courierApiMock.listTasks).toHaveBeenCalled();
  });
});
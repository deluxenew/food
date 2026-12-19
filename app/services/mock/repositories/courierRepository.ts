/**
 * Mock-репозиторий кабинета курьера (R1.1b) — паритет backend R1.1a:
 *  - лента: только свои задания + свободные WAITING (принять);
 *  - деталь: только своё назначение, чужая → 404;
 *  - accept: только WAITING без курьера (иначе 409);
 *  - статус: цепочка ASSIGNED→PICKED_UP→DELIVERING→DELIVERED, иначе 409;
 *  - earnings: DELIVERED свои за период (totalTips пока 0).
 * Задания живут в sessionStorage (переживают reload в табе, как mock-auth).
 */

import type { CourierEarnings, CourierLocation, CourierTask, CourierTaskStatus } from '../../../types/domains/delivery';
import { readSessionCookie } from '../../api/cookies';
import { courierLocationStore } from '../data/courier-locations';
import { simulateLatency } from '../mockMode';

const TASKS_KEY = 'mock-courier-tasks';

/** Демо-курьер mock-логина (buildUser('courier@…') → id usr-courier). */
const DEMO_COURIER_ID = 'usr-courier';

interface MockTask extends CourierTask {
  courierId: string | null;
  deliveredAt: string | null;
}

function mockError(code: string, message: string, status: number): Error {
  const error = new Error(message) as Error & { code: string; status: number };
  error.code = code;
  error.status = status;
  return error;
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function seedTasks(): MockTask[] {
  const now = Date.now();
  const at = (minAgo: number) => new Date(now - minAgo * 60_000).toISOString();
  return [
    {
      deliveryId: 'mct-1',
      orderId: 'ord-c1',
      status: 'assigned',
      courierId: DEMO_COURIER_ID,
      customerName: 'Анна Клиент',
      customerPhone: '+79001112233',
      addressText: 'ул. Ленина, 10',
      lat: 55.75,
      lon: 37.61,
      amount: 64000,
      tariff: 20000,
      createdAt: at(30),
      deliveredAt: null,
    },
    {
      deliveryId: 'mct-2',
      orderId: 'ord-c2',
      status: 'picked_up',
      courierId: DEMO_COURIER_ID,
      customerName: 'Борис Клиент',
      customerPhone: '+79002223344',
      addressText: 'пр. Победы, 3',
      lat: 55.76,
      lon: 37.62,
      amount: 42000,
      tariff: 15000,
      createdAt: at(50),
      deliveredAt: null,
    },
    {
      deliveryId: 'mct-3',
      orderId: 'ord-c3',
      status: 'waiting',
      courierId: null,
      customerName: 'Вера Клиент',
      customerPhone: '+79003334455',
      addressText: 'ул. Мира, 7',
      lat: 55.74,
      lon: 37.6,
      amount: 50000,
      tariff: 18000,
      createdAt: at(10),
      deliveredAt: null,
    },
    {
      deliveryId: 'mct-4',
      orderId: 'ord-c4',
      status: 'assigned',
      courierId: 'usr-other',
      customerName: 'Чужой Клиент',
      customerPhone: '+79004445566',
      addressText: 'ул. Чужбина, 1',
      lat: null,
      lon: null,
      amount: 30000,
      tariff: 12000,
      createdAt: at(20),
      deliveredAt: null,
    },
    {
      deliveryId: 'mct-5',
      orderId: 'ord-c5',
      status: 'delivered',
      courierId: DEMO_COURIER_ID,
      customerName: 'Гриша Клиент',
      customerPhone: '+79005556677',
      addressText: 'ул. Доставленная, 5',
      lat: 55.73,
      lon: 37.59,
      amount: 38000,
      tariff: 15000,
      createdAt: at(300),
      deliveredAt: new Date().toISOString(),
    },
  ];
}

function readTasks(): MockTask[] {
  try {
    const raw = sessionStorage.getItem(TASKS_KEY);
    if (raw) return JSON.parse(raw) as MockTask[];
  } catch {
    /* SSR/Node — сид ниже */
  }
  const seeded = seedTasks();
  writeTasks(seeded);
  return seeded;
}

function writeTasks(tasks: MockTask[]): void {
  if (typeof sessionStorage === 'undefined') return;
  sessionStorage.setItem(TASKS_KEY, JSON.stringify(tasks));
}

function currentCourierId(): string {
  return readSessionCookie()?.user.id ?? DEMO_COURIER_ID;
}

function toTask(task: MockTask): CourierTask {
  return {
    deliveryId: task.deliveryId,
    orderId: task.orderId,
    status: task.status,
    customerName: task.customerName,
    customerPhone: task.customerPhone,
    addressText: task.addressText,
    lat: task.lat,
    lon: task.lon,
    amount: task.amount,
    tariff: task.tariff,
    createdAt: task.createdAt,
    history: task.history,
  };
}

const NEXT: Record<CourierTaskStatus, CourierTaskStatus | null> = {
  waiting: null,
  assigned: 'picked_up',
  picked_up: 'delivering',
  delivering: 'delivered',
  delivered: null,
  cancelled: null,
};

export const courierRepository = {
  async listTasks(): Promise<CourierTask[]> {
    await simulateLatency(60);
    const me = currentCourierId();
    return readTasks()
      .filter((t) => t.courierId === me || (t.status === 'waiting' && t.courierId === null))
      .map(toTask);
  },

  async detail(deliveryId: string): Promise<CourierTask> {
    await simulateLatency(60);
    const me = currentCourierId();
    const task = readTasks().find((t) => t.deliveryId === deliveryId);
    if (!task || task.courierId !== me) {
      throw mockError('NOT_FOUND', 'Доставка не найдена', 404);
    }
    const history: CourierTask['history'] = [{ status: 'waiting', at: task.createdAt }];
    if (task.status !== 'waiting') history.push({ status: 'assigned', at: task.createdAt });
    if (task.status === 'picked_up' || task.status === 'delivering' || task.status === 'delivered') {
      history.push({ status: 'picked_up', at: task.createdAt });
    }
    if (task.status === 'delivering' || task.status === 'delivered') {
      history.push({ status: 'delivering', at: task.createdAt });
    }
    if (task.deliveredAt) history.push({ status: 'delivered', at: task.deliveredAt });
    return { ...toTask(task), history };
  },

  async accept(deliveryId: string): Promise<CourierTask> {
    await simulateLatency();
    const me = currentCourierId();
    const tasks = readTasks();
    const task = tasks.find((t) => t.deliveryId === deliveryId);
    if (!task) throw mockError('NOT_FOUND', 'Доставка не найдена', 404);
    if (task.status !== 'waiting' || task.courierId !== null) {
      throw mockError('CONFLICT', 'Задание уже занято', 409);
    }
    task.courierId = me;
    task.status = 'assigned';
    writeTasks(tasks);
    return toTask(task);
  },

  async updateStatus(deliveryId: string, next: CourierTaskStatus): Promise<CourierTask> {
    await simulateLatency();
    const me = currentCourierId();
    const tasks = readTasks();
    const task = tasks.find((t) => t.deliveryId === deliveryId);
    if (!task || task.courierId !== me) {
      throw mockError('NOT_FOUND', 'Доставка не найдена', 404);
    }
    if (NEXT[task.status] !== next) {
      throw mockError('ORDER_INVALID_TRANSITION', `Недопустимый переход доставки: ${task.status} → ${next}`, 409);
    }
    task.status = next;
    if (next === 'delivered') task.deliveredAt = new Date().toISOString();
    writeTasks(tasks);
    return toTask(task);
  },

  /** R1.1d: публикация позиции — только своё активное задание (mirror R1.1c). */
  async publishLocation(deliveryId: string, point: { lat: number; lon: number }): Promise<CourierLocation> {
    await simulateLatency();
    if (!Number.isFinite(point.lat) || !Number.isFinite(point.lon) || Math.abs(point.lat) > 90 || Math.abs(point.lon) > 180) {
      throw mockError('VALIDATION_ERROR', 'Некорректные координаты', 422);
    }
    const me = currentCourierId();
    const task = readTasks().find((t) => t.deliveryId === deliveryId);
    if (!task || task.courierId !== me) throw mockError('NOT_FOUND', 'Доставка не найдена', 404);
    if (task.status !== 'assigned' && task.status !== 'picked_up' && task.status !== 'delivering') {
      throw mockError('ORDER_INVALID_TRANSITION', 'Геопозиция доступна только для активной доставки', 409);
    }
    return courierLocationStore.put({
      orderId: task.orderId,
      lat: point.lat,
      lon: point.lon,
      recordedAt: new Date().toISOString(),
    });
  },

  async earnings(from?: string, to?: string): Promise<CourierEarnings> {
    await simulateLatency(60);
    const me = currentCourierId();
    const toStr = to ?? todayIso();
    const fromStr = from ?? new Date(Date.parse(`${toStr}T00:00:00Z`) - 29 * 86_400_000).toISOString().slice(0, 10);
    if (fromStr > toStr) throw mockError('VALIDATION_ERROR', 'from не может быть позже to', 422);
    const inPeriod = readTasks().filter(
      (t) =>
        t.courierId === me &&
        t.status === 'delivered' &&
        t.deliveredAt !== null &&
        t.deliveredAt.slice(0, 10) >= fromStr &&
        t.deliveredAt.slice(0, 10) <= toStr,
    );
    const totalTariff = inPeriod.reduce((sum, t) => sum + t.tariff, 0);
    return {
      deliveriesCount: inPeriod.length,
      totalTariff,
      totalTips: 0,
      total: totalTariff,
      period: { from: fromStr, to: toStr },
    };
  },
};

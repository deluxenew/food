/**
 * Store кабинета курьера (R1.1b): задания, деталь, заработок.
 * Сброс при смене сессии/тенанта — loadedFor (userId:tenantSlug); mismatch
 * при загрузке очищает предыдущие данные (чужие задания не показываем).
 */

import { defineStore } from 'pinia';
import { courierApi } from '../services/api/endpoints/courier';
import { COURIER_NEXT_STATUS } from '../services/api/mappers';
import { useAuthStore } from './auth';
import { useUiStore } from './ui';
import type { CourierEarnings, CourierTask } from '../types/domains/delivery';

interface CourierState {
  tasks: CourierTask[];
  detail: CourierTask | null;
  earnings: CourierEarnings | null;
  loading: boolean;
  error: string | null;
  loadedFor: string | null;
}

function errorMessage(error: unknown): string {
  return error instanceof Error && error.message ? error.message : 'Не удалось загрузить задания';
}

/** HTTP-статус ошибки: ApiError (backend) и mock-ошибки с .status/.statusCode. */
function errorStatus(error: unknown): number | undefined {
  if (typeof error === 'object' && error !== null) {
    const candidate = error as { status?: unknown; statusCode?: unknown };
    if (typeof candidate.status === 'number') return candidate.status;
    if (typeof candidate.statusCode === 'number') return candidate.statusCode;
  }
  return undefined;
}

/** Сообщение ошибки действия: Error.message / ApiError.message / fallback. */
function actionErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === 'object' && error !== null) {
    const message = (error as { message?: unknown }).message;
    if (typeof message === 'string' && message) return message;
  }
  return fallback;
}

export const useCourierStore = defineStore('courier', {
  state: (): CourierState => ({
    tasks: [],
    detail: null,
    earnings: null,
    loading: false,
    error: null,
    loadedFor: null,
  }),

  actions: {
    reset(): void {
      this.tasks = [];
      this.detail = null;
      this.earnings = null;
      this.error = null;
      this.loadedFor = null;
    },

    /** Ключ сессии/тенанта; при смене — сброс (защита от чужих заданий). */
    sessionKey(): string {
      const auth = useAuthStore();
      return `${auth.user?.id ?? 'anon'}:${auth.user?.tenantSlug ?? 'none'}`;
    },

    ensureSession(): void {
      const key = this.sessionKey();
      if (this.loadedFor !== key) this.reset();
      this.loadedFor = key;
    },

    tenantSlug(): string | undefined {
      return useAuthStore().user?.tenantSlug ?? undefined;
    },

    replaceTask(task: CourierTask): void {
      const index = this.tasks.findIndex((t) => t.deliveryId === task.deliveryId);
      if (index >= 0) this.tasks[index] = task;
      else this.tasks.unshift(task);
      if (this.detail?.deliveryId === task.deliveryId) this.detail = task;
    },

    async loadTasks(): Promise<CourierTask[]> {
      this.ensureSession();
      this.loading = true;
      this.error = null;
      try {
        this.tasks = await courierApi.listTasks(this.tenantSlug());
        return this.tasks;
      } catch (error) {
        this.error = errorMessage(error);
        throw error;
      } finally {
        this.loading = false;
      }
    },

    async loadDetail(deliveryId: string): Promise<CourierTask> {
      this.ensureSession();
      this.error = null;
      try {
        this.detail = await courierApi.detail(deliveryId, this.tenantSlug());
        return this.detail;
      } catch (error) {
        this.error = errorMessage(error);
        throw error;
      }
    },

    async loadEarnings(from?: string, to?: string): Promise<CourierEarnings> {
      this.ensureSession();
      this.earnings = await courierApi.earnings(from, to, this.tenantSlug());
      return this.earnings;
    },

    /**
     * F7 (C3): ошибка действия видна — error в сторе + тост.
     * 409 (задание уже занято / недопустимый переход): состояние разошлось
     * с сервером — сначала перезагружаем ленту (loadTasks сбрасывает error),
     * затем показываем ошибку.
     */
    async reportActionError(error: unknown, fallback: string): Promise<void> {
      if (errorStatus(error) === 409) await this.loadTasks().catch(() => undefined);
      this.error = actionErrorMessage(error, fallback);
      useUiStore().addToast(this.error, 'danger');
    },

    /** Принять свободное задание; ошибка показана стором, при неудаче — null. */
    async accept(deliveryId: string): Promise<CourierTask | null> {
      try {
        const task = await courierApi.accept(deliveryId, this.tenantSlug());
        this.replaceTask(task);
        return task;
      } catch (error) {
        await this.reportActionError(error, 'Не удалось принять задание');
        return null;
      }
    },

    /** Следующий шаг цепочки (COURIER_NEXT_STATUS); нет шага — задача как есть. */
    async advance(deliveryId: string): Promise<CourierTask | null> {
      const current = this.detail?.deliveryId === deliveryId ? this.detail : this.tasks.find((t) => t.deliveryId === deliveryId);
      const next = current ? COURIER_NEXT_STATUS[current.status] : null;
      if (!next) return current ?? null;
      try {
        const task = await courierApi.updateStatus(deliveryId, next);
        this.replaceTask(task);
        return task;
      } catch (error) {
        await this.reportActionError(error, 'Не удалось обновить статус доставки');
        return null;
      }
    },
  },
});

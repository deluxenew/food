/** UI-состояние: тосты, сворачивание sidebar, мобильная навигация. */

import { defineStore } from 'pinia';
import type { ID } from '../types/common';
import { safeUUID } from '../utils/uuid';

export type ToastType = 'info' | 'success' | 'warning' | 'danger';

export interface Toast {
  id: ID;
  message: string;
  type: ToastType;
}

interface UiState {
  toasts: Toast[];
  sidebarCollapsed: boolean;
  /** Оверлей-меню сайдбара на мобильных (< md). */
  mobileNavOpen: boolean;
}

export const useUiStore = defineStore('ui', {
  state: (): UiState => ({
    toasts: [],
    sidebarCollapsed: false,
    mobileNavOpen: false,
  }),

  actions: {
    addToast(message: string, type: ToastType = 'info'): ID {
      // N9-3: id через safeUUID, без модульного счётчика.
      const id = `toast-${safeUUID()}`;
      this.toasts.push({ id, message, type });
      return id;
    },

    removeToast(id: ID): void {
      this.toasts = this.toasts.filter((toast) => toast.id !== id);
    },

    toggleSidebar(): void {
      this.sidebarCollapsed = !this.sidebarCollapsed;
    },

    toggleMobileNav(): void {
      this.mobileNavOpen = !this.mobileNavOpen;
    },

    closeMobileNav(): void {
      this.mobileNavOpen = false;
    },
  },
});
/** UI-состояние: тосты, сворачивание sidebar. */

import { defineStore } from 'pinia';
import type { ID } from '../types/common';

export type ToastType = 'info' | 'success' | 'warning' | 'danger';

export interface Toast {
  id: ID;
  message: string;
  type: ToastType;
}

interface UiState {
  toasts: Toast[];
  sidebarCollapsed: boolean;
}

let toastCounter = 0;

export const useUiStore = defineStore('ui', {
  state: (): UiState => ({
    toasts: [],
    sidebarCollapsed: false,
  }),

  actions: {
    addToast(message: string, type: ToastType = 'info'): ID {
      toastCounter += 1;
      const id = `toast-${toastCounter}`;
      this.toasts.push({ id, message, type });
      return id;
    },

    removeToast(id: ID): void {
      this.toasts = this.toasts.filter((toast) => toast.id !== id);
    },

    toggleSidebar(): void {
      this.sidebarCollapsed = !this.sidebarCollapsed;
    },
  },
});
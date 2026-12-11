/// <reference types="vite/client" />

import type { UserRole } from './domains/auth';

/** Публичная часть runtimeConfig (см. nuxt.config.ts). */
export interface PublicRuntimeConfig {
  apiBaseUrl: string;
  enableMocks: boolean;
  defaultTenantSlug: string;
  appName: string;
  supportEmail: string;
}

declare module '#app' {
  interface PageMeta {
    /** Роли, которым разрешён доступ к странице (middleware/rbac.ts). */
    rbac?: UserRole[];
  }
}

declare interface ImportMetaEnv {
  readonly NUXT_PUBLIC_API_BASE_URL?: string;
  readonly NUXT_PUBLIC_ENABLE_MOCKS?: string;
  readonly NUXT_PUBLIC_DEFAULT_TENANT_SLUG?: string;
  readonly NUXT_PUBLIC_APP_NAME?: string;
  readonly NUXT_PUBLIC_SUPPORT_EMAIL?: string;
}
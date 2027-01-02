/**
 * Типы сырых ответов backend (контракт shawarma-platform-api).
 * Живут только в слое адаптера — доменные типы фронтенда их не видят.
 */

/* ---------------------------------- auth ---------------------------------- */

export interface BackendAuthUser {
  id: string;
  name: string;
  email: string;
  phone?: string | null;
  role: string;
  tenantId: string | null;
  /** Слаг точки пользователя (backend резолвит по tenantId). */
  tenantSlug?: string | null;
  /** У аккаунта есть пароль (backend UserResponse.hasPassword; хеш не отдаётся). */
  hasPassword: boolean;
  /** Аватар пользователя (backend UserResponse.avatarUrl; O1 — POST /auth/avatar). */
  avatarUrl?: string | null;
}

export interface BackendTokenPayload {
  accessToken: string;
  /**
   * S3: backend больше НЕ возвращает refresh-токен в теле — он живёт в
   * httpOnly-cookie `refresh_token`. Поле опционально (старые бэки/мок).
   */
  refreshToken?: string;
  /**
   * T14.8: срок жизни access-токена в СЕКУНДАХ (backend env JWT_ACCESS_TTL,
   * дефолт 900). Аддитивное поле; отсутствует у старых бэков — фолбэк
   * DEFAULT_ACCESS_TTL_SECONDS (та же величина, что дефолт backend).
   */
  expiresIn?: number;
  user: BackendAuthUser;
  /** Только register: id созданного тенанта. */
  tenantId?: string;
}

/* --------------------------------- orders --------------------------------- */

export interface BackendOrderItem {
  id: string;
  productId: string | null;
  name: string;
  quantity: number;
  unitPrice: string;
  totalPrice: string;
  comment: string | null;
}

export interface BackendOrderResponse {
  id: string;
  orderNumber: number;
  status: string;
  orderType: string;
  subtotal: string;
  discount: string;
  deliveryFee: string;
  total: string;
  comment: string | null;
  deliveryAddress: unknown;
  version: number;
  customerAccessToken?: string;
  customerName: string | null;
  customerPhone: string | null;
  /** T07: время предзаказа (ISO-8601|null); null — «сейчас». */
  scheduledAt: string | null;
  /** T07: QR-стол (DINE_IN); null — не заказ за столом. */
  tableId: string | null;
  /** T07: label стола из БД (tables.label — авторитетный, T06). */
  tableLabel: string | null;
  /** T07: промокод заказа (promo_redemptions ⋈ promo_codes); null — без промокода. */
  promoCode: string | null;
  createdAt: string;
  items: BackendOrderItem[];
  /** R1.1c: последняя точка курьера (Redis, TTL 120 с) при активной доставке. */
  lastCourierLocation?: { orderId: string; lat: number; lon: number; recordedAt: string } | null;
}

/** Тело POST /orders (см. backend createOrderSchema). */
export interface BackendCreateOrderBody {
  orderType: string;
  items: {
    productId: string;
    quantity: number;
    modifiers: { modifierId: string; optionId: string }[];
    comment?: string;
  }[];
  comment?: string;
  /** Применённый промокод (скидку backend считает и возвращает в заказе). */
  promoCode?: string;
  deliveryAddress?: { lat?: number; lon?: number; text?: string };
  customerName?: string;
  customerPhone?: string;
  /** Предзаказ ко времени: ISO-8601 UTC (backend-окно +15 мин … 7 дней). */
  scheduledAt?: string;
  /** QR-заказ за столом (backend DTO orders: tableId uuid + tableLabel ≤40). */
  tableId?: string;
  tableLabel?: string;
}

/** Строка GET /geo/autocomplete (публичные подсказки Photon). */
export interface BackendGeoSuggestion {
  label: string;
  lat: number;
  lon: number;
}

/** Строка GET /tenant/tables/qr/:token (публичное разрешение QR-стола). */
export interface BackendTableQrRow {
  tableId: string;
  label: string;
}

/** Ответ POST /tenant/promotions/validate (см. promotions.service quote). */
export interface BackendPromoValidationResponse {
  valid: boolean;
  code: string;
  promotionId: string;
  promoCodeId: string;
  type: 'PERCENT' | 'FIXED' | 'FREE_DELIVERY';
  discountKopecks: number;
}

/* ---------------------------------- menu ---------------------------------- */

export interface BackendMenuModifierOption {
  id: string;
  name: string;
  priceDelta: string;
  isDefault: boolean;
}

export interface BackendMenuModifier {
  id: string;
  name: string;
  isRequired: boolean;
  maxSelect: number;
  options: BackendMenuModifierOption[];
}

export interface BackendMenuProduct {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  price: string;
  oldPrice: string | null;
  imageUrl: string | null;
  /** Иконка (iconify `collection:name`); null — не задана. */
  icon: string | null;
  preparationTimeMin: number;
  weightGrams: number | null;
  calories: number | null;
  tags: string[];
  modifiers: BackendMenuModifier[];
}

export interface BackendMenuCategory {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  sortOrder: number;
  /** Иконка (iconify `collection:name`); null — не задана. */
  icon: string | null;
  products: BackendMenuProduct[];
}

/* ------------------------- админ-меню (сырые строки БД) ------------------------- */

export interface BackendAdminModifierOptionRow {
  id: string;
  name: string;
  priceDeltaKopecks: number;
  isDefault: boolean;
  sortOrder: number;
}

export interface BackendAdminModifierRow {
  id: string;
  productId: string;
  name: string;
  isRequired: boolean;
  maxSelect: number;
  sortOrder: number;
  /** В агрегатах мутаций и в GET /admin/menu/products/:id (у нового модификатора — []). */
  options?: BackendAdminModifierOptionRow[];
}

export interface BackendAdminProductRow {
  id: string;
  categoryId: string;
  name: string;
  slug: string;
  description: string | null;
  /** Копейки числом (admin-контракт, не строка рублей). */
  priceKopecks: number;
  oldPriceKopecks: number | null;
  imageUrl: string | null;
  /** Иконка (iconify `collection:name`); null — не задана. */
  icon: string | null;
  isAvailable: boolean;
  preparationTimeMin: number;
  weightGrams: number | null;
  calories: number | null;
  tags: string[];
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

/** Деталь товара (GET /admin/menu/products/:id): строка + модификаторы с опциями. */
export interface BackendAdminProductDetailRow extends BackendAdminProductRow {
  modifiers: BackendAdminModifierRow[];
}

export interface BackendAdminCategoryRow {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  sortOrder: number;
  isActive: boolean;
  /** Иконка (iconify `collection:name`); null — не задана. */
  icon: string | null;
  createdAt: string;
  updatedAt: string;
}

/* --------------------------------- queue ---------------------------------- */

export interface BackendQueueEntry {
  id: string;
  orderId: string;
  orderNumber: number;
  orderStatus: string;
  position: number;
  stationId: string | null;
  stationName: string | null;
  stationType: string | null;
  priority: number;
  estimatedMinutes: number;
  startedAt: string | null;
  createdAt: string;
  customerName: string | null;
  itemsSummary: string;
  note: string | null;
}

/* -------------------------------- delivery -------------------------------- */

export interface BackendDeliveryRow {
  id: string;
  /** R1.1a: алиас id в курьерских ответах. */
  deliveryId?: string;
  orderId: string;
  status: string;
  courierId: string | null;
  courierName: string | null;
  /** R1.1a: клиент заказа (карточка customers). */
  customerName?: string | null;
  customerPhone?: string | null;
  /** R1.1a: сумма заказа строкой рублей. */
  amount?: string;
  /** R1.1a: тариф доставки строкой (дубль fee). */
  tariff?: string;
  createdAt?: string;
  deliveryAddressText?: string | null;
  lat?: number | null;
  lon?: number | null;
  /** R1.1a: только деталь — история статусов по таймстампам. */
  history?: Array<{ status: string; at: string }>;
  distanceMeters: number | null;
  estimatedMinutes: number | null;
  actualMinutes: number | null;
  fee: string;
  deliveryAddress: unknown;
  assignedAt: string | null;
  pickedUpAt: string | null;
  deliveredAt: string | null;
}

/** R1.1a: ответ GET /courier/earnings (деньги — строки рублей). */
export interface BackendCourierEarnings {
  deliveriesCount: number;
  totalTariff: string;
  totalTips: string;
  total: string;
  period: { from: string; to: string };
}

export interface BackendCourierRow {
  id: string;
  userId?: string | null;
  name: string;
  phone: string;
  status: string;
  currentOrderId: string | null;
  /** Отображаемый рейтинг в сотых (0–500); null — не оценён. */
  ratingHundredths: number | null;
  ratingCount: number;
  /** Ручная коррекция владельца в сотых; null — авто по оценкам. */
  ratingOverrideHundredths: number | null;
  /** K1 (аддитивно): поля допуска; у legacy-ответа могут отсутствовать. */
  approval?: string;
  transportType?: string;
  workReady?: boolean;
  workZone?: unknown;
  zoneUpdatedAt?: string | null;
  agreementVersion?: string | null;
  agreedAt?: string | null;
  approvedAt?: string | null;
  blockedReason?: string | null;
}

/* -------------------------------- payments -------------------------------- */

export interface BackendPaymentResponse {
  id: string;
  orderId: string | null;
  method: string;
  status: string;
  amount: string;
  provider: string;
  providerPaymentId: string | null;
  confirmationUrl: string | null;
  paidAt: string | null;
  createdAt: string;
}

/* -------------------------------- tenants --------------------------------- */

export interface BackendSettings {
  logoUrl: string | null;
  colors: Record<string, string>;
  workingHours: Record<string, unknown>;
  deliveryZone: unknown;
  deliveryBaseFeeKopecks: number;
  deliveryPerKmKopecks: number;
  minOrderKopecks: number;
  currency: string;
  timezone: string;
  acceptsOrders: boolean;
  /** Фаза 5: квота хранилища (байты, дефолт 1 ГиБ, 0 = безлиммит). Read-only: PATCH не принимает. */
  maxStorageBytes: number;
}

export interface BackendTenantInfo {
  id: string;
  slug: string;
  name: string;
  status: string;
  plan: string;
  phone: string | null;
  settings: BackendSettings;
}

export interface BackendTenantRow {
  id: string;
  slug: string;
  name: string;
  plan: string;
  status: string;
  phone?: string | null;
  createdAt: string;
  /** Статистика 30d из GET /platform/tenants (этап 1 backend); revenue — строка рублей. */
  ordersCount30d?: number;
  revenue30d?: string;
}

/** Ответ POST /platform/tenants (создание тенанта платформой, F-SA1). */
export interface BackendCreateTenantResponse {
  tenant: { id: string; slug: string; name: string; plan: string };
  ownerUserId: string | null;
  /** Только когда ownerEmail задан без ownerPassword (пароль сгенерирован платформой). */
  temporaryPassword: string | null;
}

export interface BackendSubscriptionRow {
  /** Аддитивно (B-SA2): id подписки для `/platform/subscriptions/:id/*`. */
  id: string;
  tenantId: string;
  tenantSlug: string;
  tenantName: string;
  plan: string;
  amount: string;
  status: string;
  currentPeriodEnd: string;
  nextBillingAt: string;
}

/** Строка GET /platform/invoices (B-SA2); amount — строка рублей («990.00»). */
export interface BackendInvoiceRow {
  id: string;
  tenantId: string;
  tenantSlug: string;
  tenantName: string;
  subscriptionId: string;
  amount: string;
  status: string;
  provider: string;
  providerInvoiceId: string | null;
  paidAt: string | null;
  createdAt: string;
}

export interface BackendAuditRow {
  id: string;
  tenantId: string | null;
  userId: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  changes: unknown;
  requestId: string | null;
  ip: string | null;
  createdAt: string;
}

/* --------------------------- platform settings ---------------------------- */

/** Строка GET /platform/settings (B-SA3): key-value настройка (jsonb-значение). */
export interface BackendPlatformSettingRow {
  key: string;
  value: unknown;
  updatedAt: string;
}

/** Ответ DELETE /platform/settings/:key (B-SA3). */
export interface BackendDeleteSettingResponse {
  key: string;
  deleted: boolean;
}

/* --------------------- platform notification templates ---------------------- */

/** Строка GET /platform/notification-templates (B-SA4′): даты — ISO-строки (сервис мапит toISOString). */
export interface BackendNotificationTemplateRow {
  id: string;
  slug: string;
  titleTemplate: string;
  bodyTemplate: string;
  /** text[]: PUSH | EMAIL | SMS (SMS — легаси, канал выключен). */
  channels: string[];
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

/** Ответ DELETE /platform/notification-templates/:id (B-SA4′). */
export interface BackendDeleteTemplateResponse {
  id: string;
  deleted: boolean;
}

/* ----------------------------- platform users ----------------------------- */

/** Строка GET /platform/users (B-SA1): public.users + joined-тенант (slug/name). */
export interface BackendPlatformUserRow {
  id: string;
  email: string | null;
  phone: string | null;
  name: string;
  /** Backend-enum `user_role` как есть (SUPER_ADMIN, TENANT_OWNER, MANAGER, …). */
  role: string;
  tenantId: string | null;
  tenantSlug: string | null;
  tenantName: string | null;
  isActive: boolean;
  lastLoginAt: string | null;
  createdAt: string;
}

/** Ответ POST /platform/tenants/:id/owner (B-SA1). */
export interface BackendCreateOwnerResponse {
  user: BackendPlatformUserRow;
  /** Только когда password не задан (сгенерирован платформой). */
  temporaryPassword: string | null;
}

/** Ответ POST /platform/staff/invite (B-SA1, паритет POST /tenant/staff/invite). */
export interface BackendStaffInviteResponse {
  code: string;
  role: string;
  expiresAt: string;
}

/* -------------------------------- analytics ------------------------------- */

export interface BackendDailyStats {
  date: string;
  orderCount: number;
  revenue: string;
  avgCheck: string;
  cancelledCount: number;
  avgCookingMinutes: number;
  topProducts: unknown;
}

export interface BackendPlatformStats {
  tenantId: string;
  slug: string;
  stats: BackendDailyStats[];
}

/* ----------------------------------- ads ---------------------------------- */

export interface BackendAdRow {
  id: string;
  tenantId: string | null;
  name: string;
  type: string;
  placement: string;
  targeting: unknown;
  startsAt: string | Date | null;
  endsAt: string | Date | null;
  isActive: boolean;
  priority: number;
  createdAt: string | Date;
}

/** Строка GET /platform/ads/stats (B-SA4): агрегат показов/кликов/CTR по кампаниям. */
export interface BackendCampaignStatsRow {
  campaignId: string;
  impressions: number;
  clicks: number;
  ctr: number;
}

export interface BackendSlotAd {
  campaignId: string;
  creativeId: string;
  title: string;
  description: string | null;
  imageUrl: string | null;
  ctaText: string | null;
  ctaUrl: string | null;
}

/* ------------------------------ notifications ----------------------------- */

export interface BackendNotificationRow {
  id: string;
  tenantId: string;
  customerId: string | null;
  userId: string | null;
  templateSlug: string;
  channel: string;
  status: string;
  providerMessageId: string | null;
  error: string | null;
  sentAt: string | null;
  createdAt: string;
}

/* ---------------------------------- files ---------------------------------- */

/** Запись реестра GET /tenant/files* (backend FileRecord; ключ провайдера не наружу). */
export interface BackendFileRecord {
  id: string;
  /** Категория-энум строкой (menu/avatar/logo/banner/other). */
  category: string;
  url: string;
  contentType: string;
  sizeBytes: number;
  /** Имя исходного файла; null — не передано при загрузке. */
  originalName: string | null;
  createdAt: string;
}

/** Сводка использования хранилища GET /tenant/files/usage (основа квоты, фаза 5). */
export interface BackendFileUsage {
  usedBytes: number;
  fileCount: number;
}
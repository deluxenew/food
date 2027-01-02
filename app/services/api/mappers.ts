/**
 * Мапперы контракта backend → доменные типы фронтенда.
 *
 * Backend отдаёт деньги строками в рублях ("250.00"), статусы UPPER_CASE-энумами,
 * UUID-идентификаторы и JSONB-адреса. UI/сторы продолжают питаться фронтенд-типами
 * (копейки, lowercase-статусы) — вся конверсия живёт здесь.
 */

import type { MoneyCents } from '../../types/common';
import { toCents } from '../../utils/money';
import { slugify } from '../../utils/slugify';
import type {
  AuthSession,
  AuthUser,
  ExpectedLoginRole,
  UserRole,
} from '../../types/domains/auth';
import type {
  CartItem,
  CheckoutRequest,
  Order,
  OrderChannel,
  OrderStatus,
} from '../../types/domains/orders';
import type {
  Category,
  CategoryPayload,
  ModifierGroup,
  ModifierOptionPayload,
  ModifierPayload,
  Product,
  ProductPayload,
  ProductWithModifiers,
} from '../../types/domains/menu';
import { FILE_CATEGORIES, type FileRecord } from '../../types/domains/files';
import type { KitchenStation, QueueItem, QueueItemStatus } from '../../types/domains/queue';
import type { Courier, CourierApproval, CourierEarnings, CourierTask, CourierTaskStatus, CourierTransport, DeliveryAssignment, DeliveryAssignmentStatus } from '../../types/domains/delivery';
import { parseGeoPolygon } from '../../utils/geo';
import type {
  Payment,
  PaymentMethod,
  PlatformInvoice,
  SubscriptionPlanId,
  SubscriptionStatus,
  TenantSubscription,
} from '../../types/domains/payments';
import type { Tenant, TenantHours, TenantStatus, TenantSummary } from '../../types/domains/tenant';
import type { AuditAction, AuditLogEntry, NotificationChannel, NotificationTemplateRow, PlatformSettingRow, PlatformUser, PlatformUserRole } from '../../types/domains/platform';
import type { AdCampaign, AdSlotType, CampaignStatsRow } from '../../types/domains/ads';
import type { AppNotification } from '../../types/domains/notifications';
import type { PromoValidation } from '../../types/domains/promotions';
import type {
  BackendAdRow,
  BackendAdminCategoryRow,
  BackendAdminModifierRow,
  BackendAdminProductDetailRow,
  BackendAdminProductRow,
  BackendAuthUser,
  BackendAuditRow,
  BackendCampaignStatsRow,
  BackendCourierEarnings,
  BackendCourierRow,
  BackendCreateOrderBody,
  BackendDeliveryRow,
  BackendFileRecord,
  BackendInvoiceRow,
  BackendMenuCategory,
  BackendMenuModifier,
  BackendNotificationRow,
  BackendOrderResponse,
  BackendPaymentResponse,
  BackendPromoValidationResponse,
  BackendNotificationTemplateRow,
  BackendPlatformSettingRow,
  BackendPlatformUserRow,
  BackendQueueEntry,
  BackendSettings,
  BackendSubscriptionRow,
  BackendTenantInfo,
  BackendTenantRow,
} from './backend-types';

/**
 * T14.8: фолбэк срока жизни access-токена, когда backend НЕ присылает
 * `expiresIn` (старые бэки). Равна дефолту backend JWT_ACCESS_TTL='15m'
 * (900 секунд) — см. backend docs/api-contract.md.
 */
export const DEFAULT_ACCESS_TTL_SECONDS = 900;

/** Строка backend-денег ("250.00") → копейки. */
export function mapMoney(value: string | number | null | undefined): MoneyCents {
  if (value === null || value === undefined) return 0;
  return toCents(value);
}

/** ISO-дата backend (Date → строка в JSON) с фолбэком. */
export function mapDate(value: string | Date | null | undefined, fallback = new Date().toISOString()): string {
  if (!value) return fallback;
  return value instanceof Date ? value.toISOString() : String(value);
}

/* ---------------------------------- auth ---------------------------------- */

/** backend-роль `public.users.role` → доменная роль фронтенда. */
export const EXPECTED_ROLE_TO_USER_ROLE: Record<ExpectedLoginRole, UserRole> = {
  SUPER_ADMIN: 'platform_admin',
  TENANT_OWNER: 'tenant_owner',
  MANAGER: 'tenant_manager',
  // STAFF прижат к tenant_manager: отдельной роли во фронтенде нет.
  STAFF: 'tenant_manager',
  // R1.1b: курьер — отдельная роль кабинета /courier (ранее прижат к client).
  COURIER: 'courier',
  CUSTOMER: 'client',
};

const ROLE_MAP: Record<string, UserRole> = EXPECTED_ROLE_TO_USER_ROLE;

export function mapUserRole(role: string): UserRole {
  return ROLE_MAP[role] ?? 'client';
}

export function mapAuthUser(user: BackendAuthUser): AuthUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    // Backend phone может отсутствовать (старый backend) — нормализуем в null.
    phone: user.phone ?? null,
    role: mapUserRole(user.role),
    // Backend возвращает slug точки пользователя — им резолвится X-Tenant-Slug.
    tenantSlug: user.tenantSlug ?? null,
    // Гейт пароля на фронте: hasPassword=false — passwordless-гость (B1/B2).
    hasPassword: user.hasPassword,
    // Аватар (O1): backend отдаёт URL или null (старый backend — поля нет).
    avatarUrl: user.avatarUrl ?? null,
    createdAt: new Date().toISOString(),
  };
}

export function buildSession(
  payload: { accessToken: string; refreshToken?: string; expiresIn?: number; user: BackendAuthUser },
  tenantSlugOverride: string | null = null,
): AuthSession {
  const user = mapAuthUser(payload.user);
  if (tenantSlugOverride) user.tenantSlug = tenantSlugOverride;
  // T14.8: expiresAt из backend `expiresIn` (секунды); фолбэк — дефолт backend.
  const ttlSeconds = payload.expiresIn && payload.expiresIn > 0 ? payload.expiresIn : DEFAULT_ACCESS_TTL_SECONDS;
  return {
    accessToken: payload.accessToken,
    // S3: real-backend токен не отдаёт (httpOnly-cookie); мок — отдаёт.
    refreshToken: payload.refreshToken,
    user,
    expiresAt: new Date(Date.now() + ttlSeconds * 1000).toISOString(),
  };
}

/* --------------------------------- orders --------------------------------- */

const ORDER_STATUS_MAP: Record<string, OrderStatus> = {
  CREATED: 'created',
  CONFIRMED: 'accepted',
  COOKING: 'cooking',
  READY: 'ready',
  DELIVERING: 'delivering',
  COMPLETED: 'completed',
  CANCELLED: 'cancelled',
};

const ORDER_STATUS_REVERSE: Record<OrderStatus, string> = {
  created: 'CREATED',
  accepted: 'CONFIRMED',
  cooking: 'COOKING',
  ready: 'READY',
  delivering: 'DELIVERING',
  completed: 'COMPLETED',
  cancelled: 'CANCELLED',
};

export function mapOrderStatus(status: string): OrderStatus {
  return ORDER_STATUS_MAP[status] ?? 'created';
}

/** Фронтенд-статус → backend-статус (PATCH /orders/:id/status). */
export function toOrderStatus(status: OrderStatus): string {
  return ORDER_STATUS_REVERSE[status];
}

export function mapOrderChannel(orderType: string): OrderChannel {
  return orderType === 'DELIVERY' ? 'delivery' : 'pickup';
}

/** Фронтенд-канал → backend orderType (TAKEAWAY = самовывоз, DELIVERY = доставка). */
export function toOrderType(channel: OrderChannel): string {
  return channel === 'delivery' ? 'DELIVERY' : 'TAKEAWAY';
}

/** JSONB deliveryAddress backend → текст (lat/lon для витрины не важны). */
export function mapAddressText(raw: unknown): string | null {
  if (typeof raw === 'string') return raw;
  if (typeof raw === 'object' && raw !== null) {
    const text = (raw as { text?: unknown }).text;
    if (typeof text === 'string' && text.length > 0) return text;
  }
  return null;
}

export function mapOrder(row: BackendOrderResponse, tenantSlug: string): Order {
  return {
    id: row.id,
    tenantSlug,
    number: row.orderNumber,
    channel: mapOrderChannel(row.orderType),
    status: mapOrderStatus(row.status),
    // Payment-статус в OrderResponse не приезжает — считаем заказ неоплаченным.
    paymentStatus: 'pending',
    items: row.items.map((item) => ({
      productId: item.productId ?? '',
      name: item.name,
      quantity: item.quantity,
      unitPrice: mapMoney(item.unitPrice),
      // Модификаторы backend в ответе заказа не отдаёт — пустой список.
      modifiers: [],
      note: item.comment,
    })),
    subtotal: mapMoney(row.subtotal),
    deliveryFee: mapMoney(row.deliveryFee),
    discount: mapMoney(row.discount),
    total: mapMoney(row.total),
    currency: 'RUB',
    customerName: row.customerName,
    customerPhone: row.customerPhone,
    deliveryAddress: mapAddressText(row.deliveryAddress),
    // T07: промокод и доп. поля приезжают в OrderResponse (backend всегда их
    // возвращает); ?? null — защитный фолбэк для старого backend.
    promoCode: row.promoCode ?? null,
    scheduledAt: row.scheduledAt ?? null,
    tableId: row.tableId ?? null,
    tableLabel: row.tableLabel ?? null,
    note: row.comment,
    courierId: null,
    estimatedReadyAt: null,
    createdAt: mapDate(row.createdAt),
    // updatedAt в ответе нет — createdAt как консервативная замена.
    updatedAt: mapDate(row.createdAt),
    version: row.version,
    lastCourierLocation: row.lastCourierLocation ?? null,
  };
}

/** Корзина + checkout → тело POST /orders. */
export function toCreateOrderBody(items: CartItem[], checkout: CheckoutRequest): BackendCreateOrderBody {
  return {
    orderType: toOrderType(checkout.channel),
    items: items.map((item) => ({
      productId: item.productId,
      quantity: item.quantity,
      // N9-5: строгий маппинг без тихого фильтра — модификатор без id
      // это ошибка (повреждённые persisted-данные), а не молчаливый дроп.
      modifiers: item.modifiers.map((modifier) => {
        if (!modifier.modifierId || !modifier.optionId) {
          throw new Error(`INVALID_MODIFIER: позиция «${item.name}» повреждена`);
        }
        return { modifierId: modifier.modifierId, optionId: modifier.optionId };
      }),
      comment: item.note ?? undefined,
    })),
    comment: checkout.note,
    // Промокод уже нормализован cart-store (uppercase); backend сам считает
    // скидку. Blank-строку в тело не кладём (zod min(1) её отверг бы).
    promoCode: checkout.promoCode?.trim() ? checkout.promoCode.trim() : undefined,
    // Координаты добавляются только при геоподсказке (базовый тариф — text-only).
    deliveryAddress:
      checkout.channel === 'delivery' && checkout.deliveryAddress
        ? {
            text: checkout.deliveryAddress,
            ...(checkout.deliveryLat !== undefined ? { lat: checkout.deliveryLat } : {}),
            ...(checkout.deliveryLon !== undefined ? { lon: checkout.deliveryLon } : {}),
          }
        : undefined,
    customerName: checkout.customerName,
    customerPhone: checkout.customerPhone,
    // Предзаказ/QR-стол: пустые/blank значения в тело не кладём (backend zod отверг бы).
    scheduledAt: checkout.scheduledAt?.trim() || undefined,
    tableId: checkout.tableId?.trim() || undefined,
    tableLabel: checkout.tableLabel?.trim() || undefined,
  };
}

/* -------------------------------- promotions ------------------------------- */

/**
 * Quote промокода backend → доменный результат. В отличие от денежных полей
 * заказов (строки рублей), здесь суммы уже в копейках (`*Kopecks`) — нужна
 * только нормализация целого неотрицательного числа; отображение — через
 * AppMoney/formatMoney, без нового форматтера.
 */
export function mapPromoValidation(row: BackendPromoValidationResponse): PromoValidation {
  return {
    // Успешный ответ validate всегда valid:true; невалидный код → 422-исключение.
    valid: true,
    code: row.code,
    promotionId: row.promotionId,
    promoCodeId: row.promoCodeId,
    type: row.type,
    discountKopecks: Math.max(0, Math.trunc(Number(row.discountKopecks) || 0)),
  };
}

/* ---------------------------------- menu ---------------------------------- */

export function mapModifierGroup(modifier: BackendMenuModifier, tenantSlug: string): ModifierGroup {
  return {
    id: modifier.id,
    tenantSlug,
    name: modifier.name,
    selectionType: modifier.maxSelect > 1 ? 'multiple' : 'single',
    minSelections: modifier.isRequired ? 1 : 0,
    maxSelections: modifier.maxSelect,
    required: modifier.isRequired,
    options: modifier.options.map((option) => ({
      id: option.id,
      name: option.name,
      priceDelta: mapMoney(option.priceDelta),
      isDefault: option.isDefault,
    })),
  };
}

export function mapMenuProduct(
  product: BackendMenuCategory['products'][number],
  categoryId: string,
  tenantSlug: string,
): ProductWithModifiers {
  return {
    id: product.id,
    tenantSlug,
    categoryId,
    slug: product.slug,
    name: product.name,
    description: product.description,
    imageUrl: product.imageUrl,
    icon: product.icon ?? null,
    basePrice: mapMoney(product.price),
    oldPrice: product.oldPrice ? mapMoney(product.oldPrice) : null,
    preparationTimeMin: product.preparationTimeMin,
    weightGrams: product.weightGrams ?? null,
    calories: product.calories ?? null,
    isActive: true,
    isStopList: false,
    sortOrder: 0,
    modifierGroupIds: product.modifiers.map((modifier) => modifier.id),
    tags: product.tags,
    updatedAt: new Date().toISOString(),
    modifierGroups: product.modifiers.map((modifier) => mapModifierGroup(modifier, tenantSlug)),
  };
}

export function mapMenuCategory(category: BackendMenuCategory, tenantSlug: string): Category {
  return {
    id: category.id,
    tenantSlug,
    name: category.name,
    slug: category.slug,
    description: category.description,
    sortOrder: category.sortOrder,
    isActive: true,
    icon: category.icon ?? null,
  };
}

/**
 * Плоский список товаров публичного меню (GET /menu) — источник для всех
 * клиентских выборок фронтенда (фильтры выполняются на клиенте).
 */
export function flattenPublicMenu(
  categories: BackendMenuCategory[],
  tenantSlug: string,
): ProductWithModifiers[] {
  return categories.flatMap((category) =>
    category.products.map((product) => mapMenuProduct(product, category.id, tenantSlug)),
  );
}

/** Строка products (admin PUT availability) → фронтенд-Product. */
export function mapProductRow(row: Record<string, unknown>, tenantSlug: string): Product {
  const priceKopecks = typeof row['priceKopecks'] === 'number' ? row['priceKopecks'] : 0;
  const isAvailable = row['isAvailable'] !== false;
  const oldPriceKopecks = row['oldPriceKopecks'];
  return {
    id: String(row['id']),
    tenantSlug,
    categoryId: String(row['categoryId'] ?? ''),
    slug: String(row['slug'] ?? ''),
    name: String(row['name'] ?? ''),
    description: (row['description'] as string | null) ?? null,
    imageUrl: (row['imageUrl'] as string | null) ?? null,
    icon: (row['icon'] as string | null) ?? null,
    // priceKopecks уже в копейках — конвертация не нужна.
    basePrice: priceKopecks,
    oldPrice: typeof oldPriceKopecks === 'number' ? oldPriceKopecks : null,
    preparationTimeMin: typeof row['preparationTimeMin'] === 'number' ? row['preparationTimeMin'] : 10,
    weightGrams: typeof row['weightGrams'] === 'number' ? row['weightGrams'] : null,
    calories: typeof row['calories'] === 'number' ? row['calories'] : null,
    isActive: isAvailable,
    isStopList: !isAvailable,
    sortOrder: typeof row['sortOrder'] === 'number' ? row['sortOrder'] : 0,
    modifierGroupIds: [],
    tags: Array.isArray(row['tags']) ? (row['tags'] as string[]) : [],
    updatedAt: mapDate(row['updatedAt'] as string | Date | null),
  };
}

/** Сырая строка категории (admin) → доменная Category. */
export function mapAdminCategoryRow(row: BackendAdminCategoryRow, tenantSlug: string): Category {
  return {
    id: row.id,
    tenantSlug,
    name: row.name,
    slug: row.slug,
    description: row.description ?? null,
    sortOrder: row.sortOrder,
    isActive: row.isActive !== false,
    icon: row.icon ?? null,
  };
}

/** Сырая строка товара (admin, копейки числом) → доменный Product. */
export function mapAdminProductRow(row: BackendAdminProductRow, tenantSlug: string): Product {
  return {
    id: row.id,
    tenantSlug,
    categoryId: row.categoryId,
    slug: row.slug,
    name: row.name,
    description: row.description ?? null,
    imageUrl: row.imageUrl ?? null,
    icon: row.icon ?? null,
    basePrice: row.priceKopecks,
    oldPrice: row.oldPriceKopecks ?? null,
    preparationTimeMin: row.preparationTimeMin,
    weightGrams: row.weightGrams ?? null,
    calories: row.calories ?? null,
    isActive: row.isAvailable !== false,
    isStopList: row.isAvailable === false,
    sortOrder: row.sortOrder ?? 0,
    modifierGroupIds: [],
    tags: Array.isArray(row.tags) ? row.tags : [],
    updatedAt: mapDate(row.updatedAt),
  };
}

/**
 * Деталь товара (GET /admin/menu/products/:id) → ProductWithModifiers.
 * Админ-список модификаторов строится из деталей всех товаров: витрина
 * (GET /menu) не показывает stop-list, а админка обязана видеть все группы.
 */
export function mapAdminProductDetailRow(row: BackendAdminProductDetailRow, tenantSlug: string): ProductWithModifiers {
  return {
    ...mapAdminProductRow(row, tenantSlug),
    modifierGroupIds: row.modifiers.map((modifier) => modifier.id),
    modifierGroups: row.modifiers.map((modifier) => mapAdminModifierRow(modifier, tenantSlug)),
  };
}

/** Сырая строка модификатора (admin) → доменный ModifierGroup. */
export function mapAdminModifierRow(row: BackendAdminModifierRow, tenantSlug: string): ModifierGroup {
  return {
    id: row.id,
    tenantSlug,
    name: row.name,
    selectionType: row.maxSelect === 1 ? 'single' : 'multiple',
    minSelections: row.isRequired ? 1 : 0,
    maxSelections: row.maxSelect,
    required: row.isRequired,
    options: (row.options ?? []).map((option) => ({
      id: option.id,
      name: option.name,
      priceDelta: option.priceDeltaKopecks,
      isDefault: option.isDefault,
    })),
  };
}

/* --------------- payload (домен) → тела backend (DTO, копейки) --------------- */

/** Категория: full-payload → тело POST/PATCH (patch-схема partial, full проходит). */
export function categoryPayloadToBody(payload: CategoryPayload): Record<string, unknown> {
  return {
    name: payload.name,
    slug: payload.slug,
    description: payload.description ?? undefined,
    sortOrder: payload.sortOrder,
    isActive: payload.isActive,
    // icon всегда передаётся: строка — установить, null — очистить (backend patch-семантика).
    icon: payload.icon,
  };
}

/** Товар: full-payload → тело POST/PATCH (oldPriceKopecks null допустим — очищает). */
export function productPayloadToBody(payload: ProductPayload): Record<string, unknown> {
  return {
    categoryId: payload.categoryId,
    name: payload.name,
    slug: payload.slug,
    description: payload.description ?? undefined,
    priceKopecks: payload.priceCents,
    oldPriceKopecks: payload.oldPriceCents,
    imageUrl: payload.imageUrl ?? undefined,
    // imageId: undefined — не менять фото, null — очистить, uuid — backend
    // резолвит его в URL живого файла (нет/чужой/удалён → 422 {imageId}).
    imageId: payload.imageId,
    // icon всегда передаётся: строка — установить, null — очистить (backend patch-семантика).
    icon: payload.icon,
    preparationTimeMin: payload.preparationTimeMin,
    weightGrams: payload.weightGrams,
    calories: payload.calories,
    isAvailable: payload.isAvailable,
    sortOrder: payload.sortOrder,
    tags: payload.tags,
  };
}

/** Модификатор: full-payload → тело POST/PATCH. */
export function modifierPayloadToBody(payload: ModifierPayload): Record<string, unknown> {
  return { name: payload.name, isRequired: payload.isRequired, maxSelect: payload.maxSelect };
}

/** Опция модификатора: full-payload → тело POST/PATCH. */
export function modifierOptionPayloadToBody(payload: ModifierOptionPayload): Record<string, unknown> {
  return { name: payload.name, priceDeltaKopecks: payload.priceDeltaCents, isDefault: payload.isDefault };
}

/* ---------------------------------- files ---------------------------------- */

/**
 * Запись реестра (backend FileRecord) → доменный FileRecord. Категория
 * backend-строка валидируется по энуму FILE_CATEGORIES (неизвестная → other).
 */
export function mapFileRecord(row: BackendFileRecord): FileRecord {
  return {
    id: row.id,
    category: FILE_CATEGORIES.find((value) => value === row.category) ?? 'other',
    url: row.url,
    contentType: row.contentType,
    sizeBytes: row.sizeBytes,
    originalName: row.originalName,
    createdAt: row.createdAt,
  };
}

/* ---------------------------------- queue --------------------------------- */

const STATION_TYPE_MAP: Record<string, KitchenStation> = {
  GRILL: 'grill',
  ASSEMBLY: 'cold',
  PACKING: 'cashier',
  CUSTOM: 'delivery',
};

export function mapStationType(stationType: string | null): KitchenStation {
  if (!stationType) return 'cashier';
  return STATION_TYPE_MAP[stationType] ?? 'cashier';
}

/** Статус позиции: startedAt null → ожидает; PACKING запущена → готов. */
export function mapQueueStatus(entry: BackendQueueEntry): QueueItemStatus {
  if (!entry.startedAt) return 'waiting';
  return entry.stationType === 'PACKING' ? 'ready' : 'preparing';
}

export function mapQueueEntry(entry: BackendQueueEntry, tenantSlug: string): QueueItem {
  return {
    id: entry.id,
    tenantSlug,
    // orderId нужен для маршрутизации advance/complete в real-режиме.
    orderId: entry.orderId,
    orderNumber: entry.orderNumber,
    station: mapStationType(entry.stationType),
    status: mapQueueStatus(entry),
    customerName: entry.customerName,
    itemsSummary: entry.itemsSummary,
    note: entry.note,
    placedAt: mapDate(entry.createdAt),
    readyAt: null,
  };
}

/* -------------------------------- delivery -------------------------------- */

/** Backend enum `courier_approval` → домен; legacy-ряд без поля → approved
 *  (бэкфилл 019: все существующие курьеры APPROVED). */
const COURIER_APPROVAL_MAP: Record<string, CourierApproval> = {
  PENDING: 'pending',
  APPROVED: 'approved',
  REJECTED: 'rejected',
  BLOCKED: 'blocked',
};

export function mapCourierApproval(status: string | undefined): CourierApproval {
  if (!status) return 'approved';
  return COURIER_APPROVAL_MAP[status] ?? 'approved';
}

/** Доменный статус допуска → backend-enum для `?approval=` (K1-фильтр списка). */
export function toCourierApproval(approval: CourierApproval): string {
  const entry = Object.entries(COURIER_APPROVAL_MAP).find(([, value]) => value === approval);
  return entry ? entry[0] : 'APPROVED';
}

/** Backend enum `transport_type` → домен; неизвестное/legacy → foot. */
const COURIER_TRANSPORT_MAP: Record<string, CourierTransport> = {
  FOOT: 'foot',
  BICYCLE: 'bicycle',
  CAR: 'car',
};

export function mapCourierTransport(type: string | undefined): CourierTransport {
  if (!type) return 'foot';
  return COURIER_TRANSPORT_MAP[type] ?? 'foot';
}

export function mapCourier(row: BackendCourierRow, tenantSlug: string): Courier {
  const statusMap: Record<string, Courier['status']> = {
    AVAILABLE: 'free',
    DELIVERING: 'busy',
    OFFLINE: 'offline',
  };
  return {
    id: row.id,
    tenantSlug,
    name: row.name,
    phone: row.phone,
    status: statusMap[row.status] ?? 'offline',
    activeOrders: row.currentOrderId ? 1 : 0,
    rating: row.ratingHundredths === null || row.ratingHundredths === undefined ? null : row.ratingHundredths / 100,
    ratingCount: row.ratingCount ?? 0,
    ratingOverride:
      row.ratingOverrideHundredths === null || row.ratingOverrideHundredths === undefined
        ? null
        : row.ratingOverrideHundredths / 100,
    approval: mapCourierApproval(row.approval),
    transportType: mapCourierTransport(row.transportType),
    workReady: row.workReady ?? false,
    workZone: parseGeoPolygon(row.workZone),
    zoneUpdatedAt: row.zoneUpdatedAt ?? null,
    blockedReason: row.blockedReason ?? null,
    approvedAt: row.approvedAt ?? null,
  };
}

const DELIVERY_STATUS_MAP: Record<string, DeliveryAssignmentStatus> = {
  WAITING: 'waiting',
  ASSIGNED: 'assigned',
  PICKED_UP: 'picked_up',
  DELIVERING: 'delivering',
  DELIVERED: 'delivered',
  CANCELLED: 'failed',
};

export function mapDeliveryStatus(status: string): DeliveryAssignmentStatus {
  return DELIVERY_STATUS_MAP[status] ?? 'assigned';
}

/** Фронтенд-статус → backend-enum PATCH /tenant/delivery/:id/status. */
export function toDeliveryStatus(status: DeliveryAssignmentStatus): string {
  const map: Record<DeliveryAssignmentStatus, string | null> = {
    waiting: null,
    assigned: null,
    picked_up: 'PICKED_UP',
    delivering: 'DELIVERING',
    delivered: 'DELIVERED',
    failed: null,
  };
  const mapped = map[status];
  if (!mapped) throw new Error(`Статус доставки "${status}" не поддерживается backend`);
  return mapped;
}

export function mapDelivery(row: BackendDeliveryRow): DeliveryAssignment {
  return {
    id: row.id,
    orderId: row.orderId,
    // Номер заказа backend в DeliveryResponse не доезжает.
    orderNumber: 0,
    courierId: row.courierId ?? '',
    courierName: row.courierName ?? 'Не назначен',
    address: mapAddressText(row.deliveryAddress) ?? '—',
    status: mapDeliveryStatus(row.status),
    etaMinutes: row.estimatedMinutes,
    updatedAt: row.deliveredAt ?? row.pickedUpAt ?? row.assignedAt ?? new Date().toISOString(),
  };
}

/* --------------------- R1.1b: кабинет курьера --------------------- */

const COURIER_TASK_STATUS_MAP: Record<string, CourierTaskStatus> = {
  WAITING: 'waiting',
  ASSIGNED: 'assigned',
  PICKED_UP: 'picked_up',
  DELIVERING: 'delivering',
  DELIVERED: 'delivered',
  CANCELLED: 'cancelled',
};

export function mapCourierTaskStatus(status: string): CourierTaskStatus {
  return COURIER_TASK_STATUS_MAP[status] ?? 'waiting';
}

/** Следующий статус цепочки курьера (null — терминальный/недоступный). */
export const COURIER_NEXT_STATUS: Record<CourierTaskStatus, CourierTaskStatus | null> = {
  waiting: null, // сначала accept (ASSIGNED ставит backend)
  assigned: 'picked_up',
  picked_up: 'delivering',
  delivering: 'delivered',
  delivered: null,
  cancelled: null,
};

/** Фронтенд-статус задачи → backend-enum для PATCH /tenant/delivery/:id/status. */
export function toCourierTaskBackendStatus(status: CourierTaskStatus): string {
  const map: Partial<Record<CourierTaskStatus, string>> = {
    picked_up: 'PICKED_UP',
    delivering: 'DELIVERING',
    delivered: 'DELIVERED',
  };
  const mapped = map[status];
  if (!mapped) throw new Error(`Статус курьера "${status}" не отправляется в backend`);
  return mapped;
}

export function mapCourierTask(row: BackendDeliveryRow): CourierTask {
  return {
    deliveryId: row.deliveryId ?? row.id,
    orderId: row.orderId,
    status: mapCourierTaskStatus(row.status),
    customerName: row.customerName ?? null,
    customerPhone: row.customerPhone ?? null,
    addressText: row.deliveryAddressText ?? mapAddressText(row.deliveryAddress),
    lat: row.lat ?? null,
    lon: row.lon ?? null,
    amount: toCents(row.amount ?? '0.00'),
    tariff: toCents(row.tariff ?? row.fee ?? '0.00'),
    createdAt: row.createdAt ?? row.assignedAt ?? new Date().toISOString(),
    history: row.history?.map((h) => ({ status: mapCourierTaskStatus(h.status), at: h.at })),
  };
}

export function mapCourierEarnings(row: BackendCourierEarnings): CourierEarnings {
  return {
    deliveriesCount: row.deliveriesCount,
    totalTariff: toCents(row.totalTariff),
    totalTips: toCents(row.totalTips),
    total: toCents(row.total),
    period: row.period,
  };
}

/* -------------------------------- payments -------------------------------- */

const PAYMENT_STATUS_MAP: Record<string, Payment['status']> = {
  PENDING: 'pending',
  PAID: 'succeeded',
  SUCCEEDED: 'succeeded',
  FAILED: 'failed',
  REFUNDED: 'refunded',
};

export function mapPaymentStatus(status: string): Payment['status'] {
  return PAYMENT_STATUS_MAP[status] ?? 'pending';
}

export function mapPayment(row: BackendPaymentResponse, tenantSlug: string): Payment {
  const methodMap: Record<string, string> = { CASH: 'cash', CARD: 'card_pickup', ONLINE: 'online' };
  return {
    id: row.id,
    tenantSlug,
    orderId: row.orderId ?? '',
    methodId: methodMap[row.method] ?? 'cash',
    amount: mapMoney(row.amount),
    status: mapPaymentStatus(row.status),
    createdAt: mapDate(row.createdAt),
  };
}

/** Статические методы оплаты (backend не отдаёт справочник). */
export function staticPaymentMethods(tenantSlug: string): PaymentMethod[] {
  return [
    { id: 'cash', tenantSlug, type: 'cash', label: 'Наличные', isOnline: false, isActive: true },
    { id: 'card_pickup', tenantSlug, type: 'card_pickup', label: 'Картой при получении', isOnline: false, isActive: true },
    { id: 'online', tenantSlug, type: 'online', label: 'Онлайн-картой', isOnline: true, isActive: true },
  ];
}

/* -------------------------------- tenants --------------------------------- */

const TENANT_STATUS_MAP: Record<string, TenantStatus> = {
  ACTIVE: 'active',
  PENDING: 'pending',
  SUSPENDED: 'suspended',
  CANCELLED: 'archived',
};

export function mapTenantStatus(status: string): TenantStatus {
  return TENANT_STATUS_MAP[status] ?? 'active';
}

/** Фронтенд-статус → backend-enum PATCH /platform/tenants/:id/status. */
export function toTenantStatus(status: TenantStatus): string {
  const map: Record<TenantStatus, string> = {
    active: 'ACTIVE',
    pending: 'ACTIVE',
    suspended: 'SUSPENDED',
    archived: 'CANCELLED',
  };
  return map[status];
}

function mapWorkingHours(raw: Record<string, unknown>): TenantHours {
  // Backend хранит workingHours как { mon: { open, opensAt, closesAt }, ... }.
  return raw as unknown as TenantHours;
}

export function mapTenantInfo(info: BackendTenantInfo): Tenant {
  const settings: BackendSettings = info.settings;
  const colors = settings.colors ?? {};
  return {
    id: info.id,
    slug: info.slug,
    name: info.name,
    status: mapTenantStatus(info.status),
    subdomain: null,
    branding: {
      logoUrl: settings.logoUrl,
      heroImageUrl: null,
      primaryColor: colors['primary'] ?? '#c2703d',
      accentColor: colors['accent'] ?? '#f4b04a',
      themeMode: 'light',
    },
    hours: mapWorkingHours(settings.workingHours ?? {}),
    deliveryZones: [
      {
        id: 'dz-main',
        name: 'Зона доставки',
        deliveryFee: settings.deliveryBaseFeeKopecks ?? 0,
        minOrderAmount: settings.minOrderKopecks ?? 0,
        estimatedMinutes: 30,
        // K1: геометрия зоны доставки (jsonb polygon); у старых настроек — null.
        polygon: parseGeoPolygon(settings.deliveryZone),
      },
    ],
    pickupAddress: '',
    supportEmail: null,
    planId: info.plan,
    // created_at публичная инфа не отдаёт.
    createdAt: new Date().toISOString(),
  };
}

export function mapTenantRow(row: BackendTenantRow): Tenant {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    status: mapTenantStatus(row.status),
    subdomain: null,
    branding: {
      logoUrl: null,
      heroImageUrl: null,
      primaryColor: '#c2703d',
      accentColor: '#f4b04a',
      themeMode: 'light',
    },
    hours: {},
    deliveryZones: [],
    pickupAddress: '',
    supportEmail: null,
    planId: row.plan,
    createdAt: mapDate(row.createdAt),
  };
}

export function mapTenantSummary(row: BackendTenantRow): TenantSummary {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    status: mapTenantStatus(row.status),
    planId: row.plan,
    // Статистика 30d приходит из backend (GET /platform/tenants); revenue —
    // строка рублей ("750.00") → копейки. Фолбэк нулём — на случай старого backend.
    ordersCount30d: typeof row.ordersCount30d === 'number' ? row.ordersCount30d : 0,
    revenue30d: mapMoney(row.revenue30d),
    createdAt: mapDate(row.createdAt),
  };
}

/* --------------------------------- platform ------------------------------- */

const AUDIT_ACTION_MAP: Record<string, AuditAction> = {
  'tenant.created': 'tenant.created',
  'tenant.updated': 'tenant.updated',
  'tenant.suspended': 'tenant.suspended',
  'plan.changed': 'plan.changed',
  'user.invited': 'user.invited',
  'subscription.renewed': 'subscription.renewed',
  'subscription.status_changed': 'subscription.status_changed',
  'settings.updated': 'settings.updated',
  'campaign.created': 'campaign.created',
  // B-SA3: глобальные настройки платформы (entityType setting, entityId = ключ).
  'setting.created': 'setting.created',
  'setting.updated': 'setting.updated',
  'setting.deleted': 'setting.deleted',
  // B-SA4: удаление кампаний/креативов (эвристика «campaign» не должна
  // перехватывать deleted-экшены — запись в map имеет приоритет).
  'campaign.deleted': 'campaign.deleted',
  'creative.deleted': 'creative.deleted',
  // B-SA4′: CRUD шаблонов уведомлений (entityType template, entityId = id шаблона).
  'template.created': 'template.created',
  'template.updated': 'template.updated',
  'template.deleted': 'template.deleted',
};

/** Эвристика: действие аудита → фронтенд-категория. */
export function mapAuditAction(action: string): AuditAction {
  if (AUDIT_ACTION_MAP[action]) return AUDIT_ACTION_MAP[action];
  const normalized = action.toLowerCase();
  if (normalized.includes('suspend')) return 'tenant.suspended';
  if (normalized.includes('plan')) return 'plan.changed';
  if (normalized.includes('settings')) return 'settings.updated';
  if (normalized.includes('campaign')) return 'campaign.created';
  if (normalized.includes('register') || normalized.includes('tenant')) return 'tenant.updated';
  return 'tenant.updated';
}

/** Строка GET /platform/settings (B-SA3) → PlatformSettingRow. Значение jsonb как есть. */
export function mapPlatformSettingRow(row: BackendPlatformSettingRow): PlatformSettingRow {
  return { key: row.key, value: row.value, updatedAt: mapDate(row.updatedAt) };
}

/** Строка GET /platform/notification-templates (B-SA4′) → NotificationTemplateRow. Каналы как есть (UPPER_CASE enum). */
export function mapPlatformTemplateRow(row: BackendNotificationTemplateRow): NotificationTemplateRow {
  return {
    id: row.id,
    slug: row.slug,
    titleTemplate: row.titleTemplate,
    bodyTemplate: row.bodyTemplate,
    channels: row.channels as NotificationChannel[],
    isActive: row.isActive,
    createdAt: mapDate(row.createdAt),
    updatedAt: mapDate(row.updatedAt),
  };
}

/** Строка GET /platform/users (B-SA1) → PlatformUser. Role как есть (UPPER_CASE enum). */
export function mapPlatformUserRow(row: BackendPlatformUserRow): PlatformUser {
  return {
    id: row.id,
    email: row.email,
    phone: row.phone,
    name: row.name,
    role: row.role as PlatformUserRole,
    tenantId: row.tenantId,
    tenantSlug: row.tenantSlug,
    tenantName: row.tenantName,
    isActive: row.isActive,
    lastLoginAt: row.lastLoginAt,
    createdAt: row.createdAt,
  };
}

export function mapAuditRow(row: BackendAuditRow): AuditLogEntry {
  return {
    id: row.id,
    // Email актёра backend не джойнит — отдаём идентификатор пользователя.
    actorEmail: row.userId ?? '—',
    action: mapAuditAction(row.action),
    targetType: row.entityType,
    targetId: row.entityId,
    tenantSlug: null,
    meta: (row.changes as Record<string, unknown> | null) ?? null,
    createdAt: mapDate(row.createdAt),
  };
}

const SUBSCRIPTION_STATUS_MAP: Record<string, SubscriptionStatus> = {
  ACTIVE: 'active',
  TRIALING: 'active',
  PAST_DUE: 'past_due',
  CANCELLED: 'cancelled',
  EXPIRED: 'cancelled',
};

export function mapSubscriptionStatus(status: string): SubscriptionStatus {
  return SUBSCRIPTION_STATUS_MAP[status] ?? 'active';
}

export function mapSubscriptionRow(row: BackendSubscriptionRow): TenantSubscription {
  return {
    id: row.id,
    tenantSlug: row.tenantSlug,
    planId: row.plan as SubscriptionPlanId,
    status: mapSubscriptionStatus(row.status),
    renewsAt: mapDate(row.nextBillingAt ?? row.currentPeriodEnd),
  };
}

/** Строка GET /platform/invoices → PlatformInvoice (amount — строка рублей → копейки). */
export function mapInvoiceRow(row: BackendInvoiceRow): PlatformInvoice {
  return {
    id: row.id,
    tenantId: row.tenantId,
    tenantSlug: row.tenantSlug,
    tenantName: row.tenantName,
    subscriptionId: row.subscriptionId,
    amount: toCents(row.amount),
    status: row.status as PlatformInvoice['status'],
    provider: row.provider,
    providerInvoiceId: row.providerInvoiceId,
    paidAt: row.paidAt ? mapDate(row.paidAt) : null,
    createdAt: mapDate(row.createdAt),
  };
}

/* ----------------------------------- ads ---------------------------------- */

const SLOT_PLACEMENT_MAP: Record<AdSlotType, string> = {
  banner: 'MENU_BOTTOM',
  popup: 'CART',
  promo_teaser: 'PROMO_PAGE',
};

const PLACEMENT_SLOT_MAP: Record<string, AdSlotType> = {
  MENU_BOTTOM: 'banner',
  CART: 'popup',
  ORDER_STATUS: 'popup',
  PROMO_PAGE: 'promo_teaser',
};

export function toPlacement(slot: AdSlotType): string {
  return SLOT_PLACEMENT_MAP[slot];
}

export function fromPlacement(placement: string): AdSlotType {
  return PLACEMENT_SLOT_MAP[placement] ?? 'banner';
}

/** AdResponse витрины → AdCampaign (id = creativeId для трекинга). */
export function mapSlotAd(ad: { campaignId: string; creativeId: string; title: string; description: string | null; imageUrl: string | null; ctaText: string | null; ctaUrl: string | null }, slot: AdSlotType, tenantSlug: string | null): AdCampaign {
  return {
    id: ad.creativeId,
    scope: tenantSlug ? 'tenant' : 'platform',
    tenantSlug,
    slot,
    status: 'active',
    creative: {
      id: ad.creativeId,
      // promo_teaser рендерится MyHome3DTeaser (тип креатива — не banner/popup).
      type: slot === 'popup' ? 'popup' : slot === 'promo_teaser' ? 'my_home_3d' : 'banner',
      title: ad.title,
      description: ad.description,
      imageUrl: ad.imageUrl,
      targetUrl: ad.ctaUrl,
      payload: null,
    },
    impressions: 0,
    clicks: 0,
    startsAt: new Date().toISOString(),
    endsAt: new Date().toISOString(),
  };
}

/** Строка кампании (admin-список) → AdCampaign с синтезированным креативом. */
export function mapAdRow(row: BackendAdRow, scope: 'tenant' | 'platform', tenantSlug: string | null): AdCampaign {
  const type = row.type === 'POPUP' ? 'popup' : 'banner';
  return {
    id: row.id,
    scope,
    tenantSlug,
    slot: fromPlacement(row.placement),
    status: row.isActive ? 'active' : 'paused',
    creative: {
      id: row.id,
      type,
      title: row.name,
      description: null,
      imageUrl: null,
      targetUrl: null,
      payload: null,
    },
    impressions: 0,
    clicks: 0,
    startsAt: mapDate(row.startsAt as string | Date | null),
    endsAt: mapDate(row.endsAt as string | Date | null),
  };
}

/** Строка GET /platform/ads/stats (B-SA4) → CampaignStatsRow. Значения как есть (ctr уже округлён backend'ом). */
export function mapCampaignStatsRow(row: BackendCampaignStatsRow): CampaignStatsRow {
  return {
    campaignId: row.campaignId,
    impressions: row.impressions,
    clicks: row.clicks,
    ctr: row.ctr,
  };
}

/* ------------------------------ notifications ----------------------------- */

export function mapNotificationRow(row: BackendNotificationRow): AppNotification {
  return {
    id: row.id,
    tenantSlug: null,
    title: row.templateSlug,
    body: `Канал: ${row.channel} · статус: ${row.status}`,
    type: 'system',
    read: row.status !== 'QUEUED',
    createdAt: mapDate(row.createdAt),
  };
}

/* --------------------------- slug transliteration --------------------------
 * Транслитерация живёт в utils/slugify (общая для тенантов и меню).
 */

/** Русское имя → валидный латинский slug для регистрации тенанта. */
export function slugifyName(name: string): string {
  const candidate = slugify(name, 48);
  return candidate.length >= 3 ? candidate : `tenant-${Date.now().toString(36)}`;
}
import { describe, expect, it } from 'vitest';
import {
  buildSession,
  DEFAULT_ACCESS_TTL_SECONDS,
  categoryPayloadToBody,
  flattenPublicMenu,
  fromPlacement,
  mapAdRow,
  mapAddressText,
  mapAdminCategoryRow,
  mapAdminModifierRow,
  mapAdminProductDetailRow,
  mapAdminProductRow,
  mapAuditAction,
  mapAuthUser,
  mapCourier,
  mapDate,
  mapDelivery,
  mapDeliveryStatus,
  mapFileRecord,
  mapMenuCategory,
  mapModifierGroup,
  mapMoney,
  mapNotificationRow,
  mapOrder,
  mapOrderChannel,
  mapOrderStatus,
  mapPayment,
  mapPaymentStatus,
  mapProductRow,
  mapQueueEntry,
  mapQueueStatus,
  mapSlotAd,
  mapStationType,
  mapSubscriptionRow,
  mapSubscriptionStatus,
  mapTenantInfo,
  mapTenantRow,
  mapTenantStatus,
  mapTenantSummary,
  mapUserRole,
  modifierOptionPayloadToBody,
  modifierPayloadToBody,
  productPayloadToBody,
  slugifyName,
  staticPaymentMethods,
  toCreateOrderBody,
  toDeliveryStatus,
  toOrderStatus,
  toOrderType,
  toPlacement,
  toTenantStatus,
} from '../../../app/services/api/mappers';
import type {
  BackendAdRow,
  BackendAdminCategoryRow,
  BackendAdminModifierRow,
  BackendAdminProductDetailRow,
  BackendAdminProductRow,
  BackendCourierRow,
  BackendDeliveryRow,
  BackendFileRecord,
  BackendMenuCategory,
  BackendNotificationRow,
  BackendOrderResponse,
  BackendPaymentResponse,
  BackendQueueEntry,
  BackendSettings,
  BackendSubscriptionRow,
  BackendTenantInfo,
  BackendTenantRow,
} from '../../../app/services/api/backend-types';
import type { CartItem, CheckoutRequest } from '../../../app/types/domains/orders';

/**
 * P3-6: мапперы backend-контракта → доменные типы.
 * Фикстуры повторяют реальные формы Backend* из backend-types.ts.
 */

const settingsFixture: BackendSettings = {
  logoUrl: 'https://cdn/logo.svg',
  colors: { primary: '#112233', accent: '#445566' },
  workingHours: { mon: { open: true, opensAt: '10:00', closesAt: '22:00' } },
  deliveryZone: null,
  deliveryBaseFeeKopecks: 15_000,
  deliveryPerKmKopecks: 1_000,
  minOrderKopecks: 50_000,
  currency: 'RUB',
  timezone: 'Europe/Moscow',
  acceptsOrders: true,
  maxStorageBytes: 1_073_741_824,
};

const menuFixture: BackendMenuCategory = {
  id: 'cat-1',
  name: 'Шаурма',
  slug: 'shaurma',
  description: null,
  sortOrder: 1,
  icon: 'fluent-emoji:burrito',
  products: [
    {
      id: 'prod-1',
      name: 'Классическая',
      slug: 'classic',
      description: 'Курица',
      price: '250.00',
      oldPrice: null,
      imageUrl: null,
      icon: 'fluent-emoji:taco',
      preparationTimeMin: 10,
      weightGrams: 350,
      calories: 600,
      tags: ['hit'],
      modifiers: [
        {
          id: 'mod-1',
          name: 'Соус',
          isRequired: false,
          maxSelect: 2,
          options: [{ id: 'opt-1', name: 'Чесочный', priceDelta: '30.00', isDefault: true }],
        },
      ],
    },
  ],
};

const orderFixture: BackendOrderResponse = {
  id: 'ord-1',
  orderNumber: 42,
  status: 'COOKING',
  orderType: 'DELIVERY',
  subtotal: '500.00',
  discount: '50.00',
  deliveryFee: '150.00',
  total: '600.00',
  comment: 'Позвоните',
  deliveryAddress: { text: 'ул. Ленина, 1' },
  version: 3,
  customerName: 'Иван',
  customerPhone: '+79000000000',
  // T07: аддитивные поля ответа — в базовой фикстуре null.
  scheduledAt: null,
  tableId: null,
  tableLabel: null,
  promoCode: null,
  createdAt: '2026-01-01T10:00:00.000Z',
  items: [
    { id: 'item-1', productId: 'prod-1', name: 'Классическая', quantity: 2, unitPrice: '250.00', totalPrice: '500.00', comment: null },
  ],
};

describe('mapMoney / mapDate', () => {
  it('строка-рубли → копейки', () => {
    expect(mapMoney('250.00')).toBe(25_000);
    expect(mapMoney('0.01')).toBe(1);
  });

  it('число и null/undefined', () => {
    expect(mapMoney(150)).toBe(15_000);
    expect(mapMoney(null)).toBe(0);
    expect(mapMoney(undefined)).toBe(0);
  });

  it('mapDate: Date → ISO, строка как есть, пустое → fallback', () => {
    const date = new Date('2026-01-01T00:00:00.000Z');
    expect(mapDate(date)).toBe('2026-01-01T00:00:00.000Z');
    expect(mapDate('2026-05-05T00:00:00.000Z')).toBe('2026-05-05T00:00:00.000Z');
    expect(mapDate(null, 'FALLBACK')).toBe('FALLBACK');
  });
});

describe('auth', () => {
  it('mapUserRole: backend-роли → фронтенд', () => {
    expect(mapUserRole('SUPER_ADMIN')).toBe('platform_admin');
    expect(mapUserRole('TENANT_OWNER')).toBe('tenant_owner');
    expect(mapUserRole('MANAGER')).toBe('tenant_manager');
    expect(mapUserRole('STAFF')).toBe('tenant_manager');
    expect(mapUserRole('CUSTOMER')).toBe('client');
    expect(mapUserRole('WHO KNOWS')).toBe('client');
  });

  it('mapAuthUser переносит tenantSlug', () => {
    const user = mapAuthUser({ id: 'u1', name: 'Иван', email: 'i@x.ru', phone: '+79001234567', role: 'CUSTOMER', tenantId: 't1', tenantSlug: 'demo-shaurma', hasPassword: true });
    expect(user.role).toBe('client');
    expect(user.tenantSlug).toBe('demo-shaurma');
  });

  it('mapAuthUser (B3): phone и hasPassword переходят в домен', () => {
    const withPhone = mapAuthUser({ id: 'u1', name: 'Иван', email: 'i@x.ru', phone: '+79001234567', role: 'CUSTOMER', tenantId: 't1', tenantSlug: null, hasPassword: false });
    expect(withPhone.phone).toBe('+79001234567');
    expect(withPhone.hasPassword).toBe(false);

    // Старый backend без phone/отсутствующий phone → null.
    const noPhone = mapAuthUser({ id: 'u2', name: 'Без телефона', email: 'n@x.ru', role: 'CUSTOMER', tenantId: 't1', tenantSlug: null, hasPassword: true });
    expect(noPhone.phone).toBeNull();
    expect(noPhone.hasPassword).toBe(true);
  });

  it('mapAuthUser (O1): avatarUrl переходит в домен; absence/null → null', () => {
    const withAvatar = mapAuthUser({ id: 'u1', name: 'Иван', email: 'i@x.ru', role: 'CUSTOMER', tenantId: 't1', tenantSlug: null, hasPassword: true, avatarUrl: '/uploads/avatars/u1.png' });
    expect(withAvatar.avatarUrl).toBe('/uploads/avatars/u1.png');

    // Старый backend без поля avatarUrl → null (как phone у старого backend).
    const noAvatar = mapAuthUser({ id: 'u2', name: 'Без аватара', email: 'n@x.ru', role: 'CUSTOMER', tenantId: 't1', tenantSlug: null, hasPassword: true });
    expect(noAvatar.avatarUrl).toBeNull();

    const nullAvatar = mapAuthUser({ id: 'u3', name: 'Null', email: 'null@x.ru', role: 'CUSTOMER', tenantId: 't1', tenantSlug: null, hasPassword: true, avatarUrl: null });
    expect(nullAvatar.avatarUrl).toBeNull();
  });

  it('buildSession: override tenantSlug и TTL expiresAt', () => {
    const session = buildSession(
      { accessToken: 'a', refreshToken: 'r', user: { id: 'u1', name: 'И', email: 'i@x.ru', phone: '+79001234567', role: 'CUSTOMER', tenantId: null, tenantSlug: null, hasPassword: true } },
      'override-slug',
    );
    expect(session.user.tenantSlug).toBe('override-slug');
    expect(session.accessToken).toBe('a');
    // phone/hasPassword доезжают и через сессию (B3).
    expect(session.user.phone).toBe('+79001234567');
    expect(session.user.hasPassword).toBe(true);
  });

  it('buildSession (T14.8): expiresAt из backend expiresIn (секунды)', () => {
    const session = buildSession({
      accessToken: 'a',
      expiresIn: 1800,
      user: { id: 'u1', name: 'И', email: 'i@x.ru', role: 'CUSTOMER', tenantId: null, tenantSlug: null, hasPassword: true },
    });
    const deltaMs = new Date(session.expiresAt).getTime() - Date.now();
    expect(deltaMs).toBeGreaterThan(1800 * 1000 - 5000);
    expect(deltaMs).toBeLessThanOrEqual(1800 * 1000);
  });

  it('buildSession (T14.8): фолбэк DEFAULT_ACCESS_TTL_SECONDS без/с мусорным expiresIn', () => {
    for (const expiresIn of [undefined, 0, -5]) {
      const session = buildSession({
        accessToken: 'a',
        expiresIn,
        user: { id: 'u1', name: 'И', email: 'i@x.ru', role: 'CUSTOMER', tenantId: null, tenantSlug: null, hasPassword: true },
      });
      const deltaMs = new Date(session.expiresAt).getTime() - Date.now();
      expect(deltaMs).toBeGreaterThan(DEFAULT_ACCESS_TTL_SECONDS * 1000 - 5000);
      expect(deltaMs).toBeLessThanOrEqual(DEFAULT_ACCESS_TTL_SECONDS * 1000);
    }
  });
});

describe('orders', () => {
  it('статусы туда-обратно', () => {
    expect(mapOrderStatus('CONFIRMED')).toBe('accepted');
    expect(toOrderStatus('accepted')).toBe('CONFIRMED');
    expect(mapOrderStatus('???')).toBe('created');
  });

  it('каналы: DELIVERY ↔ delivery, прочее → pickup', () => {
    expect(mapOrderChannel('DELIVERY')).toBe('delivery');
    expect(mapOrderChannel('TAKEAWAY')).toBe('pickup');
    expect(toOrderType('delivery')).toBe('DELIVERY');
    expect(toOrderType('pickup')).toBe('TAKEAWAY');
  });

  it('mapAddressText: строка / JSONB {text} / мусор', () => {
    expect(mapAddressText('ул. Ленина')).toBe('ул. Ленина');
    expect(mapAddressText({ text: 'пр. Мира' })).toBe('пр. Мира');
    expect(mapAddressText(null)).toBeNull();
    expect(mapAddressText({ lat: 1 })).toBeNull();
  });

  it('mapOrder: рубли → копейки, статус/канал, version, адрес', () => {
    const order = mapOrder(orderFixture, 'demo-shaurma');
    expect(order.subtotal).toBe(50_000);
    expect(order.total).toBe(60_000);
    expect(order.status).toBe('cooking');
    expect(order.channel).toBe('delivery');
    expect(order.version).toBe(3);
    expect(order.deliveryAddress).toBe('ул. Ленина, 1');
    expect(order.tenantSlug).toBe('demo-shaurma');
    expect(order.paymentStatus).toBe('pending');
    expect(order.items[0]?.unitPrice).toBe(25_000);
  });

  it('mapOrder (T07): scheduledAt/tableId/tableLabel/promoCode переходят в домен', () => {
    const order = mapOrder(
      {
        ...orderFixture,
        scheduledAt: '2026-01-01T12:00:00.000Z',
        tableId: 'tbl-1',
        tableLabel: 'Стол 7',
        promoCode: 'SHAWARMA10',
      },
      'demo-shaurma',
    );
    expect(order.scheduledAt).toBe('2026-01-01T12:00:00.000Z');
    expect(order.tableId).toBe('tbl-1');
    expect(order.tableLabel).toBe('Стол 7');
    expect(order.promoCode).toBe('SHAWARMA10');
  });

  it('mapOrder (T07): null-поля остаются null (заказ без стола/предзаказа/промокода)', () => {
    const order = mapOrder(orderFixture, 'demo-shaurma');
    expect(order.scheduledAt).toBeNull();
    expect(order.tableId).toBeNull();
    expect(order.tableLabel).toBeNull();
    expect(order.promoCode).toBeNull();
  });

  it('toCreateOrderBody: адрес только для доставки; модификатор без id — ошибка (N9-5)', () => {
    const items: CartItem[] = [
      {
        lineId: 'line-1',
        productId: 'prod-1',
        name: 'Классическая',
        slug: 'classic',
        quantity: 2,
        unitPrice: 25_000,
        imageUrl: null,
        modifiers: [
          { modifierId: 'mod-1', optionId: 'opt-1', name: 'Соус', priceDelta: 3_000 },
        ],
        note: 'без лука',
      },
    ];
    const pickup: CheckoutRequest = { channel: 'pickup' };
    const body = toCreateOrderBody(items, pickup);
    expect(body.orderType).toBe('TAKEAWAY');
    expect(body.deliveryAddress).toBeUndefined();
    expect(body.items[0]?.modifiers).toEqual([{ modifierId: 'mod-1', optionId: 'opt-1' }]);
    expect(body.items[0]?.comment).toBe('без лука');

    const deliveryBody = toCreateOrderBody(items, { channel: 'delivery', deliveryAddress: 'ул. Ленина, 1' });
    expect(deliveryBody.deliveryAddress).toEqual({ text: 'ул. Ленина, 1' });

    // N9-5: тихий дроп запрещён — повреждённый модификатор бросает ошибку.
    const corrupted: CartItem[] = [
      {
        ...items[0]!,
        modifiers: [{ optionId: 'opt-2', name: 'без id', priceDelta: 0 } as CartItem['modifiers'][number]],
      },
    ];
    expect(() => toCreateOrderBody(corrupted, pickup)).toThrow(/INVALID_MODIFIER/);
  });

  it('toCreateOrderBody: применённый промокод попадает в тело POST /orders', () => {
    const body = toCreateOrderBody([], { channel: 'pickup', promoCode: 'SALE10' });
    expect(body.promoCode).toBe('SALE10');

    const withoutPromo = toCreateOrderBody([], { channel: 'pickup' });
    expect(withoutPromo.promoCode).toBeUndefined();

    // Пустая/пробельная строка не должна уходить в backend как промокод.
    const emptyPromo = toCreateOrderBody([], { channel: 'pickup', promoCode: '   ' });
    expect(emptyPromo.promoCode).toBeUndefined();
  });
});

describe('menu', () => {
  it('mapModifierGroup: maxSelect>1 → multiple, обязательность → minSelections', () => {
    const group = mapModifierGroup(menuFixture.products[0]!.modifiers[0]!, 'demo-shaurma');
    expect(group.selectionType).toBe('multiple');
    expect(group.minSelections).toBe(0);
    expect(group.maxSelections).toBe(2);
    expect(group.options[0]?.priceDelta).toBe(3_000);
  });

  it('mapMenuCategory и flattenPublicMenu наследуют tenantSlug/categoryId', () => {
    const category = mapMenuCategory(menuFixture, 'demo-shaurma');
    expect(category.tenantSlug).toBe('demo-shaurma');
    expect(category.icon).toBe('fluent-emoji:burrito');
    const products = flattenPublicMenu([menuFixture], 'demo-shaurma');
    expect(products).toHaveLength(1);
    expect(products[0]?.categoryId).toBe('cat-1');
    expect(products[0]?.basePrice).toBe(25_000);
    expect(products[0]?.icon).toBe('fluent-emoji:taco');
    expect(products[0]?.modifierGroupIds).toEqual(['mod-1']);
    expect(products[0]?.oldPrice).toBeNull();
    expect(products[0]?.preparationTimeMin).toBe(10);
    expect(products[0]?.weightGrams).toBe(350);
    expect(products[0]?.calories).toBe(600);
  });

  it('mapProductRow: priceKopecks как есть, недоступность → stop-list', () => {
    const available = mapProductRow({ id: 'p1', isAvailable: true, priceKopecks: 9_900 }, 'demo');
    expect(available.basePrice).toBe(9_900);
    expect(available.isStopList).toBe(false);
    const stopped = mapProductRow({ id: 'p2', isAvailable: false }, 'demo');
    expect(stopped.isStopList).toBe(true);
    expect(stopped.isActive).toBe(false);
  });

  it('mapAdminCategoryRow/mapAdminProductRow/mapAdminModifierRow: сырые admin-строки → домен', () => {
    const categoryRow: BackendAdminCategoryRow = {
      id: 'cat-9',
      name: 'Desserts',
      slug: 'desserts',
      description: null,
      sortOrder: 10,
      isActive: false,
      icon: 'fluent-emoji:cup-with-straw',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-02T00:00:00.000Z',
    };
    const category = mapAdminCategoryRow(categoryRow, 'demo-shaurma');
    expect(category).toMatchObject({ id: 'cat-9', name: 'Desserts', slug: 'desserts', isActive: false, tenantSlug: 'demo-shaurma' });
    expect(category.icon).toBe('fluent-emoji:cup-with-straw');

    const productRow: BackendAdminProductRow = {
      id: 'prod-9',
      categoryId: 'cat-1',
      name: 'Test',
      slug: 'test',
      description: 'desc',
      priceKopecks: 25_000,
      oldPriceKopecks: null,
      imageUrl: null,
      icon: null,
      isAvailable: false,
      preparationTimeMin: 10,
      weightGrams: 300,
      calories: 500,
      tags: ['hit'],
      sortOrder: 3,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-02T00:00:00.000Z',
    };
    const product = mapAdminProductRow(productRow, 'demo-shaurma');
    expect(product.basePrice).toBe(25_000);
    expect(product.isStopList).toBe(true);
    expect(product.tags).toEqual(['hit']);
    expect(product.icon).toBeNull();
    expect(product.preparationTimeMin).toBe(10);
    expect(product.weightGrams).toBe(300);
    expect(product.calories).toBe(500);
    expect(product.oldPrice).toBeNull();

    const modifierRow: BackendAdminModifierRow = {
      id: 'mod-9',
      productId: 'prod-1',
      name: 'Toppings',
      isRequired: false,
      maxSelect: 1,
      sortOrder: 0,
      options: [{ id: 'opt-9', name: 'Cheese', priceDeltaKopecks: 5_000, isDefault: true, sortOrder: 0 }],
    };
    const modifier = mapAdminModifierRow(modifierRow, 'demo-shaurma');
    expect(modifier.selectionType).toBe('single');
    expect(modifier.options[0]?.priceDelta).toBe(5_000);
    expect(modifier.options[0]?.isDefault).toBe(true);
  });

  it('mapAdminProductDetailRow: товар + группы модификаторов с опциями', () => {
    const detailRow: BackendAdminProductDetailRow = {
      id: 'prod-9',
      categoryId: 'cat-1',
      name: 'Test',
      slug: 'test',
      description: null,
      priceKopecks: 25_000,
      oldPriceKopecks: 30_000,
      imageUrl: null,
      icon: 'fluent-emoji:sandwich',
      isAvailable: true,
      preparationTimeMin: 15,
      weightGrams: null,
      calories: null,
      tags: [],
      sortOrder: 0,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-02T00:00:00.000Z',
      modifiers: [
        {
          id: 'mod-9',
          productId: 'prod-9',
          name: 'Toppings',
          isRequired: false,
          maxSelect: 2,
          sortOrder: 0,
          options: [
            { id: 'opt-9', name: 'Cheese', priceDeltaKopecks: 5_000, isDefault: true, sortOrder: 0 },
            { id: 'opt-10', name: 'Bacon', priceDeltaKopecks: 7_000, isDefault: false, sortOrder: 1 },
          ],
        },
      ],
    };
    const detail = mapAdminProductDetailRow(detailRow, 'demo-shaurma');
    expect(detail.modifierGroupIds).toEqual(['mod-9']);
    expect(detail.modifierGroups).toHaveLength(1);
    expect(detail.modifierGroups[0]?.options).toHaveLength(2);
    expect(detail.modifierGroups[0]?.selectionType).toBe('multiple');
    expect(detail.modifierGroups[0]?.options[0]?.priceDelta).toBe(5_000);
    expect(detail.oldPrice).toBe(30_000);
    expect(detail.icon).toBe('fluent-emoji:sandwich');
    expect(detail.weightGrams).toBeNull();
    expect(detail.calories).toBeNull();
    expect(detail.preparationTimeMin).toBe(15);
  });

  it('payloadToBody: копейки → kopecks-поля, null description/image → undefined; icon — строка или null (очистка)', () => {
    const categoryBody = categoryPayloadToBody({
      name: 'Drinks',
      slug: 'drinks',
      description: null,
      sortOrder: 2,
      isActive: true,
      icon: 'fluent-emoji:cup-with-straw',
    });
    expect(categoryBody).toEqual({
      name: 'Drinks',
      slug: 'drinks',
      description: undefined,
      sortOrder: 2,
      isActive: true,
      icon: 'fluent-emoji:cup-with-straw',
    });

    // icon: null — очистка (null уходит в тело как null, не omit'ится).
    const clearedCategoryBody = categoryPayloadToBody({
      name: 'Drinks',
      slug: 'drinks',
      description: null,
      sortOrder: 2,
      isActive: true,
      icon: null,
    });
    expect(clearedCategoryBody.icon).toBeNull();

    const productBody = productPayloadToBody({
      categoryId: 'cat-1',
      name: 'Shaurma',
      slug: 'shaurma',
      description: 'x',
      priceCents: 25_000,
      oldPriceCents: null,
      imageUrl: null,
      icon: 'fluent-emoji:burrito',
      preparationTimeMin: 12,
      weightGrams: 350,
      calories: 600,
      isAvailable: true,
      sortOrder: 1,
      tags: ['hit'],
    });
    expect(productBody).toMatchObject({
      priceKopecks: 25_000,
      oldPriceKopecks: null,
      imageUrl: undefined,
      icon: 'fluent-emoji:burrito',
      preparationTimeMin: 12,
      weightGrams: 350,
      calories: 600,
    });

    // Невалидный формат icon здесь НЕ отсекается — валидация будет в форме (A6),
    // маппер передаёт значение как есть.
    const oddIconBody = categoryPayloadToBody({
      name: 'Odd',
      slug: 'odd',
      description: null,
      sortOrder: 3,
      isActive: true,
      icon: 'not a valid icon!!',
    });
    expect(oddIconBody.icon).toBe('not a valid icon!!');

    expect(modifierPayloadToBody({ name: 'Size', isRequired: true, maxSelect: 1 })).toEqual({
      name: 'Size',
      isRequired: true,
      maxSelect: 1,
    });
    expect(modifierOptionPayloadToBody({ name: 'Cheese', priceDeltaCents: 5_000, isDefault: false })).toEqual({
      name: 'Cheese',
      priceDeltaKopecks: 5_000,
      isDefault: false,
    });
  });
});

describe('queue', () => {
  it('mapStationType: GRILL/ASSEMBLY/PACKING/CUSTOM, null и мусор → cashier', () => {
    expect(mapStationType('GRILL')).toBe('grill');
    expect(mapStationType('ASSEMBLY')).toBe('cold');
    expect(mapStationType('PACKING')).toBe('cashier');
    expect(mapStationType('CUSTOM')).toBe('delivery');
    expect(mapStationType(null)).toBe('cashier');
    expect(mapStationType('ALIEN')).toBe('cashier');
  });

  it('mapQueueStatus: нет startedAt → waiting; PACKING запущена → ready', () => {
    const base: BackendQueueEntry = {
      id: 'q1', orderId: 'o1', orderNumber: 1, orderStatus: 'CREATED', position: 1,
      stationId: null, stationName: null, stationType: 'GRILL', priority: 0,
      estimatedMinutes: 10, startedAt: null, createdAt: '2026-01-01T00:00:00.000Z',
      customerName: null, itemsSummary: 'x1', note: null,
    };
    expect(mapQueueStatus(base)).toBe('waiting');
    expect(mapQueueStatus({ ...base, startedAt: '2026-01-01T00:05:00.000Z' })).toBe('preparing');
    expect(mapQueueStatus({ ...base, stationType: 'PACKING', startedAt: '2026-01-01T00:05:00.000Z' })).toBe('ready');
  });

  it('mapQueueEntry сохраняет orderId для advance/complete', () => {
    const entry = mapQueueEntry(
      {
        id: 'q1', orderId: 'o1', orderNumber: 42, orderStatus: 'COOKING', position: 1,
        stationId: null, stationName: null, stationType: 'GRILL', priority: 0,
        estimatedMinutes: 10, startedAt: '2026-01-01T00:05:00.000Z', createdAt: '2026-01-01T00:00:00.000Z',
        customerName: 'Иван', itemsSummary: 'x2', note: 'без лука',
      },
      'demo-shaurma',
    );
    expect(entry.orderId).toBe('o1');
    expect(entry.orderNumber).toBe(42);
    expect(entry.status).toBe('preparing');
  });
});

describe('delivery', () => {
  const courierFixture: BackendCourierRow = {
    id: 'c1',
    name: 'Петр',
    phone: '+7',
    status: 'AVAILABLE',
    currentOrderId: null,
    ratingHundredths: null,
    ratingCount: 0,
    ratingOverrideHundredths: null,
  };

  it('mapCourier: статусы и activeOrders по currentOrderId', () => {
    expect(mapCourier(courierFixture, 'demo').status).toBe('free');
    expect(mapCourier({ ...courierFixture, status: 'DELIVERING', currentOrderId: 'o9' }, 'demo')).toMatchObject({ status: 'busy', activeOrders: 1 });
    expect(mapCourier({ ...courierFixture, status: '???', }, 'demo').status).toBe('offline');
  });

  it('mapCourier: рейтинг — сотые → рубли, null при отсутствии оценок', () => {
    expect(mapCourier(courierFixture, 'demo').rating).toBeNull();
    expect(
      mapCourier({ ...courierFixture, ratingHundredths: 480, ratingCount: 12, ratingOverrideHundredths: 450 }, 'demo'),
    ).toMatchObject({ rating: 4.8, ratingCount: 12, ratingOverride: 4.5 });
    expect(mapCourier({ ...courierFixture, ratingHundredths: 500, ratingCount: 1 }, 'demo')).toMatchObject({ rating: 5, ratingOverride: null });
  });

  it('mapDeliveryStatus: WAITING → waiting, ASSIGNED → assigned, DELIVERING → delivering, CANCELLED → failed', () => {
    expect(mapDeliveryStatus('WAITING')).toBe('waiting');
    expect(mapDeliveryStatus('ASSIGNED')).toBe('assigned');
    expect(mapDeliveryStatus('DELIVERING')).toBe('delivering');
    expect(mapDeliveryStatus('DELIVERED')).toBe('delivered');
    expect(mapDeliveryStatus('CANCELLED')).toBe('failed');
    expect(mapDeliveryStatus('???')).toBe('assigned');
  });

  it('toDeliveryStatus: backend принимает только PICKED_UP/DELIVERING/DELIVERED', () => {
    expect(toDeliveryStatus('picked_up')).toBe('PICKED_UP');
    expect(toDeliveryStatus('delivering')).toBe('DELIVERING');
    expect(toDeliveryStatus('delivered')).toBe('DELIVERED');
    expect(() => toDeliveryStatus('waiting')).toThrow();
    expect(() => toDeliveryStatus('assigned')).toThrow();
    expect(() => toDeliveryStatus('failed')).toThrow();
  });

  it('mapDelivery: фолбэки курьера/адреса, updatedAt по приоритету дат', () => {
    const row: BackendDeliveryRow = {
      id: 'd1', orderId: 'o1', status: 'DELIVERING', courierId: null, courierName: null,
      distanceMeters: null, estimatedMinutes: 25, actualMinutes: null, fee: '150.00',
      deliveryAddress: null, assignedAt: '2026-01-01T00:00:00.000Z',
      pickedUpAt: '2026-01-01T00:10:00.000Z', deliveredAt: null,
    };
    const delivery = mapDelivery(row);
    expect(delivery.courierName).toBe('Не назначен');
    expect(delivery.address).toBe('—');
    expect(delivery.status).toBe('delivering');
    expect(delivery.updatedAt).toBe('2026-01-01T00:10:00.000Z');
  });
});

describe('payments', () => {
  const paymentFixture: BackendPaymentResponse = {
    id: 'pay-1', orderId: 'o1', method: 'CARD', status: 'PAID', amount: '600.00',
    provider: 'test', providerPaymentId: 'pp-1', confirmationUrl: null,
    paidAt: '2026-01-01T00:01:00.000Z', createdAt: '2026-01-01T00:00:00.000Z',
  };

  it('mapPaymentStatus и methodMap', () => {
    expect(mapPaymentStatus('PAID')).toBe('succeeded');
    expect(mapPaymentStatus('REFUNDED')).toBe('refunded');
    expect(mapPaymentStatus('???')).toBe('pending');
    const payment = mapPayment(paymentFixture, 'demo');
    expect(payment.methodId).toBe('card_pickup');
    expect(payment.amount).toBe(60_000);
    expect(mapPayment({ ...paymentFixture, method: 'CASH' }, 'demo').methodId).toBe('cash');
    expect(mapPayment({ ...paymentFixture, method: 'ONLINE' }, 'demo').methodId).toBe('online');
  });

  it('staticPaymentMethods — три метода, online один', () => {
    const methods = staticPaymentMethods('demo');
    expect(methods).toHaveLength(3);
    expect(methods.filter((m) => m.isOnline)).toHaveLength(1);
  });
});

describe('tenants', () => {
  const infoFixture: BackendTenantInfo = {
    id: 't1', slug: 'demo-shaurma', name: 'Демо', status: 'ACTIVE', plan: 'BUSINESS',
    phone: null, settings: settingsFixture,
  };
  const rowFixture: BackendTenantRow = { id: 't1', slug: 'demo-shaurma', name: 'Демо', plan: 'BUSINESS', status: 'ACTIVE', createdAt: '2026-01-01T00:00:00.000Z' };

  it('mapTenantStatus/toTenantStatus', () => {
    expect(mapTenantStatus('SUSPENDED')).toBe('suspended');
    expect(mapTenantStatus('CANCELLED')).toBe('archived');
    expect(toTenantStatus('archived')).toBe('CANCELLED');
    expect(toTenantStatus('pending')).toBe('ACTIVE');
  });

  it('mapTenantInfo: цвета из settings, одна зона с fee/min в копейках', () => {
    const tenant = mapTenantInfo(infoFixture);
    expect(tenant.branding.primaryColor).toBe('#112233');
    expect(tenant.branding.accentColor).toBe('#445566');
    expect(tenant.deliveryZones[0]).toMatchObject({ deliveryFee: 15_000, minOrderAmount: 50_000 });
    expect(tenant.planId).toBe('BUSINESS');
  });

  it('mapTenantInfo: пустые colors → дефолтные палитры', () => {
    const tenant = mapTenantInfo({ ...infoFixture, settings: { ...settingsFixture, colors: {} } });
    expect(tenant.branding.primaryColor).toBe('#c2703d');
    expect(tenant.branding.accentColor).toBe('#f4b04a');
  });

  it('mapTenantRow / mapTenantSummary', () => {
    const tenant = mapTenantRow(rowFixture);
    expect(tenant.status).toBe('active');
    expect(tenant.deliveryZones).toEqual([]);
    const summary = mapTenantSummary(rowFixture);
    expect(summary.slug).toBe('demo-shaurma');
    // Статистика опциональна (старый backend) — фолбэк нулём.
    expect(summary.ordersCount30d).toBe(0);
    expect(summary.revenue30d).toBe(0);
  });

  it('mapTenantSummary: статистика 30d из backend (revenue — строка рублей → копейки)', () => {
    const summary = mapTenantSummary({ ...rowFixture, ordersCount30d: 12, revenue30d: '750.00' });
    expect(summary.ordersCount30d).toBe(12);
    expect(summary.revenue30d).toBe(75_000);
  });

  it('mapTenantSummary: revenue без копеек и пустая строка → 0', () => {
    expect(mapTenantSummary({ ...rowFixture, revenue30d: '12' }).revenue30d).toBe(1_200);
    expect(mapTenantSummary({ ...rowFixture, revenue30d: '' }).revenue30d).toBe(0);
  });
});

describe('platform', () => {
  it('mapAuditAction: точное совпадение и эвристика', () => {
    expect(mapAuditAction('plan.changed')).toBe('plan.changed');
    expect(mapAuditAction('user.suspended-now')).toBe('tenant.suspended');
    expect(mapAuditAction('change plan')).toBe('plan.changed');
    expect(mapAuditAction('settings save')).toBe('settings.updated');
    expect(mapAuditAction('zzz')).toBe('tenant.updated');
  });

  it('mapSubscriptionStatus: TRIALING → active, EXPIRED → cancelled', () => {
    expect(mapSubscriptionStatus('TRIALING')).toBe('active');
    expect(mapSubscriptionStatus('PAST_DUE')).toBe('past_due');
    expect(mapSubscriptionStatus('EXPIRED')).toBe('cancelled');
  });

  it('mapSubscriptionRow берёт nextBillingAt', () => {
    const row: BackendSubscriptionRow = {
      id: 'sub-1', tenantId: 't1', tenantSlug: 'demo', tenantName: 'Демо', plan: 'BUSINESS',
      amount: '2490.00', status: 'ACTIVE',
      currentPeriodEnd: '2026-02-01T00:00:00.000Z', nextBillingAt: '2026-01-15T00:00:00.000Z',
    };
    expect(mapSubscriptionRow(row)).toMatchObject({
      id: 'sub-1', tenantSlug: 'demo', status: 'active', renewsAt: '2026-01-15T00:00:00.000Z',
    });
  });
});

describe('ads', () => {
  it('toPlacement/fromPlacement — соответствие слотов', () => {
    expect(toPlacement('banner')).toBe('MENU_BOTTOM');
    expect(toPlacement('popup')).toBe('CART');
    expect(toPlacement('promo_teaser')).toBe('PROMO_PAGE');
    expect(fromPlacement('MENU_BOTTOM')).toBe('banner');
    expect(fromPlacement('ORDER_STATUS')).toBe('popup');
    expect(fromPlacement('???')).toBe('banner');
  });

  it('mapSlotAd: id = creativeId, тип креатива по слоту', () => {
    const campaign = mapSlotAd(
      { campaignId: 'camp-1', creativeId: 'cr-1', title: 'Скидка', description: null, imageUrl: null, ctaText: 'Брать', ctaUrl: '/promo' },
      'promo_teaser',
      'demo-shaurma',
    );
    expect(campaign.id).toBe('cr-1');
    expect(campaign.creative.type).toBe('my_home_3d');
    expect(campaign.creative.targetUrl).toBe('/promo');
    expect(campaign.scope).toBe('tenant');
  });

  it('mapAdRow: POPUP → popup-тип, неактивная → paused', () => {
    const row: BackendAdRow = {
      id: 'a1', tenantId: 't1', name: 'Кампания', type: 'POPUP', placement: 'CART',
      targeting: null, startsAt: null, endsAt: null, isActive: false, priority: 0,
      createdAt: '2026-01-01T00:00:00.000Z',
    };
    const campaign = mapAdRow(row, 'platform', null);
    expect(campaign.status).toBe('paused');
    expect(campaign.creative.type).toBe('popup');
    expect(campaign.slot).toBe('popup');
  });
});

describe('notifications', () => {
  it('mapNotificationRow: read = статус не QUEUED', () => {
    const row: BackendNotificationRow = {
      id: 'n1', tenantId: 't1', customerId: null, userId: null, templateSlug: 'order-ready',
      channel: 'PUSH', status: 'SENT', providerMessageId: null, error: null,
      sentAt: '2026-01-01T00:01:00.000Z', createdAt: '2026-01-01T00:00:00.000Z',
    };
    expect(mapNotificationRow(row).read).toBe(true);
    expect(mapNotificationRow({ ...row, status: 'QUEUED' }).read).toBe(false);
  });
});

describe('slugifyName', () => {
  it('русское имя → транслит-slug', () => {
    expect(slugifyName('Шоурма на Ленина')).toBe('shourma-na-lenina');
  });

  it('нестроковый/короткий результат → fallback tenant-*', () => {
    expect(slugifyName('я')).toMatch(/^tenant-[0-9a-z]+$/u);
  });
});

describe('files (фаза 4: реестр файлов)', () => {
  const fileRow: BackendFileRecord = {
    id: 'f-1',
    category: 'menu',
    url: 'https://storage.yandexcloud.net/shawarma-platform-files/tenant-1/menu/x.jpg',
    contentType: 'image/jpeg',
    sizeBytes: 2048,
    originalName: 'photo.jpg',
    createdAt: '2026-01-01T00:00:00.000Z',
  };

  it('mapFileRecord: passthrough всех полей записи реестра', () => {
    expect(mapFileRecord(fileRow)).toEqual(fileRow);
  });

  it('mapFileRecord: неизвестная категория → other (без raw cast)', () => {
    expect(mapFileRecord({ ...fileRow, category: 'zzz' }).category).toBe('other');
  });

  it('mapFileRecord: originalName null проходит как есть', () => {
    expect(mapFileRecord({ ...fileRow, originalName: null }).originalName).toBeNull();
  });

  it('productPayloadToBody: imageId — uuid установить, null очистить, undefined не отправляется', () => {
    const base = {
      categoryId: 'cat-1',
      name: 'Shaurma',
      slug: 'shaurma',
      description: null,
      priceCents: 25_000,
      oldPriceCents: null,
      imageUrl: null,
      icon: null,
      preparationTimeMin: 12,
      weightGrams: 350,
      calories: 600,
      isAvailable: true,
      sortOrder: 1,
      tags: [],
    };
    expect(productPayloadToBody({ ...base, imageId: 'uuid-1' }).imageId).toBe('uuid-1');
    expect(productPayloadToBody({ ...base, imageId: null }).imageId).toBeNull();
    // undefined: ключ есть, но JSON-сериализация его отбрасывает → backend
    // получает тело без imageId = «фото не менять» (patch-семантика).
    const body = productPayloadToBody(base);
    expect(body.imageId).toBeUndefined();
    expect(JSON.parse(JSON.stringify(body))).not.toHaveProperty('imageId');
  });
});
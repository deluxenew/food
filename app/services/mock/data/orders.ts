/** Mock-заказы в разных статусах. */

import type { Order } from '../../../types/domains/orders';

const now = Date.now();
const minutes = (m: number) => new Date(now - m * 60_000).toISOString();

const ordersBase: Order[] = [
  {
    id: 'ord-1',
    tenantSlug: 'demo-shaurma',
    number: 1042,
    channel: 'pickup',
    status: 'created',
    paymentStatus: 'pending',
    items: [
      { productId: 'pr-1', name: 'Шаурма с курицей', quantity: 1, unitPrice: 40000, modifiers: [{ modifierId: 'mg-1', optionId: 'mgo-2', name: '35 см (большая)', priceDelta: 8000 }], note: null },
      { productId: 'pr-5', name: 'Кола 0.5', quantity: 1, unitPrice: 7000, modifiers: [], note: null },
    ],
    subtotal: 47000,
    deliveryFee: 0,
    discount: 0,
    total: 47000,
    currency: 'RUB',
    customerName: 'Иван',
    customerPhone: '+79001234567',
    deliveryAddress: null,
    promoCode: null,
    note: 'Без лука',
    courierId: null,
    estimatedReadyAt: minutes(-15),
    createdAt: minutes(5),
    updatedAt: minutes(5),
  },
  {
    id: 'ord-2',
    tenantSlug: 'demo-shaurma',
    number: 1041,
    channel: 'delivery',
    status: 'cooking',
    paymentStatus: 'paid',
    items: [
      { productId: 'pr-2', name: 'Шаурма с говядиной острая', quantity: 2, unitPrice: 38000, modifiers: [], note: null },
    ],
    subtotal: 76000,
    deliveryFee: 0,
    discount: 7600,
    total: 68400,
    currency: 'RUB',
    customerName: 'Анна',
    customerPhone: '+79007654321',
    deliveryAddress: 'ул. Гагарина, 15, кв. 8',
    promoCode: 'SHAWARMA10',
    note: null,
    courierId: 'cr-1',
    estimatedReadyAt: minutes(10),
    createdAt: minutes(18),
    updatedAt: minutes(4),
  },
  {
    id: 'ord-3',
    tenantSlug: 'demo-shaurma',
    number: 1040,
    channel: 'pickup',
    status: 'ready',
    paymentStatus: 'paid',
    items: [
      { productId: 'pr-8', name: 'Комбо «Сытное»', quantity: 1, unitPrice: 45000, modifiers: [], note: null },
    ],
    subtotal: 45000,
    deliveryFee: 0,
    discount: 0,
    total: 45000,
    currency: 'RUB',
    customerName: 'Пётр',
    customerPhone: '+79005556677',
    deliveryAddress: null,
    promoCode: null,
    note: null,
    courierId: null,
    estimatedReadyAt: minutes(-2),
    createdAt: minutes(25),
    updatedAt: minutes(1),
  },
  {
    id: 'ord-4',
    tenantSlug: 'demo-shaurma',
    number: 1039,
    channel: 'delivery',
    status: 'delivering',
    paymentStatus: 'paid',
    items: [
      { productId: 'pr-3', name: 'Шаурма vegetable', quantity: 1, unitPrice: 28000, modifiers: [{ modifierId: 'mg-3', optionId: 'mgo-7', name: 'Сыр', priceDelta: 5000 }], note: null },
      { productId: 'pr-7', name: 'Соус чесночный', quantity: 2, unitPrice: 4000, modifiers: [], note: null },
    ],
    subtotal: 36000,
    deliveryFee: 15000,
    discount: 0,
    total: 51000,
    currency: 'RUB',
    customerName: 'Мария',
    customerPhone: '+79001112233',
    deliveryAddress: 'пр. Победы, 3, кв. 42',
    promoCode: null,
    note: 'Позвонить заранее',
    courierId: 'cr-2',
    estimatedReadyAt: null,
    createdAt: minutes(40),
    updatedAt: minutes(6),
    /** R1.1c: последняя точка курьера (мок-паритет Redis last-point). */
    lastCourierLocation: {
      orderId: 'ord-4',
      lat: 55.751,
      lon: 37.601,
      recordedAt: new Date(Date.now() - 90_000).toISOString(),
    },
  },
  {
    id: 'ord-5',
    tenantSlug: 'demo-shaurma',
    number: 1038,
    channel: 'pickup',
    status: 'completed',
    paymentStatus: 'paid',
    items: [
      { productId: 'pr-1', name: 'Шаурма с курицей', quantity: 1, unitPrice: 32000, modifiers: [], note: null },
      { productId: 'pr-6', name: 'Чай холодный', quantity: 1, unitPrice: 6500, modifiers: [], note: null },
    ],
    subtotal: 38500,
    deliveryFee: 0,
    discount: 0,
    total: 38500,
    currency: 'RUB',
    customerName: 'Ольга',
    customerPhone: '+79009998877',
    deliveryAddress: null,
    promoCode: null,
    note: null,
    courierId: null,
    estimatedReadyAt: null,
    createdAt: minutes(180),
    updatedAt: minutes(150),
  },
  {
    id: 'ord-6',
    tenantSlug: 'demo-shaurma',
    number: 1037,
    channel: 'pickup',
    status: 'cancelled',
    paymentStatus: 'refunded',
    items: [
      { productId: 'pr-4', name: 'Картофель фри', quantity: 2, unitPrice: 12000, modifiers: [], note: null },
    ],
    subtotal: 24000,
    deliveryFee: 0,
    discount: 0,
    total: 24000,
    currency: 'RUB',
    customerName: null,
    customerPhone: '+79000001122',
    deliveryAddress: null,
    promoCode: null,
    note: null,
    courierId: null,
    estimatedReadyAt: null,
    createdAt: minutes(300),
    updatedAt: minutes(280),
  },
  {
    id: 'ord-7',
    tenantSlug: 'costroma-grill',
    number: 201,
    channel: 'pickup',
    status: 'accepted',
    paymentStatus: 'pending',
    items: [
      { productId: 'pr-10', name: 'Гриль-шаурма с курицей', quantity: 1, unitPrice: 35000, modifiers: [], note: null },
    ],
    subtotal: 35000,
    deliveryFee: 0,
    discount: 0,
    total: 35000,
    currency: 'RUB',
    customerName: 'Сергей',
    customerPhone: '+79003334455',
    deliveryAddress: null,
    promoCode: null,
    note: null,
    courierId: null,
    estimatedReadyAt: minutes(12),
    createdAt: minutes(8),
    updatedAt: minutes(8),
  },
];

/**
 * N8: фоллер-заказы — у demo-shaurma в списке ≥25 заказов (6 базовых + 20),
 * чтобы пагинация админки (20 на страницу) была демонстрируема в mock/e2e.
 * Статусы только completed/cancelled (история): кухня/очередь не затрагиваются.
 * Детерминированы: номера 1036..1017, даты убывают, суммы согласованы.
 */
const FILLER_CUSTOMERS = [
  { name: 'Алла', phone: '+79002223311' },
  { name: 'Борис', phone: '+79004445522' },
  { name: 'Вера', phone: '+79006667733' },
  { name: 'Глеб', phone: '+79008889944' },
] as const;

const FILLER_PRODUCTS = [
  { productId: 'pr-1', name: 'Шаурма с курицей', unitPrice: 32000 },
  { productId: 'pr-2', name: 'Шаурма с говядиной острая', unitPrice: 38000 },
  { productId: 'pr-4', name: 'Картофель фри', unitPrice: 12000 },
  { productId: 'pr-6', name: 'Чай холодный', unitPrice: 6500 },
] as const;

function fillerOrder(index: number): Order {
  const customer = FILLER_CUSTOMERS[index % FILLER_CUSTOMERS.length]!;
  const product = FILLER_PRODUCTS[index % FILLER_PRODUCTS.length]!;
  const quantity = (index % 2) + 1;
  const cancelled = index % 3 === 2;
  const subtotal = product.unitPrice * quantity;
  return {
    id: `ord-fill-${index + 1}`,
    tenantSlug: 'demo-shaurma',
    number: 1036 - index,
    channel: 'pickup',
    status: cancelled ? 'cancelled' : 'completed',
    paymentStatus: cancelled ? 'refunded' : 'paid',
    items: [
      { productId: product.productId, name: product.name, quantity, unitPrice: product.unitPrice, modifiers: [], note: null },
    ],
    subtotal,
    deliveryFee: 0,
    discount: 0,
    total: subtotal,
    currency: 'RUB',
    customerName: customer.name,
    customerPhone: customer.phone,
    deliveryAddress: null,
    promoCode: null,
    note: null,
    courierId: null,
    estimatedReadyAt: null,
    createdAt: minutes(320 + index * 45),
    updatedAt: minutes(300 + index * 45),
  };
}

const fillerOrders: Order[] = Array.from({ length: 20 }, (_, index) => fillerOrder(index));

export const orders: Order[] = [...ordersBase, ...fillerOrders];
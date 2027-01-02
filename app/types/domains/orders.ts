import type { ID, ISODateTime, MoneyCents } from '../common';

export type OrderChannel = 'pickup' | 'delivery';

export type OrderStatus =
  | 'created'
  | 'accepted'
  | 'cooking'
  | 'ready'
  | 'delivering'
  | 'completed'
  | 'cancelled';

export type PaymentStatus = 'pending' | 'paid' | 'refunded' | 'failed';

/** Модификатор, зафиксированный в момент заказа. */
export interface CartModifier {
  optionId: ID;
  /**
   * Id группы-модификатора (backend принимает пары modifierId/optionId).
   * N9-5: обязателен — тихий дроп модификатора при отправке недопустим;
   * повреждённые persisted-данные отбиваются валидацией checkout/mappers.
   */
  modifierId: ID;
  name: string;
  priceDelta: MoneyCents;
}

/** Позиция корзины (клиентская поверхность). */
export interface CartItem {
  lineId: ID;
  productId: ID;
  name: string;
  slug: string;
  quantity: number;
  /** Цена одной единицы с учётом модификаторов, копейки. */
  unitPrice: MoneyCents;
  imageUrl: string | null;
  modifiers: CartModifier[];
  note: string | null;
}

export interface OrderItem {
  productId: ID;
  name: string;
  quantity: number;
  unitPrice: MoneyCents;
  modifiers: CartModifier[];
  note: string | null;
}

export interface Order {
  id: ID;
  tenantSlug: ID;
  /** Человекочитаемый номер внутри тенанта. */
  number: number;
  channel: OrderChannel;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  items: OrderItem[];
  subtotal: MoneyCents;
  deliveryFee: MoneyCents;
  discount: MoneyCents;
  total: MoneyCents;
  currency: string;
  customerName: string | null;
  customerPhone: string | null;
  deliveryAddress: string | null;
  promoCode: string | null;
  /** T07: время предзаказа (ISO-8601|null); null/undefined — «сейчас». */
  scheduledAt?: ISODateTime | null;
  /** T07: QR-стол (DINE_IN); null/undefined — не заказ за столом. */
  tableId?: ID | null;
  /** T07: label стола из БД. */
  tableLabel?: string | null;
  note: string | null;
  courierId: ID | null;
  estimatedReadyAt: ISODateTime | null;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
  /** Версия для оптимистичной блокировки (real backend, mock — undefined). */
  version?: number;
  /** R1.1c: последняя точка курьера (только GET /orders/:id, активная доставка). */
  lastCourierLocation?: import('./delivery').CourierLocation | null;
}

/** Тело запроса оформления заказа. */
export interface CheckoutRequest {
  channel: OrderChannel;
  customerName?: string;
  customerPhone?: string;
  deliveryAddress?: string;
  promoCode?: string;
  paymentMethodId?: ID;
  note?: string;
  /** Предзаказ ко времени (ISO-8601 UTC); undefined — «как можно скорее». */
  scheduledAt?: string;
  /** QR-контекст стола (заказ за столом): tableId + метка. */
  tableId?: string;
  tableLabel?: string;
  /** Координаты адреса из геоподсказки (Photon); undefined — только текст. */
  deliveryLat?: number;
  deliveryLon?: number;
}
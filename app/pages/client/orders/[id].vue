<script setup lang="ts">
import { useTenantStore } from '../../../stores/tenant';
import { useOrders } from '../../../composables/domain/orders/useOrders';
import { useRealtimeStore } from '../../../stores/realtime';
import { useUiStore } from '../../../stores/ui';
import { ORDER_STATUS_META, canRateOrder, canReviewOrder, isQueueDoneStatus, isReadyStatus } from '../../../composables/domain/orders/useOrderStatus';
import { formatDateTime } from '../../../utils/dates';
import { ordersApi, readOrderToken } from '../../../services/api/endpoints/orders';
import { useReorder } from '../../../composables/domain/orders/useReorder';
import OrderStatusTimeline from '../../../components/domain/orders/OrderStatusTimeline.vue';
import OrderCancelControl from '../../../components/domain/orders/OrderCancelControl.vue';
import DeliveryMap from '../../../components/domain/delivery/DeliveryMap.vue';
import type { CourierLocation } from '../../../types/domains/delivery';
import type { Order } from '../../../types/domains/orders';

definePageMeta({ layout: 'client' });

const route = useRoute();
const router = useRouter();
const tenantStore = useTenantStore();
const orders = useOrders(() => tenantStore.slug ?? '');
const realtime = useRealtimeStore();
const uiStore = useUiStore();

const order = ref<Order | null>(null);
const loading = ref(true);
/** Позиция в очереди кухни (realtime order:queue_position). */
const queuePosition = ref<{ position: number; eta: number } | null>(null);
/** Оценка доставки клиентом: null — не оценён. */
const orderRating = ref<number | null>(null);
const ratingBusy = ref(false);
/** Текст отзыва (необязателен): уходит через POST /tenant/reviews. */
const reviewText = ref('');
/** Выбранные звёзды до отправки (0 — не выбраны). */
const pendingStars = ref(0);
/** R1.4a: состояние повтора заказа. */
const reorderBusy = ref(false);
const reorderToast = ref<string | null>(null);
/** R1.5b: гостевой токен из ссылки — нужен для отмены без JWT. */
const guestToken = ref<string | undefined>(undefined);
/** R1.1d: последняя позиция курьера (REST-initial + realtime). */
const courierLocation = ref<CourierLocation | null>(null);
let offRealtime: (() => void) | null = null;

/** F6: оценка доступна только завершённому заказу (доставка; backend сверяет DELIVERED). */
const canReview = computed(() => canReviewOrder(order.value));

/**
 * Отзыв о выполненном заказе: звёзды + необязательный текст через
 * POST /tenant/reviews (лента отзывов точки). Гостевой токен заказа
 * подставляется автоматически (?token= или localStorage).
 */
async function submitRating(stars: number): Promise<void> {
  if (!order.value || ratingBusy.value) return;
  ratingBusy.value = true;
  try {
    const text = reviewText.value.trim();
    const token = guestToken.value ?? readOrderToken(order.value.id);
    await ordersApi.submitReview(tenantStore.slug ?? '', {
      orderId: order.value.id,
      rating: stars,
      ...(text ? { text } : {}),
      ...(order.value.customerName ? { customerName: order.value.customerName } : {}),
      ...(token ? { orderAccessToken: token } : {}),
    });
    orderRating.value = stars;
    uiStore.addToast('Спасибо за отзыв!', 'success');
  } catch (error) {
    uiStore.addToast(error instanceof Error ? error.message : 'Не удалось отправить отзыв', 'danger');
  } finally {
    ratingBusy.value = false;
  }
}

async function onReorder(): Promise<void> {
  if (!order.value || reorderBusy.value) return;
  reorderBusy.value = true;
  reorderToast.value = null;
  try {
    const { repeat } = useReorder();
    const outcome = await repeat(order.value, tenantStore.slug ?? '');
    if (!outcome) {
      reorderToast.value = 'Заказ относится к другой точке';
    } else if (outcome.added === 0) {
      reorderToast.value = 'Все позиции недоступны в текущем меню';
    } else {
      reorderToast.value = outcome.skipped > 0
        ? `Добавлено ${outcome.added} позиций, ${outcome.skipped} недоступны`
        : `Добавлено ${outcome.added} позиций в корзину`;
    }
  } finally {
    reorderBusy.value = false;
  }
}

/** R1.5b: после отмены перерисовываем деталь (статус/версия пришли из API). */
function onCancelled(updated: Order): void {
  order.value = updated;
  queuePosition.value = null;
}

onMounted(async () => {
  if (!tenantStore.slug) {
    loading.value = false;
    throw createError({ statusCode: 404, statusMessage: 'Заказ не найден' });
  }
  // Гостевой токен из ссылки (?token=...): работает на другом устройстве.
  const queryToken = route.query['token'];
  guestToken.value = typeof queryToken === 'string' && queryToken.length > 0 ? queryToken : undefined;
  const orderId = String(route.params['id'] ?? '');
  order.value = await orders.loadById(orderId, { guestToken: guestToken.value });
  loading.value = false;
  if (!order.value) {
    throw createError({ statusCode: 404, statusMessage: 'Заказ не найден' });
  }
  // Уже оставленная оценка (публичный GET; ошибки не мешают странице).
  if (canRateOrder(order.value)) {
    try {
      orderRating.value = await ordersApi.getOrderRating(tenantStore.slug ?? '', orderId);
    } catch {
      orderRating.value = null;
    }
  }
  // Токен сохранён локально — убираем из адреса, чтобы не светить его
  // в истории браузера и при шаринге ссылки.
  if (guestToken.value) {
    void router.replace({ path: route.path });
  }

  // R1.1c: первичная точка приходит в GET /orders/:id (Redis, TTL 120 с);
  // последующие обновления — realtime delivery:location.
  courierLocation.value = order.value?.lastCourierLocation ?? null;

  // Realtime-трекинг заказа (mock-режим: connectClientOrder — no-op).
  const orderToken = guestToken.value ?? readOrderToken(orderId) ?? null;
  // F2: рефреш детали с токеном — безтокенный GET гостя даёт 403 на каждое
  // событие (status_changed/paid), лишние ошибки в консоли и запросах.
  const tokenOpts = orderToken ? { guestToken: orderToken } : undefined;
  realtime.connectClientOrder({ tenantSlug: tenantStore.slug, orderId, orderToken });
  offRealtime = realtime.on((event, payload) => {
    if (payload['orderId'] !== orderId) return;

    if (event === 'order:queue_position') {
      const position = typeof payload['position'] === 'number' ? payload['position'] : null;
      const eta = typeof payload['eta'] === 'number' ? payload['eta'] : null;
      if (position !== null && eta !== null) queuePosition.value = { position, eta };
      return;
    }

    if (event === 'order:status_changed') {
      const to = typeof payload['to'] === 'string' ? payload['to'] : null;
      const orderNumber = typeof payload['orderNumber'] === 'number' ? payload['orderNumber'] : null;
      // Проекция не несёт полный заказ — перечитываем через REST.
      void orders.loadById(orderId, tokenOpts).then((fresh) => {
        if (fresh) order.value = fresh;
      });
      // N10: `to` нормализуется (backend UPPERCASE / frontend lowercase).
      if (isQueueDoneStatus(to)) queuePosition.value = null;
      if (isReadyStatus(to)) uiStore.addToast(`Заказ №${orderNumber ?? ''} готов!`, 'success');
      return;
    }

    // R1.1d: живая позиция курьера приходит в комнату заказа.
    if (event === 'delivery:location' && payload['orderId'] === orderId) {
      const lat = typeof payload['lat'] === 'number' ? payload['lat'] : null;
      const lon = typeof payload['lon'] === 'number' ? payload['lon'] : null;
      const recordedAt = typeof payload['recordedAt'] === 'string' ? payload['recordedAt'] : null;
      if (lat !== null && lon !== null && recordedAt !== null) {
        courierLocation.value = { orderId, lat, lon, recordedAt };
      }
      return;
    }

    if (event === 'payment:paid') {
      void orders.loadById(orderId, tokenOpts).then((fresh) => {
        if (fresh) order.value = fresh;
      });
      uiStore.addToast('Оплата получена', 'success');
    }
  });
});

onBeforeUnmount(() => {
  offRealtime?.();
  offRealtime = null;
  realtime.disconnect(`client:${String(route.params['id'] ?? '')}`);
});

// R3-4: смена тенанта — заказ привязан к старому тенанту, под новым он не
// найдётся (getById с чужим slug → 404). Не показываем чужие данные:
// редиректим на список заказов нового тенанта.
// Через router напрямую (не navigateTo): watch срабатывает, пока навигация
// переключателя ещё выполняет middleware, а navigateTo в таком контексте
// («in middleware») только ВОЗВРАЩАЕТ цель, не выполняя push. router.replace
// вытесняет навигацию переключателя (vue-router отменяет её по pendingLocation).
watch(
  () => tenantStore.slug,
  (slug, prev) => {
    if (!slug || slug === prev) return;
    courierLocation.value = null;
    void router.replace('/client/orders').catch(() => {
      // NavigationFailure (отменена/редирекнт) — ожидаемо, глотаем.
    });
  },
);
</script>

<template>
  <div class="mx-auto max-w-2xl">
    <NuxtLink to="/client/orders" class="text-sm text-brand">← Все заказы</NuxtLink>

    <AppSkeleton v-if="loading" :lines="4" class="mt-4" />

    <article v-else-if="order" class="card mt-3 flex flex-col gap-4 p-4" data-testid="order-detail">
      <header class="flex items-center justify-between gap-2">
        <div>
          <h1 class="text-lg font-semibold text-ink-1">Заказ №{{ order.number }}</h1>
          <p class="text-xs text-ink-3">{{ formatDateTime(order.createdAt) }}</p>
        </div>
        <AppBadge :label="ORDER_STATUS_META[order.status].label" :tone="ORDER_STATUS_META[order.status].tone" />
      </header>

      <OrderStatusTimeline :status="order.status" />

      <ul class="divide-y divide-line text-sm">
        <li v-for="(item, index) in order.items" :key="`${item.productId}-${index}`" class="flex items-center justify-between gap-2 py-2">
          <span class="text-ink-1">{{ item.name }} ×{{ item.quantity }}</span>
          <AppMoney :amount="item.unitPrice * item.quantity" />
        </li>
      </ul>

      <!-- R1.4a: повторить заказ с актуальными ценами/модификаторами -->
      <div class="border-t border-line pt-3">
        <button
          type="button"
          class="btn btn-secondary btn-sm"
          :data-testid="`reorder-${order.id}`"
          :disabled="reorderBusy"
          @click="onReorder"
        >
          {{ reorderBusy ? 'Загрузка…' : 'Повторить заказ' }}
        </button>
      </div>

      <p v-if="reorderToast" class="text-sm text-ink-2" data-testid="reorder-toast">{{ reorderToast }}</p>

      <!-- R1.5b: отмена заказа клиентом (только CREATED/CONFIRMED в окне) -->
      <OrderCancelControl
        v-if="order"
        :order="order"
        :tenant-slug="tenantStore.slug ?? ''"
        :guest-token="guestToken"
        @cancelled="onCancelled"
      />

      <!-- R1.1d: Leaflet+OSM карта с меткой курьера (только для доставки) -->
      <DeliveryMap v-if="order.channel === 'delivery'" :location="courierLocation" />

      <dl class="space-y-1 border-t border-line pt-3 text-sm">
        <div class="flex justify-between">
          <dt class="text-ink-3">Способ</dt>
          <dd>{{ order.channel === 'delivery' ? 'Доставка' : 'Самовывоз' }}</dd>
        </div>
        <!-- T07: предзаказ / QR-стол / промокод — отображаем, если есть -->
        <div v-if="order.scheduledAt" class="flex justify-between" data-testid="order-scheduled-at">
          <dt class="text-ink-3">Предзаказ</dt>
          <dd>{{ formatDateTime(order.scheduledAt) }}</dd>
        </div>
        <div v-if="order.tableLabel" class="flex justify-between" data-testid="order-table-label">
          <dt class="text-ink-3">Стол</dt>
          <dd>{{ order.tableLabel }}</dd>
        </div>
        <div v-if="order.promoCode" class="flex justify-between" data-testid="order-promo-code">
          <dt class="text-ink-3">Промокод</dt>
          <dd>{{ order.promoCode }}</dd>
        </div>
        <div v-if="queuePosition" class="flex justify-between" data-testid="order-queue-position">
          <dt class="text-ink-3">Очередь</dt>
          <dd>{{ queuePosition.position }}-я позиция · ~{{ queuePosition.eta }} мин</dd>
        </div>
        <div v-if="order.discount > 0" class="flex justify-between text-success">
          <dt>Скидка</dt>
          <dd>−<AppMoney :amount="order.discount" /></dd>
        </div>
        <div class="flex justify-between text-base font-semibold">
          <dt>Итого</dt>
          <dd data-testid="order-total"><AppMoney :amount="order.total" /></dd>
        </div>
      </dl>

      <section v-if="canReview" class="border-t border-line pt-3" data-testid="order-rating">
        <template v-if="orderRating !== null">
          <p class="text-sm text-ink-1">
            Ваша оценка: <span class="font-semibold" data-testid="order-rating-value">{{ orderRating }} ★</span>
          </p>
          <p class="text-xs text-ink-3">Спасибо! Отзыв учитывается в оценках точки.</p>
        </template>
        <template v-else>
          <p class="text-sm text-ink-1">Оцените заказ</p>
          <div class="mt-1 flex gap-1">
            <button
              v-for="star in 5"
              :key="star"
              type="button"
              class="px-1 text-2xl leading-none"
              :class="star <= pendingStars ? 'text-amber-400' : 'text-ink-3 hover:text-amber-400'"
              :disabled="ratingBusy"
              :data-testid="`rate-star-${star}`"
              :aria-label="`Оценка ${star} из 5`"
              :aria-pressed="star === pendingStars"
              @click="pendingStars = star"
            >
              ★
            </button>
          </div>
          <label class="mt-2 flex flex-col gap-1 text-sm">
            <span class="font-medium text-ink-2">Комментарий (необязательно)</span>
            <textarea
              v-model="reviewText"
              rows="2"
              maxlength="1000"
              placeholder="Как всё прошло?"
              data-testid="review-text"
              class="rounded-lg border border-line bg-surface px-3 py-2 text-ink-1 outline-none focus:border-brand"
            ></textarea>
          </label>
          <button
            type="button"
            class="btn btn-primary btn-sm mt-2 self-start"
            :disabled="ratingBusy || pendingStars === 0"
            data-testid="review-submit"
            @click="submitRating(pendingStars)"
          >
            {{ ratingBusy ? 'Отправка…' : 'Отправить отзыв' }}
          </button>
        </template>
      </section>
    </article>
  </div>
</template>
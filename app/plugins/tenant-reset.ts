/**
 * P2-2/N4: при смене тенанта сбрасываем tenant-scoped состояние всех
 * доменных сторов — иначе данные старого тенанта видны до загрузки новых.
 * Корзина per-tenant уже isolation'нута (P0-1), админские списки перезагружаются.
 */

import { useTenantStore } from '../stores/tenant';
import { useMenuStore } from '../stores/domain/menu';
import { useAdsStore } from '../stores/domain/ads';
import { useOrdersStore } from '../stores/domain/orders';
import { useQueueStore } from '../stores/domain/queue';
import { useDeliveryStore } from '../stores/domain/delivery';
import { usePaymentsStore } from '../stores/domain/payments';
import { useNotificationsStore } from '../stores/domain/notifications';
import { useAnalyticsStore } from '../stores/domain/analytics';

export default defineNuxtPlugin(() => {
  if (!import.meta.client) return;

  const tenantStore = useTenantStore();
  const menuStore = useMenuStore();
  const adsStore = useAdsStore();
  const ordersStore = useOrdersStore();
  const queueStore = useQueueStore();
  const deliveryStore = useDeliveryStore();
  const paymentsStore = usePaymentsStore();
  const notificationsStore = useNotificationsStore();
  const analyticsStore = useAnalyticsStore();

  let previousSlug = tenantStore.slug;
  watch(
    () => tenantStore.slug,
    (next) => {
      if (next === previousSlug) return;
      previousSlug = next;
      menuStore.reset();
      adsStore.reset();
      ordersStore.reset();
      queueStore.reset();
      deliveryStore.reset();
      paymentsStore.reset();
      notificationsStore.reset();
      analyticsStore.reset();
    },
  );
});

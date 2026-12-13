/** Mock-рекламные кампании, включая слот My Home 3D. */

import type { AdCampaign } from '../../../types/domains/ads';

const now = Date.now();
const days = (d: number) => new Date(now + d * 86_400_000).toISOString();

export const campaigns: AdCampaign[] = [
  {
    id: 'camp-1',
    scope: 'tenant',
    tenantSlug: 'demo-shaurma',
    slot: 'banner',
    status: 'active',
    creative: {
      id: 'cr-ad-1',
      type: 'banner',
      title: 'Комбо «Сытное» — скидка 15%',
      description: 'Шаурма + фри + напиток по выгодной цене',
      imageUrl: null,
      // P3-2: targetUrl обязан вести на существующий роут витрины (был 404).
      targetUrl: '/client/menu/combo-sitny',
      payload: null,
    },
    impressions: 1240,
    clicks: 87,
    startsAt: days(-10),
    endsAt: days(20),
  },
  {
    id: 'camp-2',
    scope: 'tenant',
    tenantSlug: 'demo-shaurma',
    slot: 'popup',
    status: 'active',
    creative: {
      id: 'cr-ad-2',
      type: 'popup',
      title: 'Промокод SHAWARMA10',
      description: '−10% на первый заказ на сайте',
      imageUrl: null,
      // P3-2: роут корзины витрины — /client/cart (было /cart → 404).
      targetUrl: '/client/cart',
      payload: { promoCode: 'SHAWARMA10' },
    },
    impressions: 640,
    clicks: 52,
    startsAt: days(-5),
    endsAt: days(25),
  },
  {
    id: 'camp-3',
    scope: 'tenant',
    tenantSlug: 'demo-shaurma',
    slot: 'promo_teaser',
    status: 'active',
    creative: {
      id: 'cr-ad-3',
      type: 'my_home_3d',
      title: 'My Home 3D',
      description: 'Интерактивное 3D-превью вашего дома с our шаурмой',
      imageUrl: null,
      targetUrl: '/promo/my-home-3d',
      payload: { sceneUrl: null, teaserOnly: true },
    },
    impressions: 310,
    clicks: 41,
    startsAt: days(-3),
    endsAt: days(27),
  },
  {
    id: 'camp-4',
    scope: 'platform',
    tenantSlug: null,
    slot: 'banner',
    status: 'active',
    creative: {
      id: 'cr-ad-4',
      type: 'banner',
      title: 'Откройте шаурмичную с Shawarma Platform',
      description: 'Запуск за 1 день, аналитика и реклама включены',
      imageUrl: null,
      targetUrl: '/tenant-required',
      payload: null,
    },
    impressions: 5200,
    clicks: 190,
    startsAt: days(-30),
    endsAt: days(60),
  },
  {
    id: 'camp-5',
    scope: 'tenant',
    tenantSlug: 'costroma-grill',
    slot: 'banner',
    status: 'paused',
    creative: {
      id: 'cr-ad-5',
      type: 'banner',
      title: 'Открытие: скидка 20%',
      description: 'Мы скоро открываемся!',
      imageUrl: null,
      // P3-2: роут меню витрины — /client/menu (было /menu → 404).
      targetUrl: '/client/menu',
      payload: null,
    },
    impressions: 0,
    clicks: 0,
    startsAt: days(-1),
    endsAt: days(14),
  },
];
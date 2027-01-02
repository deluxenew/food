/** Mock-данные тенантов. */

import type { Tenant } from '../../../types/domains/tenant';

/** Часы по умолчанию — переиспользуются при создании тенанта (tenantRepository.create). */
export const defaultHours: Tenant['hours'] = {
  mon: { open: true, opensAt: '10:00', closesAt: '22:00' },
  tue: { open: true, opensAt: '10:00', closesAt: '22:00' },
  wed: { open: true, opensAt: '10:00', closesAt: '22:00' },
  thu: { open: true, opensAt: '10:00', closesAt: '22:00' },
  fri: { open: true, opensAt: '10:00', closesAt: '23:00' },
  sat: { open: true, opensAt: '10:00', closesAt: '23:00' },
  sun: { open: true, opensAt: '11:00', closesAt: '21:00' },
};

export const tenants: Tenant[] = [
  {
    id: 'tn-1',
    slug: 'demo-shaurma',
    name: 'Демо Шаурма',
    status: 'active',
    subdomain: 'demo',
    branding: {
      logoUrl: null,
      heroImageUrl: null,
      primaryColor: '#c2703d',
      accentColor: '#f4b04a',
      themeMode: 'light',
    },
    hours: defaultHours,
    deliveryZones: [
      {
        id: 'dz-1',
        name: 'Центр',
        deliveryFee: 0,
        minOrderAmount: 30000,
        estimatedMinutes: 30,
        // K1: геометрия зоны доставки — паритет backend-сида DEMO_DELIVERY_ZONE.
        polygon: {
          type: 'Polygon',
          coordinates: [[[37.5, 55.7], [37.62, 55.7], [37.62, 55.78], [37.5, 55.78], [37.5, 55.7]]],
        },
      },
      { id: 'dz-2', name: 'Северный район', deliveryFee: 15000, minOrderAmount: 80000, estimatedMinutes: 45 },
    ],
    pickupAddress: 'ул. Ленина, 10',
    supportEmail: 'help@demo-shaurma.local',
    planId: 'BUSINESS',
    createdAt: '2026-03-01T09:00:00.000Z',
  },
  {
    id: 'tn-2',
    slug: 'costroma-grill',
    name: 'Кострома Гриль',
    status: 'pending',
    subdomain: 'costroma',
    branding: {
      logoUrl: null,
      heroImageUrl: null,
      primaryColor: '#3d6fc2',
      accentColor: '#7fb2f4',
      themeMode: 'light',
    },
    hours: defaultHours,
    deliveryZones: [
      { id: 'dz-3', name: 'Центр Костромы', deliveryFee: 10000, minOrderAmount: 60000, estimatedMinutes: 40 },
    ],
    pickupAddress: 'пр. Ленина, 42',
    supportEmail: 'help@costroma-grill.local',
    planId: 'BASIC',
    createdAt: '2026-10-15T09:00:00.000Z',
  },
];

export function findTenantBySlug(slug: string): Tenant | undefined {
  return tenants.find((tenant) => tenant.slug === slug);
}
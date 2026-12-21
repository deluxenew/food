import { describe, expect, it } from 'vitest';
import {
  emptySettingsForm,
  isValidHexColor,
  isValidTime,
  settingsFormFromTenant,
  settingsPatchFromForm,
  validateSettingsForm,
} from '../../../app/utils/tenant-settings';
import { DAY_KEYS } from '../../../app/utils/dates';
import type { Tenant } from '../../../app/types/domains/tenant';

/**
 * P3-3: чистая логика формы настроек тенанта.
 */
function tenantFixture(): Tenant {
  return {
    id: 'tn-1',
    slug: 'demo-shaurma',
    name: 'Демо',
    status: 'active',
    subdomain: null,
    branding: {
      logoUrl: 'https://cdn/logo.svg',
      heroImageUrl: null,
      primaryColor: '#c2703d',
      accentColor: '#f4b04a',
      themeMode: 'dark',
    },
    hours: {
      mon: { open: true, opensAt: '10:00', closesAt: '22:00' },
      tue: { open: false, opensAt: '10:00', closesAt: '22:00' },
    },
    deliveryZones: [
      { id: 'dz-1', name: 'Центр', deliveryFee: 15_000, minOrderAmount: 50_000, estimatedMinutes: 30 },
    ],
    pickupAddress: 'ул. Ленина, 10',
    supportEmail: 'help@example.local',
    planId: 'BUSINESS',
    createdAt: '2026-01-01T00:00:00.000Z',
  };
}

describe('emptySettingsForm', () => {
  it('создаёт все дни недели с дефолтами', () => {
    const form = emptySettingsForm();
    for (const day of DAY_KEYS) {
      expect(form.hours[day]).toEqual({ open: true, opensAt: '10:00', closesAt: '22:00' });
    }
    expect(form.zones).toEqual([]);
  });
});

describe('settingsFormFromTenant', () => {
  it('копирует брендинг, часы и зоны; рубли отображаются строками', () => {
    const form = settingsFormFromTenant(tenantFixture());
    expect(form.logoUrl).toBe('https://cdn/logo.svg');
    expect(form.themeMode).toBe('dark');
    expect(form.zones[0]).toEqual({
      id: 'dz-1',
      name: 'Центр',
      deliveryFeeRub: '150',
      minOrderRub: '500',
      estimatedMinutes: '30',
    });
  });

  it('добавляет отсутствующие дни и сохраняет лишние ключи', () => {
    const form = settingsFormFromTenant(tenantFixture());
    expect(form.hours['mon']).toEqual({ open: true, opensAt: '10:00', closesAt: '22:00' });
    expect(form.hours['tue']?.open).toBe(false);
    expect(form.hours['sun']).toBeDefined();
  });
});

describe('валидаторы', () => {
  it('isValidHexColor: #rgb и #rrggbb', () => {
    expect(isValidHexColor('#c2703d')).toBe(true);
    expect(isValidHexColor('#abc')).toBe(true);
    expect(isValidHexColor('c2703d')).toBe(false);
    expect(isValidHexColor('#c2703')).toBe(false);
    expect(isValidHexColor('red')).toBe(false);
  });

  it('isValidTime: HH:mm 00:00–23:59', () => {
    expect(isValidTime('00:00')).toBe(true);
    expect(isValidTime('23:59')).toBe(true);
    expect(isValidTime('24:00')).toBe(false);
    expect(isValidTime('10:60')).toBe(false);
    expect(isValidTime('10:00:00')).toBe(false);
  });
});

describe('validateSettingsForm', () => {
  it('валидная форма — без ошибок', () => {
    expect(validateSettingsForm(settingsFormFromTenant(tenantFixture()))).toEqual({});
  });

  it('невалидные цвета — ошибки по полям', () => {
    const form = settingsFormFromTenant(tenantFixture());
    form.primaryColor = 'oops';
    form.accentColor = '';
    const errors = validateSettingsForm(form);
    expect(errors['primaryColor']).toBeTruthy();
    expect(errors['accentColor']).toBeTruthy();
  });

  it('закрытие раньше открытия — ошибка', () => {
    const form = settingsFormFromTenant(tenantFixture());
    form.hours['mon'] = { open: true, opensAt: '22:00', closesAt: '10:00' };
    expect(validateSettingsForm(form)['hours.mon.closesAt']).toBeTruthy();
  });

  it('закрытый день не проверяется по времени', () => {
    const form = settingsFormFromTenant(tenantFixture());
    form.hours['mon'] = { open: false, opensAt: 'bad', closesAt: '' };
    expect(validateSettingsForm(form)).toEqual({});
  });

  it('зона без названия/с отрицательной ценой — ошибки', () => {
    const form = emptySettingsForm();
    form.zones.push({ id: 'z1', name: '', deliveryFeeRub: '-5', minOrderRub: 'abc', estimatedMinutes: '0' });
    const errors = validateSettingsForm(form);
    expect(errors['zones.0.name']).toBeTruthy();
    expect(errors['zones.0.deliveryFee']).toBeTruthy();
    expect(errors['zones.0.minOrder']).toBeTruthy();
    expect(errors['zones.0.minutes']).toBeTruthy();
  });
});

describe('settingsPatchFromForm', () => {
  it('рубли → копейки; пустые строки → null', () => {
    const form = settingsFormFromTenant(tenantFixture());
    form.supportEmail = '';
    form.logoUrl = '  ';
    const patch = settingsPatchFromForm(form);
    expect(patch.deliveryZones[0]?.deliveryFee).toBe(15_000);
    expect(patch.deliveryZones[0]?.minOrderAmount).toBe(50_000);
    expect(patch.supportEmail).toBeNull();
    expect(patch.branding.logoUrl).toBeNull();
    expect(patch.branding.themeMode).toBe('dark');
    expect(patch.pickupAddress).toBe('ул. Ленина, 10');
  });

  it('новая зона без id получает идентификатор; запятая в ценах — копейки', () => {
    const form = emptySettingsForm();
    form.zones.push({ id: '', name: 'Юг', deliveryFeeRub: '100,50', minOrderRub: '300', estimatedMinutes: '45' });
    const patch = settingsPatchFromForm(form);
    expect(patch.deliveryZones[0]?.id.length).toBeGreaterThan(0);
    expect(patch.deliveryZones[0]?.deliveryFee).toBe(10_050);
    expect(patch.deliveryZones[0]?.estimatedMinutes).toBe(45);
  });
});
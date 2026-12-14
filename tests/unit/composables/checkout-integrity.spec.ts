import { describe, expect, it } from 'vitest';
import { validateCartIntegrity } from '../../../app/composables/domain/orders/useCheckout';
import type { CartItem, CartModifier } from '../../../app/types/domains/orders';

const VALID_ITEM: CartItem = {
  lineId: 'line-1',
  productId: 'prod-1',
  name: 'Шаурма',
  slug: 'shawarma',
  quantity: 1,
  unitPrice: 25_000,
  imageUrl: null,
  modifiers: [{ modifierId: 'grp-1', optionId: 'opt-1', name: 'Соус', priceDelta: 0 }],
  note: null,
};

describe('validateCartIntegrity (N9-5): блокировка повреждённых позиций', () => {
  it('целая корзина → ok', () => {
    expect(validateCartIntegrity([VALID_ITEM])).toEqual({ ok: true });
    expect(validateCartIntegrity([])).toEqual({ ok: true });
  });

  it('модификатор без modifierId → ok:false + ошибка с именем позиции', () => {
    // Повреждённые persisted-данные: типа-required обходится только в рантайме.
    const corrupted: CartItem = {
      ...VALID_ITEM,
      modifiers: [{ optionId: 'opt-1', name: 'Соус', priceDelta: 0 } as CartModifier],
    };
    const result = validateCartIntegrity([corrupted]);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toContain('Шаурма');
      expect(result.error).toContain('повреждена');
    }
  });

  it('модификатор без optionId → ok:false', () => {
    const corrupted: CartItem = {
      ...VALID_ITEM,
      modifiers: [{ modifierId: 'grp-1', name: 'Соус', priceDelta: 0 } as CartModifier],
    };
    expect(validateCartIntegrity([corrupted]).ok).toBe(false);
  });
});
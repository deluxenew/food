import { describe, beforeEach, expect, it } from 'vitest';
import { deliveryRepository } from '../../../app/services/mock/repositories/deliveryRepository';
import { resetCourierFixtures } from '../../../app/services/mock/data/couriers';

/**
 * K1: mock-паритет решений владельца (backend `decideCourier`):
 * 422 — reject/block без причины; 409 — недопустимый переход; 404 — нет
 * курьера; `blockedReason` — последняя причина решения; фильтр ?approval=.
 */

async function expectMockError(promise: Promise<unknown>): Promise<Error & { status?: number }> {
  try {
    await promise;
  } catch (error) {
    return error as Error & { status?: number };
  }
  throw new Error('Ожидалась ошибка mock-репозитория');
}

const TENANT = 'demo-shaurma';

describe('deliveryRepository.listCouriers (K1 ?approval=)', () => {
  beforeEach(() => {
    resetCourierFixtures();
  });

  it('без фильтра — все курьеры тенанта', async () => {
    const all = await deliveryRepository.listCouriers(TENANT);
    expect(all.length).toBeGreaterThanOrEqual(4);
    expect(all.every((courier) => courier.tenantSlug === TENANT)).toBe(true);
  });

  it('фильтр pending/blocked возвращает только соответствующие', async () => {
    const pending = await deliveryRepository.listCouriers(TENANT, 'pending');
    expect(pending.length).toBeGreaterThan(0);
    expect(pending.every((courier) => courier.approval === 'pending')).toBe(true);

    const blocked = await deliveryRepository.listCouriers(TENANT, 'blocked');
    expect(blocked.length).toBeGreaterThan(0);
    expect(blocked.every((courier) => courier.approval === 'blocked')).toBe(true);
  });

  it('чужой тенант не виден', async () => {
    const other = await deliveryRepository.listCouriers('costroma-grill');
    expect(other.every((courier) => courier.tenantSlug === 'costroma-grill')).toBe(true);
  });
});

describe('deliveryRepository.decideCourier (K1 mock-паритет)', () => {
  beforeEach(() => {
    resetCourierFixtures();
  });

  it('reject без причины → 422; block без причины → 422', async () => {
    const pending = await deliveryRepository.listCouriers(TENANT, 'pending');
    const id = pending[0]?.id;
    expect(id).toBeTruthy();
    expect((await expectMockError(deliveryRepository.decideCourier(TENANT, id!, 'reject'))).status).toBe(422);
    expect((await expectMockError(deliveryRepository.decideCourier(TENANT, id!, 'block'))).status).toBe(422);
  });

  it('reject заявки с причиной → rejected; повторный reject → 409; причина видна', async () => {
    const pending = await deliveryRepository.listCouriers(TENANT, 'pending');
    const id = pending[0]!.id;
    const rejected = await deliveryRepository.decideCourier(TENANT, id, 'reject', 'Не пришёл на собеседование');
    expect(rejected.approval).toBe('rejected');
    expect(rejected.blockedReason).toBe('Не пришёл на собеседование');

    const error = await expectMockError(deliveryRepository.decideCourier(TENANT, id, 'reject', 'ещё раз'));
    expect(error.status).toBe(409);
  });

  it('approve заявки → approved + approvedAt; повторный approve → 409', async () => {
    const pending = await deliveryRepository.listCouriers(TENANT, 'pending');
    const id = pending[0]!.id;
    const approved = await deliveryRepository.decideCourier(TENANT, id, 'approve');
    expect(approved.approval).toBe('approved');
    expect(approved.approvedAt).toBeTruthy();
    expect(approved.blockedReason).toBeNull();

    expect((await expectMockError(deliveryRepository.decideCourier(TENANT, id, 'approve'))).status).toBe(409);
  });

  it('approve заблокированного → 409; block заблокированного → 409; unblock не-заблокированного → 409', async () => {
    const blocked = await deliveryRepository.listCouriers(TENANT, 'blocked');
    const id = blocked[0]!.id;
    expect((await expectMockError(deliveryRepository.decideCourier(TENANT, id, 'approve'))).status).toBe(409);
    expect((await expectMockError(deliveryRepository.decideCourier(TENANT, id, 'block', 'снова'))).status).toBe(409);

    const approved = await deliveryRepository.listCouriers(TENANT, 'approved');
    expect((await expectMockError(deliveryRepository.decideCourier(TENANT, approved[0]!.id, 'unblock'))).status).toBe(409);
  });

  it('block с причиной → blocked + blockedReason; unblock → approved и причина сброшена', async () => {
    const approved = await deliveryRepository.listCouriers(TENANT, 'approved');
    const id = approved[0]!.id;
    const blocked = await deliveryRepository.decideCourier(TENANT, id, 'block', 'Опоздания');
    expect(blocked.approval).toBe('blocked');
    expect(blocked.blockedReason).toBe('Опоздания');

    const unblocked = await deliveryRepository.decideCourier(TENANT, id, 'unblock');
    expect(unblocked.approval).toBe('approved');
    expect(unblocked.blockedReason).toBeNull();
  });

  it('чужой/несуществующий курьер → MockNotFoundError (backend 404)', async () => {
    const error = await expectMockError(deliveryRepository.decideCourier(TENANT, 'cr-unknown', 'approve'));
    expect(error.name).toBe('MockNotFoundError');
    // Курьер чужого тенанта для нашего тенанта тоже не найден.
    const foreign = await expectMockError(deliveryRepository.decideCourier(TENANT, 'cr-4', 'block', 'x'));
    expect(foreign.name).toBe('MockNotFoundError');
  });
});
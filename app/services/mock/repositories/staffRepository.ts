/**
 * Mock-персонал тенанта (R1.3b): паритет R1.3a — инвайт (роль НЕ OWNER),
 * accept с паролем ≥8 и одноразовым кодом, смена роли, де-/реактивация,
 * защита последнего OWNER и себя. Хранится в sessionStorage (как mock-auth).
 */
import type { StaffInviteResult, StaffMember, StaffRole } from '../../../types/domains/auth';
import { isEmail, isPhone } from '../../../utils/validators';
import { MockNotFoundError, simulateLatency } from '../mockMode';

const STAFF_KEY = 'mock-staff';
const INVITES_KEY = 'mock-staff-invites';

interface MockInvite extends StaffInviteResult {
  identifier: string;
}

const OWNER: StaffMember = {
  id: 'owner-1',
  name: 'Владелец Демо',
  email: 'owner@example.local',
  phone: '+79000000001',
  role: 'TENANT_OWNER',
  isActive: true,
  createdAt: new Date(Date.now() - 90 * 86_400_000).toISOString(),
};

function seed(): StaffMember[] {
  return [
    OWNER,
    {
      id: 'manager-1',
      name: 'Менеджер Демо',
      email: 'manager@example.local',
      phone: '+79000000002',
      role: 'MANAGER',
      isActive: true,
      createdAt: new Date(Date.now() - 60 * 86_400_000).toISOString(),
    },
    {
      id: 'staff-1',
      name: 'Сотрудник Демо',
      email: 'staff@example.local',
      phone: '+79000000003',
      role: 'STAFF',
      isActive: true,
      createdAt: new Date(Date.now() - 30 * 86_400_000).toISOString(),
    },
  ];
}

function readJson<T>(key: string): T[] {
  try {
    const raw = sessionStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T[]) : [];
  } catch {
    return [];
  }
}

function writeJson(key: string, value: unknown[]): void {
  if (typeof sessionStorage === 'undefined') return;
  sessionStorage.setItem(key, JSON.stringify(value));
}

function members(): StaffMember[] {
  const rows = readJson<StaffMember>(STAFF_KEY);
  if (rows.length > 0) return rows;
  const seeded = seed();
  writeJson(STAFF_KEY, seeded);
  return seeded;
}

function guests(): MockInvite[] {
  return readJson<MockInvite>(INVITES_KEY);
}

function mockError(code: string, message: string, status: number): Error {
  const error = new Error(message) as Error & { code: string; status: number };
  error.code = code;
  error.status = status;
  return error;
}

export const staffRepository = {
  async list(_tenantSlug: string): Promise<StaffMember[]> {
    await simulateLatency(50);
    return members().map((item) => ({ ...item }));
  },

  async invite(_tenantSlug: string, input: { email?: string; phone?: string; role: Exclude<StaffRole, 'TENANT_OWNER'> }): Promise<StaffInviteResult> {
    await simulateLatency();
    if (!input.email && !input.phone) {
      throw mockError('VALIDATION_ERROR', 'Укажите email или телефон', 422);
    }
    if (input.email && !isEmail(input.email)) {
      throw mockError('VALIDATION_ERROR', 'Некорректный email', 422);
    }
    if (input.phone && !isPhone(input.phone)) {
      throw mockError('VALIDATION_ERROR', 'Некорректный телефон', 422);
    }
    const identifier = (input.email ?? input.phone ?? '').trim().toLowerCase();
    if (members().some((m) => (m.email ?? '').toLowerCase() === identifier || m.phone === identifier)) {
      throw mockError('CONFLICT', 'Контакт уже зарегистрирован', 409);
    }
    if (guests().some((g) => g.identifier === identifier && g.expiresAt > new Date().toISOString())) {
      throw mockError('CONFLICT', 'Для этого контакта уже есть активный инвайт', 409);
    }
    const result: MockInvite = {
      code: `mock-invite-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`,
      role: input.role,
      expiresAt: new Date(Date.now() + 7 * 86_400_000).toISOString(),
      identifier,
    };
    const invites = guests();
    invites.push(result);
    writeJson(INVITES_KEY, invites);
    return { code: result.code, role: result.role, expiresAt: result.expiresAt };
  },

  async accept(code: string, name: string, password: string, tenantSlug?: string): Promise<StaffMember> {
    await simulateLatency();
    if (password.length < 8) throw mockError('VALIDATION_ERROR', 'Пароль минимум 8 символов', 422);
    const invites = guests();
    const invite = invites.find((item) => item.code === code);
    if (!invite || invite.expiresAt <= new Date().toISOString()) {
      throw mockError('VALIDATION_ERROR', 'Инвайт недействителен или истёк', 422);
    }
    invites.splice(invites.indexOf(invite), 1);
    writeJson(INVITES_KEY, invites);

    const rows = members();
    const [email, phone] = invite.identifier.includes('@')
      ? [invite.identifier, '']
      : ['', invite.identifier];
    const created: StaffMember = {
      id: `staff-${Date.now().toString(36)}`,
      name: name.trim() || 'Сотрудник',
      email: email || null,
      phone: phone || null,
      role: invite.role,
      isActive: true,
      createdAt: new Date().toISOString(),
    };
    rows.push(created);
    writeJson(STAFF_KEY, rows);
    return { ...created, ...(tenantSlug ? {} : {}) };
  },

  async changeRole(_tenantSlug: string, id: string, role: StaffRole): Promise<StaffMember> {
    await simulateLatency();
    if (role === 'TENANT_OWNER') {
      throw mockError('VALIDATION_ERROR', 'Роль владельца не выдаётся', 422);
    }
    const rows = members();
    const target = rows.find((item) => item.id === id);
    if (!target) throw new MockNotFoundError(`staff:${id}`);
    if (target.role === 'TENANT_OWNER' && rows.filter((m) => m.role === 'TENANT_OWNER' && m.isActive).length <= 1) {
      throw mockError('CONFLICT', 'Нельзя понизить последнего владельца точки', 409);
    }
    target.role = role;
    writeJson(STAFF_KEY, rows);
    return { ...target };
  },

  async setActive(_tenantSlug: string, id: string, active: boolean): Promise<StaffMember> {
    await simulateLatency();
    const rows = members();
    const target = rows.find((item) => item.id === id);
    if (!target) throw new MockNotFoundError(`staff:${id}`);
    if (!active) {
      if (target.id === 'owner-1') throw mockError('CONFLICT', 'Нельзя деактивировать себя или последнего владельца', 409);
      if (target.role === 'TENANT_OWNER' && rows.filter((m) => m.role === 'TENANT_OWNER' && m.isActive).length <= 1) {
        throw mockError('CONFLICT', 'Нельзя деактивировать последнего владельца точки', 409);
      }
    }
    target.isActive = active;
    writeJson(STAFF_KEY, rows);
    return { ...target };
  },
};

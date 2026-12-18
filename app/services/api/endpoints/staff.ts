/**
 * Staff API (R1.3b): управление персоналом тенанта + принятие инвайта.
 * Real: /tenant/staff/* (backend R1.3a); mock: staffRepository (sessionStorage).
 */
import { apiFetch } from '../http';
import { isMockMode } from '../../mock/mockMode';
import { staffRepository } from '../../mock/repositories/staffRepository';
import type { StaffInviteResult, StaffMember, StaffRole } from '../../../types/domains/auth';

export const staffApi = {
  async list(tenantSlug: string): Promise<StaffMember[]> {
    if (isMockMode()) return staffRepository.list(tenantSlug);
    return apiFetch<StaffMember[]>('/tenant/staff', { tenantSlug });
  },

  async invite(tenantSlug: string, input: { email?: string; phone?: string; role: Exclude<StaffRole, 'TENANT_OWNER'> }): Promise<StaffInviteResult> {
    if (isMockMode()) return staffRepository.invite(tenantSlug, input);
    const payload = await apiFetch<StaffInviteResult>('/tenant/staff/invite', {
      tenantSlug,
      method: 'POST',
      body: { ...input },
    });
    return payload;
  },

  async accept(code: string, name: string, password: string, tenantSlug?: string): Promise<StaffMember> {
    if (isMockMode()) return staffRepository.accept(code, name, password, tenantSlug);
    return apiFetch<StaffMember>('/tenant/staff/accept', {
      tenantSlug,
      method: 'POST',
      body: { code, name, password },
    });
  },

  async changeRole(tenantSlug: string, id: string, role: StaffRole): Promise<StaffMember> {
    if (isMockMode()) return staffRepository.changeRole(tenantSlug, id, role);
    return apiFetch<StaffMember>(`/tenant/staff/${encodeURIComponent(id)}/role`, {
      tenantSlug,
      method: 'PATCH',
      body: { role },
    });
  },

  async setActive(tenantSlug: string, id: string, active: boolean): Promise<StaffMember> {
    if (isMockMode()) return staffRepository.setActive(tenantSlug, id, active);
    return apiFetch<StaffMember>(
      `/tenant/staff/${encodeURIComponent(id)}/${active ? 'reactivate' : 'deactivate'}`,
      { tenantSlug, method: 'POST' },
    );
  },
};

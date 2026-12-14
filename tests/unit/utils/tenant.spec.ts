import { describe, expect, it } from 'vitest';
import {
  isValidTenantSlug,
  resolveTenantSlug,
  subdomainFromHostname,
} from '../../../app/utils/tenant';

describe('subdomainFromHostname', () => {
  it('достает subdomain из hostname', () => {
    expect(subdomainFromHostname('demo-shaurma.shawarma.example.com')).toBe('demo-shaurma');
    expect(subdomainFromHostname('Demo-Shaurma.EXAMPLE.com')).toBe('demo-shaurma');
  });

  it('localhost, IP и domain.tld — без subdomain', () => {
    expect(subdomainFromHostname('localhost')).toBeNull();
    expect(subdomainFromHostname('localhost:3000')).toBeNull();
    expect(subdomainFromHostname('127.0.0.1')).toBeNull();
    expect(subdomainFromHostname('example.com')).toBeNull();
  });

  it('зарезервированные поддомены отбрасываются', () => {
    expect(subdomainFromHostname('admin.example.com')).toBeNull();
    expect(subdomainFromHostname('www.example.com')).toBeNull();
    expect(subdomainFromHostname('api.example.com')).toBeNull();
  });
});

describe('resolveTenantSlug', () => {
  it('приоритет: subdomain важнее query', () => {
    expect(
      resolveTenantSlug({
        hostname: 'costroma-grill.example.com',
        query: { tenant: 'demo-shaurma' },
        defaultTenantSlug: 'demo-shaurma',
      }),
    ).toBe('costroma-grill');
  });

  it('query важнее default', () => {
    expect(
      resolveTenantSlug({
        hostname: 'localhost',
        query: { tenant: 'costroma-grill' },
        defaultTenantSlug: 'demo-shaurma',
      }),
    ).toBe('costroma-grill');
  });

  it('принимает query как строку, URLSearchParams и объект', () => {
    expect(resolveTenantSlug({ hostname: 'localhost', query: 'tenant=costroma-grill' })).toBe('costroma-grill');
    expect(resolveTenantSlug({ hostname: 'localhost', query: new URLSearchParams('tenant=costroma-grill') })).toBe('costroma-grill');
    expect(resolveTenantSlug({ hostname: 'localhost', query: { tenant: 'costroma-grill' } })).toBe('costroma-grill');
  });

  it('пустой query и default → null', () => {
    expect(resolveTenantSlug({ hostname: 'localhost', query: { tenant: '  ' } })).toBeNull();
    expect(resolveTenantSlug({ hostname: 'localhost' })).toBeNull();
    expect(resolveTenantSlug({ hostname: 'localhost', defaultTenantSlug: '  ' })).toBeNull();
  });

  it('default подтягивается из env-настройки', () => {
    expect(resolveTenantSlug({ hostname: 'localhost', defaultTenantSlug: 'demo-shaurma' })).toBe('demo-shaurma');
  });

  it('тенант авторизованного пользователя важнее default', () => {
    expect(
      resolveTenantSlug({
        hostname: 'localhost',
        defaultTenantSlug: 'demo-shaurma',
        authenticatedTenantSlug: 'my-grill',
      }),
    ).toBe('my-grill');
  });

  it('query важнее тенанта авторизованного пользователя', () => {
    expect(
      resolveTenantSlug({
        hostname: 'localhost',
        query: { tenant: 'costroma-grill' },
        defaultTenantSlug: 'demo-shaurma',
        authenticatedTenantSlug: 'my-grill',
      }),
    ).toBe('costroma-grill');
  });

  it('subdomain важнее тенанта авторизованного пользователя', () => {
    expect(
      resolveTenantSlug({
        hostname: 'costroma-grill.example.com',
        defaultTenantSlug: 'demo-shaurma',
        authenticatedTenantSlug: 'my-grill',
      }),
    ).toBe('costroma-grill');
  });

  it('пустой authenticatedTenantSlug игнорируется', () => {
    expect(
      resolveTenantSlug({ hostname: 'localhost', defaultTenantSlug: 'demo-shaurma', authenticatedTenantSlug: '  ' }),
    ).toBe('demo-shaurma');
  });
});

describe('resolveTenantSlug — зона admin (изоляция чужой админки)', () => {
  it('в admin-зоне сессионный тенант важнее ?tenant=', () => {
    expect(
      resolveTenantSlug({
        hostname: 'localhost',
        query: { tenant: 'costroma-grill' },
        defaultTenantSlug: 'demo-shaurma',
        authenticatedTenantSlug: 'demo-shaurma',
        area: 'admin',
      }),
    ).toBe('demo-shaurma');
  });

  it('в admin-зоне гость (без сессии) может использовать ?tenant=', () => {
    expect(
      resolveTenantSlug({
        hostname: 'localhost',
        query: { tenant: 'costroma-grill' },
        defaultTenantSlug: 'demo-shaurma',
        authenticatedTenantSlug: null,
        area: 'admin',
      }),
    ).toBe('costroma-grill');
  });

  it('subdomain остаётся главным и в admin-зоне', () => {
    expect(
      resolveTenantSlug({
        hostname: 'costroma-grill.example.com',
        query: { tenant: 'demo-shaurma' },
        authenticatedTenantSlug: 'demo-shaurma',
        area: 'admin',
      }),
    ).toBe('costroma-grill');
  });

  it('admin без query и сессии — default из env', () => {
    expect(
      resolveTenantSlug({
        hostname: 'localhost',
        defaultTenantSlug: 'demo-shaurma',
        authenticatedTenantSlug: null,
        area: 'admin',
      }),
    ).toBe('demo-shaurma');
  });

  it('client-зона по умолчанию: query важнее сессии (поведение не изменилось)', () => {
    expect(
      resolveTenantSlug({
        hostname: 'localhost',
        query: { tenant: 'costroma-grill' },
        authenticatedTenantSlug: 'demo-shaurma',
      }),
    ).toBe('costroma-grill');
  });
});

describe('resolveTenantSlug — cookie sp_tenant_slug (N5)', () => {
  it('client: cookie важнее сессионного тенанта', () => {
    expect(
      resolveTenantSlug({
        hostname: 'localhost',
        cookieTenantSlug: 'costroma-grill',
        authenticatedTenantSlug: 'demo-shaurma',
        defaultTenantSlug: 'other',
      }),
    ).toBe('costroma-grill');
  });

  it('client: ?tenant= важнее cookie', () => {
    expect(
      resolveTenantSlug({
        hostname: 'localhost',
        query: { tenant: 'demo-shaurma' },
        cookieTenantSlug: 'costroma-grill',
        defaultTenantSlug: 'other',
      }),
    ).toBe('demo-shaurma');
  });

  it('client: subdomain важнее cookie', () => {
    expect(
      resolveTenantSlug({
        hostname: 'demo.example.com',
        cookieTenantSlug: 'costroma-grill',
        defaultTenantSlug: 'other',
      }),
    ).toBe('demo');
  });

  it('client: невалидный cookie отбрасывается — переход к сессии', () => {
    expect(
      resolveTenantSlug({
        hostname: 'localhost',
        cookieTenantSlug: 'DEMO',
        authenticatedTenantSlug: 'my-grill',
        defaultTenantSlug: 'demo-shaurma',
      }),
    ).toBe('my-grill');
  });

  it('client: cookie важнее env-default', () => {
    expect(
      resolveTenantSlug({
        hostname: 'localhost',
        cookieTenantSlug: 'costroma-grill',
        defaultTenantSlug: 'demo-shaurma',
      }),
    ).toBe('costroma-grill');
  });

  it('admin: сессионный тенант важнее cookie', () => {
    expect(
      resolveTenantSlug({
        hostname: 'localhost',
        cookieTenantSlug: 'costroma-grill',
        authenticatedTenantSlug: 'demo-shaurma',
        defaultTenantSlug: 'other',
        area: 'admin',
      }),
    ).toBe('demo-shaurma');
  });

  it('admin: ?tenant= гостя важнее cookie', () => {
    expect(
      resolveTenantSlug({
        hostname: 'localhost',
        query: { tenant: 'demo-shaurma' },
        cookieTenantSlug: 'costroma-grill',
        authenticatedTenantSlug: null,
        defaultTenantSlug: 'other',
        area: 'admin',
      }),
    ).toBe('demo-shaurma');
  });

  it('admin: cookie важнее env-default (когда нет сессии и query)', () => {
    expect(
      resolveTenantSlug({
        hostname: 'localhost',
        cookieTenantSlug: 'costroma-grill',
        authenticatedTenantSlug: null,
        defaultTenantSlug: 'demo-shaurma',
        area: 'admin',
      }),
    ).toBe('costroma-grill');
  });
});

describe('isValidTenantSlug', () => {
  it('валидные slug', () => {
    expect(isValidTenantSlug('demo-shaurma')).toBe(true);
    expect(isValidTenantSlug('costroma-grill')).toBe(true);
    expect(isValidTenantSlug('ab')).toBe(true);
    expect(isValidTenantSlug('a'.padEnd(63, 'a'))).toBe(true);
  });

  it('невалидные slug', () => {
    expect(isValidTenantSlug('-demo')).toBe(false);
    expect(isValidTenantSlug('demo-')).toBe(false);
    expect(isValidTenantSlug('DEMO')).toBe(false);
    expect(isValidTenantSlug('a')).toBe(false);
    expect(isValidTenantSlug('demo_shaurma')).toBe(false);
    expect(isValidTenantSlug('-x-')).toBe(false);
    expect(isValidTenantSlug('x\ny')).toBe(false);
    expect(isValidTenantSlug('X_Y')).toBe(false);
    expect(isValidTenantSlug('a'.padEnd(64, 'a'))).toBe(false);
  });
});

describe('resolveTenantSlug — отбрасывание невалидных кандидатов', () => {
  it('query с мусором игнорируется, берётся default', () => {
    expect(
      resolveTenantSlug({
        hostname: 'localhost',
        query: { tenant: 'x\ny' },
        defaultTenantSlug: 'demo-shaurma',
      }),
    ).toBe('demo-shaurma');
  });

  it('сессионный slug с мусором игнорируется в admin-зоне', () => {
    expect(
      resolveTenantSlug({
        hostname: 'localhost',
        authenticatedTenantSlug: 'DEMO',
        defaultTenantSlug: 'demo-shaurma',
        area: 'admin',
      }),
    ).toBe('demo-shaurma');
  });
});
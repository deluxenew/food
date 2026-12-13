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

describe('isValidTenantSlug', () => {
  it('валидные slug', () => {
    expect(isValidTenantSlug('demo-shaurma')).toBe(true);
    expect(isValidTenantSlug('costroma-grill')).toBe(true);
  });

  it('невалидные slug', () => {
    expect(isValidTenantSlug('-demo')).toBe(false);
    expect(isValidTenantSlug('demo-')).toBe(false);
    expect(isValidTenantSlug('DEMO')).toBe(false);
    expect(isValidTenantSlug('a')).toBe(false);
    expect(isValidTenantSlug('demo_shaurma')).toBe(false);
  });
});
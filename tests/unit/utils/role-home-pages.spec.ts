import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Контрактная проводка: каждая ролевая страница входа должна брать
 * послевходовой маршрут из единого контракта (webHomeForBackendRole),
 * а не хардкодить `redirect-on-success="/..."`.
 *
 * Это защита от регрессии «страница забыта при смене контракта»:
 * чистый маппинг ролей проверяет role-home-contract.spec.ts, а здесь —
 * фактическая привязка SFC-страниц к нему.
 */

const PAGES = [
  { file: 'app/pages/admin/login/owner.vue', role: 'TENANT_OWNER' },
  { file: 'app/pages/admin/login/manager.vue', role: 'MANAGER' },
  { file: 'app/pages/admin/login/staff.vue', role: 'STAFF' },
  { file: 'app/pages/admin/login/index.vue', role: 'MANAGER' },
  { file: 'app/pages/courier/login.vue', role: 'COURIER' },
  { file: 'app/pages/platform/login.vue', role: 'SUPER_ADMIN' },
  { file: 'app/pages/client/login.vue', role: 'CUSTOMER' },
] as const;

function readPage(relative: string): string {
  return readFileSync(resolve(process.cwd(), relative), 'utf8');
}

describe('ролевые страницы входа привязаны к контракту домов', () => {
  it.each(PAGES)('$file использует webHomeForBackendRole($role)', ({ file, role }) => {
    const source = readPage(file);
    expect(source).toContain(`webHomeForBackendRole('${role}')`);
    // Динамическая привязка через homePath.
    expect(source).toMatch(/:redirect-on-success="homePath"/);
  });

  it.each(PAGES)('$file не содержит захардкоженного статического redirect', ({ file }) => {
    const source = readPage(file);
    // Статический атрибут redirect-on-success="/..." запрещён;
    // разрешён только динамический :redirect-on-success.
    expect(source).not.toMatch(/(?<!:)redirect-on-success="\/[^"]*"/);
  });

  it('все 7 страниц существуют и читаемы', () => {
    for (const { file } of PAGES) {
      expect(() => readPage(file)).not.toThrow();
    }
  });
});

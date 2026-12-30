import { defineEntity, MikroORM, p } from '@mikro-orm/sqlite';
import { Migrator } from '@mikro-orm/migrations';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';

const Foo = defineEntity({
  name: 'Foo',
  properties: {
    id: p.integer().primary(),
  },
});

const migrationsPath = process.cwd() + '/temp/migrations-rollup-dollar-signs';

function migration(name: string, up: string, down: string): string {
  return [
    `import { Migration } from '@mikro-orm/migrations';`,
    ``,
    `export class ${name} extends Migration {`,
    ``,
    `  override up(): void | Promise<void> {`,
    `    ${up}`,
    `  }`,
    ``,
    `  override down(): void | Promise<void> {`,
    `    ${down}`,
    `  }`,
    ``,
    `}`,
    ``,
  ].join('\n');
}

describe('migration rollup', () => {
  let orm: MikroORM;

  beforeAll(async () => {
    await rm(migrationsPath, { recursive: true, force: true });
    await mkdir(migrationsPath, { recursive: true });
    orm = await MikroORM.init({
      entities: [Foo],
      dbName: ':memory:',
      extensions: [Migrator],
      migrations: { path: migrationsPath, snapshot: false, silent: true },
    });
  });

  afterAll(async () => {
    await orm.close(true);
    await rm(migrationsPath, { recursive: true, force: true });
  });

  test('copies `$` sequences in migration bodies as they are', async () => {
    // `$$` is how PostgreSQL quotes function bodies, `$'` appears in a string literal like `'$'`
    const up1 =
      'this.addSql(`create function touch() returns trigger as $$ begin new.updated_at = now(); return new; end; $$ language plpgsql`);';
    const down1 = "this.addSql('drop function touch()');";
    const up2 = 'this.addSql("alter table price alter column currency set default \'$\'");';
    const down2 = 'this.addSql("alter table price alter column currency set default \'US$\'");';

    await writeFile(`${migrationsPath}/Migration20200101000000.ts`, migration('Migration20200101000000', up1, down1));
    await writeFile(`${migrationsPath}/Migration20200102000000.ts`, migration('Migration20200102000000', up2, down2));

    const storage = orm.migrator.getStorage();
    await storage.logMigration({ name: 'Migration20200101000000' });
    await storage.logMigration({ name: 'Migration20200102000000' });

    const result = await orm.migrator.rollup();

    expect(result.code).toContain(`    ${up1}\n`);
    expect(result.code).toContain(`    ${down1}\n`);
    expect(result.code).toContain(`    ${up2}\n`);
    expect(result.code).toContain(`    ${down2}\n`);
    expect(result.code.match(/export class/g)).toHaveLength(1);
    await expect(readFile(`${migrationsPath}/${result.fileName}`, 'utf8')).resolves.toBe(result.code);
  });
});

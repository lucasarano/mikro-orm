import { rm } from 'node:fs/promises';
import { MikroORM } from '@mikro-orm/sqlite';
import { TsMorphMetadataProvider } from '@mikro-orm/reflection';
import { BeforeCreate, Entity, PrimaryKey, Property } from '@mikro-orm/decorators/es';
import { TEMP_DIR } from '../../../helpers.js';

@Entity()
class HookCacheEntity {
  @PrimaryKey()
  id!: number;

  @Property()
  name!: string;

  @Property({ nullable: true })
  slug?: string;

  // ES decorators register the hook as a function, not as a method name
  @BeforeCreate()
  setSlug() {
    this.slug = this.name.toLowerCase();
  }
}

const cacheDir = TEMP_DIR + '/es-hooks-metadata-cache';

beforeAll(() => rm(cacheDir, { recursive: true, force: true }));
afterAll(() => rm(cacheDir, { recursive: true, force: true }));

test('lifecycle hooks of ES decorators work when the metadata is loaded from cache', async () => {
  // the first init writes the metadata cache, the second one reads from it
  for (const cached of [false, true]) {
    const orm = await MikroORM.init({
      entities: [HookCacheEntity],
      dbName: ':memory:',
      metadataProvider: TsMorphMetadataProvider,
      metadataCache: { enabled: true, options: { cacheDir } },
    });
    await orm.schema.create();

    const meta = orm.getMetadata().get(HookCacheEntity);
    expect(meta.hooks.beforeCreate).toEqual([expect.any(Function)]);

    const entity = orm.em.create(HookCacheEntity, { name: 'Foo' });
    await orm.em.flush();
    expect(entity.slug, cached ? 'cached' : 'fresh').toBe('foo');

    await orm.close(true);
  }
});

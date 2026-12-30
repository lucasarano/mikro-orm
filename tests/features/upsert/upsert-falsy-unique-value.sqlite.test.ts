import { defineEntity, MikroORM, p } from '@mikro-orm/sqlite';

// a unique value like `0` or `''` identifies the row just like any other non-null value
const Item = defineEntity({
  name: 'Item',
  properties: {
    id: p.integer().primary().autoincrement(),
    code: p.integer().unique().nullable(),
    slug: p.string().unique().nullable(),
    name: p.string(),
  },
});

let orm: MikroORM;

beforeAll(async () => {
  orm = await MikroORM.init({ entities: [Item], dbName: ':memory:' });
  await orm.schema.create();
});

beforeEach(() => orm.schema.clear());
afterEach(() => vi.restoreAllMocks());
afterAll(() => orm.close(true));

describe.each([true, false])('returning: %s', returning => {
  test('upserts by a unique value of 0', async () => {
    vi.spyOn(orm.em.getPlatform(), 'usesReturningStatement').mockReturnValue(returning);
    await orm.em.fork().insert(Item, { code: 0, slug: 'zero', name: 'old' });
    await orm.em.fork().insert(Item, { code: 1, slug: 'one', name: 'other' });

    const item = await orm.em.fork().upsert(Item, { code: 0, name: 'new' });

    const all = await orm.em.fork().find(Item, {}, { orderBy: { id: 'asc' } });
    expect(all.map(e => [e.code, e.slug, e.name])).toEqual([
      [0, 'zero', 'new'],
      [1, 'one', 'other'],
    ]);
    expect([item.id, item.code, item.slug, item.name]).toEqual([all[0].id, 0, 'zero', 'new']);
  });

  test('upserts many by a unique value of 0', async () => {
    vi.spyOn(orm.em.getPlatform(), 'usesReturningStatement').mockReturnValue(returning);
    await orm.em.fork().insert(Item, { code: 0, slug: 'zero', name: 'old' });

    const items = await orm.em.fork().upsertMany(Item, [
      { code: 0, name: 'new' },
      { code: 1, name: 'one' },
    ]);

    const all = await orm.em.fork().find(Item, {}, { orderBy: { id: 'asc' } });
    expect(all.map(e => [e.code, e.slug, e.name])).toEqual([
      [0, 'zero', 'new'],
      [1, null, 'one'],
    ]);
    expect(items.map(e => [e.id, e.code, e.name])).toEqual(all.map(e => [e.id, e.code, e.name]));
  });

  test('upserts by an empty string when an earlier unique property is missing', async () => {
    vi.spyOn(orm.em.getPlatform(), 'usesReturningStatement').mockReturnValue(returning);
    await orm.em.fork().insert(Item, { code: 5, slug: '', name: 'old' });

    const item = await orm.em.fork().upsert(Item, { slug: '', name: 'new' });

    const all = await orm.em.fork().find(Item, {});
    expect(all.map(e => [e.code, e.slug, e.name])).toEqual([[5, '', 'new']]);
    expect([item.id, item.code, item.name]).toEqual([all[0].id, 5, 'new']);
  });
});

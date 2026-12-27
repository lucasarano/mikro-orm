import { MikroORM } from '@mikro-orm/sqlite';
import { Entity, ManyToOne, PrimaryKey, Property, ReflectMetadataProvider } from '@mikro-orm/decorators/legacy';

@Entity()
class Author {
  @PrimaryKey()
  id!: number;

  @Property()
  name!: string;

  @ManyToOne(() => Book, { nullable: true })
  favoriteBook?: Book | null;
}

@Entity()
class Book {
  @PrimaryKey()
  id!: number;

  @Property()
  title!: string;

  // the required relation is declared before the nullable one pointing to the same entity
  @ManyToOne(() => Author)
  author!: Author;

  @ManyToOne(() => Author, { nullable: true })
  editor?: Author | null;
}

let orm: MikroORM;

beforeAll(async () => {
  orm = await MikroORM.init({
    entities: [Author, Book],
    dbName: ':memory:',
    metadataProvider: ReflectMetadataProvider,
  });
  await orm.schema.create();
});

afterAll(() => orm.close(true));

test('a nullable relation does not change the insert order required by another relation to the same entity', async () => {
  const em = orm.em.fork();
  const author = em.create(Author, { name: 'a1' });
  const book = em.create(Book, { title: 'b1', author });
  author.favoriteBook = book;
  await em.flush();

  const loaded = await orm.em.fork().findOneOrFail(Author, author.id, { populate: ['favoriteBook'] });
  expect(loaded.favoriteBook?.title).toBe('b1');
});

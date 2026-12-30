import { Entity, PrimaryKey, Property } from '@mikro-orm/decorators/legacy';
import { MikroORM, wrap } from '@mikro-orm/sqlite';

@Entity()
class User {
  @PrimaryKey({ type: 'integer' })
  id!: number;

  @Property({ type: 'string' })
  firstName!: string;

  @Property({ type: 'string' })
  lastName!: string;

  @Property({ type: 'string', persist: false })
  get fullName() {
    return `${this.firstName} ${this.lastName}`;
  }
}

let orm: MikroORM;

beforeAll(async () => {
  orm = await MikroORM.init({
    dbName: ':memory:',
    entities: [User],
  });
  await orm.schema.create();
});

afterAll(() => orm.close(true));

test('toObject and toJSON leave out ignored getter properties', async () => {
  const user = new User();
  user.id = 1;
  user.firstName = 'Jon';
  user.lastName = 'Snow';
  await orm.em.persist(user).flush();

  expect(wrap(user).toObject()).toEqual({ id: 1, firstName: 'Jon', lastName: 'Snow', fullName: 'Jon Snow' });
  expect(wrap(user).toObject(['fullName'])).toEqual({ id: 1, firstName: 'Jon', lastName: 'Snow' });
  expect(wrap(user).toObject(['lastName'])).toEqual({ id: 1, firstName: 'Jon', fullName: 'Jon Snow' });
  expect(wrap(user).toJSON(['fullName', 'lastName'])).toEqual({ id: 1, firstName: 'Jon' });
});

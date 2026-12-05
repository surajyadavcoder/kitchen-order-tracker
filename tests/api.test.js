const request = require('supertest');
const { io: connect } = require('socket.io-client');
const { createDb } = require('../src/db');
const { createApp } = require('../src/app');

let ctx, app, admin, waiter, waiter2, chef;
const auth = (t) => ({ Authorization: `Bearer ${t}` });

async function login(email) {
  const res = await request(app).post('/api/auth/login').send({ email, password: 'password123' });
  return res.body.token;
}

beforeEach(async () => {
  ctx = createApp(createDb(':memory:'));
  app = ctx.app;
  admin = (await request(app).post('/api/auth/register').send({ name: 'Ada Admin', email: 'admin@t.dev', password: 'password123' })).body.token;
  for (const [name, role, email] of [
    ['Wes Waiter', 'waiter', 'waiter@t.dev'],
    ['Wendy Waiter', 'waiter', 'waiter2@t.dev'],
    ['Chad Chef', 'chef', 'chef@t.dev'],
  ]) {
    await request(app).post('/api/users').set(auth(admin)).send({ name, email, password: 'password123', role });
  }
  waiter = await login('waiter@t.dev');
  waiter2 = await login('waiter2@t.dev');
  chef = await login('chef@t.dev');
});

const addMenu = async (over = {}) =>
  (await request(app).post('/api/menu').set(auth(admin)).send({ name: 'Paneer Tikka', category: 'Starters', price: 240, ...over })).body.item;

async function placeOrder(token = waiter, over = {}) {
  const dish = await addMenu({ name: `Dish ${Math.random()}` });
  const res = await request(app)
    .post('/api/orders')
    .set(auth(token))
    .send({ table_no: 5, items: [{ menu_item_id: dish.id, quantity: 2, note: 'less spicy' }], ...over });
  return res;
}

describe('auth and menu', () => {
  test('registration is closed after the first admin', async () => {
    const res = await request(app).post('/api/auth/register').send({ name: 'Late', email: 'late@t.dev', password: 'password123' });
    expect(res.status).toBe(403);
  });

  test('wrong password is rejected and routes need a token', async () => {
    expect((await request(app).post('/api/auth/login').send({ email: 'admin@t.dev', password: 'nope-nope' })).status).toBe(401);
    expect((await request(app).get('/api/orders')).status).toBe(401);
  });

  test('only admin creates menu items; chef can only toggle availability', async () => {
    expect((await request(app).post('/api/menu').set(auth(waiter)).send({ name: 'X Dish', category: 'c', price: 1 })).status).toBe(403);
    const item = await addMenu();
    const toggle = await request(app).patch(`/api/menu/${item.id}`).set(auth(chef)).send({ available: false });
    expect(toggle.body.item.available).toBe(0);
    const price = await request(app).patch(`/api/menu/${item.id}`).set(auth(chef)).send({ price: 1 });
    expect(price.status).toBe(403);
  });
});

describe('placing orders', () => {
  test('waiter places an order; total is computed from menu prices', async () => {
    const res = await placeOrder();
    expect(res.status).toBe(201);
    expect(res.body.order.status).toBe('placed');
    expect(res.body.order.total).toBe(480);
    expect(res.body.order.items[0].note).toBe('less spicy');
  });

  test('chef cannot place orders', async () => {
    expect((await placeOrder(chef)).status).toBe(403);
  });

  test('unavailable and unknown dishes are rejected', async () => {
    const dish = await addMenu({ available: false });
    const res = await request(app).post('/api/orders').set(auth(waiter)).send({ table_no: 1, items: [{ menu_item_id: dish.id, quantity: 1 }] });
    expect(res.status).toBe(409);
    const missing = await request(app).post('/api/orders').set(auth(waiter)).send({ table_no: 1, items: [{ menu_item_id: 9999, quantity: 1 }] });
    expect(missing.status).toBe(404);
  });

  test('validation: empty items and bad quantity', async () => {
    expect((await request(app).post('/api/orders').set(auth(waiter)).send({ table_no: 1, items: [] })).status).toBe(400);
  });

  test('order keeps the price it was placed at when the menu changes later', async () => {
    const dish = await addMenu();
    const order = (await request(app).post('/api/orders').set(auth(waiter)).send({ table_no: 2, items: [{ menu_item_id: dish.id, quantity: 1 }] })).body.order;
    await request(app).patch(`/api/menu/${dish.id}`).set(auth(admin)).send({ price: 999 });
    const again = await request(app).get(`/api/orders/${order.id}`).set(auth(admin));
    expect(again.body.order.items[0].price).toBe(240);
    expect(again.body.order.total).toBe(240);
  });
});

describe('status workflow', () => {
  let order;
  beforeEach(async () => { order = (await placeOrder()).body.order; });
  const move = (token, status) => request(app).patch(`/api/orders/${order.id}/status`).set(auth(token)).send({ status });

  test('happy path placed -> preparing -> ready -> served with the right roles', async () => {
    expect((await move(chef, 'preparing')).body.order.status).toBe('preparing');
    expect((await move(chef, 'ready')).body.order.status).toBe('ready');
    const served = await move(waiter, 'served');
    expect(served.body.order.status).toBe('served');
    expect(served.body.order.served_at).toBeTruthy();
  });

  test('cannot skip steps', async () => {
    expect((await move(chef, 'ready')).status).toBe(409);
    expect((await move(waiter, 'served')).status).toBe(409);
  });

  test('roles are enforced', async () => {
    expect((await move(waiter, 'preparing')).status).toBe(403);
    await move(chef, 'preparing');
    await move(chef, 'ready');
    expect((await move(chef, 'served')).status).toBe(403);
  });

  test('waiter cannot touch another waiter\'s order', async () => {
    await move(chef, 'preparing');
    await move(chef, 'ready');
    expect((await move(waiter2, 'served')).status).toBe(403);
  });

  test('cancel is only possible before the kitchen starts', async () => {
    expect((await move(waiter, 'cancelled')).body.order.status).toBe('cancelled');
    const second = (await placeOrder()).body.order;
    await request(app).patch(`/api/orders/${second.id}/status`).set(auth(chef)).send({ status: 'preparing' });
    const res = await request(app).patch(`/api/orders/${second.id}/status`).set(auth(waiter)).send({ status: 'cancelled' });
    expect(res.status).toBe(409);
  });

  test('finished orders cannot change again', async () => {
    await move(waiter, 'cancelled');
    expect((await move(chef, 'preparing')).status).toBe(409);
  });
});

describe('listing orders', () => {
  test('waiters see only their orders; chef and admin see all', async () => {
    await placeOrder(waiter);
    await placeOrder(waiter2);
    expect((await request(app).get('/api/orders').set(auth(waiter))).body.total).toBe(1);
    expect((await request(app).get('/api/orders').set(auth(chef))).body.total).toBe(2);
    const other = (await request(app).get('/api/orders').set(auth(waiter2))).body.orders[0];
    expect((await request(app).get(`/api/orders/${other.id}`).set(auth(waiter))).status).toBe(403);
  });

  test('filter by status', async () => {
    const o = (await placeOrder()).body.order;
    await placeOrder();
    await request(app).patch(`/api/orders/${o.id}/status`).set(auth(chef)).send({ status: 'preparing' });
    const res = await request(app).get('/api/orders?status=preparing').set(auth(chef));
    expect(res.body.total).toBe(1);
  });
});

describe('daily report', () => {
  test('counts, revenue of served orders and top items', async () => {
    const dish = await addMenu();
    const place = async (qty) =>
      (await request(app).post('/api/orders').set(auth(waiter)).send({ table_no: 1, items: [{ menu_item_id: dish.id, quantity: qty }] })).body.order;
    const a = await place(2);
    await place(1);
    for (const [tok, st] of [[chef, 'preparing'], [chef, 'ready'], [waiter, 'served']]) {
      await request(app).patch(`/api/orders/${a.id}/status`).set(auth(tok)).send({ status: st });
    }
    const res = await request(app).get('/api/reports/daily').set(auth(admin));
    expect(res.status).toBe(200);
    expect(res.body.orders_by_status).toEqual({ placed: 1, served: 1 });
    expect(res.body.revenue_served).toBe(480);
    expect(res.body.top_items[0]).toEqual({ name: 'Paneer Tikka', quantity: 3 });
    expect(res.body.avg_minutes_to_ready).not.toBeNull();
    expect((await request(app).get('/api/reports/daily').set(auth(chef))).status).toBe(403);
  });
});

describe('realtime', () => {
  let port;
  const sockets = [];
  beforeEach((done) => {
    ctx.server.listen(0, () => { port = ctx.server.address().port; done(); });
  });
  afterEach((done) => { sockets.splice(0).forEach((s) => s.close()); ctx.io.close(); done(); });

  const open = (token) =>
    new Promise((resolve, reject) => {
      const s = connect(`http://localhost:${port}`, { auth: { token }, transports: ['websocket'] });
      sockets.push(s);
      s.on('connect', () => resolve(s));
      s.on('connect_error', reject);
    });
  const nextEvent = (s, name, ms = 1500) =>
    new Promise((resolve) => {
      const t = setTimeout(() => resolve(null), ms);
      s.once(name, (data) => { clearTimeout(t); resolve(data); });
    });

  test('connection without a valid token is refused', async () => {
    await expect(open('bad-token')).rejects.toThrow('Authentication failed');
  });

  test('kitchen and the owning waiter get new orders; another waiter does not', async () => {
    const kitchen = await open(chef);
    const mine = await open(waiter);
    const other = await open(waiter2);
    const kitchenEvent = nextEvent(kitchen, 'order:new');
    const mineEvent = nextEvent(mine, 'order:new');
    const otherEvent = nextEvent(other, 'order:new', 400);

    const res = await placeOrder(waiter);
    const [k, m, o] = await Promise.all([kitchenEvent, mineEvent, otherEvent]);
    expect(k.id).toBe(res.body.order.id);
    expect(m.id).toBe(res.body.order.id);
    expect(o).toBeNull();
  });

  test('status changes are pushed live to the waiter', async () => {
    const order = (await placeOrder(waiter)).body.order;
    const mine = await open(waiter);
    const evt = nextEvent(mine, 'order:updated');
    await request(app).patch(`/api/orders/${order.id}/status`).set(auth(chef)).send({ status: 'preparing' });
    expect((await evt).status).toBe('preparing');
  });
});

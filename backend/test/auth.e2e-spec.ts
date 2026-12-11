import type { INestApplication } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import request, { type Response } from 'supertest';
import type { ErrorCode } from '../src/common/api-exception.js';
import type { PrismaService } from '../src/prisma/prisma.service.js';
import {
  createTestApp,
  createUser,
  PASSWORD,
  resetDatabase,
} from './e2e-app.js';

/** Comprueba el formato de error del contrato §5: `{ statusCode, code, message }`. */
function expectError(
  res: Response,
  status: number,
  code: ErrorCode,
  message: string | string[],
) {
  expect({ status: res.status, body: res.body }).toEqual({
    status,
    body: { statusCode: status, code, message },
  });
}

const MSG = {
  invalidCredentials: 'Usuario o contraseña incorrectos',
  unauthenticated: 'Falta iniciar sesión',
  sessionExpired: 'Sesión vencida',
  forbidden: 'No tenés permiso para esta acción',
  userNotFound: 'No existe ese usuario',
  usernameTaken: 'Ya existe un usuario con ese nombre de usuario',
  ownRole: 'No podés cambiar tu propio rol',
  deactivateSelf: 'No podés darte de baja a vos misma',
  lastOwner: 'Tiene que quedar al menos una jefa activa',
};

// HU-02: inicio de sesión, roles y gestión de usuarias (RF-01 a RF-06).
describe('Sesiones y permisos (HU-02)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  beforeAll(async () => {
    ({ app, prisma } = await createTestApp());
  });
  afterAll(async () => {
    await app.close();
  });
  beforeEach(async () => {
    await resetDatabase(prisma);
    await createUser(prisma, 'jefa', UserRole.OWNER);
    await createUser(prisma, 'zoe', UserRole.EMPLOYEE);
  });

  const http = () => request(app.getHttpServer());

  async function login(username: string, password = PASSWORD) {
    const res = await http()
      .post('/api/auth/login')
      .send({ username, password });
    return {
      res,
      token: res.body.accessToken as string,
      cookie: res.headers['set-cookie'] as unknown as string[],
    };
  }

  /** Espera a que haya `n` conexiones de la base trabadas esperando un lock. */
  async function waitForLockWaits(n: number) {
    for (let i = 0; i < 200; i++) {
      const [{ waiting }] = await prisma.$queryRaw<{ waiting: number }[]>`
        SELECT count(*)::int AS waiting FROM pg_stat_activity
        WHERE wait_event_type = 'Lock' AND datname = current_database()`;
      if (waiting >= n) return;
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    throw new Error(`No se trabaron ${n} conexiones esperando un lock`);
  }

  async function idOf(username: string) {
    return (await prisma.user.findUniqueOrThrow({ where: { username } })).id;
  }

  it('/api/health es público', async () => {
    await http()
      .get('/api/health')
      .expect(200, { status: 'ok', database: 'up' });
  });

  it('ingresa con usuario y contraseña y devuelve la usuaria sin el hash', async () => {
    const { res, cookie } = await login('JEFA');
    expect(res.status).toBe(200);
    expect(res.body.user).toEqual({
      id: expect.any(Number),
      name: 'jefa',
      username: 'jefa',
      role: 'OWNER',
    });
    expect(res.body.user.passwordHash).toBeUndefined();
    expect(cookie.join(';')).toMatch(/refresh_token=.+HttpOnly/i);
  });

  it('rechaza contraseña incorrecta, usuario inexistente y usuaria dada de baja con el mismo error (§3.2.1)', async () => {
    await prisma.user.update({
      where: { username: 'zoe' },
      data: { active: false },
    });
    for (const [u, p] of [
      ['jefa', 'otra-clave'],
      ['nadie', PASSWORD],
      ['zoe', PASSWORD],
    ]) {
      const { res } = await login(u, p);
      expectError(res, 401, 'INVALID_CREDENTIALS', MSG.invalidCredentials);
    }
  });

  it('el login con un campo de menos o de más da VALIDATION_ERROR con string[] (§3.2.1)', async () => {
    for (const body of [
      { username: 'jefa' },
      { username: 'jefa', password: PASSWORD, extra: 1 },
    ]) {
      const res = await http().post('/api/auth/login').send(body);
      expect(res.status).toBe(400);
      expect(res.body.statusCode).toBe(400);
      expect(res.body.code).toBe('VALIDATION_ERROR');
      expect(Array.isArray(res.body.message)).toBe(true);
      expect(res.body.message.length).toBeGreaterThan(0);
    }
  });

  it('un cuerpo que no es JSON válido da VALIDATION_ERROR', async () => {
    const res = await http()
      .post('/api/auth/login')
      .set('Content-Type', 'application/json')
      .send('{"username": "jefa", "password": ');
    expectError(res, 400, 'VALIDATION_ERROR', [
      'El cuerpo del pedido no es válido',
    ]);
  });

  it('una ruta inexistente da NOT_FOUND', async () => {
    const res = await http().get('/api/usuarios');
    expectError(res, 404, 'NOT_FOUND', 'No existe esa ruta');
  });

  it('sin token da UNAUTHENTICATED; con un token inválido, SESSION_EXPIRED (§4.1)', async () => {
    expectError(
      await http().get('/api/auth/me'),
      401,
      'UNAUTHENTICATED',
      MSG.unauthenticated,
    );
    expectError(
      await http()
        .get('/api/auth/me')
        .set('Authorization', 'Bearer cualquiera'),
      401,
      'SESSION_EXPIRED',
      MSG.sessionExpired,
    );
  });

  it('la empleada no puede gestionar usuarias; la jefa sí', async () => {
    const zoe = await login('zoe');
    const zoeId = await idOf('zoe');
    const asZoe = (r: request.Test) =>
      r.set('Authorization', `Bearer ${zoe.token}`);
    for (const res of [
      await asZoe(http().get('/api/users')),
      await asZoe(http().post('/api/users').send({})),
      await asZoe(http().patch(`/api/users/${zoeId}`).send({ name: 'Z' })),
      await asZoe(http().delete(`/api/users/${zoeId}`)),
      await asZoe(http().post(`/api/users/${zoeId}/reactivate`)),
    ]) {
      expectError(res, 403, 'FORBIDDEN', MSG.forbidden);
    }

    const jefa = await login('jefa');
    const created = await http()
      .post('/api/users')
      .set('Authorization', `Bearer ${jefa.token}`)
      .send({
        name: 'Angy',
        username: 'angy',
        password: 'una-clave-larga',
        role: 'EMPLOYEE',
      })
      .expect(201);
    expect(created.body).toMatchObject({
      username: 'angy',
      role: 'EMPLOYEE',
      active: true,
    });

    const list = await http()
      .get('/api/users')
      .set('Authorization', `Bearer ${jefa.token}`)
      .expect(200);
    expect(
      list.body.map((u: { username: string }) => u.username).sort(),
    ).toEqual(['angy', 'jefa', 'zoe']);
  });

  it('no deja crear dos usuarias con el mismo usuario (USERNAME_TAKEN)', async () => {
    const jefa = await login('jefa');
    const res = await http()
      .post('/api/users')
      .set('Authorization', `Bearer ${jefa.token}`)
      .send({
        name: 'Otra Zoe',
        username: 'zoe',
        password: 'una-clave-larga',
        role: 'EMPLOYEE',
      });
    expectError(res, 409, 'USERNAME_TAKEN', MSG.usernameTaken);
  });

  it('el alta con usuario o contraseña inválidos da VALIDATION_ERROR con los textos del contrato (§3.3.2)', async () => {
    const jefa = await login('jefa');
    const res = await http()
      .post('/api/users')
      .set('Authorization', `Bearer ${jefa.token}`)
      .send({
        name: 'Angy',
        username: 'Angy Pérez',
        password: 'corta',
        role: 'EMPLOYEE',
      });
    expectError(res, 400, 'VALIDATION_ERROR', [
      'El usuario va en minúsculas, de 3 a 30 letras, números, punto o guion bajo',
      'La contraseña tiene que tener al menos 8 caracteres',
    ]);
  });

  it('una contraseña de más de 72 caracteres da VALIDATION_ERROR con el texto del contrato (§3.3.2)', async () => {
    const jefa = await login('jefa');
    const asJefa = (r: request.Test) =>
      r.set('Authorization', `Bearer ${jefa.token}`);
    const password = 'x'.repeat(73);
    for (const res of [
      await asJefa(
        http()
          .post('/api/users')
          .send({ name: 'Angy', username: 'angy', password, role: 'EMPLOYEE' }),
      ),
      await asJefa(
        http()
          .patch(`/api/users/${await idOf('zoe')}`)
          .send({ password }),
      ),
    ]) {
      expectError(res, 400, 'VALIDATION_ERROR', [
        'La contraseña puede tener hasta 72 caracteres',
      ]);
    }
  });

  it('un :id que no es número, o es enorme, da VALIDATION_ERROR', async () => {
    const jefa = await login('jefa');
    for (const id of ['abc', '99999999999']) {
      const res = await http()
        .delete(`/api/users/${id}`)
        .set('Authorization', `Bearer ${jefa.token}`);
      expectError(res, 400, 'VALIDATION_ERROR', [
        'El id tiene que ser un número',
      ]);
    }
  });

  it('una usuaria que no existe da USER_NOT_FOUND en editar, dar de baja y reactivar', async () => {
    const jefa = await login('jefa');
    const asJefa = (r: request.Test) =>
      r.set('Authorization', `Bearer ${jefa.token}`);
    for (const res of [
      await asJefa(http().patch('/api/users/9999').send({ name: 'X' })),
      await asJefa(http().delete('/api/users/9999')),
      await asJefa(http().post('/api/users/9999/reactivate')),
    ]) {
      expectError(res, 404, 'USER_NOT_FOUND', MSG.userNotFound);
    }
  });

  it('el refresh rota el token y el viejo deja de servir', async () => {
    const { cookie } = await login('zoe');
    const first = await http()
      .post('/api/auth/refresh')
      .set('Cookie', cookie)
      .expect(200);
    expect(first.body.accessToken).toEqual(expect.any(String));
    expectError(
      await http().post('/api/auth/refresh').set('Cookie', cookie),
      401,
      'SESSION_EXPIRED',
      MSG.sessionExpired,
    );
    await http()
      .post('/api/auth/refresh')
      .set('Cookie', first.headers['set-cookie'])
      .expect(200);
  });

  it('el refresh sin cookie da SESSION_EXPIRED (§3.2.2)', async () => {
    expectError(
      await http().post('/api/auth/refresh'),
      401,
      'SESSION_EXPIRED',
      MSG.sessionExpired,
    );
  });

  it('cerrar sesión invalida el access token y el refresh', async () => {
    const { token, cookie } = await login('zoe');
    await http()
      .post('/api/auth/logout')
      .set('Authorization', `Bearer ${token}`)
      .expect(204);
    expectError(
      await http().get('/api/auth/me').set('Authorization', `Bearer ${token}`),
      401,
      'SESSION_EXPIRED',
      MSG.sessionExpired,
    );
    expectError(
      await http().post('/api/auth/refresh').set('Cookie', cookie),
      401,
      'SESSION_EXPIRED',
      MSG.sessionExpired,
    );
  });

  it('dar de baja a una empleada corta su sesión enseguida y conserva la usuaria (RF-03)', async () => {
    const zoe = await login('zoe');
    const jefa = await login('jefa');
    const id = await idOf('zoe');
    await http()
      .delete(`/api/users/${id}`)
      .set('Authorization', `Bearer ${jefa.token}`)
      .expect(204);
    expectError(
      await http()
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${zoe.token}`),
      401,
      'SESSION_EXPIRED',
      MSG.sessionExpired,
    );
    expect(
      (await prisma.user.findUniqueOrThrow({ where: { id } })).active,
    ).toBe(false);
  });

  it('cambiar la contraseña cierra sus sesiones y la nueva funciona (RF-02)', async () => {
    const zoe = await login('zoe');
    const jefa = await login('jefa');
    const id = await idOf('zoe');
    await http()
      .patch(`/api/users/${id}`)
      .set('Authorization', `Bearer ${jefa.token}`)
      .send({ password: 'clave-nueva-123' })
      .expect(200);
    expectError(
      await http()
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${zoe.token}`),
      401,
      'SESSION_EXPIRED',
      MSG.sessionExpired,
    );
    expect((await login('zoe', 'clave-nueva-123')).res.status).toBe(200);
  });

  it('la jefa no puede darse de baja (CANNOT_DEACTIVATE_SELF)', async () => {
    const jefa = await login('jefa');
    const res = await http()
      .delete(`/api/users/${jefa.res.body.user.id}`)
      .set('Authorization', `Bearer ${jefa.token}`);
    expectError(res, 400, 'CANNOT_DEACTIVATE_SELF', MSG.deactivateSelf);
  });

  it('la jefa no puede cambiarse el rol, aunque sea la única jefa (CANNOT_CHANGE_OWN_ROLE va antes que LAST_OWNER)', async () => {
    const jefa = await login('jefa');
    const id = jefa.res.body.user.id;
    const asJefa = () =>
      http()
        .patch(`/api/users/${id}`)
        .set('Authorization', `Bearer ${jefa.token}`)
        .send({ role: 'EMPLOYEE' });

    // Única jefa: se cumplen las dos reglas y gana la del propio rol.
    expectError(await asJefa(), 400, 'CANNOT_CHANGE_OWN_ROLE', MSG.ownRole);

    // Con otra jefa activa, tampoco.
    await createUser(prisma, 'otrajefa', UserRole.OWNER);
    expectError(await asJefa(), 400, 'CANNOT_CHANGE_OWN_ROLE', MSG.ownRole);
    expect((await prisma.user.findUniqueOrThrow({ where: { id } })).role).toBe(
      'OWNER',
    );
  });

  it('no deja al local sin jefa activa (LAST_OWNER)', async () => {
    // Por la API, quien edita siempre es una jefa activa, así que siempre queda ella.
    // Para llegar a la regla se fuerza en la base que la que edita ya no sea jefa
    // (con su token todavía válido), y la única jefa que queda es otra.
    await createUser(prisma, 'otrajefa', UserRole.OWNER);
    const jefa = await login('jefa');
    await prisma.user.update({
      where: { username: 'jefa' },
      data: { role: UserRole.EMPLOYEE },
    });
    const otraId = await idOf('otrajefa');
    const asJefa = (r: request.Test) =>
      r.set('Authorization', `Bearer ${jefa.token}`);

    expectError(
      await asJefa(
        http().patch(`/api/users/${otraId}`).send({ role: 'EMPLOYEE' }),
      ),
      400,
      'LAST_OWNER',
      MSG.lastOwner,
    );
    expectError(
      await asJefa(http().delete(`/api/users/${otraId}`)),
      400,
      'LAST_OWNER',
      MSG.lastOwner,
    );
  });

  it('dos jefas que se pasan a empleada una a la otra al mismo tiempo no dejan al local sin jefa', async () => {
    await createUser(prisma, 'otrajefa', UserRole.OWNER);
    const jefa = await login('jefa');
    const otra = await login('otrajefa');
    const jefaId = await idOf('jefa');
    const otraId = await idOf('otrajefa');
    const demoteBoth = () =>
      Promise.all([
        http()
          .patch(`/api/users/${otraId}`)
          .set('Authorization', `Bearer ${jefa.token}`)
          .send({ role: 'EMPLOYEE' }),
        http()
          .patch(`/api/users/${jefaId}`)
          .set('Authorization', `Bearer ${otra.token}`)
          .send({ role: 'EMPLOYEE' }),
      ]);

    // Para que las dos se crucen siempre: se traban las filas de users desde afuera, se
    // espera a que los dos pedidos queden esperando un lock y recién ahí se sueltan.
    let pending!: ReturnType<typeof demoteBoth>;
    await prisma.$transaction(
      async (tx) => {
        await tx.$queryRaw`SELECT id FROM users FOR UPDATE`;
        pending = demoteBoth();
        await waitForLockWaits(2);
      },
      { timeout: 20_000 },
    );
    const [r1, r2] = await pending;

    // Una gana; la otra choca con LAST_OWNER (o con SESSION_EXPIRED si su sesión ya se cerró).
    expect([r1.status, r2.status].filter((s) => s === 200)).toHaveLength(1);
    expect(
      await prisma.user.count({
        where: { role: UserRole.OWNER, active: true },
      }),
    ).toBe(1);
  });
});

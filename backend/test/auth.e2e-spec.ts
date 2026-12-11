import type { INestApplication } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import request from 'supertest';
import type { PrismaService } from '../src/prisma/prisma.service.js';
import {
  createTestApp,
  createUser,
  PASSWORD,
  resetDatabase,
} from './e2e-app.js';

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

  it('rechaza contraseña incorrecta, usuario inexistente y usuaria dada de baja con el mismo mensaje', async () => {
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
      expect(res.status).toBe(401);
      expect(res.body.message).toBe('Usuario o contraseña incorrectos');
    }
  });

  it('sin token no deja entrar a rutas privadas', async () => {
    await http().get('/api/auth/me').expect(401);
    await http()
      .get('/api/auth/me')
      .set('Authorization', 'Bearer cualquiera')
      .expect(401);
  });

  it('la empleada no puede gestionar usuarias; la jefa sí', async () => {
    const zoe = await login('zoe');
    await http()
      .get('/api/users')
      .set('Authorization', `Bearer ${zoe.token}`)
      .expect(403);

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

  it('no deja crear dos usuarias con el mismo usuario', async () => {
    const jefa = await login('jefa');
    await http()
      .post('/api/users')
      .set('Authorization', `Bearer ${jefa.token}`)
      .send({
        name: 'Otra Zoe',
        username: 'zoe',
        password: 'una-clave-larga',
        role: 'EMPLOYEE',
      })
      .expect(409);
  });

  it('el refresh rota el token y el viejo deja de servir', async () => {
    const { cookie } = await login('zoe');
    const first = await http()
      .post('/api/auth/refresh')
      .set('Cookie', cookie)
      .expect(200);
    expect(first.body.accessToken).toEqual(expect.any(String));
    await http().post('/api/auth/refresh').set('Cookie', cookie).expect(401);
    await http()
      .post('/api/auth/refresh')
      .set('Cookie', first.headers['set-cookie'])
      .expect(200);
  });

  it('cerrar sesión invalida el access token y el refresh', async () => {
    const { token, cookie } = await login('zoe');
    await http()
      .post('/api/auth/logout')
      .set('Authorization', `Bearer ${token}`)
      .expect(204);
    await http()
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${token}`)
      .expect(401);
    await http().post('/api/auth/refresh').set('Cookie', cookie).expect(401);
  });

  it('dar de baja a una empleada corta su sesión enseguida y conserva la usuaria (RF-03)', async () => {
    const zoe = await login('zoe');
    const jefa = await login('jefa');
    const id = (
      await prisma.user.findUniqueOrThrow({ where: { username: 'zoe' } })
    ).id;
    await http()
      .delete(`/api/users/${id}`)
      .set('Authorization', `Bearer ${jefa.token}`)
      .expect(204);
    await http()
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${zoe.token}`)
      .expect(401);
    expect(
      (await prisma.user.findUniqueOrThrow({ where: { id } })).active,
    ).toBe(false);
  });

  it('cambiar la contraseña cierra sus sesiones y la nueva funciona (RF-02)', async () => {
    const zoe = await login('zoe');
    const jefa = await login('jefa');
    const id = (
      await prisma.user.findUniqueOrThrow({ where: { username: 'zoe' } })
    ).id;
    await http()
      .patch(`/api/users/${id}`)
      .set('Authorization', `Bearer ${jefa.token}`)
      .send({ password: 'clave-nueva-123' })
      .expect(200);
    await http()
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${zoe.token}`)
      .expect(401);
    expect((await login('zoe', 'clave-nueva-123')).res.status).toBe(200);
  });

  it('la jefa no puede darse de baja ni quedar el local sin jefa', async () => {
    const jefa = await login('jefa');
    const id = jefa.res.body.user.id;
    await http()
      .delete(`/api/users/${id}`)
      .set('Authorization', `Bearer ${jefa.token}`)
      .expect(400);
    await http()
      .patch(`/api/users/${id}`)
      .set('Authorization', `Bearer ${jefa.token}`)
      .send({ role: 'EMPLOYEE' })
      .expect(400);
  });
});

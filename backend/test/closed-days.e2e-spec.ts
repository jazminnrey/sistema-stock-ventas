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

// HU-26: feriados con el local cerrado (contrato S5 §3.1).
describe('Feriados (HU-26)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let owner: string;
  let employee: string;

  beforeAll(async () => {
    ({ app, prisma } = await createTestApp());
  });
  afterAll(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());
  const call = (
    method: 'get' | 'post' | 'delete',
    path: string,
    token = owner,
  ) =>
    http()
      [method](`/api/closed-days${path}`)
      .set('Authorization', `Bearer ${token}`);

  beforeEach(async () => {
    await resetDatabase(prisma);
    await createUser(prisma, 'jefa', UserRole.OWNER);
    await createUser(prisma, 'zoe', UserRole.EMPLOYEE);
    const login = async (username: string) =>
      (
        await http()
          .post('/api/auth/login')
          .send({ username, password: PASSWORD })
      ).body.accessToken as string;
    owner = await login('jefa');
    employee = await login('zoe');
  });

  it('la jefa los carga, los ve por año en orden y los borra', async () => {
    const res = await call('post', '')
      .send({ date: '2027-12-25', name: '  Navidad ' })
      .expect(201);
    expect(res.body).toEqual({ date: '2027-12-25', name: 'Navidad' });
    await call('post', '').send({ date: '2027-01-01', name: 'Año nuevo' });
    await call('post', '').send({ date: '2028-01-01', name: 'Otro año' });
    const list = await call('get', '?year=2027').expect(200);
    expect(list.body).toEqual([
      { date: '2027-01-01', name: 'Año nuevo' },
      { date: '2027-12-25', name: 'Navidad' },
    ]);
    await call('delete', '/2027-12-25').expect(204);
    expect((await call('get', '?year=2027')).body).toHaveLength(1);
    await call('get', '').expect(200);
  });

  it('repetido 409, borrar uno que no está 404', async () => {
    const day = { date: '2027-05-25', name: 'Feriado' };
    await call('post', '').send(day).expect(201);
    const repeated = await call('post', '').send(day).expect(409);
    expect(repeated.body).toMatchObject({
      code: 'CLOSED_DAY_EXISTS',
      message: 'Ese día ya está cargado',
    });
    const missing = await call('delete', '/2027-05-26').expect(404);
    expect(missing.body).toMatchObject({
      code: 'CLOSED_DAY_NOT_FOUND',
      message: 'Ese día no está cargado',
    });
  });

  it.each([
    [
      { date: '2027-02-30', name: 'x' },
      'La fecha tiene que tener el formato aaaa-mm-dd',
    ],
    [{ name: 'x' }, 'La fecha tiene que tener el formato aaaa-mm-dd'],
    [{ date: '2025-12-25', name: 'x' }, 'Elegí un año válido'],
    [{ date: '2027-05-25', name: '  ' }, 'Escribí el nombre del feriado'],
    [{ date: '2027-05-25' }, 'Escribí el nombre del feriado'],
    [
      { date: '2027-05-25', name: 'x'.repeat(61) },
      'El nombre puede tener hasta 60 caracteres',
    ],
  ])('valida %j', async (body, message) => {
    const res = await call('post', '').send(body).expect(400);
    expect(res.body).toMatchObject({
      code: 'VALIDATION_ERROR',
      message: [message],
    });
  });

  it('año o fecha inválidos en la ruta: 400', async () => {
    for (const year of ['2025', '2101', 'abc']) {
      const res = await call('get', `?year=${year}`).expect(400);
      expect(res.body.message).toEqual(['Elegí un año válido']);
    }
    await call('delete', '/ayer').expect(400);
  });

  it('la empleada recibe 403 y sin sesión, 401', async () => {
    await call('get', '', employee).expect(403);
    await call('post', '', employee)
      .send({ date: '2027-05-25', name: 'x' })
      .expect(403);
    await call('delete', '/2027-05-25', employee).expect(403);
    await http().get('/api/closed-days').expect(401);
  });
});

import 'dotenv/config';

// Las pruebas e2e borran la base: solo corren contra una base local con "test" en el nombre.
const url = process.env.DATABASE_URL_TEST;
if (!url) throw new Error('Falta DATABASE_URL_TEST (ver .env.example)');
const { hostname, pathname } = new URL(url);
if (
  !['localhost', '127.0.0.1'].includes(hostname) ||
  !pathname.includes('test')
) {
  throw new Error(
    'DATABASE_URL_TEST tiene que ser local y llevar "test" en el nombre',
  );
}
process.env.DATABASE_URL = url;
process.env.JWT_SECRET ??= 'secreto-solo-para-pruebas-e2e-0123456789';
process.env.BCRYPT_COST = '4';

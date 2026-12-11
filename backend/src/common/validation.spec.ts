import { ApiException } from './api-exception.js';
import { ParseIdPipe } from './validation.js';

describe('ParseIdPipe', () => {
  const pipe = new ParseIdPipe();

  it('acepta ids de 1 a 2147483647', () => {
    expect(pipe.transform('1')).toBe(1);
    expect(pipe.transform('42')).toBe(42);
    expect(pipe.transform('2147483647')).toBe(2147483647);
  });

  it.each([
    'abc',
    '',
    '0',
    '-1',
    '1.5',
    '01',
    ' 7',
    '2147483648',
    '99999999999',
  ])('rechaza %p con VALIDATION_ERROR', (value) => {
    let thrown: unknown;
    try {
      pipe.transform(value);
    } catch (error) {
      thrown = error;
    }
    expect(thrown).toBeInstanceOf(ApiException);
    expect((thrown as ApiException).getResponse()).toEqual({
      statusCode: 400,
      code: 'VALIDATION_ERROR',
      message: ['El id tiene que ser un número'],
    });
  });
});

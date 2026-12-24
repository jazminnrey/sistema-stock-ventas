import { SaleChannel, StockMovementType } from '@prisma/client';
import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { ApiException } from '../common/api-exception.js';
import {
  ADJUSTMENT_QUANTITY_MESSAGE,
  CreateStockMovementDto,
  isValidQuantity,
  RESTOCK_QUANTITY_MESSAGE,
} from './dto/create-stock-movement.dto.js';
import { ListStockMovementsQuery } from './dto/list-stock-movements.query.js';
import {
  type LockedVariant,
  movementsWhere,
  planMovements,
} from './stock-movements.service.js';

// Datos ficticios.
function variant(over: Partial<LockedVariant> & { id: number }): LockedVariant {
  return {
    stock: 2,
    active: true,
    color: 'Negro',
    productActive: true,
    productName: 'Remera lisa',
    sizeLabel: 'M',
    ...over,
  };
}
const mapOf = (...vs: LockedVariant[]) => new Map(vs.map((v) => [v.id, v]));

function apiError(fn: () => unknown) {
  try {
    fn();
  } catch (error) {
    expect(error).toBeInstanceOf(ApiException);
    return (error as ApiException).getResponse();
  }
  throw new Error('No tiró error');
}

describe('planMovements (contrato S4 §3.1)', () => {
  it('ingreso: suma y devuelve el stock resultante en el orden del pedido', () => {
    const result = planMovements(
      [
        { variantId: 13, quantity: 4 },
        { variantId: 12, quantity: 3 },
      ],
      mapOf(variant({ id: 12, stock: 2 }), variant({ id: 13, stock: 0 })),
    );
    expect(result).toEqual([
      { variantId: 13, quantity: 4, stockAfter: 4 },
      { variantId: 12, quantity: 3, stockAfter: 5 },
    ]);
  });

  it('ajuste: resta y suma con signo (§8 #3)', () => {
    const vs = mapOf(
      variant({ id: 12, stock: 2 }),
      variant({ id: 13, stock: 0 }),
    );
    expect(
      planMovements(
        [
          { variantId: 12, quantity: -2 },
          { variantId: 13, quantity: 1 },
        ],
        vs,
      ),
    ).toEqual([
      { variantId: 12, quantity: -2, stockAfter: 0 },
      { variantId: 13, quantity: 1, stockAfter: 1 },
    ]);
  });

  it('ajuste que dejaría negativo: 409 con prenda, talle, color y lo que queda (CA-12.3)', () => {
    expect(
      apiError(() =>
        planMovements(
          [{ variantId: 12, quantity: -3 }],
          mapOf(variant({ id: 12, stock: 2 })),
        ),
      ),
    ).toEqual({
      statusCode: 409,
      code: 'INSUFFICIENT_STOCK',
      message: 'No alcanza el stock de Remera lisa talle M Negro: quedan 2',
    });
  });

  it('sin color, el mensaje del 409 no deja un espacio de más', () => {
    const body = apiError(() =>
      planMovements(
        [{ variantId: 12, quantity: -1 }],
        mapOf(variant({ id: 12, stock: 0, color: '', sizeLabel: 'Único' })),
      ),
    ) as { message: string };
    expect(body.message).toBe(
      'No alcanza el stock de Remera lisa talle Único: quedan 0',
    );
  });

  it.each([
    ['inexistente', mapOf()],
    ['dada de baja', mapOf(variant({ id: 12, active: false }))],
    [
      'de una prenda dada de baja',
      mapOf(variant({ id: 12, productActive: false })),
    ],
  ])('variante %s: 400 VARIANT_NOT_AVAILABLE (CA-12.7)', (_, vs) => {
    expect(
      apiError(() => planMovements([{ variantId: 12, quantity: 1 }], vs)),
    ).toEqual({
      statusCode: 400,
      code: 'VARIANT_NOT_AVAILABLE',
      message: 'Esa prenda o talle ya no está disponible',
    });
  });

  it('la misma variante dos veces: 400 DUPLICATE_ITEM', () => {
    expect(
      apiError(() =>
        planMovements(
          [
            { variantId: 12, quantity: 1 },
            { variantId: 12, quantity: 2 },
          ],
          mapOf(variant({ id: 12 })),
        ),
      ),
    ).toEqual({
      statusCode: 400,
      code: 'DUPLICATE_ITEM',
      message: 'Esa prenda y talle ya están en la lista',
    });
  });

  it('dada de baja va antes que repetida (orden de las reglas)', () => {
    const body = apiError(() =>
      planMovements(
        [
          { variantId: 12, quantity: 1 },
          { variantId: 12, quantity: 1 },
        ],
        mapOf(variant({ id: 12, active: false })),
      ),
    ) as { code: string };
    expect(body.code).toBe('VARIANT_NOT_AVAILABLE');
  });

  it('repetida va antes que el stock (orden de las reglas)', () => {
    const body = apiError(() =>
      planMovements(
        [
          { variantId: 12, quantity: -5 },
          { variantId: 12, quantity: -5 },
        ],
        mapOf(variant({ id: 12, stock: 0 })),
      ),
    ) as { code: string };
    expect(body.code).toBe('DUPLICATE_ITEM');
  });
});

describe('isValidQuantity (§3.1, §8 #3)', () => {
  it.each([1, 999])('ingreso acepta %d', (q) => {
    expect(isValidQuantity(StockMovementType.RESTOCK, q)).toBe(true);
  });
  it.each([0, -1, 1000, 1.5, '3'])('ingreso rechaza %p', (q) => {
    expect(isValidQuantity(StockMovementType.RESTOCK, q)).toBe(false);
  });
  it.each([-999, -1, 1, 999])('ajuste acepta %d', (q) => {
    expect(isValidQuantity(StockMovementType.ADJUSTMENT, q)).toBe(true);
  });
  it.each([0, -1000, 1000, -1.5, null])('ajuste rechaza %p', (q) => {
    expect(isValidQuantity(StockMovementType.ADJUSTMENT, q)).toBe(false);
  });
});

async function messagesOf<T extends object>(cls: new () => T, plain: object) {
  const errors = await validate(plainToInstance(cls, plain), {
    whitelist: true,
    forbidNonWhitelisted: true,
  });
  const flat = (es: typeof errors): string[] =>
    es.flatMap((e) => [
      ...Object.values(e.constraints ?? {}),
      ...flat(e.children ?? []),
    ]);
  return flat(errors);
}

describe('CreateStockMovementDto', () => {
  const ok = {
    type: 'RESTOCK',
    reason: '  Compra a proveedor  ',
    items: [{ variantId: 12, quantity: 3 }],
  };

  it('un ingreso válido no tiene errores', async () => {
    expect(await messagesOf(CreateStockMovementDto, ok)).toEqual([]);
  });

  it('saca los espacios del motivo', () => {
    expect(plainToInstance(CreateStockMovementDto, ok).reason).toBe(
      'Compra a proveedor',
    );
  });

  it('motivo vacío o solo espacios', async () => {
    expect(
      await messagesOf(CreateStockMovementDto, { ...ok, reason: '   ' }),
    ).toEqual(['Escribí el motivo']);
  });

  it('motivo de más de 200', async () => {
    expect(
      await messagesOf(CreateStockMovementDto, {
        ...ok,
        reason: 'a'.repeat(201),
      }),
    ).toEqual(['El motivo puede tener hasta 200 caracteres']);
  });

  it('tipo que no se carga a mano', async () => {
    expect(
      await messagesOf(CreateStockMovementDto, { ...ok, type: 'SALE' }),
    ).toEqual([
      'El movimiento tiene que ser un ingreso, un ajuste o un retiro',
    ]);
  });

  it('ingreso con cantidad negativa', async () => {
    expect(
      await messagesOf(CreateStockMovementDto, {
        ...ok,
        items: [{ variantId: 12, quantity: -1 }],
      }),
    ).toEqual([RESTOCK_QUANTITY_MESSAGE]);
  });

  it('ajuste con cantidad 0', async () => {
    expect(
      await messagesOf(CreateStockMovementDto, {
        ...ok,
        type: 'ADJUSTMENT',
        items: [{ variantId: 12, quantity: 0 }],
      }),
    ).toEqual([ADJUSTMENT_QUANTITY_MESSAGE]);
  });

  it('ajuste negativo es válido', async () => {
    expect(
      await messagesOf(CreateStockMovementDto, {
        ...ok,
        type: 'ADJUSTMENT',
        items: [{ variantId: 12, quantity: -2 }],
      }),
    ).toEqual([]);
  });

  it('sin líneas y con más de 50', async () => {
    expect(
      await messagesOf(CreateStockMovementDto, { ...ok, items: [] }),
    ).toEqual(['Agregá al menos una prenda']);
    expect(
      await messagesOf(CreateStockMovementDto, {
        ...ok,
        items: Array.from({ length: 51 }, (_, i) => ({
          variantId: i + 1,
          quantity: 1,
        })),
      }),
    ).toEqual(['El movimiento puede tener hasta 50 líneas']);
  });

  it('variante inválida', async () => {
    expect(
      await messagesOf(CreateStockMovementDto, {
        ...ok,
        items: [{ variantId: 0, quantity: 1 }],
      }),
    ).toEqual(['Elegí una prenda y talle válidos']);
  });
});

describe('ListStockMovementsQuery', () => {
  it('por defecto: página 1 de 50', async () => {
    const q = plainToInstance(ListStockMovementsQuery, {});
    expect(await messagesOf(ListStockMovementsQuery, {})).toEqual([]);
    expect([q.page, q.pageSize]).toEqual([1, 50]);
  });

  it('desde posterior a hasta', async () => {
    expect(
      await messagesOf(ListStockMovementsQuery, {
        from: '2026-12-18',
        to: '2026-12-17',
      }),
    ).toEqual(['La fecha desde no puede ser posterior a la fecha hasta']);
  });

  it('el mismo día en desde y hasta vale', async () => {
    expect(
      await messagesOf(ListStockMovementsQuery, {
        from: '2026-12-18',
        to: '2026-12-18',
      }),
    ).toEqual([]);
  });

  it('tipo, canal, fecha y tamaño inválidos', async () => {
    expect(
      await messagesOf(ListStockMovementsQuery, {
        type: 'RETURN',
        channel: 'ONLINE',
        from: '18/12/2026',
        pageSize: '101',
      }),
    ).toEqual([
      'Elegí un tipo de movimiento válido',
      'El lugar de venta tiene que ser el local o Córdoba',
      'La fecha tiene que tener el formato aaaa-mm-dd',
      'La fecha tiene que tener el formato aaaa-mm-dd',
      'El tamaño de página tiene que ser un entero de 1 a 100',
    ]);
  });
});

describe('movementsWhere (§3.2)', () => {
  it('sin filtros: todo', () => {
    expect(movementsWhere({})).toEqual({});
  });

  it('desde y hasta en hora de Argentina, el hasta inclusive', () => {
    expect(movementsWhere({ from: '2026-12-01', to: '2026-12-18' })).toEqual({
      createdAt: {
        gte: new Date('2026-12-01T03:00:00.000Z'),
        lt: new Date('2026-12-19T03:00:00.000Z'),
      },
    });
  });

  it('prenda, variante, tipo y canal', () => {
    expect(
      movementsWhere({
        productId: 4,
        variantId: 12,
        type: StockMovementType.SALE,
        channel: SaleChannel.CORDOBA,
      }),
    ).toEqual({
      variant: { productId: 4 },
      variantId: 12,
      type: StockMovementType.SALE,
      sale: { channel: SaleChannel.CORDOBA },
    });
  });
});

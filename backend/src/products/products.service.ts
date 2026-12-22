import { HttpStatus, Injectable } from '@nestjs/common';
import { Prisma, SizeKind, StockMovementType, UserRole } from '@prisma/client';
import type { AuthUser } from '../auth/auth-user.js';
import { ApiException } from '../common/api-exception.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type {
  CreateProductDto,
  QuantityPriceDto,
} from './dto/create-product.dto.js';
import type { ListProductsQuery } from './dto/list-products.query.js';
import type { UpdateProductDto } from './dto/update-product.dto.js';
import { resolveCardPricing } from './pricing.js';
import {
  productInclude,
  toProductView,
  type ProductOwner,
  type ProductPublic,
  type QuantityPriceView,
} from './product-view.js';

/** Contrato S2 §2; precio tarjeta y % pueden ser `null` por "solo contado" (S4 §3.10.2). */
export interface PriceHistoryRow {
  cost: number | null;
  cashPrice: number;
  cardPrice: number | null;
  promoPrice: number | null;
  cardSurchargePct: number | null;
  /** Los que quedaron con ese cambio (S4 §3.11.2). */
  quantityPrices: QuantityPriceView[];
  changedBy: { id: number; name: string };
  changedAt: string;
}

/** Contrato S2 §2. */
export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

/**
 * GET /products (§3.3.1): la página y el mínimo de poco stock con que se calculó el `status`, para que la
 * pantalla lo muestre a las dos usuarias (§8 #20; la empleada no puede leer /settings).
 */
export type StockPage = Page<ProductPublic | ProductOwner> & {
  lowStockThreshold: number;
};

type Tx = Prisma.TransactionClient;
type Db = Tx | PrismaService;

const Decimal = Prisma.Decimal;
const decimal = (value: number) => new Decimal(value);
const decimalOrNull = (value: number | null | undefined) =>
  value === null || value === undefined ? null : new Decimal(value);
const decimalOrUndefined = (value: number | undefined) =>
  value === undefined ? undefined : new Decimal(value);
const numberOrNull = (value: Prisma.Decimal | null) =>
  value === null ? null : value.toNumber();
const sameDecimal = (a: Prisma.Decimal | null, b: Prisma.Decimal | null) =>
  a === null || b === null ? a === b : a.equals(b);

export function productNotFound(): ApiException {
  return new ApiException(
    HttpStatus.NOT_FOUND,
    'PRODUCT_NOT_FOUND',
    'No existe esa prenda',
  );
}

export function sizeNotFound(): ApiException {
  return new ApiException(
    HttpStatus.BAD_REQUEST,
    'SIZE_NOT_FOUND',
    'No existe ese talle',
  );
}

/** S4 §3.7: "Sin talle" es solo para el stock que vino de la planilla (HU-16). */
export function unassignedSizeNotAllowed(): ApiException {
  return new ApiException(
    HttpStatus.BAD_REQUEST,
    'UNASSIGNED_SIZE_NOT_ALLOWED',
    'El talle Sin talle es solo para el stock que vino de la planilla',
  );
}

function codeTaken(): ApiException {
  return new ApiException(
    HttpStatus.CONFLICT,
    'PRODUCT_CODE_TAKEN',
    'Ya existe una prenda con ese código',
  );
}

function supplierNotFound(): ApiException {
  return new ApiException(
    HttpStatus.BAD_REQUEST,
    'SUPPLIER_NOT_FOUND',
    'No existe ese proveedor',
  );
}

/**
 * Precios por cantidad del pedido, de menor a mayor (S4 §3.11.2). Una cantidad repetida: 400
 * DUPLICATE_QUANTITY_PRICE.
 */
function sortedQuantityPrices(list: QuantityPriceDto[]): QuantityPriceView[] {
  if (new Set(list.map((q) => q.quantity)).size !== list.length) {
    throw new ApiException(
      HttpStatus.BAD_REQUEST,
      'DUPLICATE_QUANTITY_PRICE',
      'Hay dos precios para la misma cantidad',
    );
  }
  return list
    .map(({ quantity, totalPrice }) => ({ quantity, totalPrice }))
    .sort((a, b) => a.quantity - b.quantity);
}

/** Lo que se guarda en `product_price_history.quantity_prices`: igual que en la API. */
const quantityPricesJson = (list: QuantityPriceView[]) =>
  list.map(({ quantity, totalPrice }) => ({ quantity, totalPrice }));

function isUniqueViolation(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === 'P2002'
  );
}

/**
 * Prisma arma un LIKE con `contains` y no escapa los comodines: sin esto, buscar "%" o "_" encontraría
 * cualquier cosa. Se escapan para que se busquen como texto (§8 #13).
 */
export function likeText(text: string): string {
  return text.replace(/[\\%_]/g, (c) => `\\${c}`);
}

/** La configuración del local (una sola fila, la crea el seed). */
export function storeSettings(db: Db) {
  return db.storeSettings.findUniqueOrThrow({ where: { id: 1 } });
}

/** Prendas (RF-07 a RF-09, RF-17, RF-19, RF-20; contrato S2 §3.3). */
@Injectable()
export class ProductsService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * GET /products (§3.3.1). La empleada nunca ve lo dado de baja; la jefa, solo con `includeInactive`.
   * Una prenda aparece si tiene al menos una variante que cumple talle y color, y trae solo esas; sin esos
   * filtros, trae todas sus variantes (las activas, salvo `includeInactive`). Se pagina por prenda; `total`
   * cuenta prendas. Orden: nombre y después código.
   */
  async list(query: ListProductsQuery, role: UserRole): Promise<StockPage> {
    const includeInactive =
      role === UserRole.OWNER && query.includeInactive === 'true';
    const noColor = query.noColor === 'true';
    const colorFilters: Prisma.ProductVariantWhereInput[] = [
      ...(query.color === undefined
        ? []
        : [{ color: { equals: query.color, mode: 'insensitive' as const } }]),
      ...(noColor ? [{ color: '' }] : []),
    ];
    // El mínimo se lee antes: lo usan el filtro de estado y el `status` de cada variante.
    const { lowStockThreshold } = await storeSettings(this.prisma);
    const statusFilter: Prisma.IntFilter | undefined = {
      OUT: { equals: 0 },
      LOW: { gt: 0, lte: lowStockThreshold },
      LOW_OR_OUT: { lte: lowStockThreshold },
      none: undefined,
    }[query.stockStatus ?? 'none'];
    // Con includeInactive, el estado incluye también las variantes dadas de baja (siempre con stock 0).
    const variantWhere: Prisma.ProductVariantWhereInput = {
      ...(includeInactive ? {} : { active: true }),
      ...(query.sizeId === undefined ? {} : { sizeId: query.sizeId }),
      ...(colorFilters.length ? { AND: colorFilters } : {}),
      ...(statusFilter ? { stock: statusFilter } : {}),
    };
    const filtersVariants =
      query.sizeId !== undefined ||
      colorFilters.length > 0 ||
      statusFilter !== undefined;
    // Proveedor (S4 §3.10.2): con supplierId y noSupplier juntos no encuentra nada, como noColor.
    const supplierFilters: Prisma.ProductWhereInput[] = [
      ...(query.supplierId === undefined
        ? []
        : [{ supplierId: query.supplierId }]),
      ...(query.noSupplier === 'true' ? [{ supplierId: null }] : []),
    ];
    const where: Prisma.ProductWhereInput = {
      ...(includeInactive ? {} : { active: true }),
      ...(query.categoryId === undefined
        ? {}
        : { categoryId: query.categoryId }),
      ...(supplierFilters.length ? { AND: supplierFilters } : {}),
      ...(query.q === undefined
        ? {}
        : {
            OR: [
              { name: { contains: likeText(query.q), mode: 'insensitive' } },
              { code: { contains: likeText(query.q), mode: 'insensitive' } },
            ],
          }),
      ...(filtersVariants ? { variants: { some: variantWhere } } : {}),
    };

    const [total, products] = await this.prisma.$transaction([
      this.prisma.product.count({ where }),
      this.prisma.product.findMany({
        where,
        include: {
          ...productInclude,
          variants: { ...productInclude.variants, where: variantWhere },
        },
        orderBy: [{ name: 'asc' }, { code: 'asc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
    ]);

    // totalStock suma todas las variantes activas, aunque `variants` venga filtrado (§2).
    const sums = await this.prisma.productVariant.groupBy({
      by: ['productId'],
      where: { productId: { in: products.map((p) => p.id) }, active: true },
      _sum: { stock: true },
    });
    const stockOf = new Map(sums.map((s) => [s.productId, s._sum.stock ?? 0]));

    return {
      items: products.map((p) =>
        toProductView(p, role, lowStockThreshold, stockOf.get(p.id) ?? 0),
      ),
      total,
      page: query.page,
      pageSize: query.pageSize,
      lowStockThreshold,
    };
  }

  /**
   * GET /products/colors: los colores de las variantes activas de prendas activas, sin repetir y sin
   * importar mayúsculas (el filtro `color` tampoco las distingue, §8 #6). Si un color está escrito de
   * varias formas ("Negro" y "negro"), se muestra la que más se usa. Las variantes sin color no cuentan.
   * Orden alfabético.
   */
  async colors(): Promise<string[]> {
    const rows = await this.prisma.productVariant.groupBy({
      by: ['color'],
      where: { active: true, color: { not: '' }, product: { active: true } },
      _count: { _all: true },
    });
    const best = new Map<string, { color: string; count: number }>();
    for (const row of rows) {
      const key = row.color.toLocaleLowerCase('es');
      const current = best.get(key);
      if (!current || row._count._all > current.count) {
        best.set(key, { color: row.color, count: row._count._all });
      }
    }
    return [...best.values()]
      .map((b) => b.color)
      .sort((a, b) => a.localeCompare(b, 'es', { sensitivity: 'base' }));
  }

  /** GET /products/:id: a la empleada, sin costo ni % y 404 si está dada de baja (§8 #14). */
  async findOne(
    id: number,
    role: UserRole,
  ): Promise<ProductPublic | ProductOwner> {
    const product = await this.prisma.product.findUnique({
      where: { id },
      include: productInclude,
    });
    if (!product || (role !== UserRole.OWNER && !product.active)) {
      throw productNotFound();
    }
    const { lowStockThreshold } = await storeSettings(this.prisma);
    return toProductView(product, role, lowStockThreshold);
  }

  /**
   * POST /products (§3.3.3). En una transacción: la prenda, sus variantes, un `INITIAL_LOAD` por
   * cada variante con stock > 0 y la primera fila del historial de precios (RNF-08, RNF-09).
   */
  async create(dto: CreateProductDto, actor: AuthUser): Promise<ProductOwner> {
    const variants = (dto.variants ?? []).map((v) => ({
      sizeId: v.sizeId,
      color: v.color ?? '',
      stock: v.stock,
    }));
    const keys = variants.map((v) => `${v.sizeId}|${v.color.toLowerCase()}`);
    if (new Set(keys).size !== keys.length) {
      throw new ApiException(
        HttpStatus.BAD_REQUEST,
        'DUPLICATE_VARIANT',
        'Hay dos variantes con el mismo talle y color',
      );
    }

    const quantityPrices = sortedQuantityPrices(dto.quantityPrices ?? []);

    try {
      const id = await this.prisma.$transaction(async (tx) => {
        const settings = await storeSettings(tx);
        await this.ensureActiveCategory(tx, dto.categoryId);
        await this.ensureSizes(
          tx,
          variants.map((v) => v.sizeId),
        );
        await this.ensureCodeFree(tx, dto.code);
        const supplierId = dto.supplierId ?? null;
        if (supplierId !== null)
          await this.ensureActiveSupplier(tx, supplierId);

        const cashOnly = dto.cashOnly ?? false;
        const cashPrice = decimal(dto.cashPrice);
        const prices = {
          cost: decimalOrNull(dto.cost),
          cashPrice,
          ...resolveCardPricing({
            cashOnly,
            cashPrice,
            cardPrice: decimalOrUndefined(dto.cardPrice),
            cardSurchargePct: decimalOrUndefined(dto.cardSurchargePct),
            defaultCardSurchargePct: settings.defaultCardSurchargePct,
          }),
          promoPrice: decimalOrNull(dto.promoPrice),
        };

        const product = await tx.product.create({
          data: {
            code: dto.code,
            name: dto.name,
            categoryId: dto.categoryId,
            supplierId,
            cashOnly,
            ...prices,
          },
        });
        await this.saveQuantityPrices(tx, product.id, quantityPrices);
        for (const v of variants) {
          const variant = await tx.productVariant.create({
            data: { productId: product.id, ...v },
          });
          if (v.stock > 0) {
            await tx.stockMovement.create({
              data: {
                variantId: variant.id,
                type: StockMovementType.INITIAL_LOAD,
                quantity: v.stock,
                stockAfter: v.stock,
                reason: 'Alta de la prenda',
                userId: actor.id,
              },
            });
          }
        }
        await tx.productPriceHistory.create({
          data: {
            productId: product.id,
            ...prices,
            quantityPrices: quantityPricesJson(quantityPrices),
            changedById: actor.id,
          },
        });
        return product.id;
      });
      return (await this.findOne(id, UserRole.OWNER)) as ProductOwner;
    } catch (error) {
      if (isUniqueViolation(error)) throw codeTaken();
      throw error;
    }
  }

  /**
   * PATCH /products/:id (§3.3.4). No toca variantes ni stock. Si cambia el efectivo o el % y no
   * viene el precio tarjeta, se recalcula; cambiar solo la promo no lo recalcula (§8 #9). Si cambia
   * algún precio, el costo o el %, se agrega una fila al historial en la misma transacción.
   * `quantityPrices` reemplaza la lista entera; si no viene, no cambia (S4 §3.11.2).
   * Proveedor y "solo contado": contrato S4 §3.10.2 (precio tarjeta en `resolveCardPricing`).
   */
  async update(
    id: number,
    dto: UpdateProductDto,
    actor: AuthUser,
  ): Promise<ProductOwner> {
    try {
      await this.prisma.$transaction(async (tx) => {
        // Una edición por prenda a la vez: el historial queda en orden.
        await tx.$queryRaw`SELECT id FROM products WHERE id = ${id} FOR UPDATE`;
        const current = await tx.product.findUnique({
          where: { id },
          include: { quantityPrices: { orderBy: { quantity: 'asc' } } },
        });
        if (!current) throw productNotFound();
        const newQuantityPrices =
          dto.quantityPrices && sortedQuantityPrices(dto.quantityPrices);
        if (dto.categoryId !== undefined) {
          await this.ensureActiveCategory(tx, dto.categoryId);
        }
        if (dto.code !== undefined) await this.ensureCodeFree(tx, dto.code, id);
        if (dto.supplierId !== undefined && dto.supplierId !== null) {
          await this.ensureActiveSupplier(tx, dto.supplierId);
        }

        const cashOnly = dto.cashOnly ?? current.cashOnly;
        const cashPrice =
          dto.cashPrice === undefined
            ? current.cashPrice
            : decimal(dto.cashPrice);
        // Solo se lee el % del local cuando hace falta: al volver a prenda común sin % (S4 §8 #28).
        const defaultCardSurchargePct =
          !cashOnly && current.cashOnly && dto.cardSurchargePct === undefined
            ? (await storeSettings(tx)).defaultCardSurchargePct
            : new Decimal(0);
        const prices = {
          cost: dto.cost === undefined ? current.cost : decimalOrNull(dto.cost),
          cashPrice,
          ...resolveCardPricing({
            cashOnly,
            cashPrice,
            cardPrice: decimalOrUndefined(dto.cardPrice),
            cardSurchargePct: decimalOrUndefined(dto.cardSurchargePct),
            defaultCardSurchargePct,
            current,
          }),
          promoPrice:
            dto.promoPrice === undefined
              ? current.promoPrice
              : decimalOrNull(dto.promoPrice),
        };

        await tx.product.update({
          where: { id },
          data: {
            code: dto.code,
            name: dto.name,
            categoryId: dto.categoryId,
            supplierId: dto.supplierId,
            cashOnly,
            ...prices,
          },
        });
        const quantityPrices =
          newQuantityPrices ??
          current.quantityPrices.map((q) => ({
            quantity: q.quantity,
            totalPrice: q.totalPrice.toNumber(),
          }));
        const quantityPricesChanged =
          quantityPrices.length !== current.quantityPrices.length ||
          quantityPrices.some((q, i) => {
            const old = current.quantityPrices[i];
            return (
              q.quantity !== old.quantity ||
              !old.totalPrice.equals(q.totalPrice)
            );
          });
        if (quantityPricesChanged) {
          await tx.productQuantityPrice.deleteMany({
            where: { productId: id },
          });
          await this.saveQuantityPrices(tx, id, quantityPrices);
        }
        // Cambiar "solo contado" siempre cambia el precio tarjeta (pasa a null o deja de serlo): queda en el
        // historial. Cambiar solo el proveedor, no (S4 §3.10.2).
        const pricesChanged =
          quantityPricesChanged ||
          !sameDecimal(prices.cost, current.cost) ||
          !sameDecimal(prices.cashPrice, current.cashPrice) ||
          !sameDecimal(prices.cardPrice, current.cardPrice) ||
          !sameDecimal(prices.promoPrice, current.promoPrice) ||
          !sameDecimal(prices.cardSurchargePct, current.cardSurchargePct);
        if (pricesChanged) {
          await tx.productPriceHistory.create({
            data: {
              productId: id,
              ...prices,
              quantityPrices: quantityPricesJson(quantityPrices),
              changedById: actor.id,
            },
          });
        }
      });
    } catch (error) {
      if (isUniqueViolation(error)) throw codeTaken();
      throw error;
    }
    return (await this.findOne(id, UserRole.OWNER)) as ProductOwner;
  }

  /**
   * GET /products/:id/price-history (§3.5): la más nueva primero; si dos tienen la misma fecha,
   * desempata el id. Solo la jefa, así que puede ver el de una prenda dada de baja.
   */
  async priceHistory(id: number): Promise<PriceHistoryRow[]> {
    const product = await this.prisma.product.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!product) throw productNotFound();
    const rows = await this.prisma.productPriceHistory.findMany({
      where: { productId: id },
      include: { changedBy: { select: { id: true, name: true } } },
      orderBy: [{ changedAt: 'desc' }, { id: 'desc' }],
    });
    return rows.map((row) => ({
      cost: row.cost === null ? null : row.cost.toNumber(),
      cashPrice: row.cashPrice.toNumber(),
      cardPrice: numberOrNull(row.cardPrice),
      promoPrice: numberOrNull(row.promoPrice),
      cardSurchargePct: numberOrNull(row.cardSurchargePct),
      quantityPrices: row.quantityPrices as unknown as QuantityPriceView[],
      changedBy: row.changedBy,
      changedAt: row.changedAt.toISOString(),
    }));
  }

  /** DELETE /products/:id (§3.3.5): baja lógica; no toca variantes, stock ni historial. */
  async deactivate(id: number): Promise<void> {
    const { count } = await this.prisma.product.updateMany({
      where: { id },
      data: { active: false },
    });
    if (count === 0) throw productNotFound();
  }

  /** POST /products/:id/reactivate (§3.3.6). */
  async reactivate(id: number): Promise<ProductOwner> {
    const { count } = await this.prisma.product.updateMany({
      where: { id },
      data: { active: true },
    });
    if (count === 0) throw productNotFound();
    return (await this.findOne(id, UserRole.OWNER)) as ProductOwner;
  }

  private async saveQuantityPrices(
    tx: Tx,
    productId: number,
    list: QuantityPriceView[],
  ) {
    if (list.length === 0) return;
    await tx.productQuantityPrice.createMany({
      data: list.map(({ quantity, totalPrice }) => ({
        productId,
        quantity,
        totalPrice: decimal(totalPrice),
      })),
    });
  }

  private async ensureActiveCategory(tx: Tx, categoryId: number) {
    const category = await tx.category.findFirst({
      where: { id: categoryId, active: true },
      select: { id: true },
    });
    if (!category) {
      throw new ApiException(
        HttpStatus.BAD_REQUEST,
        'CATEGORY_NOT_FOUND',
        'No existe esa categoría',
      );
    }
  }

  /** Proveedor activo (S4 §3.10.2); si no, 400 SUPPLIER_NOT_FOUND. */
  private async ensureActiveSupplier(tx: Tx, supplierId: number) {
    const supplier = await tx.supplier.findFirst({
      where: { id: supplierId, active: true },
      select: { id: true },
    });
    if (!supplier) throw supplierNotFound();
  }

  private async ensureSizes(tx: Tx, sizeIds: number[]) {
    const unique = [...new Set(sizeIds)];
    if (unique.length === 0) return;
    const found = await tx.size.findMany({
      where: { id: { in: unique } },
      select: { kind: true },
    });
    if (found.length !== unique.length) throw sizeNotFound();
    if (found.some((size) => size.kind === SizeKind.UNASSIGNED))
      throw unassignedSizeNotAllowed();
  }

  /**
   * El código ya viene en mayúsculas (§8 #1). Se busca sin importar mayúsculas por si hay códigos
   * viejos cargados de otra forma; el índice único de la base cubre las altas simultáneas.
   */
  private async ensureCodeFree(tx: Tx, code: string, exceptId?: number) {
    const existing = await tx.product.findFirst({
      where: {
        code: { equals: code, mode: 'insensitive' },
        ...(exceptId === undefined ? {} : { id: { not: exceptId } }),
      },
      select: { id: true },
    });
    if (existing) throw codeTaken();
  }
}

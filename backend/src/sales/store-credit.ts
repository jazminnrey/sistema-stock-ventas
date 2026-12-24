import { HttpStatus } from '@nestjs/common';
import { PriceList, Prisma, SaleStatus } from '@prisma/client';
import { fromDateColumn } from '../closed-days/business-days.js';
import { ApiException } from '../common/api-exception.js';
import { todayInArgentina } from '../common/date-range.js';
import { priceDeliveries } from '../exchanges/quote.js';
import type { SaleVariant } from './price-lines.js';
import { sum } from './pricing.js';

const ZERO = new Prisma.Decimal(0);

/** Usos que cuentan: los de ventas sin anular. Al anular la venta, el saldo vuelve solo (§7.4). */
export const VALID_USES = {
  where: { sale: { status: SaleStatus.COMPLETED } },
  orderBy: { id: 'asc' },
} satisfies Prisma.StoreCredit$usesArgs;

/** Lo que queda sin gastar, sin mirar el vencimiento. */
export function unspent(credit: {
  originalAmount: Prisma.Decimal;
  uses: { amount: Prisma.Decimal }[];
}): Prisma.Decimal {
  return credit.originalAmount.sub(sum(credit.uses.map((u) => u.amount)));
}

/** Un saldo listo para usar en una venta. */
export interface UsableCredit {
  id: number;
  holderName: string;
  expiresOn: string;
  available: Prisma.Decimal;
  /** Lista de precios con la que se generó: la de la venta, la seña o la cuenta de origen (§7.2). */
  originList: PriceList;
}

type Db = Pick<Prisma.TransactionClient, 'storeCredit'>;

/** Trae un saldo que se pueda usar hoy. Al vender, ya tiene que estar bloqueado. */
export async function usableCredit(db: Db, id: number): Promise<UsableCredit> {
  const row = await db.storeCredit.findUnique({
    where: { id },
    include: {
      uses: VALID_USES,
      exchange: { select: { sale: { select: { priceList: true } } } },
      reservation: {
        select: { kind: true, customer: { select: { cashPrice: true } } },
      },
    },
  });
  if (!row) {
    throw new ApiException(
      HttpStatus.NOT_FOUND,
      'STORE_CREDIT_NOT_FOUND',
      'No existe ese saldo a favor',
    );
  }
  const available = unspent(row);
  if (available.lessThanOrEqualTo(0)) {
    throw new ApiException(
      HttpStatus.CONFLICT,
      'STORE_CREDIT_USED',
      'Ese saldo a favor ya se usó',
    );
  }
  const expiresOn = fromDateColumn(row.expiresOn);
  if (todayInArgentina() > expiresOn) {
    throw new ApiException(
      HttpStatus.CONFLICT,
      'STORE_CREDIT_EXPIRED',
      `Ese saldo a favor venció el ${expiresOn.split('-').reverse().join('/')}`,
    );
  }
  const { exchange, reservation, holderName } = row;
  // La cuenta va a precio tarjeta, salvo las fichas con precio efectivo; la seña, a precio efectivo.
  const originList = reservation
    ? reservation.kind === 'ACCOUNT' && !reservation.customer.cashPrice
      ? PriceList.CARD
      : PriceList.CASH
    : (exchange?.sale?.priceList ?? PriceList.CASH);
  return { id, holderName, expiresOn, available, originList };
}

/**
 * La cuenta de una venta con saldo a favor (§7.2), igual que la de un cambio (§4.3). Primero con la lista de
 * origen del saldo: si alcanza, no se cobra nada y queda el resto. Si no alcanza, vale la lista de cómo se
 * paga lo que falta; si con esa la diferencia desaparece, no se cobra nada y el saldo se gasta entero: elegir
 * el medio de pago no genera plata a favor.
 */
export function quoteWithCredit<
  T extends { quantity: number; variant: SaleVariant },
>(
  lines: T[],
  credit: Pick<UsableCredit, 'available' | 'originList'>,
  paymentList: PriceList,
) {
  const { available, originList } = credit;
  const withList = (priceList: PriceList) => {
    const priced = priceDeliveries([], lines, priceList);
    return {
      priceList,
      lines: priced,
      total: sum(priced.map((l) => l.lineTotal)),
    };
  };
  const origin = withList(originList);
  if (origin.total.lessThanOrEqualTo(available)) {
    return { ...origin, used: origin.total, amountDue: ZERO };
  }
  const paid = withList(paymentList);
  return {
    ...paid,
    used: available,
    amountDue: Prisma.Decimal.max(ZERO, paid.total.sub(available)),
  };
}

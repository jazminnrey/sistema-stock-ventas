import { ValidateBy } from 'class-validator';
import { isDay } from '../../common/date-range.js';
import { isSalesYear, YEAR_MESSAGE } from './monthly-sales.query.js';

/** GET /sales/daily (HU-31). */
export class DailySalesQuery {
  /** aaaa-mm, de 2026 al año actual. */
  @ValidateBy(
    {
      name: 'isSalesMonth',
      validator: {
        validate: (v) =>
          typeof v === 'string' &&
          isDay(`${v}-01`) &&
          isSalesYear(Number(v.slice(0, 4))),
      },
    },
    { message: `El mes tiene que ser aaaa-mm. ${YEAR_MESSAGE}` },
  )
  month: string;
}

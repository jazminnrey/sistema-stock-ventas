import { ReservationsModule } from './reservations/reservations.module.js';
import { CashModule } from './cash/cash.module.js';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER, APP_PIPE } from '@nestjs/core';
import { AuthModule } from './auth/auth.module.js';
import { CatalogModule } from './catalog/catalog.module.js';
import { ClosedDaysModule } from './closed-days/closed-days.module.js';
import { ExchangesModule } from './exchanges/exchanges.module.js';
import { ExportsModule } from './exports/exports.module.js';
import { HttpExceptionFilter } from './common/http-exception.filter.js';
import { createValidationPipe } from './common/validation.js';
import { HealthModule } from './health/health.module.js';
import { LegacyStockModule } from './legacy-stock/legacy-stock.module.js';
import { LegacyTrialsModule } from './legacy-trials/legacy-trials.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { ProductsModule } from './products/products.module.js';
import { SalesModule } from './sales/sales.module.js';
import { SettingsModule } from './settings/settings.module.js';
import { StockMovementsModule } from './stock-movements/stock-movements.module.js';
import { SuppliersModule } from './suppliers/suppliers.module.js';
import { UsersModule } from './users/users.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    PrismaModule,
    AuthModule,
    HealthModule,
    UsersModule,
    CatalogModule,
    ProductsModule,
    SettingsModule,
    CashModule,
    ReservationsModule,
    SalesModule,
    StockMovementsModule,
    ExportsModule,
    SuppliersModule,
    LegacyStockModule,
    LegacyTrialsModule,
    ClosedDaysModule,
    ExchangesModule,
  ],
  providers: [
    // Registrados acá (y no en main.ts) para que la app y los e2e usen lo mismo.
    { provide: APP_PIPE, useFactory: createValidationPipe },
    { provide: APP_FILTER, useClass: HttpExceptionFilter },
  ],
})
export class AppModule {}

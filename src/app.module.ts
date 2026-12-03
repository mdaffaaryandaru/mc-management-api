import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AuditModule } from './modules/audit/audit.module';
import { AuthModule } from './modules/auth/auth.module';
import { DatabaseModule } from './core/database/database.module';
import { RolesModule } from './modules/roles/roles.module';
import { SettingsModule } from './modules/settings/settings.module';
import { UsersModule } from './modules/users/users.module';
import { MenusModule } from './modules/menus/menus.module';
import { RegionsModule } from './modules/regions/regions.module';
import { EventCategoriesModule } from './modules/event-categories/event-categories.module';
import { ServiceCatalogsModule } from './modules/service-catalogs/service-catalogs.module';
import { IncomeCategoriesModule } from './modules/income-categories/income-categories.module';
import { ExpenseCategoriesModule } from './modules/expense-categories/expense-categories.module';
import { BankAccountsModule } from './modules/bank-accounts/bank-accounts.module';
import { MessageTemplatesModule } from './modules/message-templates/message-templates.module';
import { EventsInvoicesModule } from './modules/events-invoices/events-invoices.module';
import { TransactionsModule } from './modules/transactions/transactions.module';
import { FinanceModule } from './modules/finance/finance.module';
import { DashboardModule } from './modules/dashboard/dashboard.module';
import { WhatsappModule } from './modules/whatsapp/whatsapp.module';
import { GoogleCalendarModule } from './modules/google-calendar/google-calendar.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    MongooseModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        uri: configService.getOrThrow<string>('MONGODB_URI'),
        autoIndex: true,
      }),
    }),
    DatabaseModule,
    AuditModule,
    UsersModule,
    RolesModule,
    SettingsModule,
    AuthModule,
    MenusModule,
    RegionsModule,
    EventCategoriesModule,
    ServiceCatalogsModule,
    IncomeCategoriesModule,
    ExpenseCategoriesModule,
    BankAccountsModule,
    MessageTemplatesModule,
    EventsInvoicesModule,
    TransactionsModule,
    FinanceModule,
    DashboardModule,
    WhatsappModule,
    GoogleCalendarModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}

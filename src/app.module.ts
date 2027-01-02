import { Module, ValidationPipe } from '@nestjs/common';
import { APP_FILTER, APP_PIPE } from '@nestjs/core';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ApolloDriver, type ApolloDriverConfig } from '@nestjs/apollo';
import { GraphQLModule } from '@nestjs/graphql';
import type { Request, Response } from 'express';
import { AmenityModule } from './amenity/amenity.module.js';
import { RoomModule } from './room/room.module.js';
import { RoomTypeModule } from './room-type/room-type.module.js';
import { HotelBrandModule } from './hotel-brand/brand.module.js';
import { HotelModule } from './hotel/hotel.module.js';
import { CountryModule } from './country/country.module.js';
import { CityModule } from './city/city.module.js';
import { CategoryModule } from './category/category.module.js';
import { AuthModule } from './auth/auth.module.js';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { validateEnvironment, type Environment } from './config/environment.js';
import { DatabaseModule } from './database/database.module.js';
import { HealthModule } from './health/health.module.js';
import { AppResolver } from './graphql/app.resolver.js';
import { I18nModule } from './i18n/i18n.module.js';
import { I18nService } from './i18n/i18n.service.js';
import { BookingModule } from './booking/booking.module.js';
import { SearchModule } from './search/search.module.js';
import { HttpExceptionFilter } from './common/filters/http-exception.filter.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      ignoreEnvFile: process.env.NODE_ENV === 'test',
      validate: validateEnvironment,
    }),
    DatabaseModule,
    HealthModule,
    AuthModule,
    CountryModule,
    CityModule,
    CategoryModule,
    AmenityModule,
    HotelModule,
    HotelBrandModule,
    RoomTypeModule,
    RoomModule,
    SearchModule,
    BookingModule,
    GraphQLModule.forRootAsync<ApolloDriverConfig>({
      driver: ApolloDriver,
      imports: [I18nModule],
      inject: [ConfigService, I18nService],
      useFactory: (
        config: ConfigService<Environment, true>,
        i18n: I18nService,
      ) => ({
        autoSchemaFile: true,
        path: '/graphql',
        context: ({ req, res }: { req: Request; res: Response }) => ({
          req,
          res,
          catalogLocale: i18n.forRequest(req, res),
        }),
        playground: config.get('NODE_ENV', { infer: true }) === 'development',
        introspection:
          config.get('NODE_ENV', { infer: true }) === 'development',
        formatError: (error) => ({
          message:
            error.extensions?.code === 'INTERNAL_SERVER_ERROR'
              ? 'Internal server error'
              : error.message,
          extensions: {
            code: error.extensions?.code ?? 'INTERNAL_SERVER_ERROR',
          },
        }),
      }),
    }),
  ],
  controllers: [AppController],
  providers: [
    AppService,
    AppResolver,
    {
      provide: APP_PIPE,
      useFactory: () =>
        new ValidationPipe({
          transform: true,
          whitelist: true,
          forbidNonWhitelisted: true,
        }),
    },
    { provide: APP_FILTER, useClass: HttpExceptionFilter },
  ],
})
export class AppModule {}

import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Environment } from '../config/environment.js';
import { LocalMediaStorage } from './local-media.storage.js';
import { MediaController } from './media.controller.js';
import { HospitalityMediaResolver, MediaResolver } from './media.resolver.js';

@Module({
  controllers: [MediaController],
  providers: [
    MediaResolver,
    HospitalityMediaResolver,
    {
      provide: LocalMediaStorage,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Environment, true>) =>
        new LocalMediaStorage(
          config.get('MEDIA_STORAGE_ROOT', { infer: true }),
          config.get('MEDIA_PUBLIC_BASE_URL', { infer: true }),
        ),
    },
  ],
  exports: [LocalMediaStorage],
})
export class MediaModule {}

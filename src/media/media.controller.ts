import {
  Controller,
  Get,
  NotFoundException,
  Req,
  Res,
  StreamableFile,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { LocalMediaStorage } from './local-media.storage.js';

@Controller('uploads')
export class MediaController {
  constructor(private readonly storage: LocalMediaStorage) {}

  @Get([':area/:owner/:filename', 'rooms/:hotel/:roomType/:filename'])
  async image(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const asset = await this.storage.read(request.originalUrl.split('?')[0]);
    if (!asset) throw new NotFoundException();
    response.set({
      'Cache-Control': 'public, max-age=3600, must-revalidate',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; sandbox",
    });
    return new StreamableFile(asset.bytes, {
      type: asset.contentType,
      length: asset.bytes.length,
    });
  }
}

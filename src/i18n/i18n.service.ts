import { Injectable, UnauthorizedException } from '@nestjs/common';
import type { Request, Response } from 'express';
import { AuthService } from '../auth/auth.service.js';
import { DEFAULT_LOCALE, negotiateLocale, type Locale } from './locale.js';

@Injectable()
export class I18nService {
  constructor(private readonly auth: AuthService) {}

  forRequest(req: Request, res: Response): () => Promise<Locale> {
    let selected: Promise<Locale> | undefined;
    return () =>
      (selected ??= this.resolve(req).then((locale) => {
        res.vary('Accept-Language');
        res.vary('Authorization');
        res.setHeader('Content-Language', locale);
        return locale;
      }));
  }

  private async resolve(req: Request): Promise<Locale> {
    const header = req.headers['accept-language'];
    if (header !== undefined) return negotiateLocale(header);
    const token = /^Bearer ([^\s]+)$/i.exec(
      req.headers.authorization ?? '',
    )?.[1];
    if (!token || token.length > 4096) return DEFAULT_LOCALE;
    try {
      return (await this.auth.authenticate(token)).member
        .memberPreferredLanguage;
    } catch (error) {
      if (error instanceof UnauthorizedException) return DEFAULT_LOCALE;
      throw error;
    }
  }
}

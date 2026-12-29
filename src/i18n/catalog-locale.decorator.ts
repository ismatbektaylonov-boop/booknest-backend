import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import { GqlExecutionContext } from '@nestjs/graphql';
import type { Locale } from './locale.js';

export const CatalogLocale = createParamDecorator(
  (_, context: ExecutionContext) =>
    GqlExecutionContext.create(context)
      .getContext<{ catalogLocale: () => Promise<Locale> }>()
      .catalogLocale(),
);

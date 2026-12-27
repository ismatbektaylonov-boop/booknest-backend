import { Query, Resolver } from '@nestjs/graphql';

import { Public } from '../auth/auth.decorators.js';

@Resolver()
export class AppResolver {
  @Public()
  @Query(() => String)
  hello(): string {
    return 'BookNest API';
  }
}

import { Args, Query, Resolver } from '@nestjs/graphql';
import { Public } from '../auth/auth.decorators.js';
import { CatalogLocale } from '../i18n/catalog-locale.decorator.js';
import type { Locale } from '../i18n/locale.js';
import { SearchHotelsInput, SearchSuggestionsInput } from './search.dto.js';
import { HotelSearchPage, SearchSuggestions } from './search.model.js';
import { SearchService } from './search.service.js';

@Resolver()
export class SearchResolver {
  constructor(private readonly search: SearchService) {}

  @Public()
  @Query(() => HotelSearchPage)
  searchHotels(
    @Args('input') input: SearchHotelsInput,
    @CatalogLocale() locale: Locale,
  ) {
    return this.search.searchHotels(input, locale);
  }

  @Public()
  @Query(() => SearchSuggestions)
  getSearchSuggestions(
    @Args('input') input: SearchSuggestionsInput,
    @CatalogLocale() locale: Locale,
  ) {
    return this.search.getSearchSuggestions(input, locale);
  }
}

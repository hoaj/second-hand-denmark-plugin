// From captures/listing-search/FilterLocationByAreaListItem.shape.json: the area column of the
// search page. The values are the slugs the search's `area` filter takes (countries, regions and their
// towns); a country's countryCode tells Danish areas (DK, GL, FO) from foreign ones.
import { z } from "zod";
import { defineOperation } from "../runtime/operation";

const area = z.object({ value: z.string().min(1), title: z.string().min(1), count: z.number().nullable() });

export default defineOperation({
  name: "FilterLocationByAreaListItem",
  effect: "read",
  graphql: `query FilterLocationByAreaListItem($filterQuery: SearchFiltersInput!) {
  filterAreasGrouped(filterQuery: $filterQuery) {
    countries {
      country { countryCode value title count }
      regions {
        region { value title count }
        cities { value title count }
      }
    }
  }
}`,
  variables: z.object({
    filterQuery: z.object({ sorting: z.string().min(1), weapons: z.boolean(), categoryFields: z.array(z.unknown()) }),
  }),
  response: z.object({
    data: z.object({
      filterAreasGrouped: z.object({
        countries: z.array(z.object({ country: area.extend({ countryCode: z.string().min(1) }), regions: z.array(z.object({ region: area, cities: z.array(area) })) })),
      }),
    }),
  }),
  needs: { filterQuery: { value: { sorting: "Relevancy", weapons: true, categoryFields: [] } } },
});

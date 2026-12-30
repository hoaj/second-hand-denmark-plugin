// From captures/listing-show/POST-1-indexes-id-objects.shape.json.
// Algolia's get-objects: a POST that only reads. One result per requested id, null for an id the index lacks.
import { z } from "zod";
import { defineOperation } from "../runtime/operation";
import { ATTRIBUTES, INDEX, item } from "../lib/sellpy";

export default defineOperation({
  name: "POST /1/indexes/*/objects",
  effect: "read",
  rest: { method: "POST", path: "/1/indexes/*/objects", body: (v) => ({ requests: v.requests }) },
  variables: z.object({
    requests: z.array(z.object({ indexName: z.string().min(1), objectID: z.string().min(1), attributesToRetrieve: z.array(z.string()).optional() })).min(1),
  }),
  response: z.object({ results: z.array(item.nullable()).min(1) }),
  needs: {
    requests: {
      from: "POST /1/indexes/*/queries",
      pick: (r) => {
        const id = r.results[0]?.hits[0]?.objectID;
        return id && [{ indexName: INDEX.newest, objectID: id, attributesToRetrieve: ATTRIBUTES }];
      },
    },
  },
});

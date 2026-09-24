# Research notes: POST /products/bulk

Source: working tree on `feature/http-mcp-server` (includes the uncommitted PATCH /products/bulk-status work).

## 1. Model (`src/models/product.js`)

**Store shape:** two module-level Maps, kept in sync on every write (`src/models/product.js:3-4`):
```js
const byId = new Map();
const bySku = new Map();
```
`bySku` holds archived products too, so SKU uniqueness covers archived items (matches the OpenAPI note "unique across all products, including archived ones").

**create()** (`src/models/product.js:43-64`): uuid v4 id, `createdAt: new Date()`, `archivedAt: null`, `description ?? null`, `status ?? "active"`. It returns the stored object.
```js
if (bySku.has(data.sku)) throw new Error("sku already exists");
const product = { id: uuidv4(), ..., createdAt: new Date(), archivedAt: null };
byId.set(product.id, product);
bySku.set(product.sku, product);
return product;
```
**How errors are signalled:**
- `create` throws a plain `Error` with no `statusCode` (`:44-47`). If this reaches errorHandler, it becomes a **500 "Internal server error"**. The controller therefore checks SKU with `findBySku` *before* calling `create` (see section 3).
- Lookups and mutations return `null` or `false` when nothing is found: `findById` (`:36-39`), `findBySku` (`:41`), `update` (`:66-68`), `delete` (`:82-84`), `restore` (`:92-94`).

**Export** is a default object (`:107`). Add `bulkCreate` to it:
```js
export default { findAll, findById, findBySku, create, update, delete: deleteById, restore, reset };
```

**Reset:** the method is `reset()` (`:102-105`), **not `clearAll()`**. CLAUDE.md and `.claude/rules/testing.md` say `productModel.clearAll()`, but no such method exists. Tests use `Product.reset()`. Either keep using `reset()` or add a `clearAll` alias. Decide this explicitly.

**Suggested bulkCreate shape (atomic):** validate every item first (existing SKUs via `bySku.has`, and duplicates within the batch via a `Set`), then call `create` for each item. Pre-checking the whole batch is what guarantees no partial saves, because `create` throws on the first conflict after earlier items are already stored. Keep the function to 30 lines or fewer (user rule), use arrow functions and const.

## 2. Validators (`src/validators/productValidator.js`)

- Named exports are arrays of `[...rules, handleValidationErrors]` (`:60-63`):
  ```js
  export const validateBulkStatus = [...bulkStatusFieldRules, handleValidationErrors];
  ```
- Rules use `body(...)` / `query(...)` with `.custom(fn).withMessage(msg).bail()` chains. `isIn(ENUM)` is used for enums (`:24-31`). The helper predicates are pure arrow functions (`:7-15`): `isPresent`, `isString`, `isValidSkuFormat`, `isValidPrice`, `isValidStock`, `isNonEmptyStringArray`.
- Exported enums: `CATEGORY_VALUES`, `STATUS_VALUES` (`:4-5`).
- Shared 422 middleware (`:17-22`). It joins all messages into ONE string and returns **no details array**:
  ```js
  const handleValidationErrors = (req, res, next) => {
    const result = validationResult(req);
    if (result.isEmpty()) return next();
    next(new ApiError(422, result.array().map((err) => err.msg).join("; ")));
  };
  ```
- `result.array()` items have `{ type, msg, path, location, value }`. For nested fields, `path` looks like `products[2].sku`, which is useful for `details`.
- express-validator wildcards work for arrays: `body("products.*.sku")`, `body("products.*.price")`, and so on. So you can reuse the create rules by rewriting their field names with a `products.*.` prefix.

## 3. Controllers (`src/controllers/productController.js`)

- Imports (`:1-4`): `Product` (default model), `successResponse` from `src/utils/response.js`, `ApiError` from errorHandler, `catchAsync`.
- Every handler is `export const x = catchAsync(async (req, res, next) => {...})`.
- Errors are passed with `return next(new ApiError(status, msg))`, for example 404 (`:29`) and 409 (`:35`):
  ```js
  if (Product.findBySku(req.body.sku)) return next(new ApiError(409, "sku already exists"));
  const product = Product.create(pickFields(req.body, CREATABLE_FIELDS));
  res.status(201).json(successResponse(product));
  ```
- `pickFields(body, fields)` together with `CREATABLE_FIELDS` (`:6-10`) whitelists input. Use it for each bulk item (rule: never pass raw body, and never let caller set id/createdAt/archivedAt).
- **Closest analogue, bulkUpdateStatus** (`:54-64`): all-or-nothing, so it checks everything first and only then mutates.
  ```js
  const missingIds = ids.filter((id) => !Product.findById(id));
  if (missingIds.length > 0) {
    return next(new ApiError(404, `Product(s) not found: ${missingIds.join(", ")}`));
  }
  const products = ids.map((id) => Product.update(id, { status }));
  res.status(200).json(successResponse(products));
  ```
  It lists the offending ids in the error message. Follow the same pattern for conflicting SKUs.
- Envelope helpers (`src/utils/response.js:1-3`):
  ```js
  export const successResponse = (data) => ({ success: true, data, error: null });
  export const errorResponse = (error) => ({ success: false, data: null, error });
  ```
  Success for bulk: `res.status(201).json(successResponse({ created: products.length, products }))`.

## 4. Routes (`src/routes/products.js`)

- The router imports named controllers and validators (`:2-11`). Validators run as middleware before the handler: `router.patch("/bulk-status", validateBulkStatus, bulkUpdateStatus);` (`:18`).
- **Ordering:** `/bulk-status` is registered before `/:id` (`:18-19`) so it is not captured as an id. For `POST /bulk` there is currently **no `POST /:id` route**, so there's no conflict. Still, register `router.post("/bulk", validateBulk, bulkCreate)` next to `router.post("/", ...)` (`:17`) for clarity.
- The router is mounted at `/products` in `src/app.js:9`. `express.json()` is used with the default 100kb body limit (`src/app.js:8`). 100 products fit comfortably, but a huge payload would give a 413 from body-parser. That error has `statusCode`/`status` 413 and errorHandler would pass its message through.

## 5. Tests (`tests/products.api.test.js`)

- Imports (`:1-5`): `describe, it, beforeEach` from `node:test`, `assert` from `node:assert/strict`, `request` from `supertest`, `createApp` from `../src/app.js`, and `Product` from `../src/models/product.js`.
- A global `beforeEach` (`:11-33`) calls `Product.reset()`, `app = createApp()`, and seeds `productA` (SKU-A, electronics, 19.99, stock 5) and `productB` (SKU-B, clothing, 9.99, stock 0). **Note:** SKUs `SKU-A` and `SKU-B` already exist, which makes them handy for "existing SKU" tests.
- There is one `describe` per endpoint, for example `describe("PATCH /products/bulk-status", ...)` (`:260-323`). Payload fixtures are consts inside the describe (`validPayload`, `:135-141`), and variants are built with spread or rest (`{ ...validPayload, sku: "invalid sku!" }`, `const { name, ...payload } = validPayload`).
- Assertion style: `assert.equal(res.status, 201)`, `assert.ok(res.body.data.id)`, `assert.deepEqual(res.body.data.map((p) => p.status), [...])`. The atomicity check follows up with a GET and asserts nothing changed (`:302-310`). For bulk, assert `GET /products` still returns only 2 items after a rejected batch.
- `.claude/rules/testing.md` also asks you to assert the envelope shape (`success`, `data`/`error`). Existing tests often assert the status only, so new tests should do better.
- There is also a model unit test file, `tests/product.model.test.js`, with a `makeProduct(overrides)` helper (`:7-15`) and one `describe` per method. A `describe("bulkCreate(products)")` block would fit there.
- Run with `npm test` (`node --test tests/**/*.test.js`).

## 6. Gotchas for POST /products/bulk

1. **SKU regex mismatch.** Existing: `/^[A-Z0-9]+(-[A-Z0-9]+)*$/` (`productValidator.js:9`) has no length limit and disallows leading, trailing, or double hyphens. Brief: `/^[A-Z0-9-]{3,20}$/` requires length 3-20 and allows any hyphen placement. They disagree in both directions. For example, `"AB"` passes the existing rule but fails the brief, and `"-ABC-"` fails the existing rule but passes the brief. Pick one (the brief's is authoritative for /bulk) and note the inconsistency with POST /products.
2. **Price decimals.** The existing `isValidPrice` (`:10-11`) requires a positive number with at most 2 decimal places, using a `toString()` regex. As a side effect, it also rejects exponent forms like `1e-7`. The brief only says "positive". Reusing `isValidPrice` keeps consistency with the OpenAPI spec.
3. **Type strictness.** Existing validators reject numeric strings (`typeof value === "number"`, `Number.isInteger`). Keep the same behaviour.
4. **`details` field on 422.** The brief requires `{ success: false, error, details: [...] }`, but:
   - `ApiError` (`errorHandler.js:3-8`) only has `statusCode` and `message`.
   - `errorHandler` (`errorHandler.js:14-20`) always responds with `errorResponse(message)` and drops any extra fields.
   - `handleValidationErrors` joins messages into one string.
   So you need to change these. Options: add an optional `details` arg to `ApiError` and have errorHandler spread it in when present (`{ ...errorResponse(message), details }`), which keeps other endpoints unchanged. Or write a bulk-specific validation-error middleware that builds details from `result.array()` (`{ path, msg }` pairs). Note that `errorResponse` also returns `data: null`, which is fine alongside `details`.
5. **Status code conflicts in the brief.**
   - Over 100 items gives **400** (the brief), not 422. Check the array length separately from the 422 validation chain, for example with a dedicated middleware or a custom check that throws `ApiError(400)`. Otherwise `handleValidationErrors` would turn it into 422.
   - An empty array or missing `products` is not specified. 422 matches the spirit of "1 to 100".
   - SKU already existing in the store: the brief says "reject the batch", and its failure response is 422 with details. POST /products uses **409** for this. Confirm which one to use with the lead. The brief's single failure shape suggests 422, but project convention (CLAUDE.md status list, and `createProduct`) uses 409 for SKU conflicts.
   - Duplicate SKUs within the batch: likely 422 with details (index pairs).
6. **Don't rely on `create()` throwing for conflicts.** It throws a plain Error, which becomes a 500. Pre-check everything, then create.
7. **Field whitelisting.** Use `pickFields(item, CREATABLE_FIELDS)` per item. Otherwise `id`, `createdAt`, or `archivedAt` in the payload would pass through, because `create` ignores them anyway but only by construction. Also consider rejecting a non-object item (e.g. `products: [1, "x"]`), which wildcard rules will flag as missing fields.
8. **`clearAll` vs `reset`.** See section 1. The docs and rules refer to a method that doesn't exist.
9. **OpenAPI.** `docs/openapi.yaml` has no `/products/bulk` path yet. Add it along with a `BulkCreateInput` schema and an error schema with `details`, then lint with `npx @redocly/cli lint docs/openapi.yaml`.
10. **User style rules.** Use arrow functions, const, template literals, and async/await, and keep each function to 30 lines or fewer.

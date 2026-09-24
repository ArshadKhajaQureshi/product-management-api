# Product Management API

REST API for an internal product catalogue, built with Express.js and Node.js v20 (ES Modules). In-memory storage only — no database.

## Setup

```bash
npm install
npm start        # runs on http://localhost:3000
```

## Testing

```bash
npm test
npm run test:coverage
```

## Endpoints

| Method | Path                    | Description                  |
|--------|-------------------------|-------------------------------|
| GET    | /products               | List active products (filterable) |
| POST   | /products               | Create a product              |
| GET    | /products/:id           | Get a single active product   |
| PATCH  | /products/:id           | Partially update a product    |
| DELETE | /products/:id           | Soft-archive a product        |
| DELETE | /products/:id/restore   | Restore an archived product   |

Full request/response schemas: [docs/openapi.yaml](docs/openapi.yaml).

## Response shape

```json
// success
{ "success": true, "data": {} }

// error
{ "success": false, "error": "message" }
```

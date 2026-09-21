import express from "express";
import productsRouter from "./routes/products.js";
import { notFoundHandler, errorHandler } from "./middleware/errorHandler.js";
import { createMcpRouter } from './mcp.js'
export const createApp = () => {
  const app = express();

  app.use(express.json());
  app.use("/products", productsRouter);

// MCP endpoint — add this line
app.use('/mcp', createMcpRouter());

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
};

export default createApp;

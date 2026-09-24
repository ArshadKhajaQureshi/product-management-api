import { errorResponse } from "../utils/response.js";

export class ApiError extends Error {
  constructor(statusCode, message, details) {
    super(message);
    this.statusCode = statusCode;
    if (details !== undefined) this.details = details;
  }
}

export const notFoundHandler = (req, res) => {
  res.status(404).json(errorResponse("Route not found"));
};

export const errorHandler = (err, req, res, next) => {
  const statusCode = err.statusCode ?? 500;
  const message = statusCode === 500 ? "Internal server error" : err.message;
  if (statusCode === 500) console.error(err);

  const body = err.details !== undefined && statusCode !== 500 ? { ...errorResponse(message), details: err.details } : errorResponse(message);
  res.status(statusCode).json(body);
};

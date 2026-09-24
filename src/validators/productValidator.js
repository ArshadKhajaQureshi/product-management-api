import { body, query, validationResult } from "express-validator";
import { ApiError } from "../middleware/errorHandler.js";

export const CATEGORY_VALUES = ["electronics", "clothing", "food", "books", "other"];
export const STATUS_VALUES = ["active", "inactive", "discontinued"];

const isPresent = (value) => value !== undefined && value !== "";
const isString = (value) => typeof value === "string";
const isValidSkuFormat = (value) => typeof value === "string" && /^[A-Z0-9]+(-[A-Z0-9]+)*$/.test(value);
const isValidPrice = (value) =>
  typeof value === "number" && value > 0 && /^\d+(\.\d{1,2})?$/.test(value.toString());
const isValidStock = (value) => Number.isInteger(value) && value >= 0;
const isValidBulkSkuFormat = (value) => typeof value === "string" && /^[A-Z0-9-]{3,20}$/.test(value);
const isNonEmptyArray = (value) => Array.isArray(value) && value.length > 0;
const isUniqueInBatch = (sku, { req }) =>
  typeof sku !== "string" || req.body.products.filter((item) => item?.sku === sku).length === 1;
const isValidNumberQuery = (value) => Number.isFinite(Number(value));
const isNonEmptyStringArray = (value) =>
  Array.isArray(value) && value.length > 0 && value.every((item) => typeof item === "string" && item.length > 0);

const handleValidationErrors = (req, res, next) => {
  const result = validationResult(req);
  if (result.isEmpty()) return next();

  next(new ApiError(422, result.array().map((err) => err.msg).join("; ")));
};

const MAX_BULK_ITEMS = 100;

const checkBulkSize = (req, res, next) => {
  const { products } = req.body;
  if (Array.isArray(products) && products.length > MAX_BULK_ITEMS) {
    return next(new ApiError(400, `products must contain at most ${MAX_BULK_ITEMS} items`));
  }
  next();
};

const handleBulkValidationErrors = (req, res, next) => {
  const result = validationResult(req);
  if (result.isEmpty()) return next();

  const details = result.array().map((err) => ({ field: err.path, message: err.msg }));
  next(new ApiError(422, details.map(({ field, message }) => `${field}: ${message}`).join("; "), details));
};

const createFieldRules = [
  body("name").custom(isPresent).withMessage("name is required").bail().custom(isString).withMessage("name must be a string"),
  body("sku").custom(isPresent).withMessage("sku is required").bail().custom(isString).withMessage("sku must be a string").bail().custom(isValidSkuFormat).withMessage("sku must contain only uppercase letters, numbers, and hyphens"),
  body("category").custom(isPresent).withMessage("category is required").bail().isIn(CATEGORY_VALUES).withMessage(`category must be one of: ${CATEGORY_VALUES.join(", ")}`),
  body("price").custom(isPresent).withMessage("price is required").bail().custom(isValidPrice).withMessage("price must be a positive number with up to 2 decimal places"),
  body("stock").custom(isPresent).withMessage("stock is required").bail().custom(isValidStock).withMessage("stock must be a non-negative integer"),
  body("status").optional().isIn(STATUS_VALUES).withMessage(`status must be one of: ${STATUS_VALUES.join(", ")}`),
];

const updateFieldRules = [
  body("name").optional().custom(isString).withMessage("name must be a string"),
  body("category").optional().isIn(CATEGORY_VALUES).withMessage(`category must be one of: ${CATEGORY_VALUES.join(", ")}`),
  body("price").optional().custom(isValidPrice).withMessage("price must be a positive number with up to 2 decimal places"),
  body("stock").optional().custom(isValidStock).withMessage("stock must be a non-negative integer"),
  body("status").optional().isIn(STATUS_VALUES).withMessage(`status must be one of: ${STATUS_VALUES.join(", ")}`),
];

const bulkStatusFieldRules = [
  body("ids").custom(isNonEmptyStringArray).withMessage("ids must be a non-empty array of strings"),
  body("status")
    .custom(isPresent)
    .withMessage("status is required")
    .bail()
    .isIn(STATUS_VALUES)
    .withMessage(`status must be one of: ${STATUS_VALUES.join(", ")}`),
];

const bulkCreateFieldRules = [
  body("products").custom(isNonEmptyArray).withMessage("products must be a non-empty array"),
  body("products.*.name").custom(isPresent).withMessage("name is required").bail().custom(isString).withMessage("name must be a string"),
  body("products.*.sku").custom(isPresent).withMessage("sku is required").bail().custom(isValidBulkSkuFormat).withMessage("sku must be 3-20 characters of uppercase letters, numbers, and hyphens").bail().custom(isUniqueInBatch).withMessage("sku must be unique within the batch"),
  body("products.*.category").custom(isPresent).withMessage("category is required").bail().isIn(CATEGORY_VALUES).withMessage(`category must be one of: ${CATEGORY_VALUES.join(", ")}`),
  body("products.*.price").custom(isPresent).withMessage("price is required").bail().custom(isValidPrice).withMessage("price must be a positive number with up to 2 decimal places"),
  body("products.*.stock").custom(isPresent).withMessage("stock is required").bail().custom(isValidStock).withMessage("stock must be a non-negative integer"),
  body("products.*.description").optional().custom(isString).withMessage("description must be a string"),
  body("products.*.status").optional().isIn(STATUS_VALUES).withMessage(`status must be one of: ${STATUS_VALUES.join(", ")}`),
];

const filterFieldRules = [
  query("category").optional().isIn(CATEGORY_VALUES).withMessage(`category must be one of: ${CATEGORY_VALUES.join(", ")}`),
  query("status").optional().isIn(STATUS_VALUES).withMessage(`status must be one of: ${STATUS_VALUES.join(", ")}`),
  query("minPrice").optional().custom(isValidNumberQuery).withMessage("minPrice must be a number"),
  query("maxPrice").optional().custom(isValidNumberQuery).withMessage("maxPrice must be a number"),
  query("inStock").optional().isIn(["true", "false"]).withMessage("inStock must be true or false"),
  query("search").optional(),
];

export const validateCreate = [...createFieldRules, handleValidationErrors];
export const validateUpdate = [...updateFieldRules, handleValidationErrors];
export const validateBulkStatus = [...bulkStatusFieldRules, handleValidationErrors];
export const validateBulk = [checkBulkSize, ...bulkCreateFieldRules, handleBulkValidationErrors];
export const validateFilters = [...filterFieldRules, handleValidationErrors];

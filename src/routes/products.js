import { Router } from "express";
import {
  getProducts,
  getProduct,
  createProduct,
  bulkCreate,
  patchProduct,
  bulkUpdateStatus,
  deleteProduct,
  restoreProduct,
} from "../controllers/productController.js";
import { validateCreate, validateUpdate, validateBulkStatus, validateBulk, validateFilters } from "../validators/productValidator.js";

const router = Router();

router.get("/", validateFilters, getProducts);
router.get("/:id", getProduct);
router.post("/", validateCreate, createProduct);
router.post("/bulk", validateBulk, bulkCreate);
router.patch("/bulk-status", validateBulkStatus, bulkUpdateStatus);
router.patch("/:id", validateUpdate, patchProduct);
router.delete("/:id/restore", restoreProduct);
router.delete("/:id", deleteProduct);

export default router;

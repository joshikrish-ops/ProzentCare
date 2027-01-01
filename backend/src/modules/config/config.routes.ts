import { Router } from "express";
import { ticketTypesRoutes } from "./ticketTypes.module";
import categoriesRoutes from "./categories.routes";
import { prioritiesRoutes } from "./priorities.module";
import { severitiesRoutes } from "./severities.module";
import { statusesRoutes } from "./statuses.module";

/**
 * PRD §44 Configuration APIs, all mounted under `/config` (routes/index.ts
 * mounts this router there). One admin screen (§26.5) backed by five
 * sibling resources — see referenceData.ts for the shared CRUD factory
 * four of them are built on, and categories.routes.ts for why Categories
 * isn't a fifth instantiation of it.
 */
const router = Router();

router.use("/ticket-types", ticketTypesRoutes);
router.use("/categories", categoriesRoutes);
router.use("/priorities", prioritiesRoutes);
router.use("/severities", severitiesRoutes);
router.use("/statuses", statusesRoutes);

export default router;

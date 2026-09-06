import { Router } from "express";
import authRoutes from "../modules/auth/auth.routes";
import usersRoutes from "../modules/users/users.routes";
import rolesRoutes from "../modules/roles/roles.routes";

/**
 * The centralized mount table (dev-standards "API routes" standard): every
 * module's router is registered here, once, instead of being wired up
 * ad hoc in app.ts. Adding a module (Customers in Sprint 3, Applications/
 * Config in Sprint 4, Tickets in Sprint 5, ...) means one new line here.
 */
const router = Router();

router.use("/auth", authRoutes);
router.use("/users", usersRoutes);
router.use("/roles", rolesRoutes);

export default router;

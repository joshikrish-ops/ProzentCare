import { Router } from "express";
import { notificationsController } from "./notifications.controller";
import { authenticate } from "../../middleware/auth.middleware";
import { authenticateTenant } from "../../middleware/tenantAuth.middleware";

/**
 * PRD §27's "In-app" channel surface. See notifications.controller.ts's
 * doc comment for why one router serves both audiences instead of two
 * separate route files — `/vendor/*` is `authenticate`-gated (a vendor
 * `User`'s own notifications), `/customer/*` is `authenticateTenant`-gated
 * (a `TenantUser`'s own notifications on their tenant store), and neither
 * middleware is applied at the router level precisely because they differ
 * per sub-path.
 */
const router = Router();

router.get("/vendor", authenticate, notificationsController.vendorList);
router.get("/vendor/unread-count", authenticate, notificationsController.vendorUnreadCount);
router.patch("/vendor/:id/read", authenticate, notificationsController.vendorMarkRead);
router.patch("/vendor/read-all", authenticate, notificationsController.vendorMarkAllRead);

router.get("/customer", authenticateTenant, notificationsController.customerList);
router.get("/customer/unread-count", authenticateTenant, notificationsController.customerUnreadCount);
router.patch("/customer/:id/read", authenticateTenant, notificationsController.customerMarkRead);
router.patch("/customer/read-all", authenticateTenant, notificationsController.customerMarkAllRead);

export default router;

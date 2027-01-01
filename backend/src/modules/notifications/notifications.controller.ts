import { Request, Response } from "express";
import { AppDataSource } from "../../database/data-source";
import { asyncHandler } from "../../utils/asyncHandler";
import { sendSuccess } from "../../utils/apiResponse";
import { AppError } from "../../utils/AppError";
import { paginationQuerySchema, buildPaginatedResult } from "../../utils/pagination";
import { vendorNotificationRepository, tenantNotificationRepository } from "./notification.repository";
import { NotificationDto } from "./notifications.types";
import { Notification } from "../../entities/master/Notification";
import { TenantNotification } from "../../entities/tenant/Notification";

function toDto(n: Notification | TenantNotification): NotificationDto {
  return {
    id: n.id,
    type: n.type,
    title: n.title,
    message: n.message,
    ticketId: n.ticketId ?? null,
    ticketNumber: n.ticketNumber ?? null,
    customerId: "customerId" in n ? (n.customerId ?? null) : null,
    customerName: "customerName" in n ? (n.customerName ?? null) : null,
    isRead: n.isRead,
    readAt: n.readAt ? n.readAt.toISOString() : null,
    createdAt: n.createdAt.toISOString(),
  };
}

/**
 * Two audiences, one shape — `/notifications/vendor` (the logged-in vendor
 * `User`, master store) and `/notifications/customer` (the logged-in
 * `TenantUser`, this customer's own tenant store), same list/unread-count/
 * mark-read/mark-all-read operations either side of that split. Mirrors
 * `modules/dashboards`'s own `/dashboards/customer` + `/dashboards/support`
 * + `/dashboards/admin` audience-suffixed convention (Sprint 7) rather than
 * two entirely separate route files, since both sides here really are the
 * same four endpoints against two differently-scoped stores.
 */
export const notificationsController = {
  vendorList: asyncHandler(async (req: Request, res: Response) => {
    if (!req.user) throw AppError.unauthorized();
    const query = paginationQuerySchema.parse(req.query);
    const { items, total } = await vendorNotificationRepository.list(AppDataSource, req.user.id, query);
    sendSuccess(res, buildPaginatedResult(items.map(toDto), total, query.page, query.pageSize));
  }),

  vendorUnreadCount: asyncHandler(async (req: Request, res: Response) => {
    if (!req.user) throw AppError.unauthorized();
    const unreadCount = await vendorNotificationRepository.unreadCount(AppDataSource, req.user.id);
    sendSuccess(res, { unreadCount });
  }),

  vendorMarkRead: asyncHandler(async (req: Request, res: Response) => {
    if (!req.user) throw AppError.unauthorized();
    await vendorNotificationRepository.markRead(AppDataSource, req.user.id, req.params.id);
    sendSuccess(res, { success: true });
  }),

  vendorMarkAllRead: asyncHandler(async (req: Request, res: Response) => {
    if (!req.user) throw AppError.unauthorized();
    await vendorNotificationRepository.markAllRead(AppDataSource, req.user.id);
    sendSuccess(res, { success: true });
  }),

  customerList: asyncHandler(async (req: Request, res: Response) => {
    if (!req.tenantUser || !req.tenantDataSource) throw AppError.unauthorized();
    const query = paginationQuerySchema.parse(req.query);
    const { items, total } = await tenantNotificationRepository.list(req.tenantDataSource, req.tenantUser.id, query);
    sendSuccess(res, buildPaginatedResult(items.map(toDto), total, query.page, query.pageSize));
  }),

  customerUnreadCount: asyncHandler(async (req: Request, res: Response) => {
    if (!req.tenantUser || !req.tenantDataSource) throw AppError.unauthorized();
    const unreadCount = await tenantNotificationRepository.unreadCount(req.tenantDataSource, req.tenantUser.id);
    sendSuccess(res, { unreadCount });
  }),

  customerMarkRead: asyncHandler(async (req: Request, res: Response) => {
    if (!req.tenantUser || !req.tenantDataSource) throw AppError.unauthorized();
    await tenantNotificationRepository.markRead(req.tenantDataSource, req.tenantUser.id, req.params.id);
    sendSuccess(res, { success: true });
  }),

  customerMarkAllRead: asyncHandler(async (req: Request, res: Response) => {
    if (!req.tenantUser || !req.tenantDataSource) throw AppError.unauthorized();
    await tenantNotificationRepository.markAllRead(req.tenantDataSource, req.tenantUser.id);
    sendSuccess(res, { success: true });
  }),
};

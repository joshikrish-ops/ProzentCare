import { portalApi } from "./portalApi";
import type { ApiSuccess } from "./api";
import type { PaginatedNotifications } from "../types/notification";

/** The customer-portal counterpart to services/notifications.service.ts — same shape, `/notifications/customer/*`, a `TenantUser`'s own notifications on their own tenant store. */
export const portalNotificationsService = {
  async list(page = 1): Promise<PaginatedNotifications> {
    const res = await portalApi.get<ApiSuccess<PaginatedNotifications>>("/notifications/customer", { params: { page, pageSize: 10 } });
    return res.data.data;
  },

  async unreadCount(): Promise<number> {
    const res = await portalApi.get<ApiSuccess<{ unreadCount: number }>>("/notifications/customer/unread-count");
    return res.data.data.unreadCount;
  },

  async markRead(id: string): Promise<void> {
    await portalApi.patch(`/notifications/customer/${id}/read`);
  },

  async markAllRead(): Promise<void> {
    await portalApi.patch("/notifications/customer/read-all");
  },
};

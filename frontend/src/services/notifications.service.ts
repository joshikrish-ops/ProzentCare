import { api } from "./api";
import type { ApiSuccess } from "./api";
import type { NotificationDto, PaginatedNotifications } from "../types/notification";

/** The vendor side of PRD §27's in-app channel — `/notifications/vendor/*`, the logged-in `User`'s own notifications (master store). See services/portalNotifications.service.ts for the customer-portal counterpart. */
export const notificationsService = {
  async list(page = 1): Promise<PaginatedNotifications> {
    const res = await api.get<ApiSuccess<PaginatedNotifications>>("/notifications/vendor", { params: { page, pageSize: 10 } });
    return res.data.data;
  },

  async unreadCount(): Promise<number> {
    const res = await api.get<ApiSuccess<{ unreadCount: number }>>("/notifications/vendor/unread-count");
    return res.data.data.unreadCount;
  },

  async markRead(id: string): Promise<void> {
    await api.patch(`/notifications/vendor/${id}/read`);
  },

  async markAllRead(): Promise<void> {
    await api.patch("/notifications/vendor/read-all");
  },
};

export type { NotificationDto };

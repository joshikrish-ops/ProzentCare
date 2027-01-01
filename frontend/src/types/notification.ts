/** Mirrors backend/src/modules/notifications/notifications.types.ts's `NotificationDto` exactly. */
export interface NotificationDto {
  id: string;
  type: string;
  title: string;
  message: string;
  ticketId: string | null;
  ticketNumber: string | null;
  customerId?: string | null;
  customerName?: string | null;
  isRead: boolean;
  readAt: string | null;
  createdAt: string;
}

export interface PaginatedNotifications {
  items: NotificationDto[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

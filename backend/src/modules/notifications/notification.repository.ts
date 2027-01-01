import { DataSource, EntityManager } from "typeorm";
import { Notification } from "../../entities/master/Notification";
import { TenantNotification } from "../../entities/tenant/Notification";
import { PaginationQuery } from "../../utils/pagination";

type DsOrManager = DataSource | EntityManager;

/**
 * One repository, generic over which of the two identically-shaped
 * `Notification`/`TenantNotification` entities it's driving — the vendor
 * (master-store) and customer-portal (tenant-store) notification lists are
 * the same list/unread-count/mark-read/mark-all-read operations against two
 * different tables, so this is written once and instantiated twice
 * (`notification.service.ts`) rather than duplicated per audience.
 */
function buildRepository<T extends Notification | TenantNotification>(entity: new () => T) {
  const repo = (ds: DsOrManager) => ds.getRepository(entity);

  return {
    repo,

    create(ds: DsOrManager, data: Partial<T>) {
      return repo(ds).save(repo(ds).create(data as T));
    },

    async list(ds: DsOrManager, recipientId: string, query: PaginationQuery) {
      const [items, total] = await repo(ds).findAndCount({
        where: { recipientId } as never,
        order: { createdAt: "DESC" } as never,
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      });
      return { items, total };
    },

    unreadCount(ds: DsOrManager, recipientId: string): Promise<number> {
      return repo(ds).count({ where: { recipientId, isRead: false } as never });
    },

    async markRead(ds: DsOrManager, recipientId: string, id: string): Promise<void> {
      await repo(ds).update({ id, recipientId } as never, { isRead: true, readAt: new Date() } as never);
    },

    async markAllRead(ds: DsOrManager, recipientId: string): Promise<void> {
      await repo(ds).update({ recipientId, isRead: false } as never, { isRead: true, readAt: new Date() } as never);
    },
  };
}

export const vendorNotificationRepository = buildRepository(Notification);
export const tenantNotificationRepository = buildRepository(TenantNotification);

import { AppDataSource } from "../../database/data-source";
import { EmailTemplate } from "../../entities/master/EmailTemplate";
import { NotificationEvent } from "../notifications/notifications.types";

export const emailTemplatesRepository = {
  repo: () => AppDataSource.getRepository(EmailTemplate),

  findByEvent(event: NotificationEvent) {
    return this.repo().findOne({ where: { event } });
  },

  findAll() {
    return this.repo().find();
  },

  async upsert(event: NotificationEvent, data: { subject: string; bodyHtml: string; bodyText: string; updatedByName: string }): Promise<EmailTemplate> {
    const existing = await this.findByEvent(event);
    if (existing) {
      existing.subject = data.subject;
      existing.bodyHtml = data.bodyHtml;
      existing.bodyText = data.bodyText;
      existing.updatedByName = data.updatedByName;
      return this.repo().save(existing);
    }
    return this.repo().save(this.repo().create({ event, ...data }));
  },

  async deleteByEvent(event: NotificationEvent): Promise<void> {
    await this.repo().delete({ event });
  },
};

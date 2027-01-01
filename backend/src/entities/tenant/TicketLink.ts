import { Column, CreateDateColumn, Entity } from "typeorm";
import { UuidEntity } from "../common/UuidEntity";
import { FINE_DATETIME_PRECISION } from "../common/columnTypes";

/** PARENT_CHILD: the source is the parent. */
export type LinkType = "PARENT_CHILD" | "RELATED";

@Entity("ticket_links")
export class TicketLink extends UuidEntity {
  @Column({ name: "source_ticket_id", type: "varchar", length: 36 })
  sourceTicketId!: string;

  @Column({ name: "target_ticket_id", type: "varchar", length: 36 })
  targetTicketId!: string;

  @Column({ name: "link_type", type: "varchar", length: 30 })
  linkType!: LinkType;

  @Column({ name: "created_by", type: "varchar", length: 36 })
  createdBy!: string;

  @CreateDateColumn({ name: "created_at", precision: FINE_DATETIME_PRECISION })
  createdAt!: Date;
}

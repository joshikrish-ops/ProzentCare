import { Column, CreateDateColumn, Entity, UpdateDateColumn } from "typeorm";
import { UuidEntity } from "../common/UuidEntity";
import { FINE_DATETIME_PRECISION } from "../common/columnTypes";

export const FIELD_TYPES = ["text", "multiline", "number", "decimal", "date", "datetime", "select", "multiselect", "checkbox", "url"] as const;
export type FieldType = (typeof FIELD_TYPES)[number];

@Entity("custom_fields")
export class CustomField extends UuidEntity {
  @Column({ name: "code", type: "varchar", length: 60 })
  code!: string;

  @Column({ name: "label", type: "varchar", length: 200 })
  label!: string;

  @Column({ name: "field_type", type: "varchar", length: 30 })
  fieldType!: FieldType;

  @Column({ name: "options_json", type: "text", nullable: true })
  optionsJson?: string | null;

  @Column({ name: "help_text", type: "varchar", length: 500, nullable: true })
  helpText?: string | null;

  @Column({ name: "customer_visible", type: Boolean })
  customerVisible!: boolean;

  @Column({ name: "customer_editable", type: Boolean })
  customerEditable!: boolean;

  @Column({ name: "is_active", type: Boolean })
  isActive!: boolean;

  @Column({ name: "max_length", type: "int", nullable: true })
  maxLength?: number | null;

  @CreateDateColumn({ name: "created_at", precision: FINE_DATETIME_PRECISION })
  createdAt!: Date;

  @UpdateDateColumn({ name: "updated_at", precision: FINE_DATETIME_PRECISION })
  updatedAt!: Date;
}

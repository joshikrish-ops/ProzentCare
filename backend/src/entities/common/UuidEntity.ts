import { BeforeInsert, PrimaryColumn } from "typeorm";
import { v4 as uuidv4 } from "uuid";

/**
 * Portability note (development plan §1.9): TypeORM's native `"uuid"`
 * column type generates the id differently per driver — a real `uuid`
 * column with a DB-side default on Postgres, `uniqueidentifier` on MSSQL,
 * and an application-generated `varchar(36)` on MySQL, each with slightly
 * different default-generation semantics. Rather than depend on that and
 * find out the hard way where it diverges, every entity generates its own
 * id in application code (this class) and stores it as a plain
 * `varchar(36)`, which behaves identically on all three engines.
 */
export abstract class UuidEntity {
  @PrimaryColumn({ type: "varchar", length: 36 })
  id!: string;

  @BeforeInsert()
  protected generateId() {
    if (!this.id) {
      this.id = uuidv4();
    }
  }
}

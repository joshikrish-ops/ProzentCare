import { QueryRunner, Table, TableColumnOptions, TableIndex } from "typeorm";
import { booleanDefault, booleanType, currentTimestampDefault, datetimeType, finePrecision } from "./migration-utils";

/** Portable column shorthands shared by the Phase 3 migrations. */
export function columnHelpers(queryRunner: QueryRunner) {
  const ts = datetimeType(queryRunner);
  const precision = finePrecision(queryRunner);
  return {
    pk: (): TableColumnOptions => ({ name: "id", type: "varchar", length: "36", isPrimary: true }),
    ref: (name: string, nullable = false): TableColumnOptions => ({ name, type: "varchar", length: "36", isNullable: nullable }),
    str: (name: string, length = "255", nullable = false, def?: string): TableColumnOptions => ({ name, type: "varchar", length, isNullable: nullable, default: def === undefined ? undefined : `'${def}'` }),
    text: (name: string): TableColumnOptions => ({ name, type: "text", isNullable: true }),
    int: (name: string, def?: number, nullable = false): TableColumnOptions => ({ name, type: "int", isNullable: nullable, default: def }),
    bool: (name: string, def = false): TableColumnOptions => ({ name, type: booleanType(queryRunner), default: booleanDefault(queryRunner, def) }),
    nullableBool: (name: string): TableColumnOptions => ({ name, type: booleanType(queryRunner), isNullable: true }),
    date: (name: string): TableColumnOptions => ({ name, type: ts, precision, isNullable: true }),
    stamp: (name: string): TableColumnOptions => ({ name, type: ts, precision, default: currentTimestampDefault(precision) }),
  };
}

export async function createTableWithIndexes(
  queryRunner: QueryRunner,
  name: string,
  columns: TableColumnOptions[],
  indexes: { columns: string[]; unique?: boolean }[] = [],
): Promise<void> {
  await queryRunner.createTable(new Table({ name, columns }));
  for (const [i, index] of indexes.entries()) {
    await queryRunner.createIndex(name, new TableIndex({ name: `idx_${name}_${i}`, columnNames: index.columns, isUnique: index.unique ?? false }));
  }
}

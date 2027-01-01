import { DataSource, EntityManager, In, Not } from "typeorm";
import { AppDataSource } from "../../database/data-source";
import { CustomField } from "../../entities/master/CustomField";
import { FormContext, TicketForm } from "../../entities/master/TicketForm";
import { TicketFormVersion } from "../../entities/master/TicketFormVersion";
import { TicketFieldValue } from "../../entities/tenant/TicketFieldValue";
import { AppError } from "../../utils/AppError";
import { Condition, evaluateCondition, parseJson } from "../workflow/conditions";
import { FieldInput, FormDefinition, FormInput } from "./forms.validation";

const fields = () => AppDataSource.getRepository(CustomField);
const forms = () => AppDataSource.getRepository(TicketForm);
const versions = () => AppDataSource.getRepository(TicketFormVersion);

export interface FormScope {
  customerId: string;
  applicationId: string;
  ticketTypeId: string;
  categoryId?: string | null;
}

const fieldView = (f: CustomField) => {
  const { optionsJson, ...rest } = f;
  return { ...rest, options: parseJson<string[]>(optionsJson) ?? [] };
};

const empty = (v: unknown) => v === undefined || v === null || v === "" || (Array.isArray(v) && v.length === 0);

/** Returns the value in its stored shape, or throws with the field's own label. */
function coerce(field: CustomField, value: unknown, allowed: string[] | null): unknown {
  const fail = (why: string) => AppError.badRequest("INVALID_FIELD_VALUE", `${field.label} ${why}`);
  const options = allowed?.length ? allowed : parseJson<string[]>(field.optionsJson) ?? [];
  switch (field.fieldType) {
    case "number":
    case "decimal": {
      const n = Number(value);
      if (typeof value === "boolean" || !Number.isFinite(n) || (field.fieldType === "number" && !Number.isInteger(n))) throw fail(field.fieldType === "number" ? "must be a whole number" : "must be a number");
      return n;
    }
    case "checkbox":
      if (value === true || value === "true") return true;
      if (value === false || value === "false") return false;
      throw fail("must be yes or no");
    case "date":
      if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(Date.parse(value))) throw fail("must be a date");
      return value;
    case "datetime":
      if (typeof value !== "string" || Number.isNaN(Date.parse(value))) throw fail("must be a date and time");
      return new Date(value).toISOString();
    case "select":
      if (!options.includes(String(value))) throw fail("has a value that is not one of the choices");
      return String(value);
    case "multiselect":
      if (!Array.isArray(value) || value.some((v) => !options.includes(String(v)))) throw fail("has a value that is not one of the choices");
      return value.map(String);
    default: {
      const text = String(value);
      const max = field.maxLength ?? (field.fieldType === "multiline" ? 10_000 : 500);
      if (text.length > max) throw fail(`is longer than ${max} characters`);
      if (field.fieldType === "url" && !/^https?:\/\/\S+$/i.test(text)) throw fail("must be a web address starting with http or https");
      return text;
    }
  }
}

export async function loadValues(ds: DataSource | EntityManager, ticketId: string): Promise<Record<string, unknown>> {
  const rows = await ds.getRepository(TicketFieldValue).findBy({ ticketId });
  return Object.fromEntries(rows.map((r) => [r.fieldCode, parseJson(r.valueJson)]));
}

export async function storeValues(ds: DataSource | EntityManager, ticketId: string, values: Record<string, unknown>, formVersionId: string | null): Promise<void> {
  const repo = ds.getRepository(TicketFieldValue);
  for (const [fieldCode, value] of Object.entries(values)) {
    const row = (await repo.findOneBy({ ticketId, fieldCode })) ?? repo.create({ ticketId, fieldCode });
    row.valueJson = JSON.stringify(value);
    row.formVersionId = formVersionId;
    await repo.save(row);
  }
}

/** Facts conditions can read: custom values appear as `custom.<code>`. */
export function customFacts(values: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(values).map(([k, v]) => [`custom.${k}`, v]));
}

/** The most specific active form for a context and scope. */
async function resolve(context: FormContext, scope: FormScope) {
  const active = await forms().findBy({ context, status: "active" });
  const dimensions = ["customerId", "applicationId", "ticketTypeId", "categoryId"] as const;
  const weight = (f: TicketForm) => dimensions.reduce((sum, d, i) => sum + (f[d] ? 2 ** (dimensions.length - i) : 0), 0);
  const match = active
    .filter((f) => f.activeVersionId && dimensions.every((d) => !f[d] || f[d] === scope[d]))
    .sort((a, b) => weight(b) - weight(a) || a.code.localeCompare(b.code))[0];
  if (!match) return null;
  const version = await versions().findOneByOrFail({ id: match.activeVersionId! });
  const definition = parseJson<FormDefinition>(version.definitionJson) ?? { sections: [] };
  const codes = definition.sections.flatMap((s) => s.fields.map((f) => f.fieldCode));
  const catalogue = codes.length ? await fields().findBy({ code: In(codes), isActive: true }) : [];
  return { form: match, version, definition, catalogue };
}

export const formsService = {
  resolve,

  /** What the screens need to render a form; customers never receive internal fields. */
  async render(context: FormContext, scope: FormScope, isCustomer: boolean) {
    const found = await resolve(context, scope);
    if (!found) return null;
    const byCode = new Map(found.catalogue.map((f) => [f.code, f]));
    return {
      formId: found.form.id,
      name: found.form.name,
      versionId: found.version.id,
      sections: found.definition.sections.map((s) => ({
        title: s.title,
        fields: s.fields.flatMap((ref) => {
          const field = byCode.get(ref.fieldCode);
          if (!field || (isCustomer && !field.customerVisible)) return [];
          return [{ ...ref, field: fieldView(field), readOnly: isCustomer && !field.customerEditable }];
        }),
      })),
    };
  },

  /**
   * The backend's own check of a submission (§13.4). Hidden and disabled
   * fields are ignored whatever the client sent; returns only what may be saved.
   */
  async validate(
    context: FormContext,
    scope: FormScope,
    input: Record<string, unknown>,
    ticketFactsNow: Record<string, unknown>,
    current: Record<string, unknown>,
    isCustomer: boolean,
  ): Promise<{ values: Record<string, unknown>; versionId: string | null }> {
    const found = await resolve(context, scope);
    if (!found) {
      if (Object.keys(input).length) throw AppError.badRequest("NO_FORM_FOR_FIELDS", "No active form accepts custom fields for this ticket");
      return { values: {}, versionId: null };
    }
    const byCode = new Map(found.catalogue.map((f) => [f.code, f]));
    const refs = found.definition.sections.flatMap((s) => s.fields);
    const unknown = Object.keys(input).filter((k) => !refs.some((r) => r.fieldCode === k));
    if (unknown.length) throw AppError.badRequest("UNKNOWN_FIELD", `Not a field of this form: ${unknown.join(", ")}`);

    const facts = { ...ticketFactsNow, ...customFacts(current), ...customFacts(input) };
    const values: Record<string, unknown> = {};
    for (const ref of refs) {
      const field = byCode.get(ref.fieldCode);
      if (!field) continue;
      const mayEdit = !isCustomer || (field.customerVisible && field.customerEditable);
      const visible = !ref.visibleWhen || evaluateCondition(ref.visibleWhen as Condition, facts);
      const enabled = !ref.enabledWhen || evaluateCondition(ref.enabledWhen as Condition, facts);
      if (!visible || !enabled) continue;
      if (!mayEdit) {
        if (field.code in input) throw AppError.forbidden("FIELD_NOT_ALLOWED", `You cannot set ${field.label}`);
        continue;
      }
      let value = input[field.code];
      if (value === undefined && current[field.code] === undefined && !empty(ref.defaultValue)) value = ref.defaultValue;
      const required = ref.required || Boolean(ref.requiredWhen && evaluateCondition(ref.requiredWhen as Condition, facts));
      const effective = value !== undefined ? value : current[field.code];
      if (required && (empty(effective) || (field.fieldType === "checkbox" && String(effective) !== "true"))) {
        throw AppError.badRequest("REQUIRED_FIELD_MISSING", `${field.label} is required`);
      }
      if (value !== undefined) values[field.code] = empty(value) ? null : coerce(field, value, ref.allowedValues ?? null);
    }
    return { values, versionId: found.version.id };
  },

  /** A ticket's saved values with labels, including fields since deactivated. */
  async ticketValues(ds: DataSource, ticketId: string, isCustomer: boolean) {
    const rows = await ds.getRepository(TicketFieldValue).findBy({ ticketId });
    if (!rows.length) return [];
    const catalogue = await fields().findBy({ code: In(rows.map((r) => r.fieldCode)) });
    return rows.flatMap((r) => {
      const field = catalogue.find((f) => f.code === r.fieldCode);
      if (!field || (isCustomer && !field.customerVisible)) return [];
      return [{ code: r.fieldCode, label: field.label, fieldType: field.fieldType, value: parseJson(r.valueJson) }];
    });
  },

  /** A value set by a business rule still has to fit the field. */
  async coerceByCode(code: string, value: unknown): Promise<unknown> {
    const field = await fields().findOneBy({ code, isActive: true });
    if (!field) throw AppError.badRequest("UNKNOWN_FIELD", `Unknown custom field "${code}"`);
    return empty(value) ? null : coerce(field, value, null);
  },

  async listFields() {
    return (await fields().find({ order: { label: "ASC" } })).map(fieldView);
  },

  async saveField(id: string | null, input: FieldInput) {
    const existing = id ? await fields().findOneBy({ id }) : null;
    if (id && !existing) throw AppError.notFound("FIELD_NOT_FOUND", "Field not found");
    // Saved values depend on the code and type, so neither changes once created.
    if (existing && (existing.code !== input.code || existing.fieldType !== input.fieldType)) {
      throw AppError.badRequest("FIELD_TYPE_LOCKED", "A field's code and type cannot change; deactivate it and create another");
    }
    if (!id && (await fields().findOneBy({ code: input.code }))) throw AppError.conflict("FIELD_EXISTS", "A field with that code exists");
    if ((input.fieldType === "select" || input.fieldType === "multiselect") && !input.options.length) throw AppError.badRequest("OPTIONS_REQUIRED", "Add the choices for this field");
    const { options, ...rest } = input;
    return fieldView(await fields().save(fields().create({ ...(existing ?? {}), ...rest, optionsJson: JSON.stringify(options) })));
  },

  async list() {
    const [all, allVersions] = await Promise.all([forms().find({ order: { name: "ASC" } }), versions().find({ order: { versionNumber: "DESC" } })]);
    return all.map((f) => {
      const own = allVersions.filter((v) => v.formId === f.id);
      const draft = own.find((v) => !v.publishedAt);
      const shown = draft ?? own[0];
      return { ...f, activeVersionNumber: own.find((v) => v.id === f.activeVersionId)?.versionNumber ?? null, hasDraft: Boolean(draft), definition: parseJson<FormDefinition>(shown?.definitionJson) ?? { sections: [] } };
    });
  },

  async get(id: string) {
    const form = (await formsService.list()).find((f) => f.id === id);
    if (!form) throw AppError.notFound("FORM_NOT_FOUND", "Form not found");
    return form;
  },

  async versions(id: string) {
    return (await versions().find({ where: { formId: id }, order: { versionNumber: "DESC" } })).map(({ definitionJson, ...v }) => ({ ...v, definition: parseJson(definitionJson) }));
  },

  /** Saving a definition edits the draft; published versions never change. */
  async save(id: string | null, input: FormInput) {
    const existing = id ? await forms().findOneBy({ id }) : null;
    if (id && !existing) throw AppError.notFound("FORM_NOT_FOUND", "Form not found");
    if (await forms().findOne({ where: { code: input.code, ...(id ? { id: Not(id) } : {}) } })) throw AppError.conflict("FORM_EXISTS", "A form with that code exists");
    const { definition, status, ...rest } = input;
    if (status === "active" && !existing?.activeVersionId) throw AppError.badRequest("FORM_NOT_PUBLISHED", "Publish the form before activating it");
    const saved = await forms().save(forms().create({ ...(existing ?? {}), ...rest, status: status ?? existing?.status ?? "draft" }));
    if (definition) {
      const latest = await versions().findOne({ where: { formId: saved.id }, order: { versionNumber: "DESC" } });
      const draft = latest && !latest.publishedAt ? latest : versions().create({ formId: saved.id, versionNumber: (latest?.versionNumber ?? 0) + 1 });
      draft.definitionJson = JSON.stringify(definition);
      await versions().save(draft);
    }
    return formsService.get(saved.id);
  },

  async validateForm(id: string): Promise<{ valid: boolean; errors: string[] }> {
    const form = await formsService.get(id);
    const refs = form.definition.sections.flatMap((s) => s.fields);
    const errors: string[] = [];
    if (!refs.length) errors.push("The form has no fields");
    const known = new Set((await fields().findBy({ isActive: true })).map((f) => f.code));
    refs.forEach((r, i) => {
      if (!known.has(r.fieldCode)) errors.push(`"${r.fieldCode}" is not an active custom field`);
      if (refs.findIndex((x) => x.fieldCode === r.fieldCode) !== i) errors.push(`"${r.fieldCode}" appears twice`);
    });
    return { valid: errors.length === 0, errors };
  },

  async publish(id: string) {
    const draft = await versions().findOne({ where: { formId: id }, order: { versionNumber: "DESC" } });
    if (!draft || draft.publishedAt) throw AppError.badRequest("NO_DRAFT", "There is no draft to publish");
    const check = await formsService.validateForm(id);
    if (!check.valid) throw AppError.badRequest("FORM_INVALID", check.errors.join("; "));
    draft.publishedAt = new Date();
    await versions().save(draft);
    await forms().update(id, { activeVersionId: draft.id, status: "active" });
    return formsService.get(id);
  },
};

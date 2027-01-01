import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Plus } from "lucide-react";
import { Button } from "../ui/Button";
import { useToast } from "../ui/Toast";
import { getApiErrorMessage } from "../../services/api";
import type { Json } from "../../services/phase3.service";
import { cellClass, linkButton, Modal, Table } from "./ui";

export interface Column {
  label: string;
  render: (row: Json) => ReactNode;
}

interface Props {
  noun: string;
  load: () => Promise<Json[]>;
  columns: Column[];
  blank: Json;
  /** Turns a listed row into the editable shape; defaults to a copy. */
  toForm?: (row: Json) => Json;
  form: (value: Json, set: (patch: Json) => void) => ReactNode;
  save: (value: Json, id: string | null) => Promise<unknown>;
  canCreate: boolean;
  canEdit: boolean;
  actions?: (row: Json, run: (work: () => Promise<unknown>, done: string) => void) => ReactNode;
  wide?: boolean;
  extra?: ReactNode;
}

/** List, create and edit for one configuration record type. */
export function CrudPanel({ noun, load, columns, blank, toForm, form, save, canCreate, canEdit, actions, wide, extra }: Props) {
  const toast = useToast();
  const [rows, setRows] = useState<Json[] | null>(null);
  const [editing, setEditing] = useState<{ id: string | null; value: Json } | null>(null);
  const [saving, setSaving] = useState(false);

  const refresh = useCallback(() => {
    load()
      .then(setRows)
      .catch((err) => {
        setRows([]);
        toast.show("error", getApiErrorMessage(err, `Failed to load ${noun}s`));
      });
    // `load` and `toast` are stable for the life of a panel.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(refresh, [refresh]);

  const run = (work: () => Promise<unknown>, done: string) => {
    work()
      .then(() => {
        toast.show("success", done);
        refresh();
      })
      .catch((err) => toast.show("error", getApiErrorMessage(err, "That did not work")));
  };

  const submit = async () => {
    if (!editing) return;
    setSaving(true);
    try {
      await save(editing.value, editing.id);
      toast.show("success", `Saved the ${noun}`);
      setEditing(null);
      refresh();
    } catch (err) {
      toast.show("error", getApiErrorMessage(err, `Could not save the ${noun}`));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <div>{extra}</div>
        {canCreate && (
          <Button onClick={() => setEditing({ id: null, value: structuredClone(blank) })}>
            <Plus className="size-4" /> New {noun}
          </Button>
        )}
      </div>
      <Table head={[...columns.map((c) => c.label), "Actions"]} empty={rows === null ? "Loading…" : rows.length === 0 && `No ${noun}s yet.`}>
        {rows?.map((row) => (
          <tr key={row.id}>
            {columns.map((c) => (
              <td key={c.label} className={cellClass}>
                {c.render(row)}
              </td>
            ))}
            <td className={cellClass}>
              <div className="flex flex-wrap gap-3">
                {canEdit && (
                  <button type="button" className={linkButton} onClick={() => setEditing({ id: row.id, value: toForm ? toForm(row) : structuredClone(row) })}>
                    Edit
                  </button>
                )}
                {actions?.(row, run)}
              </div>
            </td>
          </tr>
        ))}
      </Table>
      {editing && (
        <Modal
          wide={wide}
          title={`${editing.id ? "Edit" : "New"} ${noun}`}
          onClose={() => setEditing(null)}
          footer={
            <>
              <Button variant="secondary" onClick={() => setEditing(null)}>
                Cancel
              </Button>
              <Button loading={saving} onClick={() => void submit()}>
                Save
              </Button>
            </>
          }
        >
          {form(editing.value, (patch) => setEditing((e) => e && { ...e, value: { ...e.value, ...patch } }))}
        </Modal>
      )}
    </div>
  );
}

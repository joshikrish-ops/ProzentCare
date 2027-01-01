import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AppLayout } from "../../../layouts/AppLayout";
import { cellClass, Field, linkButton, Select, Table } from "../../../components/phase3/ui";
import { useToast } from "../../../components/ui/Toast";
import { getApiErrorMessage } from "../../../services/api";
import { p3, type Choice, type Json } from "../../../services/phase3.service";
import { loadLookups } from "../../../services/phase3Lookups";
import { usePermission } from "../../../store/auth.store";

const TILES = [
  ["activeInstances", "Tickets in a workflow"],
  ["awaitingApproval", "Waiting for approval"],
  ["overdueApprovals", "Approvals overdue"],
  ["failedExecutions", "Failed rule runs"],
  ["blockedByValidation", "Tickets refused a step"],
  ["unassigned", "Open and unassigned"],
  ["transitions", "Status moves"],
] as const;

export function MonitoringPage() {
  const toast = useToast();
  const canRetry = usePermission("BUSINESS_RULE_UPDATE");
  const [customers, setCustomers] = useState<Choice[]>([]);
  const [customerId, setCustomerId] = useState("");
  const [days, setDays] = useState("7");
  const [result, setResult] = useState("");
  const [data, setData] = useState<Json | null>(null);
  const [report, setReport] = useState<Json | null>(null);
  const [runs, setRuns] = useState<Json[]>([]);

  useEffect(() => {
    void loadLookups().then((l) => setCustomers(l.customers));
  }, []);

  const fail = useCallback((err: unknown) => toast.show("error", getApiErrorMessage(err, "Failed to load monitoring")), [toast]);
  useEffect(() => {
    const params = { days, ...(customerId ? { customerId } : {}) };
    p3.get<Json>("/dashboard/workflow", params).then(setData).catch(fail);
    p3.get<Json>("/reports/workflow", params).then(setReport).catch(fail);
  }, [customerId, days, fail]);
  useEffect(() => {
    if (!customerId) {
      setRuns([]);
      return;
    }
    p3.get<Json[]>("/workflow-executions", { customerId, ...(result ? { result } : {}) }).then(setRuns).catch(fail);
  }, [customerId, result, fail]);

  const retry = async (id: string) => {
    try {
      setRuns(await p3.post<Json[]>(`/workflow-executions/${id}/retry`, { customerId }));
      toast.show("success", "Retried");
    } catch (err) {
      toast.show("error", getApiErrorMessage(err, "Could not retry"));
    }
  };

  return (
    <AppLayout title="Workflow Monitoring" subtitle="Tickets in progress, approvals and automatic rule runs">
      <div className="flex flex-col gap-6">
        <div className="flex max-w-xl gap-3">
          <Field label="Customer">
            <Select blank="All customers" value={customerId} onChange={setCustomerId} options={customers} />
          </Field>
          <Field label="Period">
            <Select value={days} onChange={setDays} options={[{ id: "7", name: "Last 7 days" }, { id: "30", name: "Last 30 days" }, { id: "90", name: "Last 90 days" }]} />
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {TILES.map(([key, label]) => (
            <div key={key} className="rounded-lg border border-dark-200 bg-white p-4 dark:border-dark-700 dark:bg-dark-900">
              <p className="text-sm text-dark-500">{label}</p>
              <p className="text-2xl font-semibold text-dark-900 dark:text-dark-50">{data?.[key] ?? "…"}</p>
            </div>
          ))}
        </div>
        <Table head={["Status", "Average time in it (minutes)", "Samples"]} empty={data?.averageTimeInState.length === 0 && "Not enough moves in this period."}>
          {data?.averageTimeInState.map((r: Json) => (
            <tr key={r.status}>
              <td className={cellClass}>{r.status}</td>
              <td className={cellClass}>{r.averageMinutes}</td>
              <td className={cellClass}>{r.samples}</td>
            </tr>
          ))}
        </Table>
        <Table head={["From", "To", "Moves"]} empty={report?.transitions.length === 0 && "No status moves in this period."}>
          {report?.transitions.map((r: Json) => (
            <tr key={`${r.from}-${r.to}`}>
              <td className={cellClass}>{r.from}</td>
              <td className={cellClass}>{r.to}</td>
              <td className={cellClass}>{r.count}</td>
            </tr>
          ))}
        </Table>
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-dark-900 dark:text-dark-50">Rule runs</h2>
            <div className="w-48">
              <Select label="Result" blank="Every result" value={result} onChange={setResult} options={["SUCCESS", "FAILED", "NOT_MATCHED", "SKIPPED"].map((id) => ({ id, name: id.toLowerCase().replace("_", " ") }))} />
            </div>
          </div>
          <Table head={["When", "Ticket", "Rule", "Event", "Result", "Detail"]} empty={!customerId ? "Choose a customer to see rule runs." : runs.length === 0 && "No rule runs."}>
            {runs.map((r) => (
              <tr key={r.id}>
                <td className={cellClass}>{new Date(r.createdAt).toLocaleString()}</td>
                <td className={cellClass}>
                  <Link className={linkButton} to={`/admin/tickets/${customerId}/${r.ticketId}`}>
                    {r.ticketNumber}
                  </Link>
                </td>
                <td className={cellClass}>{r.ruleName}</td>
                <td className={cellClass}>{r.triggerEvent}</td>
                <td className={cellClass}>{r.result.toLowerCase()}</td>
                <td className={cellClass}>
                  {r.failureReason ?? ""}
                  {r.retryStatus === "WILL_RETRY" && " (will retry)"}
                  {r.retryStatus === "GAVE_UP" && canRetry && (
                    <button type="button" className={linkButton} onClick={() => void retry(r.id)}>
                      {" "}
                      Retry
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </Table>
        </div>
      </div>
    </AppLayout>
  );
}

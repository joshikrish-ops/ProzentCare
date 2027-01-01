import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { BulkActions } from "./BulkActions";
import { supportTicketsService } from "../../services/supportTickets.service";

const ticket = (n: number) => ({ ticketId: `t${n}`, customerId: "c", ticketNumber: `PC-${n}` }) as never;
const options = {
  assignableUsers: [],
  priorities: [{ id: "p1", name: "Critical" }],
  severities: [],
  statuses: [
    { id: "ip", code: "IN_PROGRESS", name: "In Progress", isInitial: false, isResolved: false, isClosed: false },
    { id: "r", code: "RESOLVED", name: "Resolved", isInitial: false, isResolved: true, isClosed: false },
  ],
} as never;

describe("BulkActions", () => {
  it("applies to each ticket and reports the ones that fail", async () => {
    const change = vi.spyOn(supportTicketsService, "changePriority").mockResolvedValueOnce({} as never).mockRejectedValueOnce(new Error("no"));
    const onDone = vi.fn();
    render(<BulkActions selected={[ticket(1), ticket(2)]} options={options} canAssign canUpdate onDone={onDone} />);

    fireEvent.change(screen.getByLabelText("Bulk action"), { target: { value: "priority" } });
    fireEvent.change(screen.getByLabelText("New value"), { target: { value: "p1" } });
    fireEvent.click(screen.getByText("Apply to 2"));

    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(change).toHaveBeenCalledTimes(2);
    expect(screen.getByRole("status").textContent).toContain("1 updated, 1 not updated");
    expect(screen.getByRole("status").textContent).toContain("PC-2");
  });

  it("does not offer resolving or closing in bulk", () => {
    render(<BulkActions selected={[ticket(1)]} options={options} canAssign canUpdate onDone={() => {}} />);
    fireEvent.change(screen.getByLabelText("Bulk action"), { target: { value: "status" } });
    expect(screen.queryByText("Resolved")).toBeNull();
    expect(screen.getByText("In Progress")).toBeTruthy();
  });
});

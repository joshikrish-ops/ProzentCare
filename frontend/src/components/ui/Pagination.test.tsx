import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Pagination } from "./Pagination";

/**
 * Sprint 10: the one shared pagination component every list screen in the
 * app uses (dev-standards "build it once" rule) — worth its own test given
 * how many screens would break the same way if a regression landed here.
 */
describe("Pagination", () => {
  it("shows the current range and total", () => {
    render(<Pagination page={2} pageSize={20} total={45} totalPages={3} onPageChange={vi.fn()} />);
    expect(screen.getByText("21")).toBeInTheDocument();
    expect(screen.getByText("40")).toBeInTheDocument();
    expect(screen.getByText("45")).toBeInTheDocument();
    expect(screen.getByText("Page 2 of 3")).toBeInTheDocument();
  });

  it("disables Previous on the first page and Next on the last page", () => {
    const { rerender } = render(<Pagination page={1} pageSize={20} total={45} totalPages={3} onPageChange={vi.fn()} />);
    expect(screen.getByRole("button", { name: /previous/i })).toBeDisabled();
    expect(screen.getByRole("button", { name: /next/i })).toBeEnabled();

    rerender(<Pagination page={3} pageSize={20} total={45} totalPages={3} onPageChange={vi.fn()} />);
    expect(screen.getByRole("button", { name: /next/i })).toBeDisabled();
  });

  it("calls onPageChange with page - 1 / page + 1 for Previous/Next", async () => {
    const user = userEvent.setup();
    const onPageChange = vi.fn();
    render(<Pagination page={2} pageSize={20} total={45} totalPages={3} onPageChange={onPageChange} />);

    await user.click(screen.getByRole("button", { name: /next/i }));
    expect(onPageChange).toHaveBeenCalledWith(3);

    await user.click(screen.getByRole("button", { name: /previous/i }));
    expect(onPageChange).toHaveBeenCalledWith(1);
  });

  it("does not render the 'Rows per page' selector unless onPageSizeChange is passed", () => {
    render(<Pagination page={1} pageSize={20} total={45} totalPages={3} onPageChange={vi.fn()} />);
    expect(screen.queryByLabelText("Rows per page")).not.toBeInTheDocument();
  });

  it("calls onPageSizeChange when a new page size is chosen", async () => {
    const user = userEvent.setup();
    const onPageSizeChange = vi.fn();
    render(<Pagination page={1} pageSize={20} total={45} totalPages={3} onPageChange={vi.fn()} onPageSizeChange={onPageSizeChange} />);
    await user.selectOptions(screen.getByLabelText("Rows per page"), "50");
    expect(onPageSizeChange).toHaveBeenCalledWith(50);
  });

  it("'Go to page' jumps to a clamped, valid page number", async () => {
    const user = userEvent.setup();
    const onPageChange = vi.fn();
    render(<Pagination page={1} pageSize={20} total={200} totalPages={10} onPageChange={onPageChange} />);

    const input = screen.getByLabelText(/go to page/i);
    await user.type(input, "7");
    await user.click(screen.getByRole("button", { name: "Go" }));
    expect(onPageChange).toHaveBeenCalledWith(7);
  });

  it("sets a native max/min on the 'Go to page' input so a browser blocks an out-of-range value before it can ever submit", () => {
    // Found while testing the component's own JS-level clamp
    // (Math.min/Math.max in submitGoTo): a real browser's native HTML5
    // constraint validation on `<input type="number" max={totalPages}>`
    // refuses to submit the form at all once the value exceeds `max` —
    // confirmed here directly via checkValidity() — so submitGoTo's own
    // clamping logic is defense-in-depth for a value set programmatically
    // (autofill, a pasted value under some browsers, a future caller),
    // not the only thing standing between an out-of-range page number and
    // onPageChange in ordinary keyboard use.
    render(<Pagination page={1} pageSize={20} total={200} totalPages={10} onPageChange={vi.fn()} />);
    const input = screen.getByLabelText(/go to page/i) as HTMLInputElement;
    expect(input.min).toBe("1");
    expect(input.max).toBe("10");

    fireEvent.change(input, { target: { value: "999" } });
    expect(input.checkValidity()).toBe(false);
  });

  it("still clamps a programmatically-submitted out-of-range value (defense-in-depth, bypassing native input validation)", () => {
    const onPageChange = vi.fn();
    render(<Pagination page={1} pageSize={20} total={200} totalPages={10} onPageChange={onPageChange} />);
    const input = screen.getByLabelText(/go to page/i) as HTMLInputElement;
    fireEvent.change(input, { target: { value: "999" } });
    // fireEvent.submit bypasses the native click-triggered constraint
    // validation from the test above (exactly what a malformed/forged
    // form submission would also bypass) — submitGoTo's own
    // Math.min/Math.max is what keeps that case safe.
    fireEvent.submit(input.closest("form")!);
    expect(onPageChange).toHaveBeenCalledWith(10);
  });

  it("does not render the 'Go to page' control when there is only one page", () => {
    render(<Pagination page={1} pageSize={20} total={5} totalPages={1} onPageChange={vi.fn()} />);
    expect(screen.queryByLabelText(/go to page/i)).not.toBeInTheDocument();
  });
});

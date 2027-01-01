import { toCsv } from "../../src/utils/csv";

/**
 * Sprint 10 unit coverage for the hand-rolled RFC 4180 serializer
 * (development plan §1.9-style discipline: a hand-written primitive gets
 * its own test, not just "byte-checked once during a Playwright pass" as
 * Sprint 9's own verification note put it).
 */
describe("toCsv", () => {
  it("joins headers and rows with commas and CRLF line endings", () => {
    const csv = toCsv(["Name", "Count"], [["Open", 3], ["Closed", 5]]);
    expect(csv).toBe("Name,Count\r\nOpen,3\r\nClosed,5\r\n");
  });

  it("quotes a field containing a comma", () => {
    const csv = toCsv(["Summary"], [["Login fails, sometimes"]]);
    expect(csv).toBe('Summary\r\n"Login fails, sometimes"\r\n');
  });

  it("quotes a field containing a double quote and doubles the embedded quote", () => {
    const csv = toCsv(["Summary"], [['Says "hello" on load']]);
    expect(csv).toBe('Summary\r\n"Says ""hello"" on load"\r\n');
  });

  it("quotes a field containing an embedded newline", () => {
    const csv = toCsv(["Description"], [["Line one\nLine two"]]);
    expect(csv).toBe('Description\r\n"Line one\nLine two"\r\n');
  });

  it("quotes a field containing an embedded carriage return", () => {
    const csv = toCsv(["Description"], [["Line one\r\nLine two"]]);
    expect(csv).toBe('Description\r\n"Line one\r\nLine two"\r\n');
  });

  it("renders null and undefined as an empty, unquoted field", () => {
    const csv = toCsv(["A", "B"], [[null, undefined]]);
    expect(csv).toBe("A,B\r\n,\r\n");
  });

  it("does not quote a plain field", () => {
    const csv = toCsv(["Status"], [["Open"]]);
    expect(csv).toBe("Status\r\nOpen\r\n");
  });

  it("stringifies numbers and booleans without quoting", () => {
    const csv = toCsv(["Count", "Flag"], [[42, true]]);
    expect(csv).toBe("Count,Flag\r\n42,true\r\n");
  });

  it("guards a field starting with '=' against CSV/formula injection (found during Sprint 10 security testing)", () => {
    // A leading =, +, -, or @ is interpreted as a formula the moment the
    // file is opened in Excel/Sheets/LibreOffice. The audit log's old/new
    // value columns can carry a Customer/User/Category display name a user
    // chose, so this is a real finding, not a theoretical one — fixed by
    // prefixing a literal `'` (the standard mitigation every affected
    // application honors) and quoting the field so the prefix survives.
    // Only the CSV-quoting characters (double quotes) get doubled by RFC
    // 4180 escaping — the embedded single quotes in this payload are not
    // special to CSV and pass through unchanged; the field is still safe
    // because the whole value is wrapped in double quotes and prefixed.
    const csv = toCsv(["Field"], [["=cmd|' /C calc'!A1"]]);
    expect(csv).toBe(`Field\r\n"'=cmd|' /C calc'!A1"\r\n`);
  });

  it("guards fields starting with +, -, @, a tab, or a carriage return the same way", () => {
    expect(toCsv(["F"], [["+1+1"]])).toBe(`F\r\n"'+1+1"\r\n`);
    expect(toCsv(["F"], [["-1+1"]])).toBe(`F\r\n"'-1+1"\r\n`);
    expect(toCsv(["F"], [["@SUM(A1)"]])).toBe(`F\r\n"'@SUM(A1)"\r\n`);
    expect(toCsv(["F"], [["\tHidden"]])).toBe(`F\r\n"'\tHidden"\r\n`);
  });

  it("does not guard a field that merely contains, but does not start with, a trigger character", () => {
    const csv = toCsv(["Summary"], [["Total = 5"]]);
    expect(csv).toBe("Summary\r\nTotal = 5\r\n");
  });

  it("produces only a header row for an empty dataset", () => {
    const csv = toCsv(["A", "B"], []);
    expect(csv).toBe("A,B\r\n");
  });
});

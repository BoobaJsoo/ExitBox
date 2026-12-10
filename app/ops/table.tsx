"use client";

import { useId, useState, type ReactNode } from "react";

type Row = { id: string; cells: ReactNode[]; details?: ReactNode; action?: ReactNode; label?: string };

export function OpsTable({ headings, rows, actionLabel, closeLabel }: {
  headings: string[]; rows: Row[]; actionLabel: string; closeLabel: string;
}) {
  return <div className="table-wrap"><table className="ops-table">
    <thead><tr>{[...headings, actionLabel].map(heading => <th scope="col" key={heading}>{heading}</th>)}</tr></thead>
    <tbody>{rows.map(row => <OpsRow key={row.id} row={row} closeLabel={closeLabel} />)}</tbody>
  </table></div>;
}

function OpsRow({ row, closeLabel }: { row: Row; closeLabel: string }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return <>
    <tr>{row.cells.map((cell, index) => <td key={index}>{cell ?? "—"}</td>)}
      <td className="table-actions">{row.action}{row.details && <button className="button small secondary" type="button"
        aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>{open ? closeLabel : row.label}</button>}</td>
    </tr>
    {row.details && <tr id={id} hidden={!open} className="ops-detail"><td colSpan={row.cells.length + 1}>{open && row.details}</td></tr>}
  </>;
}

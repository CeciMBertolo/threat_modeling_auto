"use client";
import { useId, useRef, useState } from "react";
import type { Analysis } from "@/shared/schemas";
import {
  serializeCsv,
  strideCsvTable,
  type CsvTable,
} from "@/shared/stride-csv";

export function CsvExport({ analysis }: { analysis: Analysis }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const headingId = useId();
  const [table, setTable] = useState<CsvTable | null>(null);
  function download() {
    if (!table) return;
    const url = URL.createObjectURL(
      new Blob([serializeCsv(table)], { type: "text/csv;charset=utf-8" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = `tm-${analysis.id}-stride.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return (
    <>
      <button
        type="button"
        className="secondary"
        onClick={() => {
          setTable(strideCsvTable(analysis));
          dialog.current?.showModal();
        }}
      >
        Exportar CSV
      </button>
      <dialog
        ref={dialog}
        className="csv-dialog"
        aria-labelledby={headingId}
        onClose={() => setTable(null)}
      >
        <header className="csv-dialog-heading">
          <div>
            <span className="eyebrow">VISTA PREVIA</span>
            <h2 id={headingId}>Hallazgos STRIDE</h2>
          </div>
          <button
            type="button"
            className="secondary"
            onClick={() => dialog.current?.close()}
          >
            Cerrar vista previa
          </button>
        </header>
        {table && (
          <>
            <p>
              {analysis.title} · {table.rows.length} hallazgos. Incluye
              candidatas descartadas y FP, identificadas por su estado. Se
              aplican las últimas revisiones disponibles al abrir esta vista.
            </p>
            <p className="helper">
              Deslizá la tabla hacia los lados para revisar todas las columnas.
              El CSV conserva exactamente esta vista, con acentos y textos
              completos.
            </p>
            <div
              className="csv-preview"
              tabIndex={0}
              role="region"
              aria-label="Tabla de vista previa STRIDE"
            >
              <table>
                <caption>Una fila por hallazgo</caption>
                <thead>
                  <tr>
                    {table.columns.map((column) => (
                      <th key={column} scope="col">
                        {column}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {table.rows.map((row) => (
                    <tr key={row[0]}>
                      {row.map((cell, index) => (
                        <td key={index}>{cell || "—"}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
              {!table.rows.length && (
                <p>
                  No se propusieron hallazgos. El archivo contendrá sólo los
                  encabezados.
                </p>
              )}
            </div>
            <footer className="csv-dialog-footer">
              <span>CSV · UTF-8 · separado por comas</span>
              <button type="button" onClick={download}>
                Descargar CSV STRIDE
              </button>
            </footer>
          </>
        )}
      </dialog>
    </>
  );
}

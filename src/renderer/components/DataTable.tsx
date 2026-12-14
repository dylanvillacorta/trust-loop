import React from 'react';

export interface DataTableColumn<T> {
  key: string;
  header: string;
  render: (row: T) => React.ReactNode;
}

export interface DataTableProps<T> {
  columns: readonly DataTableColumn<T>[];
  rows: readonly T[];
  getRowKey: (row: T) => string;
  onRowActivate?: (row: T) => void;
  rowAriaLabel?: (row: T) => string;
  emptyMessage?: string;
  className?: string;
}

export function DataTable<T>({
  columns,
  rows,
  getRowKey,
  onRowActivate,
  rowAriaLabel,
  emptyMessage = 'Sin registros disponibles.',
  className = '',
}: DataTableProps<T>): React.ReactElement {
  return (
    <div className={`data-table-wrap${className ? ` ${className}-wrap` : ''}`}>
      <table className={`data-table${className ? ` ${className}` : ''}`}>
        <thead>
          <tr>
            {columns.map((col) => (
              <th key={col.key} scope="col">
                {col.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={columns.length}>{emptyMessage}</td>
            </tr>
          ) : (
            rows.map((row) => {
              const clickable = Boolean(onRowActivate);
              return (
                <tr
                  key={getRowKey(row)}
                  className={clickable ? 'data-table-row--clickable' : undefined}
                  tabIndex={clickable ? 0 : undefined}
                  aria-label={
                    clickable && rowAriaLabel ? rowAriaLabel(row) : undefined
                  }
                  onClick={clickable ? () => onRowActivate?.(row) : undefined}
                  onKeyDown={
                    clickable
                      ? (e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            onRowActivate?.(row);
                          }
                        }
                      : undefined
                  }
                >
                  {columns.map((col) => (
                    <td key={col.key}>{col.render(row)}</td>
                  ))}
                </tr>
              );
            })
          )}
        </tbody>
      </table>
    </div>
  );
}

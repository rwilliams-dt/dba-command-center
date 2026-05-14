import React from "react";
import {
    DataTable,
    TableActionsMenu,
} from "@dynatrace/strato-components/tables";

const stringifyValue = (value: unknown): string => {
    if (value == null) return "";
    if (Array.isArray(value)) {
        return value
            .flat()
            .filter((v) => v != null && v !== "")
            .join(", ");
    }
    if (typeof value === "object") {
        try {
            return JSON.stringify(value);
        } catch {
            return String(value);
        }
    }
    return String(value);
};

/**
 * Strato's DataTable detects action slots via React.Children with an exact
 * element-type check. The slot elements must therefore be DIRECT children of
 * <DataTable>; wrapping them in another component hides them.
 *
 * `copyActions` is an array of slot elements that you can splat into a
 * DataTable. React.Children.forEach flattens arrays at the top level, so the
 * slots remain visible.
 *
 * Usage:
 *   <DataTable columns={...} data={...}>
 *     {copyActions}
 *   </DataTable>
 */
export const copyActions: React.ReactNode[] = [
    <DataTable.CellActions key="copy-cell">
        {({ cellValue }) => (
            <TableActionsMenu>
                <TableActionsMenu.CopyItem value={stringifyValue(cellValue)} />
            </TableActionsMenu>
        )}
    </DataTable.CellActions>,
    <DataTable.ColumnActions key="copy-column">
        {(column) => (
            <TableActionsMenu>
                <TableActionsMenu.CopyItem
                    value={String(column.header ?? column.id ?? "")}
                />
            </TableActionsMenu>
        )}
    </DataTable.ColumnActions>,
];


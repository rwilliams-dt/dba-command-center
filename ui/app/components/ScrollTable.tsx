import React from "react";

/**
 * Fixed-height container for a Strato DataTable.
 *
 * Strato's DataTable has a built-in sticky header but it only kicks in when
 * the table is told to scroll itself (via `fullHeight` + a parent of bounded
 * height). This wrapper provides that bounded parent. Do NOT add `overflow`
 * here — that would create a second scroll context outside the table and
 * break the sticky header.
 *
 * Pair with `<DataTable fullHeight ...>`.
 */
export const ScrollTable: React.FC<{
    children: React.ReactNode;
    maxHeight?: number;
}> = ({ children, maxHeight = 480 }) => (
    <div
        style={{
            maxHeight,
            display: "flex",
            flexDirection: "column",
            border:
                "1px solid var(--dt-colors-border-neutral-default, rgba(127,127,127,0.35))",
            borderRadius: 4,
            overflow: "hidden",
        }}
    >
        {children}
    </div>
);


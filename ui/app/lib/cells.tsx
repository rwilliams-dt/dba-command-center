import React from "react";

const wrapStyle: React.CSSProperties = {
    whiteSpace: "normal",
    wordBreak: "break-word",
    overflowWrap: "anywhere",
    userSelect: "text",
    cursor: "text",
    display: "inline-block",
};

const stringify = (value: unknown): string => {
    if (value == null) return "";
    if (Array.isArray(value)) {
        return value
            .flat()
            .filter((v) => v != null && v !== "")
            .join(", ");
    }
    return String(value);
};

/**
 * Default cell renderer for our Strato DataTable columns.
 * Wraps long values, makes them selectable/copyable.
 */
export const wrapCell =
    () =>
        ({ value }: { value: unknown }) => {
            const text = stringify(value);
            return (
                <span style={wrapStyle} title={text}>
                    {text}
                </span>
            );
        };

/**
 * Like wrapCell() but applies a formatter (e.g. formatMs) before rendering.
 */
export const wrapWith =
    (format: (n: number) => string) =>
        ({ value }: { value: unknown }) => {
            const text =
                value == null || value === "" ? "" : format(Number(value));
            return (
                <span style={wrapStyle} title={text}>
                    {text}
                </span>
            );
        };

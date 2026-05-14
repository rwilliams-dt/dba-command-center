import React from "react";
import { formatMs } from "../lib/format";
import { colorForWaitCategory } from "../lib/waitCategories";

type Segment = { category: string; ms: number };

const toSegments = (value: unknown): Segment[] => {
    if (!Array.isArray(value)) return [];
    return value
        .map((r: any) => ({
            category: String(r?.category ?? "").trim(),
            ms: Number(r?.ms ?? 0),
        }))
        .filter((s) => s.category && s.ms > 0)
        .sort((a, b) => b.ms - a.ms);
};

/**
 * Renders a per-query wait composition cell:
 *   - 100% horizontal stacked bar (one segment per wait_category)
 *   - text legend below: "CPU 1.2 s · Memory 800 ms · Lock 200 ms"
 *
 * Designed to mirror SolarWinds DPA's Top SQL grid cell so DBAs can
 * see at a glance whether a query is CPU-, I/O- or Lock-bound.
 *
 * Color is taken from a stable category → color map (see
 * `lib/waitCategories.ts`) so colors stay consistent across renders.
 */
export const WaitBreakdownCell: React.FC<{ value: unknown }> = ({ value }) => {
    const segments = React.useMemo(() => toSegments(value), [value]);

    if (segments.length === 0) {
        return (
            <span style={{ color: "var(--dt-colors-text-neutral-default)" }}>—</span>
        );
    }

    const total = segments.reduce((acc, s) => acc + s.ms, 0);
    const tooltip = segments
        .map(
            (s) =>
                `${s.category}: ${formatMs(s.ms)} (${(
                    (s.ms / total) *
                    100
                ).toFixed(0)}%)`,
        )
        .join("\n");

    return (
        <div
            style={{
                display: "flex",
                flexDirection: "column",
                gap: 6,
                minWidth: 220,
                width: "100%",
                userSelect: "text",
            }}
            title={tooltip}
            aria-label={tooltip}
        >
            {/* Stacked bar */}
            <div
                role="img"
                aria-label={`Wait composition: ${tooltip}`}
                style={{
                    display: "flex",
                    width: "100%",
                    height: 12,
                    borderRadius: 3,
                    overflow: "hidden",
                    border: "1px solid var(--dt-colors-border-neutral-default)",
                    background: "var(--dt-colors-background-surface-secondary-default)",
                }}
            >
                {segments.map((s) => (
                    <div
                        key={s.category}
                        title={`${s.category}: ${formatMs(s.ms)} (${(
                            (s.ms / total) *
                            100
                        ).toFixed(0)}%)`}
                        style={{
                            flex: `${s.ms} 0 0`,
                            background: colorForWaitCategory(s.category),
                            minWidth: 2,
                        }}
                    />
                ))}
            </div>

            {/* Compact text legend */}
            <div
                style={{
                    fontSize: 12,
                    lineHeight: 1.4,
                    whiteSpace: "normal",
                    wordBreak: "break-word",
                    overflowWrap: "anywhere",
                    color: "var(--dt-colors-text-neutral-default)",
                }}
            >
                {segments.map((s, i) => (
                    <span key={s.category}>
                        <span
                            aria-hidden="true"
                            style={{
                                display: "inline-block",
                                width: 8,
                                height: 8,
                                borderRadius: 2,
                                marginRight: 4,
                                verticalAlign: "middle",
                                background: colorForWaitCategory(s.category),
                            }}
                        />
                        <span style={{ verticalAlign: "middle" }}>
                            {s.category}: {formatMs(s.ms)}
                        </span>
                        {i < segments.length - 1 ? (
                            <span style={{ margin: "0 6px", opacity: 0.5 }}>
                                ·
                            </span>
                        ) : null}
                    </span>
                ))}
            </div>
        </div>
    );
};

/**
 * `cell` adapter that DataTable expects. DataTable passes
 * `{ value, rowData, ... }`; we only need `value`.
 */
export const waitBreakdownCellRenderer = ({ value }: any) => (
    <WaitBreakdownCell value={value} />
);

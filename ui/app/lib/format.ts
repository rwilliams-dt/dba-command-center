import { useDql } from "@dynatrace-sdk/react-hooks";

/** Pull the first scalar value from a DQL result, with type-coercion fallback. */
export const firstScalar = (
    data: ReturnType<typeof useDql>["data"],
    fieldName?: string,
): number | undefined => {
    if (!data?.records || data.records.length === 0) return undefined;
    const rec = data.records[0] as Record<string, unknown>;
    if (fieldName) {
        const v = rec[fieldName];
        return typeof v === "number" ? v : v != null ? Number(v) : undefined;
    }
    for (const key of Object.keys(rec)) {
        const v = rec[key];
        if (typeof v === "number") return v;
        const n = Number(v);
        if (!isNaN(n)) return n;
    }
    return undefined;
};

export const formatNumber = (n: number | undefined, decimals = 0): string => {
    if (n === undefined || n === null || isNaN(n)) return "—";
    return n.toLocaleString(undefined, {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
    });
};

/** Format a millisecond value with a sensible unit (ms / s / min). */
export const formatMs = (n: number | undefined): string => {
    if (n === undefined || n === null || isNaN(n)) return "—";
    if (n < 1000) return n.toFixed(1) + " ms";
    if (n < 60_000) return (n / 1000).toFixed(2) + " s";
    if (n < 3_600_000) return (n / 60_000).toFixed(2) + " min";
    return (n / 3_600_000).toFixed(2) + " h";
};

export const formatPercent = (n: number | undefined, decimals = 1): string => {
    if (n === undefined || n === null || isNaN(n)) return "—";
    return n.toFixed(decimals) + "%";
};

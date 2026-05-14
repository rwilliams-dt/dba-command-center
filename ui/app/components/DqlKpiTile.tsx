import React from "react";
import { useDql } from "@dynatrace-sdk/react-hooks";
import { KpiTile, KpiStatus } from "./KpiTile";
import { firstScalar } from "../lib/format";

export type DqlKpiTileProps = {
    label: string;
    query: string;
    field?: string;
    unit?: string;
    context?: string;
    format?: (n: number | undefined) => string;
    thresholds?: (n: number | undefined) => KpiStatus;
};

export const DqlKpiTile: React.FC<DqlKpiTileProps> = ({
    label,
    query,
    field,
    unit,
    context,
    format,
    thresholds,
}) => {
    const { data, error, isLoading } = useDql({ query });

    if (error) {
        return <KpiTile label={label} value="—" error={error.message} />;
    }
    if (isLoading) {
        return <KpiTile label={label} value="…" loading />;
    }
    const n = firstScalar(data, field);
    const formatted = format
        ? format(n)
        : n === undefined
            ? "—"
            : Math.round(n).toLocaleString();
    const status: KpiStatus = thresholds ? thresholds(n) : "neutral";
    return (
        <KpiTile
            label={label}
            value={formatted}
            unit={unit}
            context={context}
            status={status}
        />
    );
};

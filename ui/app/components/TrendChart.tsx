import React from "react";
import { Flex } from "@dynatrace/strato-components/layouts";
import { Paragraph } from "@dynatrace/strato-components/typography";
import {
    TimeseriesChart,
    convertToTimeseries,
} from "@dynatrace/strato-components-preview/charts";
import { useDql } from "@dynatrace-sdk/react-hooks";
import Colors from "@dynatrace/strato-design-tokens/colors";

export type TrendChartProps = {
    query: string;
    variant?: "line" | "area" | "bar";
    height?: number;
    /**
     * Optional unit token (e.g. "MilliSecond", "Byte", "Count") applied to
     * every series so the chart axis & tooltip render with proper formatting.
     */
    unit?: string;
};

export const TrendChart: React.FC<TrendChartProps> = ({
    query,
    variant = "line",
    height = 280,
    unit,
}) => {
    const { data, error, isLoading } = useDql({ query });

    if (error) {
        return (
            <Paragraph style={{ color: Colors.Text.Critical.Default }}>
                {error.message}
            </Paragraph>
        );
    }

    if (isLoading || !data?.records) {
        return (
            <Flex alignItems="center" justifyContent="center" style={{ height }}>
                <Paragraph>Loading…</Paragraph>
            </Flex>
        );
    }

    const series = convertToTimeseries(data.records, data.types);
    const decorated = unit
        ? series.map((s: any) => ({ ...s, unit }))
        : series;

    return (
        <div style={{ height }}>
            <TimeseriesChart
                data={decorated}
                gapPolicy="connect"
                variant={variant}
            />
        </div>
    );
};

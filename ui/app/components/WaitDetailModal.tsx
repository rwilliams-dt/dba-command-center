import React from "react";
import { Modal } from "@dynatrace/strato-components/overlays";
import { Button } from "@dynatrace/strato-components/buttons";
import { Flex } from "@dynatrace/strato-components/layouts";
import { Heading, Paragraph } from "@dynatrace/strato-components/typography";
import { DataTable } from "@dynatrace/strato-components/tables";
import { useDql } from "@dynatrace-sdk/react-hooks";
import { Filters, Timeframe } from "../state/AppContext";
import { buildSqlMssqlLogQuery } from "../lib/dql";
import { wrapCell, wrapWith } from "../lib/cells";
import { copyActions } from "./CopyCellActions";
import { ScrollTable } from "./ScrollTable";
import { TrendChart } from "./TrendChart";
import { Section } from "./Section";
import { formatMs } from "../lib/format";

const escapeForDql = (s: string) => `"${s.replace(/"/g, '\\"')}"`;

export type WaitDetailModalProps = {
    queryId: string | null;
    sqlText?: string;
    timeframe: Timeframe;
    filters: Filters;
    onDismiss: () => void;
};

/**
 * Drill-down modal opened from a Top SQL row.
 *
 * Shows everything a DBA would expect after clicking through from
 * DPA's Top SQL → query detail:
 *   - The full SQL text
 *   - A per-wait_category breakdown table for THIS query only
 *   - A per-category timeseries (line chart) for THIS query only
 */
export const WaitDetailModal: React.FC<WaitDetailModalProps> = ({
    queryId,
    sqlText,
    timeframe,
    filters,
    onDismiss,
}) => {
    const isOpen = queryId !== null;
    const safeQueryId = queryId ?? "";

    const filterStep = `| filter query_id == ${escapeForDql(safeQueryId)}`;

    const breakdownQuery = React.useMemo(
        () =>
            buildSqlMssqlLogQuery(
                timeframe,
                filters,
                { eventGroup: "query_wait_stats", applyWaitCategory: false },
                [
                    filterStep,
                    "| fieldsAdd v = toDouble(total_wait_time_ms)",
                    "| summarize",
                    "    total_wait_ms = sum(v),",
                    "    avg_wait_ms = avg(toDouble(avg_wait_time_ms)),",
                    "    max_wait_ms = max(toDouble(max_wait_time_ms)),",
                    "    samples = count(),",
                    "    by:{wait_category}",
                    "| sort total_wait_ms desc",
                ].join("\n"),
            ),
        [timeframe, filters, filterStep],
    );

    const trendQuery = React.useMemo(
        () =>
            buildSqlMssqlLogQuery(
                timeframe,
                filters,
                { eventGroup: "query_wait_stats", applyWaitCategory: false },
                [
                    filterStep,
                    "| fieldsAdd v = toDouble(total_wait_time_ms)",
                    "| makeTimeseries total_wait_ms = sum(v), by:{wait_category}, interval:1h",
                ].join("\n"),
            ),
        [timeframe, filters, filterStep],
    );

    const breakdown = useDql(breakdownQuery, {
        enabled: isOpen,
    });

    return (
        <Modal
            title={`Query wait detail · ${queryId ?? ""}`}
            show={isOpen}
            size="large"
            onDismiss={onDismiss}
            footer={
                <Flex justifyContent="flex-end">
                    <Button onClick={onDismiss} variant="default">
                        Close
                    </Button>
                </Flex>
            }
        >
            {isOpen ? (
                <Flex flexDirection="column" gap={16}>
                    {sqlText ? (
                        <Section title="SQL text">
                            <pre
                                style={{
                                    whiteSpace: "pre-wrap",
                                    wordBreak: "break-word",
                                    overflowWrap: "anywhere",
                                    margin: 0,
                                    fontFamily: "var(--dt-fonts-monospace, monospace)",
                                    fontSize: 12,
                                }}
                            >
                                {sqlText}
                            </pre>
                        </Section>
                    ) : null}

                    <Section
                        title="Wait time by category (this query)"
                        description="Total / avg / max waits attributed to each category for the selected timeframe."
                    >
                        <ScrollTable maxHeight={320}>
                            <DataTable
                                fullHeight
                                sortable
                                resizable
                                columnOrdering
                                loading={breakdown.isLoading}
                                data={breakdown.data?.records ?? []}
                                columns={[
                                    { id: "wait_category", header: "Wait category", accessor: "wait_category", cell: wrapCell() },
                                    { id: "total_wait_ms", header: "Total wait", accessor: "total_wait_ms", cell: wrapWith(formatMs) },
                                    { id: "avg_wait_ms", header: "Avg wait", accessor: "avg_wait_ms", cell: wrapWith(formatMs) },
                                    { id: "max_wait_ms", header: "Max wait", accessor: "max_wait_ms", cell: wrapWith(formatMs) },
                                    { id: "samples", header: "Samples", accessor: "samples", cell: wrapCell() },
                                ]}
                            >
                                {copyActions}
                            </DataTable>
                        </ScrollTable>
                    </Section>

                    <Section
                        title="Wait time trend (this query, by category)"
                        description="Hourly wait time (ms) split by category for the selected query."
                    >
                        <TrendChart query={trendQuery} variant="line" height={280} unit="MilliSecond" />
                    </Section>

                    {breakdown.error ? (
                        <Paragraph
                            style={{
                                color: "var(--dt-colors-text-critical-default)",
                            }}
                        >
                            {breakdown.error.message}
                        </Paragraph>
                    ) : null}
                </Flex>
            ) : (
                <Heading level={5}>No query selected</Heading>
            )}
        </Modal>
    );
};

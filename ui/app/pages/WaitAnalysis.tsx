import React from "react";
import { Flex } from "@dynatrace/strato-components/layouts";
import { Heading, Paragraph } from "@dynatrace/strato-components/typography";
import { DataTable } from "@dynatrace/strato-components/tables";
import {
    CategoricalBarChart,
    DonutChart,
} from "@dynatrace/strato-components/charts";
import { useDql } from "@dynatrace-sdk/react-hooks";
import { useAppState } from "../state/AppContext";
import { buildSqlMssqlLogQuery } from "../lib/dql";
import { DqlKpiTile } from "../components/DqlKpiTile";
import { TrendChart } from "../components/TrendChart";
import { Section } from "../components/Section";
import { wrapCell, wrapWith } from "../lib/cells";
import { copyActions } from "../components/CopyCellActions";
import { ScrollTable } from "../components/ScrollTable";
import { formatMs, formatNumber } from "../lib/format";
import { waitBreakdownCellRenderer } from "../components/WaitBreakdownCell";
import { WaitDetailModal } from "../components/WaitDetailModal";
import { Button } from "@dynatrace/strato-components/buttons";

/**
 * Tab 2 — Query Wait Stats.
 *
 * Native rebuild of "Microsoft SQL Wait Dashboard Final" on the tenant
 * (id 930600c3-26d2-42c4-9813-2677d3f8d56d) plus a few extras carried over
 * from the previous DPA-style layout.
 *
 * Source: `event.group == "query_wait_stats"`.
 */

export const WaitAnalysis: React.FC = () => {
    const { timeframe, filters } = useAppState();

    // Drill-down modal state. `null` = closed.
    const [detail, setDetail] = React.useState<
        { queryId: string; sqlText?: string } | null
    >(null);

    // Slot rendered inside <DataTable.RowActions> on each Top SQL table.
    // It clicks open the WaitDetailModal for that row's query.
    const renderTopSqlRowActions = (row: any) => (
        <Button
            variant="emphasized"
            color="primary"
            onClick={() =>
                setDetail({
                    queryId: String(row?.query_id ?? ""),
                    sqlText: row?.sql_text ?? row?.content ?? undefined,
                })
            }
        >
            Detail
        </Button>
    );

    // KPIs
    const totalWaitQuery = buildSqlMssqlLogQuery(
        timeframe,
        filters,
        { eventGroup: "query_wait_stats" },
        "| fieldsAdd v = toDouble(total_wait_time_ms)\n| summarize total_wait_ms = sum(v)",
    );
    const distinctQueriesQuery = buildSqlMssqlLogQuery(
        timeframe,
        filters,
        { eventGroup: "query_wait_stats" },
        "| summarize queries = countDistinct(query_id)",
    );
    const distinctCategoriesQuery = buildSqlMssqlLogQuery(
        timeframe,
        filters,
        { eventGroup: "query_wait_stats", applyWaitCategory: false },
        "| summarize categories = countDistinct(wait_category)",
    );
    const worstWaitQuery = buildSqlMssqlLogQuery(
        timeframe,
        filters,
        { eventGroup: "query_wait_stats" },
        "| fieldsAdd v = toDouble(max_wait_time_ms)\n| summarize worst = max(v)",
    );

    // Charts
    const totalWaitByCategoryTrendQuery = buildSqlMssqlLogQuery(
        timeframe,
        filters,
        { eventGroup: "query_wait_stats" },
        [
            "| fieldsAdd v = toDouble(total_wait_time_ms)",
            "| makeTimeseries total_wait_ms = sum(v), by:{wait_category}, interval:1h",
        ].join("\n"),
    );

    const waitShareQuery = buildSqlMssqlLogQuery(
        timeframe,
        filters,
        { eventGroup: "query_wait_stats", applyWaitCategory: false },
        [
            "| fieldsAdd v = toDouble(total_wait_time_ms)",
            "| summarize total_wait_ms = sum(v), by:{wait_category}",
            "| sort total_wait_ms desc",
        ].join("\n"),
    );

    const topByCategoryQuery = buildSqlMssqlLogQuery(
        timeframe,
        filters,
        { eventGroup: "query_wait_stats", applyWaitCategory: false },
        [
            "| fieldsAdd v = toDouble(total_wait_time_ms)",
            "| summarize total_wait_ms = sum(v),",
            "    avg_wait_ms = avg(toDouble(avg_wait_time_ms)),",
            "    max_wait_ms = max(toDouble(max_wait_time_ms)),",
            "    queries = countDistinct(query_id),",
            "    by:{wait_category}",
            "| sort total_wait_ms desc",
            "| limit 20",
        ].join("\n"),
    );

    // Top SQL tables
    //
    // Two-stage summarize: first by {query_id, sql_id, wait_category} so we
    // keep per-category totals for the row's `wait_breakdown`, then collapse
    // to one row per (query_id, sql_id) for the table itself.
    const buildTopSqlQuery = (sortField: string, limit: number) =>
        buildSqlMssqlLogQuery(
            timeframe,
            filters,
            { eventGroup: "query_wait_stats" },
            [
                "| fieldsAdd total_v = toDouble(total_wait_time_ms), avg_v = toDouble(avg_wait_time_ms), max_v = toDouble(max_wait_time_ms)",
                "| summarize",
                "    cat_total = sum(total_v),",
                "    cat_avg = avg(avg_v),",
                "    cat_max = max(max_v),",
                "    content_inner = takeAny(content),",
                "    by:{query_id, sql_id, wait_category}",
                "| summarize",
                "    total_wait_ms = sum(cat_total),",
                "    avg_wait_ms = avg(cat_avg),",
                "    max_wait_ms = max(cat_max),",
                "    wait_breakdown = collectArray(record(category = wait_category, ms = cat_total)),",
                "    sql_text = takeAny(content_inner),",
                "    by:{query_id, sql_id}",
                `| sort ${sortField} desc`,
                `| limit ${limit}`,
                `| fields query_id, sql_id, total_wait_ms, avg_wait_ms, max_wait_ms, wait_breakdown, sql_text`,
            ].join("\n"),
        );

    const topByTotalQuery = buildTopSqlQuery("total_wait_ms", 50);
    const topByAvgQuery = buildTopSqlQuery("avg_wait_ms", 25);
    const topByMaxQuery = buildTopSqlQuery("max_wait_ms", 25);

    const perQueryTrendQuery = buildSqlMssqlLogQuery(
        timeframe,
        filters,
        { eventGroup: "query_wait_stats" },
        [
            "| fieldsAdd v = toDouble(total_wait_time_ms)",
            "| makeTimeseries total_wait_ms = sum(v), by:{query_id}, interval:1h",
            "| fieldsAdd score = arraySum(total_wait_ms)",
            "| sort score desc",
            "| limit 10",
            "| fieldsRemove score",
        ].join("\n"),
    );

    const rawLogQuery = buildSqlMssqlLogQuery(
        timeframe,
        filters,
        { eventGroup: "query_wait_stats" },
        [
            "| sort timestamp desc",
            "| limit 200",
            "| fields timestamp, server, instance, wait_category, query_id, plan_id, total_wait_time_ms, avg_wait_time_ms, max_wait_time_ms, content",
        ].join("\n"),
    );

    const topByCategory = useDql({ query: topByCategoryQuery });
    const waitShare = useDql({ query: waitShareQuery });
    const topByTotal = useDql({ query: topByTotalQuery });
    const topByAvg = useDql({ query: topByAvgQuery });
    const topByMax = useDql({ query: topByMaxQuery });
    const rawLog = useDql({ query: rawLogQuery });

    // Derived chart data
    const topCategoryBars = (topByCategory.data?.records ?? []).map((r: any) => ({
        category: String(r.wait_category ?? ""),
        value: Number(r.total_wait_ms ?? 0),
    }));

    const waitShareSlices = {
        slices: (waitShare.data?.records ?? []).map((r: any) => ({
            category: String(r.wait_category ?? ""),
            value: Number(r.total_wait_ms ?? 0),
        })),
    };

    return (
        <Flex flexDirection="column" gap={16} padding={16}>
            <Heading level={1}>Microsoft SQL Wait Dashboard</Heading>
            <Paragraph>
                Per-query / per-plan wait attribution sourced from the
                <code> query_wait_stats </code>
                event group. Mirrors the &ldquo;Microsoft SQL Wait Dashboard
                Final&rdquo; dashboard.
            </Paragraph>

            {/* KPI row — 4 single-value tiles */}
            <Flex gap={16} flexWrap="wrap">
                <DqlKpiTile
                    label="Total wait time"
                    query={totalWaitQuery}
                    field="total_wait_ms"
                    format={formatMs}
                />
                <DqlKpiTile
                    label="Distinct queries"
                    query={distinctQueriesQuery}
                    field="queries"
                    format={formatNumber}
                />
                <DqlKpiTile
                    label="Wait categories observed"
                    query={distinctCategoriesQuery}
                    field="categories"
                    format={formatNumber}
                />
                <DqlKpiTile
                    label="Worst single-query max wait"
                    query={worstWaitQuery}
                    field="worst"
                    format={formatMs}
                />
            </Flex>

            <Flex gap={16} flexWrap="wrap" alignItems="stretch">
                <div style={{ flex: "1 1 480px", minWidth: 360 }}>
                    <Section
                        title="Wait time by category over time"
                        description="Stacked hourly wait time (ms) per category, summed across all matching queries. From SQL Server Query Store wait stats — values are time spent waiting, not bytes."
                    >
                        <TrendChart query={totalWaitByCategoryTrendQuery} variant="area" height={320} unit="MilliSecond" />
                    </Section>
                </div>
                <div style={{ flex: "1 1 480px", minWidth: 360 }}>
                    <Section
                        title="Wait time per top query over time"
                        description="Top 10 queries by cumulative wait time. Each line is the hourly sum of wait time (ms) across all wait categories for one query_id."
                    >
                        <TrendChart query={perQueryTrendQuery} variant="line" height={320} unit="MilliSecond" />
                    </Section>
                </div>
            </Flex>

            <Flex gap={16} flexWrap="wrap" alignItems="stretch">
                <div style={{ flex: "1 1 320px", minWidth: 280 }}>
                    <Section
                        title="Wait time share by category"
                        description="Proportion of total wait time across categories."
                    >
                        <DonutChart data={waitShareSlices} height={420} />
                    </Section>
                </div>
                <div style={{ flex: "1 1 360px", minWidth: 320 }}>
                    <Section
                        title="Top wait categories"
                        description="Top 20 wait categories by total wait time."
                    >
                        <CategoricalBarChart
                            loading={topByCategory.isLoading}
                            data={topCategoryBars}
                            layout="horizontal"
                            height={420}
                        >
                            <CategoricalBarChart.CategoryAxis label="Wait category" />
                            <CategoricalBarChart.ValueAxis label="Total wait (ms)" />
                            <CategoricalBarChart.Legend hidden />
                        </CategoricalBarChart>
                    </Section>
                </div>
                <div style={{ flex: "2 1 480px", minWidth: 360 }}>
                    <Section
                        title="Top wait categories (table)"
                        description="Same data as above, with avg / max / query counts."
                    >
                        <ScrollTable maxHeight={420}>
                            <DataTable
                                fullHeight
                                sortable
                                resizable
                                columnOrdering
                                loading={topByCategory.isLoading}
                                data={topByCategory.data?.records ?? []}
                                columns={[
                                    { id: "wait_category", header: "Wait category", accessor: "wait_category", cell: wrapCell() },
                                    { id: "total_wait_ms", header: "Total wait", accessor: "total_wait_ms", cell: wrapWith(formatMs) },
                                    { id: "avg_wait_ms", header: "Avg wait", accessor: "avg_wait_ms", cell: wrapWith(formatMs) },
                                    { id: "max_wait_ms", header: "Max wait", accessor: "max_wait_ms", cell: wrapWith(formatMs) },
                                    { id: "queries", header: "Queries", accessor: "queries", cell: wrapCell() },
                                ]}
                            >
                                {copyActions}
                            </DataTable>
                        </ScrollTable>
                    </Section>
                </div>
            </Flex>

            <Section
                title="Top SQL by total wait time"
                description="50 queries with the highest cumulative wait time."
            >
                <ScrollTable maxHeight={520}>
                    <DataTable
                        fullHeight
                        sortable
                        resizable
                        columnOrdering
                        loading={topByTotal.isLoading}
                        data={topByTotal.data?.records ?? []}
                        columns={[
                            { id: "sql_text", header: "SQL", accessor: "sql_text", width: 600, cell: wrapCell() },
                            { id: "wait_breakdown", header: "Wait composition", accessor: "wait_breakdown", width: 320, cell: waitBreakdownCellRenderer },
                            { id: "query_id", header: "query_id", accessor: "query_id", cell: wrapCell() },
                            { id: "sql_id", header: "sql_id (plan)", accessor: "sql_id", cell: wrapCell() },
                            { id: "total_wait_ms", header: "Total wait", accessor: "total_wait_ms", cell: wrapWith(formatMs) },
                            { id: "avg_wait_ms", header: "Avg wait", accessor: "avg_wait_ms", cell: wrapWith(formatMs) },
                            { id: "max_wait_ms", header: "Max wait", accessor: "max_wait_ms", cell: wrapWith(formatMs) },
                        ]}
                    >
                        {copyActions}
                        <DataTable.RowActions>
                            {(row: any) => renderTopSqlRowActions(row)}
                        </DataTable.RowActions>
                    </DataTable>
                </ScrollTable>
            </Section>

            <Section
                title="Top SQL by average wait time"
                description="25 queries with the highest per-execution wait time."
            >
                <ScrollTable maxHeight={520}>
                    <DataTable
                        fullHeight
                        sortable
                        resizable
                        columnOrdering
                        loading={topByAvg.isLoading}
                        data={topByAvg.data?.records ?? []}
                        columns={[
                            { id: "sql_text", header: "SQL", accessor: "sql_text", width: 600, cell: wrapCell() },
                            { id: "wait_breakdown", header: "Wait composition", accessor: "wait_breakdown", width: 320, cell: waitBreakdownCellRenderer },
                            { id: "query_id", header: "query_id", accessor: "query_id", cell: wrapCell() },
                            { id: "avg_wait_ms", header: "Avg wait", accessor: "avg_wait_ms", cell: wrapWith(formatMs) },
                            { id: "total_wait_ms", header: "Total wait", accessor: "total_wait_ms", cell: wrapWith(formatMs) },
                            { id: "max_wait_ms", header: "Max wait", accessor: "max_wait_ms", cell: wrapWith(formatMs) },
                        ]}
                    >
                        {copyActions}
                        <DataTable.RowActions>
                            {(row: any) => renderTopSqlRowActions(row)}
                        </DataTable.RowActions>
                    </DataTable>
                </ScrollTable>
            </Section>

            <Section
                title="Top SQL by max wait time (worst spikes)"
                description="25 queries with the worst single-execution wait spikes."
            >
                <ScrollTable maxHeight={520}>
                    <DataTable
                        fullHeight
                        sortable
                        resizable
                        columnOrdering
                        loading={topByMax.isLoading}
                        data={topByMax.data?.records ?? []}
                        columns={[
                            { id: "sql_text", header: "SQL", accessor: "sql_text", width: 600, cell: wrapCell() },
                            { id: "wait_breakdown", header: "Wait composition", accessor: "wait_breakdown", width: 320, cell: waitBreakdownCellRenderer },
                            { id: "query_id", header: "query_id", accessor: "query_id", cell: wrapCell() },
                            { id: "max_wait_ms", header: "Max wait", accessor: "max_wait_ms", cell: wrapWith(formatMs) },
                            { id: "avg_wait_ms", header: "Avg wait", accessor: "avg_wait_ms", cell: wrapWith(formatMs) },
                            { id: "total_wait_ms", header: "Total wait", accessor: "total_wait_ms", cell: wrapWith(formatMs) },
                        ]}
                    >
                        {copyActions}
                        <DataTable.RowActions>
                            {(row: any) => renderTopSqlRowActions(row)}
                        </DataTable.RowActions>
                    </DataTable>
                </ScrollTable>
            </Section>

            <Section
                title="Raw query_wait_stats log entries"
                description="Most recent 200 events for ad-hoc inspection."
            >
                <ScrollTable maxHeight={520}>
                    <DataTable
                        fullHeight
                        sortable
                        resizable
                        columnOrdering
                        loading={rawLog.isLoading}
                        data={rawLog.data?.records ?? []}
                        columns={[
                            { id: "content", header: "SQL", accessor: "content", width: 600, cell: wrapCell() },
                            { id: "timestamp", header: "Time", accessor: "timestamp", cell: wrapCell() },
                            { id: "server", header: "Server", accessor: "server", cell: wrapCell() },
                            { id: "instance", header: "Instance", accessor: "instance", cell: wrapCell() },
                            { id: "wait_category", header: "Wait category", accessor: "wait_category", cell: wrapCell() },
                            { id: "query_id", header: "query_id", accessor: "query_id", cell: wrapCell() },
                            { id: "plan_id", header: "plan_id", accessor: "plan_id", cell: wrapCell() },
                            { id: "total_wait_time_ms", header: "Total wait (ms)", accessor: "total_wait_time_ms", cell: wrapCell() },
                            { id: "avg_wait_time_ms", header: "Avg wait (ms)", accessor: "avg_wait_time_ms", cell: wrapCell() },
                            { id: "max_wait_time_ms", header: "Max wait (ms)", accessor: "max_wait_time_ms", cell: wrapCell() },
                        ]}
                    >
                        {copyActions}
                    </DataTable>
                </ScrollTable>
            </Section>

            <WaitDetailModal
                queryId={detail?.queryId ?? null}
                sqlText={detail?.sqlText}
                timeframe={timeframe}
                filters={filters}
                onDismiss={() => setDetail(null)}
            />
        </Flex>
    );
};

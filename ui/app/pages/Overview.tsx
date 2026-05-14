import React from "react";
import { Flex } from "@dynatrace/strato-components/layouts";
import { Heading, Paragraph } from "@dynatrace/strato-components/typography";
import { DataTable } from "@dynatrace/strato-components/tables";
import { CategoricalBarChart } from "@dynatrace/strato-components/charts";
import { useDql } from "@dynatrace-sdk/react-hooks";
import { useAppState } from "../state/AppContext";
import { buildSqlMssqlLogQuery } from "../lib/dql";
import { DqlKpiTile } from "../components/DqlKpiTile";
import { TrendChart } from "../components/TrendChart";
import { Section } from "../components/Section";
import { wrapCell, wrapWith } from "../lib/cells";
import { copyActions } from "../components/CopyCellActions";
import { ScrollTable } from "../components/ScrollTable";
import { formatNumber } from "../lib/format";

/**
 * Tab 1 — SQL Server Overview.
 *
 * Native rebuild of the extension's "SQL Server Overview" dashboard
 * (extension/documents/overview.dashboard.json). Inventory counts of the
 * sql:* entity types, plus connections trend, transactions per database,
 * oldest backups, and an instance detail roll-up.
 *
 * All queries source from `dt.entity.sql:*` (Smartscape) and `sql-server.*`
 * metrics — no log filters needed, so this view is independent of the
 * global FilterBar.
 */

const COUNT = (entityType: string, alias: string) =>
    `fetch \`dt.entity.${entityType}\`\n| summarize n = count()`;

const connectionsQuery = `
timeseries
    connections = avg(\`sql-server.general.userConnections\`),
    by: {\`dt.entity.sql:sql_server_instance\`}
| fieldsAdd Instance = entityName(\`dt.entity.sql:sql_server_instance\`)
| fieldsRemove \`dt.entity.sql:sql_server_instance\`
| sort arrayAvg(connections) desc
| limit 20
`;

const transactionsQuery = `
timeseries {
    transactions = avg(\`sql-server.databases.transactions.count\`)
}, by: {\`dt.entity.sql:sql_server_database\`}
| fieldsAdd Database = entityName(\`dt.entity.sql:sql_server_database\`)
| fields Database, Transactions = arrayAvg(transactions)
| sort Transactions desc
| limit 20
`;

const oldestBackupsQuery = `
timeseries {
    backup_age = max(\`sql-server.databases.backup.age\`)
}, by: {\`dt.entity.sql:sql_server_database\`, backup_type, device_type}
| fieldsAdd Database = entityName(\`dt.entity.sql:sql_server_database\`)
| fields
    Database,
    \`Backup Type\` = backup_type,
    \`Device Type\` = device_type,
    \`Backup Age (min)\` = arrayAvg(backup_age)
| sort \`Backup Age (min)\` desc
| limit 50
`;

const instanceDetailsQuery = `
timeseries {
    user_time = avg(\`sql-server.cpu.userTime.count\`),
    memory_total = avg(\`sql-server.memory.total\`)
}, by: {\`dt.entity.sql:sql_server_instance\`}
| fields
    Instance = entityName(\`dt.entity.sql:sql_server_instance\`),
    \`CPU User Time (s)\` = arrayAvg(user_time) / 1000,
    \`Memory Total (MB)\` = arrayAvg(memory_total) / 1024
| sort \`Memory Total (MB)\` desc
| limit 50
`;

export const Overview: React.FC = () => {
    const { timeframe, filters } = useAppState();
    const transactions = useDql({ query: transactionsQuery });
    const oldestBackups = useDql({ query: oldestBackupsQuery });
    const instanceDetails = useDql({ query: instanceDetailsQuery });

    const largestFilesQuery = buildSqlMssqlLogQuery(
        timeframe,
        filters,
        { eventGroup: "largest_files" },
        [
            "| sort timestamp desc",
            "| limit 200",
            "| fields timestamp, server, instance, database, file_name, file_type_desc, file_size, file_used_space, file_empty_space, content",
        ].join("\n"),
    );
    const largestFiles = useDql({ query: largestFilesQuery });

    return (
        <Flex flexDirection="column" gap={16} padding={16}>
            <Heading level={1}>SQL Server Overview</Heading>
            <Paragraph>
                Estate-level inventory and headline metrics across every monitored
                SQL Server instance, host, database, and Always-On replica.
            </Paragraph>

            <Section title="Inventory">
                <Flex gap={16} flexWrap="wrap">
                    <DqlKpiTile label="Hosts" query={COUNT("sql:sql_server_host", "n")} field="n" format={formatNumber} />
                    <DqlKpiTile label="Instances" query={COUNT("sql:sql_server_instance", "n")} field="n" format={formatNumber} />
                    <DqlKpiTile label="Databases" query={COUNT("sql:sql_server_database", "n")} field="n" format={formatNumber} />
                    <DqlKpiTile label="Server Agents" query={COUNT("sql:sql_server_agent", "n")} field="n" format={formatNumber} />
                    <DqlKpiTile label="Availability Groups" query={COUNT("sql:sql_server_availability_group", "n")} field="n" format={formatNumber} />
                    <DqlKpiTile label="Availability Replicas" query={COUNT("sql:sql_server_availability_replica", "n")} field="n" format={formatNumber} />
                    <DqlKpiTile label="Availability Databases" query={COUNT("sql:sql_server_availability_database", "n")} field="n" format={formatNumber} />
                </Flex>
            </Section>

            <Flex gap={16} flexWrap="wrap" alignItems="stretch">
                <div style={{ flex: "1 1 480px", minWidth: 360 }}>
                    <Section title="User connections by instance" description="Top 20 by average connection count.">
                        <TrendChart query={connectionsQuery} variant="line" height={420} />
                    </Section>
                </div>
                <div style={{ flex: "1 1 480px", minWidth: 360 }}>
                    <Section title="Transactions by database" description="Top 20 by average transactions/sec.">
                        <CategoricalBarChart
                            loading={transactions.isLoading}
                            data={[
                                {
                                    category: "Transactions",
                                    value: (transactions.data?.records ?? []).reduce<Record<string, number>>(
                                        (acc, r: any) => {
                                            const name = String(r.Database ?? "");
                                            if (name) acc[name] = Number(r.Transactions ?? 0);
                                            return acc;
                                        },
                                        {},
                                    ),
                                },
                            ]}
                            layout="horizontal"
                            groupMode="grouped"
                            height={420}
                        >
                            <CategoricalBarChart.CategoryAxis label="Database" />
                            <CategoricalBarChart.ValueAxis label="Transactions" />
                            <CategoricalBarChart.Legend position="right" />
                        </CategoricalBarChart>
                    </Section>
                </div>
            </Flex>

            <Flex gap={16} flexWrap="wrap" alignItems="stretch">
                <div style={{ flex: "1 1 480px", minWidth: 360 }}>
                    <Section title="Oldest backups" description="Highest backup-age values across databases (sorted oldest first). Click a database name to select / copy.">
                        <ScrollTable>
                            <DataTable fullHeight sortable resizable columnOrdering
                                loading={oldestBackups.isLoading}
                                data={oldestBackups.data?.records ?? []}
                                columns={[
                                    {
                                        id: "Database",
                                        header: "Database",
                                        accessor: "Database",
                                        width: 360,
                                        cell: ({ value }: any) => (
                                            <span
                                                style={{
                                                    whiteSpace: "normal",
                                                    wordBreak: "break-word",
                                                    overflowWrap: "anywhere",
                                                    userSelect: "text",
                                                    cursor: "text",
                                                    display: "inline-block",
                                                }}
                                                title={String(value ?? "")}
                                            >
                                                {String(value ?? "")}
                                            </span>
                                        ),
                                    },
                                    { id: "Backup Type", header: "Backup type", accessor: "Backup Type", cell: wrapCell() },
                                    { id: "Device Type", header: "Device type", accessor: "Device Type", cell: wrapCell() },
                                    { id: "Backup Age (min)", header: "Backup age (min)", accessor: "Backup Age (min)", cell: wrapCell() },
                                ]}
                            >
                                {copyActions}
                            </DataTable>
                        </ScrollTable>
                    </Section>
                </div>
                <div style={{ flex: "1 1 480px", minWidth: 360 }}>
                    <Section title="Instance details" description="CPU and memory roll-up per instance.">
                        <ScrollTable>
                            <DataTable fullHeight sortable resizable columnOrdering
                                loading={instanceDetails.isLoading}
                                data={instanceDetails.data?.records ?? []}
                                columns={[
                                    { id: "Instance", header: "Instance", accessor: "Instance", cell: wrapCell() },
                                    { id: "CPU User Time (s)", header: "CPU user time (s)", accessor: "CPU User Time (s)", cell: wrapCell() },
                                    { id: "Memory Total (MB)", header: "Memory total (MB)", accessor: "Memory Total (MB)", cell: wrapCell() },
                                ]}
                            >
                                {copyActions}
                            </DataTable>
                        </ScrollTable>
                    </Section>
                </div>
            </Flex>

            <Section
                title="Largest database files"
                description="Most recent file-size events across databases (filtered by global timeframe and filters)."
            >
                <ScrollTable>
                    <DataTable fullHeight sortable resizable columnOrdering
                        loading={largestFiles.isLoading}
                        data={largestFiles.data?.records ?? []}
                        columns={[
                            { id: "content", header: "Path", accessor: "content", width: 600, cell: wrapCell() },
                            { id: "timestamp", header: "Time", accessor: "timestamp", cell: wrapCell() },
                            { id: "server", header: "Server", accessor: "server", cell: wrapCell() },
                            { id: "instance", header: "Instance", accessor: "instance", cell: wrapCell() },
                            { id: "database", header: "Database", accessor: "database", cell: wrapCell() },
                            { id: "file_name", header: "File", accessor: "file_name", cell: wrapCell() },
                            { id: "file_type_desc", header: "Type", accessor: "file_type_desc", cell: wrapCell() },
                            { id: "file_size", header: "Size (KB)", accessor: "file_size", cell: wrapCell() },
                            { id: "file_used_space", header: "Used (KB)", accessor: "file_used_space", cell: wrapCell() },
                            { id: "file_empty_space", header: "Free (KB)", accessor: "file_empty_space", cell: wrapCell() },
                        ]}
                    >
                        {copyActions}
                    </DataTable>
                </ScrollTable>
            </Section>
        </Flex>
    );
};

import React from "react";
import { Flex } from "@dynatrace/strato-components/layouts";
import { Heading, Paragraph } from "@dynatrace/strato-components/typography";
import { DataTable } from "@dynatrace/strato-components/tables";
import { useDql } from "@dynatrace-sdk/react-hooks";
import Colors from "@dynatrace/strato-design-tokens/colors";
import { Section } from "../components/Section";
import { wrapCell } from "../lib/cells";
import { copyActions } from "../components/CopyCellActions";
import { ScrollTable } from "../components/ScrollTable";
import { TrendChart } from "../components/TrendChart";
import { DqlKpiTile } from "../components/DqlKpiTile";
import { KpiStatus } from "../components/KpiTile";

/**
 * Tab — DB Hosts.
 *
 * Hosts running a database engine detected by OneAgent. Discovered by scanning
 * each `dt.entity.process_group_instance.softwareTechnologies` array for
 * known database engine `type` tokens (MICROSOFT_SQL_SERVER, ORACLE_DB, etc).
 *
 * Why each metric group is its own DQL query: combining metrics with
 * different series cardinality in a single `timeseries { … }` call performs
 * an *inner* join — if any one metric has no series for a `(host, disk)` or
 * `(host, nic)` key the entire row is dropped (e.g. Windows hosts don't
 * report `dt.host.disk.read_ops`). Splitting keeps every host visible.
 */

const DB_TECH_FILTER = [
    `| fieldsAdd _techs = toString(softwareTechnologies)`,
    `| filter`,
    `    contains(_techs, "MICROSOFT_SQL_SERVER")`,
    `    or contains(_techs, "ORACLE_DB")`,
    `    or contains(_techs, "POSTGRES")`,
    `    or contains(_techs, "MYSQL")`,
    `    or contains(_techs, "MARIADB")`,
    `    or contains(_techs, "MONGO_DB")`,
    `    or contains(_techs, "DB2")`,
].join("\n");

const DB_HOST_IDS_SUBQUERY = `
fetch dt.entity.process_group_instance
${DB_TECH_FILTER}
| fields host_id = belongs_to[dt.entity.host]
| filter isNotNull(host_id)
| summarize n = count(), by:{host_id}
`;

const DB_HOSTS_QUERY = `
fetch dt.entity.process_group_instance
${DB_TECH_FILTER}
| fields process_id = id, process_name = entity.name, host_id = belongs_to[dt.entity.host], _techs
| filter isNotNull(host_id)
| lookup [
    fetch dt.entity.host
    | fields id, host_name = entity.name, os_type = osType, ip_addresses = ipAddress, cpu_cores = cpuCores, mem_bytes = physicalMemory
  ], sourceField:host_id, lookupField:id
| fieldsAdd
    host_name = lookup.host_name,
    os_type = lookup.os_type,
    ip_addresses = lookup.ip_addresses,
    cpu_cores = lookup.cpu_cores,
    mem_bytes = lookup.mem_bytes
| summarize
    process_count = count(),
    technologies = collectDistinct(_techs),
    sample_process = takeAny(process_name),
    os_type = takeAny(os_type),
    ip_addresses = takeAny(ip_addresses),
    cpu_cores = takeAny(cpu_cores),
    mem_bytes = takeAny(mem_bytes),
    by:{host_id, host_name}
| fieldsAdd mem_gb = round(toDouble(mem_bytes) / 1024 / 1024 / 1024, decimals: 1)
| fields host_name, os_type, ip_addresses, cpu_cores, mem_gb, process_count, technologies, sample_process, host_id
| sort host_name asc
| limit 500
`;

const PROCESSES_CPU_QUERY = `
timeseries
    { cpu = avg(dt.process.cpu.usage),
      mem = avg(dt.process.memory.working_set_size) },
    by:{dt.entity.process_group_instance, dt.entity.host}
| lookup [
    fetch dt.entity.process_group_instance
    ${DB_TECH_FILTER}
    | fields id, process_name = entity.name, _techs
  ], sourceField:dt.entity.process_group_instance, lookupField:id
| filter isNotNull(lookup.process_name)
| fieldsAdd
    process_name = lookup.process_name,
    technologies = lookup._techs,
    host_name = entityName(dt.entity.host, type:"dt.entity.host"),
    cpu_avg_pct = round(arrayAvg(cpu), decimals: 2),
    cpu_max_pct = round(arrayMax(cpu), decimals: 2),
    mem_avg_gb = round(arrayAvg(mem) / 1024 / 1024 / 1024, decimals: 2),
    mem_max_gb = round(arrayMax(mem) / 1024 / 1024 / 1024, decimals: 2)
| fields process_name, host_name, technologies, cpu_avg_pct, cpu_max_pct, mem_avg_gb, mem_max_gb
| sort cpu_avg_pct desc
| limit 200
`;

const PROCESSES_IO_QUERY = `
timeseries
    { io_read = avg(dt.process.io.bytes_read),
      io_write = avg(dt.process.io.bytes_written),
      net_rx = avg(dt.process.network.bytes_rx),
      net_tx = avg(dt.process.network.bytes_tx),
      faults = avg(dt.process.memory.page_faults) },
    by:{dt.entity.process_group_instance, dt.entity.host}
| lookup [
    fetch dt.entity.process_group_instance
    ${DB_TECH_FILTER}
    | fields id, process_name = entity.name
  ], sourceField:dt.entity.process_group_instance, lookupField:id
| filter isNotNull(lookup.process_name)
| fieldsAdd
    process_name = lookup.process_name,
    host_name = entityName(dt.entity.host, type:"dt.entity.host"),
    io_read_mbps = round(arrayAvg(io_read) / 1024 / 1024, decimals: 2),
    io_write_mbps = round(arrayAvg(io_write) / 1024 / 1024, decimals: 2),
    net_rx_mbps = round(arrayAvg(net_rx) * 8 / 1000 / 1000, decimals: 2),
    net_tx_mbps = round(arrayAvg(net_tx) * 8 / 1000 / 1000, decimals: 2),
    page_faults_per_sec = round(arrayAvg(faults), decimals: 1)
| fields process_name, host_name, io_read_mbps, io_write_mbps, net_rx_mbps, net_tx_mbps, page_faults_per_sec
| sort io_read_mbps desc
| limit 200
`;

const DISK_SPACE_QUERY = `
timeseries
    { used_pct = avg(dt.host.disk.used.percent),
      avail_b = avg(dt.host.disk.avail),
      qlen = avg(dt.host.disk.queue_length),
      util = avg(dt.host.disk.util_time) },
    by:{dt.entity.host, dt.entity.disk}
| lookup [ ${DB_HOST_IDS_SUBQUERY} ], sourceField:dt.entity.host, lookupField:host_id
| filter isNotNull(lookup.n)
| fieldsAdd
    host = entityName(dt.entity.host, type:"dt.entity.host"),
    disk = entityName(dt.entity.disk, type:"dt.entity.disk"),
    used_pct_avg = round(arrayAvg(used_pct), decimals: 1),
    used_pct_max = round(arrayMax(used_pct), decimals: 1),
    free_gb = round(arrayAvg(avail_b) / 1024 / 1024 / 1024, decimals: 1),
    queue_avg = round(arrayAvg(qlen), decimals: 2),
    queue_max = round(arrayMax(qlen), decimals: 2),
    util_pct = round(arrayAvg(util), decimals: 1)
| fields host, disk, used_pct_avg, used_pct_max, free_gb, queue_avg, queue_max, util_pct
| sort used_pct_max desc
| limit 200
`;

const DISK_IO_QUERY = `
timeseries
    { read_b = avg(dt.host.disk.bytes_read),
      write_b = avg(dt.host.disk.bytes_written),
      read_ops = avg(dt.host.disk.read_ops),
      write_ops = avg(dt.host.disk.write_ops) },
    by:{dt.entity.host, dt.entity.disk}
| lookup [ ${DB_HOST_IDS_SUBQUERY} ], sourceField:dt.entity.host, lookupField:host_id
| filter isNotNull(lookup.n)
| fieldsAdd
    host = entityName(dt.entity.host, type:"dt.entity.host"),
    disk = entityName(dt.entity.disk, type:"dt.entity.disk"),
    read_mbps = round(arrayAvg(read_b) / 1024 / 1024, decimals: 2),
    write_mbps = round(arrayAvg(write_b) / 1024 / 1024, decimals: 2),
    read_iops = round(arrayAvg(read_ops), decimals: 0),
    write_iops = round(arrayAvg(write_ops), decimals: 0)
| fields host, disk, read_mbps, write_mbps, read_iops, write_iops
| sort read_mbps desc
| limit 200
`;

const NIC_THROUGHPUT_QUERY = `
timeseries
    { rx = avg(dt.host.net.nic.bytes_rx),
      tx = avg(dt.host.net.nic.bytes_tx) },
    by:{dt.entity.host, dt.entity.network_interface}
| lookup [ ${DB_HOST_IDS_SUBQUERY} ], sourceField:dt.entity.host, lookupField:host_id
| filter isNotNull(lookup.n)
| fieldsAdd
    host = entityName(dt.entity.host, type:"dt.entity.host"),
    nic = entityName(dt.entity.network_interface, type:"dt.entity.network_interface"),
    rx_mbps = round(arrayAvg(rx) * 8 / 1000 / 1000, decimals: 2),
    tx_mbps = round(arrayAvg(tx) * 8 / 1000 / 1000, decimals: 2),
    rx_peak_mbps = round(arrayMax(rx) * 8 / 1000 / 1000, decimals: 2),
    tx_peak_mbps = round(arrayMax(tx) * 8 / 1000 / 1000, decimals: 2)
| fields host, nic, rx_mbps, tx_mbps, rx_peak_mbps, tx_peak_mbps
| sort rx_mbps desc
| limit 200
`;

const NIC_QUALITY_QUERY = `
timeseries
    { drop_rx = avg(dt.host.net.nic.packets.dropped_rx),
      drop_tx = avg(dt.host.net.nic.packets.dropped_tx),
      err_rx = avg(dt.host.net.nic.packets.errors_rx),
      err_tx = avg(dt.host.net.nic.packets.errors_tx) },
    by:{dt.entity.host, dt.entity.network_interface}
| lookup [ ${DB_HOST_IDS_SUBQUERY} ], sourceField:dt.entity.host, lookupField:host_id
| filter isNotNull(lookup.n)
| fieldsAdd
    host = entityName(dt.entity.host, type:"dt.entity.host"),
    nic = entityName(dt.entity.network_interface, type:"dt.entity.network_interface"),
    drops_per_sec = round(arrayAvg(drop_rx) + arrayAvg(drop_tx), decimals: 2),
    errors_per_sec = round(arrayAvg(err_rx) + arrayAvg(err_tx), decimals: 2)
| fields host, nic, drops_per_sec, errors_per_sec
| sort drops_per_sec desc
| limit 200
`;

const HOST_CPU_TREND_QUERY = `
timeseries cpu = avg(dt.host.cpu.usage), by:{dt.entity.host}
| lookup [ ${DB_HOST_IDS_SUBQUERY} ], sourceField:dt.entity.host, lookupField:host_id
| filter isNotNull(lookup.n)
| fieldsAdd host = entityName(dt.entity.host, type:"dt.entity.host")
| fields host, cpu, timeframe, interval
`;

const HOST_MEM_TREND_QUERY = `
timeseries mem = avg(dt.host.memory.usage), by:{dt.entity.host}
| lookup [ ${DB_HOST_IDS_SUBQUERY} ], sourceField:dt.entity.host, lookupField:host_id
| filter isNotNull(lookup.n)
| fieldsAdd host = entityName(dt.entity.host, type:"dt.entity.host")
| fields host, mem, timeframe, interval
`;

const DISK_QUEUE_TREND_QUERY = `
timeseries qlen = avg(dt.host.disk.queue_length), by:{dt.entity.host, dt.entity.disk}
| lookup [ ${DB_HOST_IDS_SUBQUERY} ], sourceField:dt.entity.host, lookupField:host_id
| filter isNotNull(lookup.n)
| fieldsAdd
    host = entityName(dt.entity.host, type:"dt.entity.host"),
    disk = entityName(dt.entity.disk, type:"dt.entity.disk")
| fields host, disk, qlen, timeframe, interval
`;

const NIC_THROUGHPUT_TREND_QUERY = `
timeseries rx = avg(dt.host.net.nic.bytes_rx), by:{dt.entity.host, dt.entity.network_interface}
| lookup [ ${DB_HOST_IDS_SUBQUERY} ], sourceField:dt.entity.host, lookupField:host_id
| filter isNotNull(lookup.n)
| fieldsAdd
    host = entityName(dt.entity.host, type:"dt.entity.host"),
    nic = entityName(dt.entity.network_interface, type:"dt.entity.network_interface")
| fields host, nic, rx, timeframe, interval
`;

const KPI_HOST_COUNT = `
${DB_HOST_IDS_SUBQUERY}
| summarize hosts = count()
`;

const KPI_MAX_DISK_PCT = `
timeseries used = avg(dt.host.disk.used.percent), by:{dt.entity.host, dt.entity.disk}
| lookup [ ${DB_HOST_IDS_SUBQUERY} ], sourceField:dt.entity.host, lookupField:host_id
| filter isNotNull(lookup.n)
| fieldsAdd peak = arrayMax(used)
| summarize worst = max(peak)
`;

const KPI_MAX_CPU = `
timeseries cpu = avg(dt.host.cpu.usage), by:{dt.entity.host}
| lookup [ ${DB_HOST_IDS_SUBQUERY} ], sourceField:dt.entity.host, lookupField:host_id
| filter isNotNull(lookup.n)
| fieldsAdd peak = arrayMax(cpu)
| summarize worst = max(peak)
`;

const KPI_OPEN_PROBLEMS = `
fetch events, from:now()-2h
| filter event.kind == "DAVIS_PROBLEM" and event.status == "ACTIVE"
| filter in("dt.entity.host", affected_entity_types)
| expand host_id = affected_entity_ids
| filter startsWith(host_id, "HOST-")
| lookup [ ${DB_HOST_IDS_SUBQUERY} ], sourceField:host_id, lookupField:host_id
| filter isNotNull(lookup.n)
| summarize problems = countDistinct(event.id)
`;

const PROBLEMS_TABLE_QUERY = `
fetch events, from:now()-24h
| filter event.kind == "DAVIS_PROBLEM"
| filter in("dt.entity.host", affected_entity_types)
| expand host_id = affected_entity_ids
| filter startsWith(host_id, "HOST-")
| lookup [ ${DB_HOST_IDS_SUBQUERY} ], sourceField:host_id, lookupField:host_id
| filter isNotNull(lookup.n)
| fieldsAdd host_name = entityName(host_id, type:"dt.entity.host")
| summarize
    title = takeAny(event.name),
    severity = takeAny(event.category),
    status = takeAny(event.status),
    start = takeAny(event.start),
    end = takeAny(event.end),
    affected_hosts = collectDistinct(host_name),
    by:{event.id}
| sort start desc
| limit 100
`;

const pctStatus = (warn: number, crit: number) =>
    (n: number | undefined): KpiStatus => {
        if (n === undefined) return "neutral";
        if (n >= crit) return "crit";
        if (n >= warn) return "warn";
        return "ok";
    };

const problemStatus = (n: number | undefined): KpiStatus =>
    n === undefined || n === 0 ? "ok" : n < 3 ? "warn" : "crit";

const fmtPct = (n: number | undefined): string =>
    n === undefined ? "—" : `${Math.round(n)}`;

const fmtInt = (n: number | undefined): string =>
    n === undefined ? "—" : Math.round(n).toLocaleString();

const thresholdCell = (warn: number, crit: number) =>
    ({ value }: any) => {
        const v = Number(value ?? 0);
        const color =
            v >= crit
                ? Colors.Charts.Status.Critical.Default
                : v >= warn
                    ? Colors.Charts.Status.Warning.Default
                    : Colors.Text.Neutral.Default;
        return (
            <span style={{ color, fontWeight: v >= warn ? 600 : 400 }}>
                {value}
            </span>
        );
    };

export const DbHosts: React.FC = () => {
    const hosts = useDql({ query: DB_HOSTS_QUERY });
    const procCpu = useDql({ query: PROCESSES_CPU_QUERY });
    const procIo = useDql({ query: PROCESSES_IO_QUERY });
    const diskSpace = useDql({ query: DISK_SPACE_QUERY });
    const diskIo = useDql({ query: DISK_IO_QUERY });
    const nicTp = useDql({ query: NIC_THROUGHPUT_QUERY });
    const nicQ = useDql({ query: NIC_QUALITY_QUERY });
    const problems = useDql({ query: PROBLEMS_TABLE_QUERY });

    return (
        <Flex flexDirection="column" gap={16} padding={16}>
            <Heading level={1}>DB Hosts</Heading>
            <Paragraph>
                Hosts where Dynatrace OneAgent has detected a database engine
                process (Microsoft SQL Server, Oracle, Postgres, MySQL, MariaDB,
                MongoDB, Db2). Inventory, per-host CPU & memory, disk space &
                I/O, NIC throughput & quality, per-process resources, and
                recent problems — all scoped to those hosts.
            </Paragraph>

            <Flex gap={12} flexWrap="wrap">
                <DqlKpiTile
                    label="DB hosts"
                    query={KPI_HOST_COUNT}
                    field="hosts"
                    format={fmtInt}
                />
                <DqlKpiTile
                    label="Peak host CPU"
                    query={KPI_MAX_CPU}
                    field="worst"
                    unit="%"
                    format={fmtPct}
                    thresholds={pctStatus(75, 90)}
                />
                <DqlKpiTile
                    label="Worst disk fill"
                    query={KPI_MAX_DISK_PCT}
                    field="worst"
                    unit="%"
                    format={fmtPct}
                    thresholds={pctStatus(80, 90)}
                />
                <DqlKpiTile
                    label="Active problems"
                    query={KPI_OPEN_PROBLEMS}
                    field="problems"
                    format={fmtInt}
                    thresholds={problemStatus}
                    context="last 2h, on DB hosts"
                />
            </Flex>

            <Section
                title="Hosts running a database"
                description="One row per host. OS, IPs, CPU cores, RAM, and the database engines detected on that host."
            >
                <ScrollTable>
                    <DataTable fullHeight sortable resizable columnOrdering
                        loading={hosts.isLoading}
                        data={hosts.data?.records ?? []}
                        columns={[
                            { id: "host_name", header: "Host", accessor: "host_name", cell: wrapCell() },
                            { id: "os_type", header: "OS", accessor: "os_type", cell: wrapCell() },
                            { id: "ip_addresses", header: "IPs", accessor: "ip_addresses", cell: wrapCell() },
                            { id: "cpu_cores", header: "vCPU", accessor: "cpu_cores", cell: wrapCell() },
                            { id: "mem_gb", header: "RAM (GB)", accessor: "mem_gb", cell: wrapCell() },
                            { id: "process_count", header: "DB processes", accessor: "process_count", cell: wrapCell() },
                            { id: "technologies", header: "DB technologies", accessor: "technologies", cell: wrapCell() },
                            { id: "sample_process", header: "Sample process", accessor: "sample_process", cell: wrapCell() },
                            { id: "host_id", header: "Host ID", accessor: "host_id", cell: wrapCell() },
                        ]}
                    >
                        {copyActions}
                    </DataTable>
                </ScrollTable>
            </Section>

            <Section
                title="Disk space & queue"
                description="Per-disk fill, free space, queue depth, and util %. Used % > 80 = warning, > 90 = critical. Queue length > 2 = I/O saturation."
            >
                <ScrollTable>
                    <DataTable fullHeight sortable resizable columnOrdering
                        loading={diskSpace.isLoading}
                        data={diskSpace.data?.records ?? []}
                        columns={[
                            { id: "host", header: "Host", accessor: "host", cell: wrapCell() },
                            { id: "disk", header: "Disk", accessor: "disk", cell: wrapCell() },
                            { id: "used_pct_avg", header: "Used % (avg)", accessor: "used_pct_avg", cell: thresholdCell(80, 90) },
                            { id: "used_pct_max", header: "Used % (max)", accessor: "used_pct_max", cell: thresholdCell(80, 90) },
                            { id: "free_gb", header: "Free (GB)", accessor: "free_gb", cell: wrapCell() },
                            { id: "queue_avg", header: "Queue (avg)", accessor: "queue_avg", cell: wrapCell() },
                            { id: "queue_max", header: "Queue (max)", accessor: "queue_max", cell: thresholdCell(2, 5) },
                            { id: "util_pct", header: "Util %", accessor: "util_pct", cell: wrapCell() },
                        ]}
                    >
                        {copyActions}
                    </DataTable>
                </ScrollTable>
            </Section>

            <Section
                title="Disk I/O"
                description="Throughput and IOPS per disk. Sourced from dt.host.disk.bytes_read/written and read_ops/write_ops; only emitted by some agents — empty rows are normal on Windows hosts."
            >
                <ScrollTable>
                    <DataTable fullHeight sortable resizable columnOrdering
                        loading={diskIo.isLoading}
                        data={diskIo.data?.records ?? []}
                        columns={[
                            { id: "host", header: "Host", accessor: "host", cell: wrapCell() },
                            { id: "disk", header: "Disk", accessor: "disk", cell: wrapCell() },
                            { id: "read_mbps", header: "Read MB/s", accessor: "read_mbps", cell: wrapCell() },
                            { id: "write_mbps", header: "Write MB/s", accessor: "write_mbps", cell: wrapCell() },
                            { id: "read_iops", header: "Read IOPS", accessor: "read_iops", cell: wrapCell() },
                            { id: "write_iops", header: "Write IOPS", accessor: "write_iops", cell: wrapCell() },
                        ]}
                    >
                        {copyActions}
                    </DataTable>
                </ScrollTable>
            </Section>

            <Section
                title="Network throughput"
                description="Per-NIC throughput averaged over the timeframe, plus peaks."
            >
                <ScrollTable>
                    <DataTable fullHeight sortable resizable columnOrdering
                        loading={nicTp.isLoading}
                        data={nicTp.data?.records ?? []}
                        columns={[
                            { id: "host", header: "Host", accessor: "host", cell: wrapCell() },
                            { id: "nic", header: "NIC", accessor: "nic", cell: wrapCell() },
                            { id: "rx_mbps", header: "RX Mbps (avg)", accessor: "rx_mbps", cell: wrapCell() },
                            { id: "tx_mbps", header: "TX Mbps (avg)", accessor: "tx_mbps", cell: wrapCell() },
                            { id: "rx_peak_mbps", header: "RX Mbps (peak)", accessor: "rx_peak_mbps", cell: wrapCell() },
                            { id: "tx_peak_mbps", header: "TX Mbps (peak)", accessor: "tx_peak_mbps", cell: wrapCell() },
                        ]}
                    >
                        {copyActions}
                    </DataTable>
                </ScrollTable>
            </Section>

            <Section
                title="Network packet quality"
                description="Drops and errors per second. Anything > 0 over the timeframe means recurrent network issues."
            >
                <ScrollTable>
                    <DataTable fullHeight sortable resizable columnOrdering
                        loading={nicQ.isLoading}
                        data={nicQ.data?.records ?? []}
                        columns={[
                            { id: "host", header: "Host", accessor: "host", cell: wrapCell() },
                            { id: "nic", header: "NIC", accessor: "nic", cell: wrapCell() },
                            { id: "drops_per_sec", header: "Drops/s", accessor: "drops_per_sec", cell: thresholdCell(0.01, 1) },
                            { id: "errors_per_sec", header: "Errors/s", accessor: "errors_per_sec", cell: thresholdCell(0.01, 1) },
                        ]}
                    >
                        {copyActions}
                    </DataTable>
                </ScrollTable>
            </Section>

            <Section
                title="Database processes — CPU & memory"
                description="Per-process CPU% and memory. CPU is in % of one core (100% = one full core). Sorted by CPU."
            >
                <ScrollTable>
                    <DataTable fullHeight sortable resizable columnOrdering
                        loading={procCpu.isLoading}
                        data={procCpu.data?.records ?? []}
                        columns={[
                            { id: "process_name", header: "Process", accessor: "process_name", cell: wrapCell() },
                            { id: "host_name", header: "Host", accessor: "host_name", cell: wrapCell() },
                            { id: "cpu_avg_pct", header: "Avg CPU %", accessor: "cpu_avg_pct", cell: thresholdCell(50, 80) },
                            { id: "cpu_max_pct", header: "Max CPU %", accessor: "cpu_max_pct", cell: thresholdCell(50, 80) },
                            { id: "mem_avg_gb", header: "Avg memory (GB)", accessor: "mem_avg_gb", cell: wrapCell() },
                            { id: "mem_max_gb", header: "Max memory (GB)", accessor: "mem_max_gb", cell: wrapCell() },
                            { id: "technologies", header: "Technologies", accessor: "technologies", cell: wrapCell() },
                        ]}
                    >
                        {copyActions}
                    </DataTable>
                </ScrollTable>
            </Section>

            <Section
                title="Database processes — I/O, network & faults"
                description="Per-process I/O, network throughput, and page faults. Only emitted by agents that collect process I/O — empty rows are normal on Windows."
            >
                <ScrollTable>
                    <DataTable fullHeight sortable resizable columnOrdering
                        loading={procIo.isLoading}
                        data={procIo.data?.records ?? []}
                        columns={[
                            { id: "process_name", header: "Process", accessor: "process_name", cell: wrapCell() },
                            { id: "host_name", header: "Host", accessor: "host_name", cell: wrapCell() },
                            { id: "io_read_mbps", header: "I/O read MB/s", accessor: "io_read_mbps", cell: wrapCell() },
                            { id: "io_write_mbps", header: "I/O write MB/s", accessor: "io_write_mbps", cell: wrapCell() },
                            { id: "net_rx_mbps", header: "Net RX Mbps", accessor: "net_rx_mbps", cell: wrapCell() },
                            { id: "net_tx_mbps", header: "Net TX Mbps", accessor: "net_tx_mbps", cell: wrapCell() },
                            { id: "page_faults_per_sec", header: "Page faults/s", accessor: "page_faults_per_sec", cell: wrapCell() },
                        ]}
                    >
                        {copyActions}
                    </DataTable>
                </ScrollTable>
            </Section>

            <Flex gap={16} flexWrap="wrap" alignItems="stretch">
                <div style={{ flex: "1 1 480px", minWidth: 360 }}>
                    <Section
                        title="Host CPU usage"
                        description="Average host CPU % per DB host."
                    >
                        <TrendChart query={HOST_CPU_TREND_QUERY} variant="line" height={300} unit="Percent" />
                    </Section>
                </div>
                <div style={{ flex: "1 1 480px", minWidth: 360 }}>
                    <Section
                        title="Host memory usage"
                        description="Average host memory utilization per DB host."
                    >
                        <TrendChart query={HOST_MEM_TREND_QUERY} variant="line" height={300} unit="Percent" />
                    </Section>
                </div>
                <div style={{ flex: "1 1 480px", minWidth: 360 }}>
                    <Section
                        title="Disk queue depth"
                        description="Pending I/O requests per disk. Sustained values > 2 indicate the disk is saturated."
                    >
                        <TrendChart query={DISK_QUEUE_TREND_QUERY} variant="line" height={300} />
                    </Section>
                </div>
                <div style={{ flex: "1 1 480px", minWidth: 360 }}>
                    <Section
                        title="NIC RX throughput"
                        description="Inbound bytes per second per NIC across DB hosts."
                    >
                        <TrendChart query={NIC_THROUGHPUT_TREND_QUERY} variant="area" height={300} unit="BytePerSecond" />
                    </Section>
                </div>
            </Flex>

            <Section
                title="Recent problems on DB hosts"
                description="Davis problems in the last 24h whose affected entities include any of these DB hosts."
            >
                <ScrollTable>
                    <DataTable fullHeight sortable resizable columnOrdering
                        loading={problems.isLoading}
                        data={problems.data?.records ?? []}
                        columns={[
                            { id: "title", header: "Title", accessor: "title", cell: wrapCell() },
                            { id: "severity", header: "Category", accessor: "severity", cell: wrapCell() },
                            { id: "status", header: "Status", accessor: "status", cell: wrapCell() },
                            { id: "start", header: "Started", accessor: "start", cell: wrapCell() },
                            { id: "end", header: "Ended", accessor: "end", cell: wrapCell() },
                            { id: "affected_hosts", header: "Affected DB hosts", accessor: "affected_hosts", cell: wrapCell() },
                            { id: "event.id", header: "Event ID", accessor: "event.id", cell: wrapCell() },
                        ]}
                    >
                        {copyActions}
                    </DataTable>
                </ScrollTable>
            </Section>
        </Flex>
    );
};

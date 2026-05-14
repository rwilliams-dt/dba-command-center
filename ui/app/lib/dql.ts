import { Filters, Timeframe } from "../state/AppContext";

/**
 * The extension-emitted attribute that identifies the SQL Server extension.
 * Use this in DQL — NOT the `dt.extension.name` envelope field.
 * See extension/extension.yaml: `- key: extension / value: const:sql_mssql`.
 */
export const EXTENSION_NAME = "sql_mssql";

const quote = (v: string): string => `"${v.replace(/"/g, '\\"')}"`;

/**
 * Build a multi-value filter expression matching the validated DQL pattern:
 *   (in("*", array($Filter)) or in(<field>, array($Filter)))
 * but expanded inline because we don't have variable substitution server-side.
 *
 * Empty array → no filter line emitted (treated as wildcard).
 */
/**
 * Build a database filter that:
 *  - matches either the `database` attribute (most event groups) or
 *    `database.name` (a few groups like `all_requests`),
 *  - lets through events that carry no database attribute at all (so groups
 *    like `query_wait_stats` aren't silently emptied).
 */
const databaseFilter = (values: string[]): string => {
    if (!values || values.length === 0) return "";
    const list = values.map(quote).join(", ");
    return [
        `| fieldsAdd _db = coalesce(database, \`database.name\`)`,
        `| filter isNull(_db) or in(_db, array(${list}))`,
    ].join("\n");
};

const inListFilter = (field: string, values: string[]): string => {
    if (!values || values.length === 0) return "";
    if (values.length === 1) return `| filter ${field} == ${quote(values[0])}`;
    const list = values.map(quote).join(", ");
    return `| filter in(${field}, array(${list}))`;
};

export type LogQueryOptions = {
    /** Required: matches `event.group` attribute (e.g. "query_wait_stats"). */
    eventGroup: string | string[];
    /** Whether to apply the `wait_category` filter. Default: only when eventGroup includes "query_wait_stats". */
    applyWaitCategory?: boolean;
    /** Whether to apply the `database.name` filter. Default: true (the field may not exist on all groups; harmless wildcard). */
    applyDatabase?: boolean;
};

/**
 * Build a DQL `fetch logs` query against the sql_mssql extension with the
 * global timeframe and filters applied.
 *
 * Caller appends additional pipeline steps via `extra`.
 */
export const buildSqlMssqlLogQuery = (
    timeframe: Timeframe,
    filters: Filters,
    options: LogQueryOptions,
    extra: string,
): string => {
    const eventGroupFilter = Array.isArray(options.eventGroup)
        ? `| filter in(event.group, array(${options.eventGroup.map(quote).join(", ")}))`
        : `| filter event.group == ${quote(options.eventGroup)}`;

    const includeWaitCat =
        options.applyWaitCategory ??
        (Array.isArray(options.eventGroup)
            ? options.eventGroup.includes("query_wait_stats")
            : options.eventGroup === "query_wait_stats");

    const includeDb = options.applyDatabase ?? true;

    const lines: string[] = [
        `fetch logs, from:${timeframe.from}`,
        `| filter extension == ${quote(EXTENSION_NAME)}`,
        eventGroupFilter,
        inListFilter("server", filters.servers),
        inListFilter("instance", filters.instances),
        includeDb ? databaseFilter(filters.databases) : "",
        includeWaitCat ? inListFilter("wait_category", filters.waitCategories) : "",
        extra,
    ].filter((l) => l.trim().length > 0);

    return lines.join("\n");
};

/**
 * Build a `timeseries` query for sql-server.* metrics with the global timeframe.
 * Filters are applied via `filter:` clause where dimension names are known.
 */
export const buildSqlMssqlMetricQuery = (
    timeframe: Timeframe,
    metric: string,
    agg: "avg" | "max" | "min" | "sum" = "avg",
    by: string[] = [],
): string => {
    const byClause = by.length > 0 ? `, by:{${by.map((b) => `\`${b}\``).join(", ")}}` : "";
    return [
        `timeseries v = ${agg}(\`${metric}\`)${byClause}, from:${timeframe.from}`,
    ].join("\n");
};

/**
 * Distinct-values discovery query, used by the global filter bar to populate
 * its multi-select dropdowns from observed data.
 */
export const buildDistinctValuesQuery = (
    field: string,
    eventGroup: string = "query_wait_stats",
): string => {
    return [
        `fetch logs, from:now()-7d`,
        `| filter extension == ${quote(EXTENSION_NAME)} and event.group == ${quote(eventGroup)}`,
        `| filter isNotNull(${field})`,
        `| summarize count(), by:{${field}}`,
        `| sort ${field} asc`,
        `| fields ${field}`,
    ].join("\n");
};

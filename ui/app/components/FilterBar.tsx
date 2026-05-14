import React from "react";
import { Flex } from "@dynatrace/strato-components/layouts";
import { Paragraph } from "@dynatrace/strato-components/typography";
import { Select } from "@dynatrace/strato-components/forms";
import { useDql } from "@dynatrace-sdk/react-hooks";
import Colors from "@dynatrace/strato-design-tokens/colors";
import {
    EMPTY_FILTERS,
    TIMEFRAMES,
    useAppState,
} from "../state/AppContext";
import { buildDistinctValuesQuery } from "../lib/dql";

/** Hook: pull distinct values for a field from the last 7 days of logs. */
const useDistinctValues = (field: string, eventGroup?: string): string[] => {
    const { data } = useDql({
        query: buildDistinctValuesQuery(field, eventGroup),
    });
    if (!data?.records) return [];
    return data.records
        .map((r: Record<string, unknown>) => r[field])
        .filter((v): v is string => typeof v === "string" && v.length > 0);
};

export const FilterBar: React.FC = () => {
    const { timeframe, setTimeframe, filters, setFilters } = useAppState();

    const servers = useDistinctValues("server");
    const instances = useDistinctValues("instance");
    // Most event groups emit `database`; a few (e.g. all_requests) emit `database.name`.
    // Pull from `largest_files` which uses `database` and covers every database
    // the extension has observed (one row per file per collection).
    const databases = useDistinctValues("database", "largest_files");
    const waitCategories = useDistinctValues("wait_category");

    return (
        <Flex
            gap={12}
            padding={12}
            flexWrap="wrap"
            alignItems="flex-end"
            style={{
                background: Colors.Background.Surface.Default,
                borderBottom: `1px solid ${Colors.Border.Neutral.Default}`,
            }}
        >
            <Flex flexDirection="column" gap={2} style={{ minWidth: 180 }}>
                <Paragraph style={{ fontSize: 11 }}>Timeframe</Paragraph>
                <Select
                    name="timeframe"
                    value={timeframe.from}
                    onChange={(v: string | null) => {
                        const tf = TIMEFRAMES.find((t) => t.from === v);
                        if (tf) setTimeframe(tf);
                    }}
                >
                    <Select.Content>
                        {TIMEFRAMES.map((t) => (
                            <Select.Option key={t.from} value={t.from}>
                                {t.label}
                            </Select.Option>
                        ))}
                    </Select.Content>
                </Select>
            </Flex>

            <Flex flexDirection="column" gap={2} style={{ minWidth: 200 }}>
                <Paragraph style={{ fontSize: 11 }}>Server</Paragraph>
                <Select
                    name="server"
                    multiple
                    value={filters.servers}
                    onChange={(values: string[]) =>
                        setFilters({ ...filters, servers: values ?? [] })
                    }
                >
                    <Select.Content>
                        {servers.map((s) => (
                            <Select.Option key={s} value={s}>
                                {s}
                            </Select.Option>
                        ))}
                    </Select.Content>
                </Select>
            </Flex>

            <Flex flexDirection="column" gap={2} style={{ minWidth: 200 }}>
                <Paragraph style={{ fontSize: 11 }}>Instance</Paragraph>
                <Select
                    name="instance"
                    multiple
                    value={filters.instances}
                    onChange={(values: string[]) =>
                        setFilters({ ...filters, instances: values ?? [] })
                    }
                >
                    <Select.Content>
                        {instances.map((i) => (
                            <Select.Option key={i} value={i}>
                                {i}
                            </Select.Option>
                        ))}
                    </Select.Content>
                </Select>
            </Flex>

            <Flex flexDirection="column" gap={2} style={{ minWidth: 200 }}>
                <Paragraph style={{ fontSize: 11 }}>Database</Paragraph>
                <Select
                    name="database"
                    multiple
                    value={filters.databases}
                    onChange={(values: string[]) =>
                        setFilters({ ...filters, databases: values ?? [] })
                    }
                >
                    <Select.Content>
                        {databases.map((d) => (
                            <Select.Option key={d} value={d}>
                                {d}
                            </Select.Option>
                        ))}
                    </Select.Content>
                </Select>
            </Flex>

            <Flex flexDirection="column" gap={2} style={{ minWidth: 220 }}>
                <Paragraph style={{ fontSize: 11 }}>Wait category</Paragraph>
                <Select
                    name="wait_category"
                    multiple
                    value={filters.waitCategories}
                    onChange={(values: string[]) =>
                        setFilters({ ...filters, waitCategories: values ?? [] })
                    }
                >
                    <Select.Content>
                        {waitCategories.map((w) => (
                            <Select.Option key={w} value={w}>
                                {w}
                            </Select.Option>
                        ))}
                    </Select.Content>
                </Select>
            </Flex>

            <Flex
                alignItems="center"
                style={{ marginLeft: "auto", cursor: "pointer", paddingBottom: 4 }}
                onClick={() => setFilters(EMPTY_FILTERS)}
            >
                <Paragraph style={{ color: Colors.Text.Primary.Default }}>
                    Reset filters
                </Paragraph>
            </Flex>
        </Flex>
    );
};

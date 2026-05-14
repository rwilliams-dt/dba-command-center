import React from "react";
import { Flex } from "@dynatrace/strato-components/layouts";
import { Heading, Paragraph } from "@dynatrace/strato-components/typography";
import Borders from "@dynatrace/strato-design-tokens/borders";
import Colors from "@dynatrace/strato-design-tokens/colors";
import BoxShadows from "@dynatrace/strato-design-tokens/box-shadows";

export type KpiStatus = "ok" | "warn" | "crit" | "neutral";

const statusColor = (s: KpiStatus): string => {
    switch (s) {
        case "ok":
            return Colors.Charts.Status.Ideal.Default;
        case "warn":
            return Colors.Charts.Status.Warning.Default;
        case "crit":
            return Colors.Charts.Status.Critical.Default;
        default:
            return Colors.Border.Neutral.Default;
    }
};

export type KpiTileProps = {
    label: string;
    value: string;
    unit?: string;
    context?: string;
    status?: KpiStatus;
    loading?: boolean;
    error?: string;
};

export const KpiTile: React.FC<KpiTileProps> = ({
    label,
    value,
    unit,
    context,
    status = "neutral",
    loading,
    error,
}) => {
    return (
        <Flex
            flexDirection="column"
            gap={4}
            padding={16}
            style={{
                minWidth: 200,
                flex: "1 1 200px",
                border: `2px solid ${statusColor(status)}`,
                borderRadius: Borders.Radius.Container.Default,
                background: Colors.Background.Surface.Default,
                boxShadow: BoxShadows.Surface.Raised.Rest,
            }}
        >
            <Paragraph
                style={{
                    color: Colors.Text.Neutral.Default,
                    fontSize: 12,
                    letterSpacing: 0.5,
                    textTransform: "uppercase",
                }}
            >
                {label}
            </Paragraph>
            {error ? (
                <Paragraph style={{ color: Colors.Text.Critical.Default }}>{error}</Paragraph>
            ) : loading ? (
                <Heading level={2}>…</Heading>
            ) : (
                <Flex alignItems="baseline" gap={4}>
                    <Heading level={2}>{value}</Heading>
                    {unit ? <Paragraph>{unit}</Paragraph> : null}
                </Flex>
            )}
            {context ? (
                <Paragraph style={{ color: Colors.Text.Neutral.Default, fontSize: 12 }}>
                    {context}
                </Paragraph>
            ) : null}
        </Flex>
    );
};

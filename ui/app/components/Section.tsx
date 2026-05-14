import React from "react";
import { Flex } from "@dynatrace/strato-components/layouts";
import { Heading, Paragraph } from "@dynatrace/strato-components/typography";
import Colors from "@dynatrace/strato-design-tokens/colors";

export const Section: React.FC<{
    title: string;
    description?: string;
    children: React.ReactNode;
}> = ({ title, description, children }) => (
    <Flex
        flexDirection="column"
        gap={8}
        padding={16}
        style={{
            background: Colors.Background.Surface.Default,
            borderRadius: 6,
            margin: "12px 0",
        }}
    >
        <Heading level={3}>{title}</Heading>
        {description ? (
            <Paragraph style={{ color: Colors.Text.Neutral.Default }}>
                {description}
            </Paragraph>
        ) : null}
        {children}
    </Flex>
);

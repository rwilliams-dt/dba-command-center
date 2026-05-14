import Colors from "@dynatrace/strato-design-tokens/colors";

/**
 * Deterministic SQL Server wait-category → chart color map.
 *
 * Uses Strato categorical chart tokens so colors stay theme-aware
 * (light / dark) and remain consistent with other Strato charts.
 *
 * Unknown categories fall back to a stable hash-based slot so that
 * repeated renders of the same category always pick the same color.
 */

const palette: string[] = [
    Colors.Charts.Categorical.Color01.Default,
    Colors.Charts.Categorical.Color03.Default,
    Colors.Charts.Categorical.Color04.Default,
    Colors.Charts.Categorical.Color06.Default,
    Colors.Charts.Categorical.Color07.Default,
    Colors.Charts.Categorical.Color08.Default,
    Colors.Charts.Categorical.Color09.Default,
    Colors.Charts.Categorical.Color10.Default,
    Colors.Charts.Categorical.Color11.Default,
    Colors.Charts.Categorical.Color14.Default,
];

/**
 * Anchor common SQL Server wait categories to specific colors so that
 * "CPU is always blue, Lock is always red" across every visualization.
 *
 * Keys are matched case-insensitively against the leading word of the
 * category (e.g. "CPU", "Buffer I/O", "Lock", "Memory", "Network I/O",
 * "Compilation", "Parallelism", "Idle", "Other").
 */
const anchors: Record<string, string> = {
    cpu: Colors.Charts.Categorical.Color01.Default,
    "buffer i/o": Colors.Charts.Categorical.Color06.Default,
    "buffer latch": Colors.Charts.Categorical.Color09.Default,
    lock: Colors.Charts.Status.Critical.Default,
    memory: Colors.Charts.Categorical.Color08.Default,
    "network i/o": Colors.Charts.Categorical.Color07.Default,
    compilation: Colors.Charts.Categorical.Color04.Default,
    parallelism: Colors.Charts.Categorical.Color03.Default,
    other: Colors.Charts.Categorical.Color05.Default,
    preemptive: Colors.Charts.Categorical.Color10.Default,
    idle: Colors.Charts.Status.Neutral.Default,
};

const stableHash = (s: string): number => {
    let h = 0;
    for (let i = 0; i < s.length; i++) {
        h = (h * 31 + s.charCodeAt(i)) | 0;
    }
    return Math.abs(h);
};

export const colorForWaitCategory = (category: string): string => {
    const key = (category || "").trim().toLowerCase();
    if (!key) return Colors.Charts.Status.Neutral.Default;
    if (anchors[key]) return anchors[key];
    return palette[stableHash(key) % palette.length];
};

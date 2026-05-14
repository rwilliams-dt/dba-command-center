import React, { createContext, useContext, useMemo, useState } from "react";

/** DPA-style timeframe options. Default is 7d (DPA's default). */
export type Timeframe = {
    /** DQL relative expression for `from:` (e.g. `now()-7d`). */
    from: string;
    /** Display label. */
    label: string;
};

export const TIMEFRAMES: Timeframe[] = [
    { from: "now()-1h", label: "Last 1 hour" },
    { from: "now()-6h", label: "Last 6 hours" },
    { from: "now()-24h", label: "Last 24 hours" },
    { from: "now()-3d", label: "Last 3 days" },
    { from: "now()-7d", label: "Last 7 days" },
    { from: "now()-30d", label: "Last 30 days" },
];

/**
 * Multi-select filter state.
 * Empty array = "all" (no filter applied).
 * Values are matched against extension-emitted log attributes.
 */
export type Filters = {
    /** `server` attribute on sql_mssql logs */
    servers: string[];
    /** `instance` attribute */
    instances: string[];
    /** `database.name` attribute (where present) */
    databases: string[];
    /** `wait_category` attribute (query_wait_stats only) */
    waitCategories: string[];
};

export const EMPTY_FILTERS: Filters = {
    servers: [],
    instances: [],
    databases: [],
    waitCategories: [],
};

type AppState = {
    timeframe: Timeframe;
    setTimeframe: (t: Timeframe) => void;
    filters: Filters;
    setFilters: (f: Filters) => void;
};

const AppStateContext = createContext<AppState | undefined>(undefined);

export const AppStateProvider: React.FC<{ children: React.ReactNode }> = ({
    children,
}) => {
    // Default = 7 days, matching DPA's default "Last 7 days" trend window.
    const [timeframe, setTimeframe] = useState<Timeframe>(
        TIMEFRAMES.find((t) => t.from === "now()-7d") ?? TIMEFRAMES[4],
    );
    const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);

    const value = useMemo<AppState>(
        () => ({ timeframe, setTimeframe, filters, setFilters }),
        [timeframe, filters],
    );

    return (
        <AppStateContext.Provider value={value}>
            {children}
        </AppStateContext.Provider>
    );
};

export const useAppState = (): AppState => {
    const ctx = useContext(AppStateContext);
    if (!ctx) {
        throw new Error("useAppState must be used inside AppStateProvider");
    }
    return ctx;
};

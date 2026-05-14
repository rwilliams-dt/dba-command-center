import { Page } from "@dynatrace/strato-components-preview/layouts";
import React from "react";
import { Route, Routes } from "react-router-dom";
import { Header } from "./components/Header";
import { FilterBar } from "./components/FilterBar";
import { AppStateProvider } from "./state/AppContext";
import { Overview } from "./pages/Overview";
import { WaitAnalysis } from "./pages/WaitAnalysis";
import { DbHosts } from "./pages/DbHosts";

export const App = () => {
    return (
        <AppStateProvider>
            <Page>
                <Page.Header>
                    <Header />
                </Page.Header>
                <Page.Main>
                    <FilterBar />
                    <Routes>
                        <Route path="/" element={<Overview />} />
                        <Route path="/wait-analysis" element={<WaitAnalysis />} />
                        <Route path="/db-hosts" element={<DbHosts />} />
                    </Routes>
                </Page.Main>
            </Page>
        </AppStateProvider>
    );
};

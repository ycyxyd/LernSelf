import { useEffect, useState, type ReactNode } from "react";
import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { onSessionChange, session } from "./lib/api";
import { MetaProvider } from "./lib/meta";
import { About, Imprint, Privacy } from "./pages/Legal";
import { DiagnoseRun, DiagnoseStart } from "./pages/Diagnose";
import { ChildHome } from "./pages/ChildHome";
import { Parent, ParentChild } from "./pages/Parent";
import { Practice } from "./pages/Practice";
import { Profiles } from "./pages/Profiles";
import { ServerSettings } from "./pages/ServerSettings";
import { SetupPin } from "./pages/SetupPin";
import { SubjectMapPage } from "./pages/SubjectMap";
import { TopicPage } from "./pages/Topic";
import { Login, Register, Welcome } from "./pages/Welcome";

function useSessionTick() {
  const [, setTick] = useState(0);
  useEffect(() => onSessionChange(() => setTick((t) => t + 1)), []);
}

function NeedFamily({ children }: { children: ReactNode }) {
  useSessionTick();
  const loc = useLocation();
  if (!session.family) return <Navigate to="/welcome" replace state={{ from: loc.pathname }} />;
  return <>{children}</>;
}

function ScrollTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

export function App() {
  return (
    <MetaProvider>
      <BrowserRouter>
        <ScrollTop />
        <Routes>
          <Route path="/welcome" element={<Welcome />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/server" element={<ServerSettings />} />
          <Route path="/about" element={<About />} />
          <Route path="/privacy" element={<Privacy />} />
          <Route path="/imprint" element={<Imprint />} />
          <Route
            path="/setup-pin"
            element={
              <NeedFamily>
                <SetupPin />
              </NeedFamily>
            }
          />
          <Route
            path="/"
            element={
              <NeedFamily>
                <Profiles />
              </NeedFamily>
            }
          />
          <Route
            path="/learn/:cid"
            element={
              <NeedFamily>
                <ChildHome />
              </NeedFamily>
            }
          />
          <Route
            path="/learn/:cid/map/:subject/:grade"
            element={
              <NeedFamily>
                <SubjectMapPage />
              </NeedFamily>
            }
          />
          <Route
            path="/learn/:cid/topic/:tid"
            element={
              <NeedFamily>
                <TopicPage />
              </NeedFamily>
            }
          />
          <Route
            path="/learn/:cid/practice/:tid"
            element={
              <NeedFamily>
                <Practice />
              </NeedFamily>
            }
          />
          <Route
            path="/learn/:cid/diagnose"
            element={
              <NeedFamily>
                <DiagnoseStart />
              </NeedFamily>
            }
          />
          <Route
            path="/learn/:cid/diagnose/:did"
            element={
              <NeedFamily>
                <DiagnoseRun />
              </NeedFamily>
            }
          />
          <Route
            path="/parent"
            element={
              <NeedFamily>
                <Parent />
              </NeedFamily>
            }
          />
          <Route
            path="/parent/child/:cid"
            element={
              <NeedFamily>
                <ParentChild />
              </NeedFamily>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </MetaProvider>
  );
}

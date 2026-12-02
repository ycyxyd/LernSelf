import { useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import { BrowserRouter, Link, Navigate, Route, Routes, useLocation, useParams } from "react-router-dom";
import { Footer } from "./components/ui";
import { childLangs, setOverride, t, useLang } from "./i18n";
import { onSessionChange, session } from "./lib/api";
import { applyTheme, childThemes, onChildThemesChange } from "./lib/theme";
import { titleKeyFor } from "./lib/routes";
import { SceneBackdrop } from "./components/SceneBackdrop";
import { PARENT_SCENE, START_SCENE, sceneConfig } from "./scenes/config";
import { onWorldActive, worldActive } from "./lib/worldActive";
import { applyRefraction, FpsProbe, refractionOn } from "./ui";
import { readEnv } from "./lib/capability";
import { MetaProvider } from "./lib/meta";
import { About, DeleteAccount, Imprint, Privacy } from "./pages/Legal";
import { DiagnoseRun, DiagnoseStart } from "./pages/Diagnose";
import { ChildHome } from "./pages/ChildHome";
import { Parent, ParentChild, ParentNewPath } from "./pages/Parent";
import { PathNew, PathView } from "./pages/Paths";
import { Courses } from "./pages/Courses";
import { Me } from "./pages/Me";
import { Membership } from "./pages/Membership";
import { Practice } from "./pages/Practice";
import { Profiles } from "./pages/Profiles";
import { ServerSettings } from "./pages/ServerSettings";
import { SetupPin } from "./pages/SetupPin";
import { TopicPage } from "./pages/Topic";
import { AuthCallback, ForgotPassword, ResetPassword, VerifyEmail } from "./pages/Account";
import { Login, Register, Welcome } from "./pages/Welcome";
import { WordList, WordSession, Words } from "./pages/Words";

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

/** alte Adresse /learn/:cid/map/... auf die Kursseite umleiten */
function LegacyMap() {
  const { cid, subject, grade } = useParams();
  return <Navigate to={`/learn/${cid}/courses/${subject}/${grade}`} replace />;
}

function ScrollTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

/** Im Kinderbereich gilt die Sprache aus dem Profil des Kindes, sonst die Sprache des Geräts. */
function LangScope() {
  const { pathname } = useLocation();
  useEffect(() => {
    const m = pathname.match(/^\/learn\/([^/]+)/);
    setOverride(m ? (childLangs()[m[1]] ?? null) : null);
  }, [pathname]);
  return null;
}

function RouteTitle() {
  const { pathname } = useLocation();
  const lang = useLang();
  useEffect(() => {
    if (/^\/parent\/child\//.test(pathname)) return;
    const key = titleKeyFor(pathname);
    document.title = key ? `${t(key)} · LernSelf` : "LernSelf";
  }, [pathname, lang]);
  return null;
}

function NotFound() {
  useLang();
  return (
    <>
      <main className="page narrow">
        <section className="card pad-lg stack loose">
          <h1>{t("notFound.title")}</h1>
          <p className="soft">{t("notFound.text")}</p>
          <Link className="btn primary" to="/">{t("notFound.home")}</Link>
        </section>
      </main>
      <Footer />
    </>
  );
}

/** Im Kinderbereich gelten Stufe und Stil des Kindes (zuletzt bekannte Werte, damit nichts aufblitzt); sonst neutral. */
function ThemeScope() {
  const { pathname } = useLocation();
  const m = pathname.match(/^\/learn\/([^/]+)/);
  const cid = m?.[1] ?? "";
  const raw = useSyncExternalStore(onChildThemesChange, () => (cid ? JSON.stringify(childThemes()[cid] ?? null) : "null"));
  const theme = useMemo(() => JSON.parse(raw) as ReturnType<typeof childThemes>[string] | null, [raw]);
  useEffect(() => {
    applyTheme(theme);
  }, [raw]);
  const scene = useMemo(() => {
    if (cid) return theme ? sceneConfig(theme.stage, theme.style) : null;
    return /^\/parent(\/|$)/.test(pathname) ? PARENT_SCENE : START_SCENE;
  }, [cid, theme, pathname.startsWith("/parent")]);
  const world = useSyncExternalStore(onWorldActive, worldActive);
  return <SceneBackdrop scene={world ? null : scene} />;
}

applyRefraction(refractionOn(readEnv(), typeof location !== "undefined" ? location.search : ""));

export function App() {
  return (
    <MetaProvider>
      <FpsProbe />
      <BrowserRouter>
        <ScrollTop />
        <LangScope />
        <ThemeScope />
        <RouteTitle />
        <Routes>
          <Route path="/welcome" element={<Welcome />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/server" element={<ServerSettings />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password" element={<ResetPassword />} />
          <Route path="/verify-email" element={<VerifyEmail />} />
          <Route path="/auth/callback" element={<AuthCallback />} />
          <Route path="/about" element={<About />} />
          <Route path="/privacy" element={<Privacy />} />
          <Route path="/imprint" element={<Imprint />} />
          <Route path="/delete-account" element={<DeleteAccount />} />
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
          <Route path="/learn/:cid/courses" element={<NeedFamily><Courses /></NeedFamily>} />
          <Route path="/learn/:cid/courses/:subject/:grade" element={<NeedFamily><Courses /></NeedFamily>} />
          <Route path="/learn/:cid/map/:subject/:grade" element={<LegacyMap />} />
          <Route path="/learn/:cid/words" element={<NeedFamily><Words /></NeedFamily>} />
          <Route path="/learn/:cid/words/session" element={<NeedFamily><WordSession /></NeedFamily>} />
          <Route path="/learn/:cid/words/list/:which" element={<NeedFamily><WordList /></NeedFamily>} />
          <Route path="/learn/:cid/me" element={<NeedFamily><Me /></NeedFamily>} />
          <Route path="/learn/:cid/membership" element={<NeedFamily><Membership /></NeedFamily>} />
          <Route path="/learn/:cid/paths/new" element={<NeedFamily><PathNew /></NeedFamily>} />
          <Route path="/learn/:cid/paths/:pid" element={<NeedFamily><PathView /></NeedFamily>} />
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
          <Route path="/parent/child/:cid/paths/new" element={<NeedFamily><ParentNewPath /></NeedFamily>} />
          <Route path="/parent/child/:cid/:section" element={<NeedFamily><ParentChild /></NeedFamily>} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </BrowserRouter>
    </MetaProvider>
  );
}

import { useEffect, useState } from "react";
import ApiStatus from "./components/ApiStatus.jsx";
import Sidebar from "./components/Sidebar.jsx";
import ImageAnalysisPage from "./pages/ImageAnalysisPage.jsx";
import AuthPage from "./pages/AuthPage.jsx";
import CasesPage from "./pages/CasesPage.jsx";
import { getApiHealth, getCurrentUser } from "./services/api.js";

function useApiStatus() {
  const [status, setStatus] = useState({ status: "checking", classifier_loaded: false, segmentation_loaded: false });

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 5000);
    getApiHealth(controller.signal)
      .then((data) => setStatus({ ...data, status: data.status === "healthy" ? "online" : "offline" }))
      .catch((error) => setStatus({
        status: error.code === "DERMAI_API_MISMATCH" ? "incompatible" : "offline",
        message: error.message,
        classifier_loaded: false,
        segmentation_loaded: false,
      }));
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, []);

  return status;
}

export default function App() {
  const apiStatus = useApiStatus();
  const [user, setUser] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [page, setPage] = useState("overview");

  useEffect(() => {
    if (!window.sessionStorage.getItem("dermai_access_token")) { setAuthReady(true); return undefined; }
    const controller = new AbortController();
    getCurrentUser(controller.signal).then(data=>setUser(data.user))
      .catch(()=>window.sessionStorage.removeItem("dermai_access_token"))
      .finally(()=>setAuthReady(true));
    return ()=>controller.abort();
  }, []);

  function authenticated(result) {
    window.sessionStorage.setItem("dermai_access_token", result.access_token);
    setUser(result.user);
  }

  if (!authReady) return <div className="auth-loading">Loading your secure workspace…</div>;
  if (!user) return <AuthPage apiStatus={apiStatus} onAuthenticated={authenticated} />;

  return (
    <div className="app-shell">
      <Sidebar active={page} onNavigate={setPage} />
      <main className="main-content" id="analysis">
        <header className="topbar">
          <div className="breadcrumb">Workspace <span>/</span> <strong>{page === "overview" ? "Overview" : page === "analysis" ? "Image analysis" : "Case details"}</strong></div>
          <div className="topbar-right">
            <span className="environment"><span className="environment-dot" /> Development</span>
            <ApiStatus status={apiStatus.status} />
            <span className="current-user">{user.email}</span>
            <button className="signout-button" onClick={()=>{window.sessionStorage.removeItem("dermai_access_token");setUser(null);}}>Sign out</button>
          </div>
        </header>
        {page === "cases" ? <CasesPage /> : <ImageAnalysisPage apiStatus={apiStatus} />}
      </main>
    </div>
  );
}

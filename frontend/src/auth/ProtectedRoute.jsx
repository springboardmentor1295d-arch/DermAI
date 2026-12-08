import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "./AuthContext.jsx";

// Hides pages from logged-out users. This is only a usability layer: the BACKEND is what actually
// refuses requests without a valid token and requests for other users' cases.
export default function ProtectedRoute() {
  const { status } = useAuth();
  const location = useLocation();
  if (status === "checking") return <p className="muted center">Checking your session...</p>;
  if (status !== "authenticated") return <Navigate to="/login" replace state={{ from: location }} />;
  return <Outlet />;
}

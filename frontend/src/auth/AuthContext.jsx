import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import * as api from "../api/client.js";

const TOKEN_KEY = "dermai_token";
const AuthContext = createContext(null);

// sessionStorage: the login survives a page refresh but not closing the tab. Trade-off: any script running
// on the page could read it, so the app must never inject untrusted HTML.
function readToken() {
  try {
    return window.sessionStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}
function writeToken(token) {
  try {
    if (token) window.sessionStorage.setItem(TOKEN_KEY, token);
    else window.sessionStorage.removeItem(TOKEN_KEY);
  } catch {
    /* storage unavailable: the user simply has to log in again after a refresh */
  }
}

export function AuthProvider({ children }) {
  const initial = readToken();
  const tokenRef = useRef(initial);
  const [user, setUser] = useState(null);
  const [status, setStatus] = useState(initial ? "checking" : "anonymous"); // checking | authenticated | anonymous
  const [notice, setNotice] = useState("");

  const clearSession = useCallback((message = "") => {
    tokenRef.current = null;
    writeToken(null);
    setUser(null);
    setStatus("anonymous");
    setNotice(message);
  }, []);

  // Tell the API client how to find the token and what to do when the server says "401".
  useEffect(() => {
    api.configureApi({
      getToken: () => tokenRef.current,
      onUnauthorized: () => clearSession("Your session has expired. Please log in again."),
    });
  }, [clearSession]);

  // On first load with a stored token, confirm with the server that it is still valid.
  useEffect(() => {
    if (!tokenRef.current) return undefined;
    let cancelled = false;
    api
      .me()
      .then((profile) => {
        if (!cancelled) {
          setUser(profile);
          setStatus("authenticated");
        }
      })
      .catch((err) => {
        if (!cancelled && err.status !== 401) clearSession("Cannot reach the server. Please try again.");
      });
    return () => {
      cancelled = true;
    };
  }, [clearSession]);

  const login = useCallback(async (email, password) => {
    const { access_token: token } = await api.login(email, password);
    tokenRef.current = token;
    writeToken(token);
    const profile = await api.me();
    setNotice("");
    setUser(profile);
    setStatus("authenticated");
    return profile;
  }, []);

  const register = useCallback(
    async (email, password) => {
      await api.register(email, password);
      await login(email, password);
    },
    [login],
  );

  const logout = useCallback(() => clearSession(""), [clearSession]);

  const value = useMemo(
    () => ({ user, status, notice, login, register, logout }),
    [user, status, notice, login, register, logout],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}

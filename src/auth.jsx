import { createContext, useContext, useMemo, useState } from "react";
import {
  getDoctorId,
  getFullName,
  getToken,
  getUserAge,
  getUserEmail,
  getUserGender,
  getUserRole,
  setToken as persistToken,
} from "./api/client.js";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [token, setTokenState] = useState(() => getToken());
  const [role, setRoleState] = useState(() => getUserRole());
  const [email, setEmailState] = useState(() => getUserEmail());
  const [doctorId, setDoctorIdState] = useState(() => getDoctorId());
  const [fullName, setFullNameState] = useState(() => getFullName());
  const [age, setAgeState] = useState(() => getUserAge());
  const [gender, setGenderState] = useState(() => getUserGender());

  const displayName = fullName || (role === "clinician" ? "Dr. Clinician" : role === "admin" ? "Administrator" : "Patient");

  const value = useMemo(
    () => ({
      token,
      role,
      email,
      doctorId,
      fullName,
      age,
      gender,
      displayName,
      isDoctor: role === "clinician",
      isAdmin: role === "admin",
      isPatient: role === "user",
      signedIn: Boolean(token),
      setSession(nextToken, nextRole = "user", nextEmail = "", nextDoctorId = "", nextFullName = "", nextAge = "", nextGender = "") {
        persistToken(nextToken, nextRole, nextEmail, nextDoctorId, nextFullName, nextAge, nextGender);
        setTokenState(nextToken);
        setRoleState(nextRole);
        setEmailState(nextEmail);
        setDoctorIdState(nextDoctorId);
        setFullNameState(nextFullName);
        setAgeState(nextAge);
        setGenderState(nextGender);
      },
    }),
    [token, role, email, doctorId, fullName, age, gender, displayName]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}

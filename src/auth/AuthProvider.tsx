import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase, type Profile } from "../data/client";

type AuthState = {
  session: Session | null;
  profile: Profile | null;
  aal: string;
  loading: boolean;
  failed: boolean;
  recovery: boolean;
  refresh: () => Promise<void>;
  logout: () => Promise<void>;
};
const AuthContext = createContext<AuthState | null>(null);
export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [aal, setAal] = useState("aal1");
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [recovery, setRecovery] = useState(false);
  const generation = useRef(0);
  const refresh = useCallback(async () => {
    const request = ++generation.current;
    const {
      data: { session: current },
      error,
    } = await supabase.auth.getSession();
    if (request !== generation.current) return;
    setSession(current);
    if (!current || error) {
      setProfile(null);
      setLoading(false);
      setFailed(Boolean(error));
      return;
    }
    const [p, a] = await Promise.all([
      supabase
        .from("profiles")
        .select("*")
        .eq("id", current.user.id)
        .maybeSingle(),
      supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
    ]);
    if (request !== generation.current) return;
    setProfile(p.data);
    setAal(a.data?.currentLevel ?? "aal1");
    setFailed(Boolean(p.error || a.error));
    setLoading(false);
  }, []);
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") setRecovery(true);
      if (event === "SIGNED_OUT") {
        generation.current++;
        setSession(null);
        setProfile(null);
        setRecovery(false);
      }
      queueMicrotask(() => {
        void refresh();
      });
    });
    void refresh();
    const timer = setInterval(() => {
      void refresh();
    }, 60000);
    const focus = () => {
      void refresh();
    };
    window.addEventListener("focus", focus);
    return () => {
      generation.current++;
      data.subscription.unsubscribe();
      clearInterval(timer);
      window.removeEventListener("focus", focus);
    };
  }, [refresh]);
  const logout = async () => {
    const { error } = await supabase.auth.signOut({ scope: "local" });
    if (error) throw error;
    generation.current++;
    setSession(null);
    setProfile(null);
    setRecovery(false);
    window.location.replace("/login");
  };
  return (
    <AuthContext.Provider
      value={{
        session,
        profile,
        aal,
        loading,
        failed,
        recovery,
        refresh,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("AuthProvider missing");
  return context;
}

import { createContext, useContext, useEffect, useState, ReactNode } from "react";
import { supabase } from "@/integrations/supabase/client";

interface AuthContextValue {
  userId: string | null;
  loading: boolean;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [userId, setUserId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const existing = localStorage.getItem("niva_user_id");
    if (existing) {
      setUserId(existing);
      setLoading(false);
    } else {
      supabase.auth.getUser().then(({ data }) => {
        const id = data.user?.id ?? null;
        if (id) {
          localStorage.setItem("niva_user_id", id);
        }
        setUserId(id);
        setLoading(false);
      });
    }

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      const id = session?.user?.id ?? null;
      if (id) {
        localStorage.setItem("niva_user_id", id);
      } else {
        localStorage.removeItem("niva_user_id");
      }
      setUserId(id);
    });

    return () => {
      sub.subscription.unsubscribe();
    };
  }, []);

  const signInWithGoogle = async () => {
    await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: window.location.origin,
      },
    });
  };

  const signOut = async () => {
    await supabase.auth.signOut();
    localStorage.removeItem("niva_user_id");
    setUserId(null);
  };

  return (
    <AuthContext.Provider value={{ userId, loading, signInWithGoogle, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within AuthProvider");
  }
  return ctx;
}


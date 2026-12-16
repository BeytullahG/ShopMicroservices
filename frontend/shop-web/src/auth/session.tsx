import { createContext, useCallback, useContext, useEffect, useState } from "react";
import type { ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../api";
import type { Claim, Credentials } from "../api/contracts";

type Status = "restoring" | "guest" | "member" | "unavailable";

interface Session {
  status: Status;
  login: (values: Credentials) => Promise<void>;
  logout: () => Promise<void>;
  restore: () => Promise<void>;
}

const SessionContext = createContext<Session | null>(null);
const profileKey = ["identity", "profile"] as const;

export function SessionProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<Status>("restoring");

  const restore = useCallback(async () => {
    setStatus("restoring");
    try {
      setStatus((await api.refresh()) ? "member" : "guest");
    } catch {
      setStatus("unavailable");
    }
  }, []);

  useEffect(() => {
    const unsubscribe = api.onExpired(() => {
      setStatus("guest");
      queryClient.removeQueries({ queryKey: profileKey });
    });
    void restore();
    return unsubscribe;
  }, [restore, queryClient]);

  async function login(values: Credentials) {
    await api.login(values);
    queryClient.removeQueries({ queryKey: profileKey });
    setStatus("member");
  }

  return (
    <SessionContext.Provider value={{ status, login, logout: api.logout, restore }}>
      {children}
    </SessionContext.Provider>
  );
}

export function useSession() {
  const session = useContext(SessionContext);
  if (!session) throw new Error("SessionProvider is missing");
  return session;
}

export function useProfile() {
  const { status } = useSession();
  return useQuery({
    queryKey: profileKey,
    queryFn: async ({ signal }) => toProfile(await api.me(signal)),
    enabled: status === "member",
    refetchOnMount: "always",
    refetchOnWindowFocus: "always",
    retry: false,
  });
}

function toProfile(claims: Claim[]) {
  return {
    email: claims.find((claim) => claim.type === "email")?.value,
    roles: claims.filter((claim) => claim.type === "role").map((claim) => claim.value),
  };
}

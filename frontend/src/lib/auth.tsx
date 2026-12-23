import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { useLocation } from "wouter";
import {
  MerchantProfile,
  useGetCurrentMerchant,
  getGetCurrentMerchantQueryKey,
} from "@workspace/api-client-react";
import { ApiError } from "@/api-client-react/custom-fetch";
import { useQueryClient } from "@tanstack/react-query";

interface AuthContextType {
  token: string | null;
  merchant: MerchantProfile | null;
  isLoading: boolean;
  authError: string | null;
  retryAuth: () => void;
  login: (token: string, merchant: MerchantProfile) => void;
  logout: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

function isUnauthorizedError(error: unknown): boolean {
  if (!error) return false;
  if (error instanceof ApiError && error.status === 401) return true;
  if (typeof error === "object" && "status" in error && (error as { status?: unknown }).status === 401) {
    return true;
  }
  return false;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [token, setToken] = useState<string | null>(() => {
    try {
      return localStorage.getItem("upi_token");
    } catch {
      return null;
    }
  });
  const [, setLocation] = useLocation();
  const queryClient = useQueryClient();

  const {
    data: merchant,
    isLoading: queryLoading,
    isFetching,
    error,
    refetch,
  } = useGetCurrentMerchant({
    query: {
      enabled: !!token,
      queryKey: getGetCurrentMerchantQueryKey(),
      retry: false,
    },
  });

  const isUnauthorized = isUnauthorizedError(error);

  const clearSession = useCallback(
    (redirectToLogin: boolean) => {
      try {
        localStorage.removeItem("upi_token");
      } catch {
        // ignore storage access issues
      }
      setToken(null);
      queryClient.removeQueries({ queryKey: getGetCurrentMerchantQueryKey() });
      if (redirectToLogin) {
        setLocation("/login");
      }
    },
    [queryClient, setLocation]
  );

  const logout = useCallback(() => {
    clearSession(true);
  }, [clearSession]);

  useEffect(() => {
    if (!token) return;
    if (isUnauthorized) {
      // Clear stale/invalid token silently so login/register remain accessible
      clearSession(false);
    }
  }, [token, isUnauthorized, clearSession]);

  const login = useCallback(
    (newToken: string, newMerchant: MerchantProfile) => {
      try {
        localStorage.setItem("upi_token", newToken);
      } catch {
        // ignore storage access issues
      }
      setToken(newToken);
      queryClient.setQueryData(getGetCurrentMerchantQueryKey(), newMerchant);
    },
    [queryClient]
  );

  const retryAuth = useCallback(() => {
    if (token) {
      refetch();
    }
  }, [token, refetch]);

  const isLoading = Boolean(token) && !merchant && (queryLoading || (isFetching && !error));
  const authError =
    token && !merchant && error && !isUnauthorized
      ? "Could not verify your session with the API server. Check your connection or sign in again."
      : null;

  return (
    <AuthContext.Provider
      value={{
        token,
        merchant: token ? merchant || null : null,
        isLoading,
        authError,
        retryAuth,
        login,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}

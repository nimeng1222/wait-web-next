import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type PropsWithChildren } from "react";
import { ApiError, asJsonRequest, expectBoolean, expectRecord, expectString, optionalBoolean, optionalString, requestEnvelope, requestJson } from "@/shared/utils/http";
import { deferEffectTask } from "@/shared/utils/deferredEffect";

export interface PublicInfo {
  allow_cors: boolean;
  allow_external_exchange_rates?: boolean;
  custom_body: string;
  custom_head: string;
  description: string;
  disable_password_login: boolean;
  oauth_provider: string;
  oauth_enable: boolean;
  ping_record_preserve_time: number;
  private_site: boolean;
  record_enabled: boolean;
  record_preserve_time: number;
  sitename: string;
  theme: string;
  theme_settings: Record<string, unknown>;
  [key: string]: unknown;
}

export interface SessionInfo {
  logged_in: boolean;
  username: string;
  uuid?: string;
  sso_id?: string;
  sso_type?: string;
  "2fa_enabled"?: boolean;
}

type LoginInput = {
  username: string;
  password: string;
  twoFactorCode?: string;
};

type AppStateContextValue = {
  publicInfo: PublicInfo | null;
  publicLoading: boolean;
  publicError: string | null;
  session: SessionInfo;
  sessionLoading: boolean;
  sessionError: string | null;
  isBootstrapping: boolean;
  refreshPublicInfo: () => Promise<void>;
  refreshSession: () => Promise<void>;
  refreshAll: () => Promise<void>;
  login: (input: LoginInput) => Promise<void>;
  logout: () => Promise<void>;
};

const guestSession: SessionInfo = {
  logged_in: false,
  username: "Guest",
};

function parsePublicInfo(value: unknown): PublicInfo {
  const record = expectRecord(value, "Expected public info object");
  return {
    ...record,
    allow_cors: expectBoolean(record.allow_cors, "Expected publicInfo.allow_cors"),
    allow_external_exchange_rates: record.allow_external_exchange_rates === undefined ? false : expectBoolean(record.allow_external_exchange_rates, "Expected publicInfo.allow_external_exchange_rates"),
    custom_body: expectString(record.custom_body, "Expected publicInfo.custom_body"),
    custom_head: expectString(record.custom_head, "Expected publicInfo.custom_head"),
    description: expectString(record.description, "Expected publicInfo.description"),
    disable_password_login: expectBoolean(record.disable_password_login, "Expected publicInfo.disable_password_login"),
    oauth_provider: expectString(record.oauth_provider, "Expected publicInfo.oauth_provider"),
    oauth_enable: expectBoolean(record.oauth_enable, "Expected publicInfo.oauth_enable"),
    ping_record_preserve_time: typeof record.ping_record_preserve_time === "number" ? record.ping_record_preserve_time : 0,
    private_site: expectBoolean(record.private_site, "Expected publicInfo.private_site"),
    record_enabled: expectBoolean(record.record_enabled, "Expected publicInfo.record_enabled"),
    record_preserve_time: typeof record.record_preserve_time === "number" ? record.record_preserve_time : 0,
    sitename: expectString(record.sitename, "Expected publicInfo.sitename"),
    theme: expectString(record.theme, "Expected publicInfo.theme"),
    theme_settings: expectRecord(record.theme_settings ?? {}, "Expected publicInfo.theme_settings"),
  };
}

function parseSessionInfo(value: unknown): SessionInfo {
  const record = expectRecord(value, "Expected session info object");
  return {
    logged_in: expectBoolean(record.logged_in, "Expected session.logged_in"),
    username: expectString(record.username, "Expected session.username"),
    uuid: optionalString(record.uuid),
    sso_id: optionalString(record.sso_id),
    sso_type: optionalString(record.sso_type),
    "2fa_enabled": optionalBoolean(record["2fa_enabled"]),
  };
}

const AppStateContext = createContext<AppStateContextValue | undefined>(undefined);

export function AppStateProvider({ children }: PropsWithChildren) {
  const [publicInfo, setPublicInfo] = useState<PublicInfo | null>(null);
  const [publicLoading, setPublicLoading] = useState(true);
  const [publicError, setPublicError] = useState<string | null>(null);
  const [session, setSession] = useState<SessionInfo>(guestSession);
  const [sessionLoading, setSessionLoading] = useState(true);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const [isBootstrapping, setIsBootstrapping] = useState(true);
  const publicRequestIdRef = useRef(0);
  const sessionRequestIdRef = useRef(0);
  const bootstrapRequestIdRef = useRef(0);

  const refreshPublicInfo = useCallback(async () => {
    const requestId = ++publicRequestIdRef.current;
    setPublicLoading(true);
    setPublicError(null);

    try {
      const response = await requestEnvelope<PublicInfo>("/api/public", {}, parsePublicInfo);
      if (requestId !== publicRequestIdRef.current) return;
      setPublicInfo(response.data ?? null);
    } catch (error) {
      if (requestId !== publicRequestIdRef.current) return;
      setPublicError(error instanceof Error ? error.message : "Failed to load public info");
    } finally {
      if (requestId === publicRequestIdRef.current) setPublicLoading(false);
    }
  }, []);

  const refreshSession = useCallback(async () => {
    const requestId = ++sessionRequestIdRef.current;
    setSessionLoading(true);
    setSessionError(null);

    try {
      const nextSession = await requestJson<SessionInfo>("/api/me", {}, parseSessionInfo);
      if (requestId !== sessionRequestIdRef.current) return;
      setSession(nextSession ?? guestSession);
    } catch (error) {
      if (requestId !== sessionRequestIdRef.current) return;
      setSession(guestSession);
      setSessionError(error instanceof Error ? error.message : "Failed to load session");
    } finally {
      if (requestId === sessionRequestIdRef.current) setSessionLoading(false);
    }
  }, []);

  const refreshAll = useCallback(async () => {
    const requestId = ++bootstrapRequestIdRef.current;
    setIsBootstrapping(true);
    await Promise.allSettled([refreshPublicInfo(), refreshSession()]);
    if (requestId === bootstrapRequestIdRef.current) setIsBootstrapping(false);
  }, [refreshPublicInfo, refreshSession]);

  const login = useCallback(
    async ({ username, password, twoFactorCode }: LoginInput) => {
      await requestEnvelope<Record<string, unknown>>(
        "/api/login",
        asJsonRequest(
          {
            username,
            password,
            ...(twoFactorCode ? { "2fa_code": twoFactorCode } : {}),
          },
          { method: "POST" },
        ),
      );

      await refreshSession();
    },
    [refreshSession],
  );

  const logout = useCallback(async () => {
    try {
      await requestEnvelope<Record<string, unknown>>("/api/logout", { method: "POST" });
    } catch (error) {
      // 会话本来就失效时，401 等价于注销成功；CSRF 403、5xx 等错误必须上抛，
      // 否则界面会静默留下仍然有效的服务端会话。review-2026-08-07 P2
      if (!(error instanceof ApiError && error.status === 401)) {
        throw error;
      }
    } finally {
      await refreshSession();
    }
  }, [refreshSession]);

  useEffect(() => {
    return deferEffectTask(() => void refreshAll());
  }, [refreshAll]);

  // 监听 401 统一事件（review-P1 #35）：http.ts 检测到 401 时 dispatch，
  // 这里 refreshSession 会让 session 变成 guest，AdminLayout 兜底显示 LoginCard，
  // 用户不需要手动刷新页面就会看到登录提示。
  useEffect(() => {
    const handler = () => {
      void refreshSession();
    };
    window.addEventListener("wait:unauthorized", handler);
    return () => window.removeEventListener("wait:unauthorized", handler);
  }, [refreshSession]);

  const value = useMemo<AppStateContextValue>(
    () => ({
      publicInfo,
      publicLoading,
      publicError,
      session,
      sessionLoading,
      sessionError,
      isBootstrapping,
      refreshPublicInfo,
      refreshSession,
      refreshAll,
      login,
      logout,
    }),
    [
      publicInfo,
      publicLoading,
      publicError,
      session,
      sessionLoading,
      sessionError,
      isBootstrapping,
      refreshPublicInfo,
      refreshSession,
      refreshAll,
      login,
      logout,
    ],
  );

  return <AppStateContext.Provider value={value}>{children}</AppStateContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAppState() {
  const context = useContext(AppStateContext);

  if (!context) {
    throw new Error("useAppState must be used within AppStateProvider");
  }

  return context;
}

// eslint-disable-next-line react-refresh/only-export-components
export function usePublicInfo() {
  const { publicInfo, publicLoading, publicError, refreshPublicInfo } = useAppState();

  return {
    publicInfo,
    isLoading: publicLoading,
    error: publicError,
    refresh: refreshPublicInfo,
  };
}

// eslint-disable-next-line react-refresh/only-export-components
export function useSession() {
  const { session, sessionLoading, sessionError, refreshSession } = useAppState();

  return {
    session,
    isLoading: sessionLoading,
    error: sessionError,
    refresh: refreshSession,
  };
}

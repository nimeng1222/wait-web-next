import { Outlet } from "react-router";

import { useAppState } from "@/app/providers/AppStateProvider";
import { useLang } from "@/shared/i18n/LangProvider";
import { LoginCard } from "@/shared/ui/LoginCard";

export function AuthenticatedRoute() {
  const { session } = useAppState();
  const { lang } = useLang();

  if (session.logged_in) {
    return <Outlet />;
  }

  return (
    <div className="mx-auto max-w-2xl px-6 py-10">
      <LoginCard
        title={lang === "en" ? "Admin Login" : "Admin 登录"}
        description={lang === "en" ? "You need to log in first to access this page." : "此页面需要先完成登录。登录成功后会返回当前路径。"}
        redirectTo={window.location.pathname + window.location.search}
      />
    </div>
  );
}

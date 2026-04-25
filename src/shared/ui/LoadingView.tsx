import { LoaderCircle } from "lucide-react";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/Card";
import { useLang } from "@/shared/i18n/LangProvider";

type LoadingViewProps = {
  title?: string;
  description?: string;
};

export function LoadingView({
  title,
  description,
}: LoadingViewProps) {
  const { lang } = useLang();
  const defaultTitle = lang === "zh" ? "正在初始化新前端" : "Initializing Frontend";
  const defaultDesc = lang === "zh" ? "正在读取公共配置、登录态和基础运行环境。" : "Reading public config, session, and runtime environment.";
  const footerText = lang === "zh" ? "请稍候，页面正在同步最新状态。" : "Please wait, syncing latest state.";

  return (
    <Card className="border-border/60 bg-card/70 shadow-sm backdrop-blur">
      <CardHeader>
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
          <LoaderCircle className="h-6 w-6 animate-spin" aria-hidden="true" />
        </div>
        <CardTitle className="pt-2 text-3xl">{title ?? defaultTitle}</CardTitle>
        <CardDescription>{description ?? defaultDesc}</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="text-sm text-muted-foreground">{footerText}</div>
      </CardContent>
    </Card>
  );
}

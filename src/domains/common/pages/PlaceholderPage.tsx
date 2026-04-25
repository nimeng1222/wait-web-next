import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/Card";
import { useLang } from "@/shared/i18n/LangProvider";

type PlaceholderPageProps = {
  title: string;
};

export function PlaceholderPage({ title }: PlaceholderPageProps) {
  const { lang } = useLang();
  return (
    <Card className="border-border/60 bg-card/70 shadow-sm backdrop-blur">
      <CardHeader>
        <CardTitle className="text-3xl">{title}</CardTitle>
        <CardDescription>{lang === "zh" ? "该页面当前仅保留最小占位，用于承接尚未启用的路由入口。" : "This page is a minimal placeholder for routes not yet implemented."}</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-600 dark:text-emerald-400">
          {lang === "zh" ? "当前目标：先把 wait-web-next 的独立工程骨架搭起来，不复用旧 web 的页面结构。" : "Current goal: Scaffold the wait-web-next project first, without reusing old web page structures."}
        </div>
      </CardContent>
    </Card>
  );
}

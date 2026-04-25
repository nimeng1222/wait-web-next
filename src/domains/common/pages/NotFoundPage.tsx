import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";

import { Button } from "@/shared/ui/Button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/Card";
import { useLang } from "@/shared/i18n/LangProvider";

export function NotFoundPage() {
  const { lang } = useLang();
  return (
    <Card className="border-border/60 bg-card/70 shadow-sm backdrop-blur">
      <CardHeader>
        <CardTitle className="text-3xl">404</CardTitle>
        <CardDescription>{lang === "zh" ? "页面不存在，请返回首页或检查当前访问路径。" : "Page not found. Return to home or check the current URL."}</CardDescription>
      </CardHeader>
      <CardContent>
        <Button asChild>
          <Link to="/">
            <ArrowLeft className="h-4 w-4" />
            {lang === "zh" ? "返回首页" : "Back to Home"}
          </Link>
        </Button>
      </CardContent>
    </Card>
  );
}

import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";

import { Button } from "@/shared/ui/Button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/Card";
import { useLang } from "@/shared/i18n/LangProvider";

export function NotFoundPage() {
  const { t } = useLang();
  return (
    <Card className="border-border/60 bg-card/70 shadow-sm backdrop-blur">
      <CardHeader>
        <CardTitle className="text-3xl">404</CardTitle>
        <CardDescription>{t("common.notFound.desc")}</CardDescription>
      </CardHeader>
      <CardContent>
        <Button asChild>
          <Link to="/">
            <ArrowLeft className="h-4 w-4" />
            {t("common.notFound.backHome")}
          </Link>
        </Button>
      </CardContent>
    </Card>
  );
}

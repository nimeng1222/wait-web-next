import { Link, Navigate, useLocation } from "react-router-dom";
import { ArrowRight, Layers3 } from "lucide-react";

import { Button } from "@/shared/ui/Button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/Card";
import { useLang } from "@/shared/i18n/LangProvider";

export function ManageCompatibilityPage() {
  const location = useLocation();
  const { t } = useLang();

    const copy = {
    compatibilityEntry: t("manageCompatibility.compatibilityEntry"),
    currentPath: t("manageCompatibility.currentPath"),
    goToAdmin: t("manageCompatibility.goToAdmin"),
    pageDescription: t("manageCompatibility.pageDescription"),
    pageTitle: t("manageCompatibility.pageTitle"),
  };

  if (location.pathname === "/manage") {
    return (
      <Card className="border-border/60 bg-card/70 shadow-sm backdrop-blur">
        <CardHeader>
          <div className="flex items-center gap-2 text-sm font-medium text-primary">
            <Layers3 className="h-4 w-4" />
            {copy.compatibilityEntry}
          </div>
          <CardTitle className="mt-2 text-3xl">{copy.pageTitle}</CardTitle>
          <CardDescription className="mt-2">{copy.pageDescription}</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-6">
          <div className="rounded-2xl border border-border/60 bg-background/70 p-4">
            <div className="text-xs uppercase tracking-wide text-muted-foreground">{copy.currentPath}</div>
            <div className="mt-2 font-mono text-sm font-semibold text-foreground">{location.pathname + location.search}</div>
          </div>
          <div className="grid gap-2 sm:flex sm:justify-start">
            <Button asChild>
              <Link to="/admin">
                <ArrowRight className="h-4 w-4" />
                {copy.goToAdmin}
              </Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  return <Navigate to="/admin" replace />;
}

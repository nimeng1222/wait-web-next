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
  const { t } = useLang();
  const defaultTitle = t("loading.defaultTitle");
  const defaultDesc = t("loading.defaultDesc");
  const footerText = t("loading.footer");

  return (
    <Card className="mx-auto max-w-xl border-border/80 bg-card">
      <CardHeader className="flex-row items-center gap-4 space-y-0">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-primary/20 bg-primary/10 text-primary">
          <LoaderCircle className="h-5 w-5 animate-spin" aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <CardTitle className="text-lg">{title ?? defaultTitle}</CardTitle>
          <CardDescription className="mt-0.5">{description ?? defaultDesc}</CardDescription>
        </div>
      </CardHeader>
      <CardContent>
        <div className="grid gap-2">
          <div className="h-2 w-2/3 animate-pulse rounded-full bg-secondary" />
          <div className="h-2 w-1/2 animate-pulse rounded-full bg-secondary/70" />
        </div>
        <div className="mt-4 text-xs text-muted-foreground">{footerText}</div>
      </CardContent>
    </Card>
  );
}

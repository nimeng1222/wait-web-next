import type { AdminClient } from "../types";
import { Button } from "@/shared/ui/Button";
import { CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/Card";
import { ResponsiveDialog } from "@/shared/ui/ResponsiveDialog";

type AdminClientUninstallDialogProps = {
  uninstallTarget: AdminClient | null;
  uninstallSubmitting: boolean;
  uninstallReason: string;
  setUninstallReason: (value: string) => void;
  uninstallConfirmPhrase: string;
  setUninstallConfirmPhrase: (value: string) => void;
  uninstallRequiredPhrase: string;
  uninstallError: string | null;
  uninstallReady: boolean;
  allowRemoteExec: boolean;
  onClose: () => void;
  onSubmit: () => void;
  copy: {
    uninstallDialog: string;
    uninstallDialogDesc: string;
    close: string;
    uninstallReasonLabel: string;
    uninstallReasonPlaceholder: string;
    uninstallConfirmLabel: string;
    uninstallConfirmPlaceholder: string;
    uninstallConfirmHint: string;
    cancel: string;
    uninstallSubmitting: string;
    uninstallSubmit: string;
  };
};

export function AdminClientUninstallDialog({
  uninstallTarget,
  uninstallSubmitting,
  uninstallReason,
  setUninstallReason,
  uninstallConfirmPhrase,
  setUninstallConfirmPhrase,
  uninstallRequiredPhrase,
  uninstallError,
  uninstallReady,
  allowRemoteExec,
  onClose,
  onSubmit,
  copy,
}: AdminClientUninstallDialogProps) {
  if (!uninstallTarget) {
    return null;
  }

  return (
    <ResponsiveDialog open onClose={() => { if (!uninstallSubmitting) onClose(); }} className="sm:max-w-lg">
      <CardHeader className="flex flex-col gap-3 space-y-0 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <CardTitle className="text-xl">{copy.uninstallDialog}</CardTitle>
          <CardDescription className="mt-2">{copy.uninstallDialogDesc}</CardDescription>
        </div>
        <Button variant="ghost" size="sm" type="button" className="w-full sm:w-auto" onClick={onClose} disabled={uninstallSubmitting}>
          {copy.close}
        </Button>
      </CardHeader>
      <CardContent className="grid gap-4">
        <div className="rounded-2xl border border-border/60 bg-background/70 p-4">
          <div className="text-[11px] uppercase tracking-[0.2em] text-muted-foreground">UUID</div>
          <div className="mt-2 break-all text-sm font-semibold text-foreground">{uninstallTarget.uuid}</div>
          <div className="mt-1 text-xs text-muted-foreground">{uninstallTarget.name || uninstallTarget.uuid}</div>
        </div>

        <label className="grid gap-2 text-sm font-medium text-foreground">
          <span className="text-muted-foreground">{copy.uninstallReasonLabel}</span>
          <textarea
            className="min-h-[96px] rounded-xl border border-input bg-background px-3 py-3 text-sm text-foreground outline-none ring-offset-background transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            value={uninstallReason}
            onChange={(event) => setUninstallReason(event.target.value)}
            placeholder={copy.uninstallReasonPlaceholder}
          />
        </label>

        <div className="rounded-2xl border border-amber-500/20 bg-amber-500/10 p-4">
          <div className="text-[11px] uppercase tracking-[0.2em] text-amber-700 dark:text-amber-200">{copy.uninstallConfirmLabel}</div>
          <div className="mt-2 font-mono text-sm font-semibold text-foreground">{uninstallRequiredPhrase}</div>
        </div>

        <label className="grid gap-2 text-sm font-medium text-foreground">
          <span className="text-muted-foreground">{copy.uninstallConfirmLabel}</span>
          <input
            className="h-11 rounded-xl border border-input bg-background px-3 text-sm text-foreground outline-none ring-offset-background transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            value={uninstallConfirmPhrase}
            onChange={(event) => setUninstallConfirmPhrase(event.target.value)}
            placeholder={copy.uninstallConfirmPlaceholder}
          />
          <span className="text-xs text-muted-foreground">{copy.uninstallConfirmHint}</span>
        </label>

        {uninstallError ? <div className="rounded-2xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">{uninstallError}</div> : null}

        <div className="grid gap-2 sm:flex sm:justify-end">
          <Button variant="outline" type="button" onClick={onClose} disabled={uninstallSubmitting}>
            {copy.cancel}
          </Button>
          <Button type="button" onClick={onSubmit} disabled={uninstallSubmitting || !uninstallReady || !allowRemoteExec}>
            {uninstallSubmitting ? copy.uninstallSubmitting : copy.uninstallSubmit}
          </Button>
        </div>
      </CardContent>
    </ResponsiveDialog>
  );
}

import { Button } from "@/shared/ui/Button";
import { CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/Card";
import { ResponsiveDialog } from "@/shared/ui/ResponsiveDialog";

type AdminClientCreateDialogProps = {
  open: boolean;
  onClose: () => void;
  newName: string;
  setNewName: (value: string) => void;
  submitError: string | null;
  submitting: boolean;
  onSubmit: () => void;
  copy: {
    addNodeDialog: string;
    addNodeDialogDesc: string;
    close: string;
    nodeName: string;
    cancel: string;
    creating: string;
    createNode: string;
  };
};

export function AdminClientCreateDialog({
  open,
  onClose,
  newName,
  setNewName,
  submitError,
  submitting,
  onSubmit,
  copy,
}: AdminClientCreateDialogProps) {
  return (
    <ResponsiveDialog open={open} onClose={onClose} className="sm:max-w-lg">
      <CardHeader className="flex flex-col gap-3 space-y-0 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <CardTitle className="text-xl">{copy.addNodeDialog}</CardTitle>
          <CardDescription className="mt-2">{copy.addNodeDialogDesc}</CardDescription>
        </div>
        <Button variant="ghost" size="sm" type="button" className="w-full sm:w-auto" onClick={onClose}>
          {copy.close}
        </Button>
      </CardHeader>
      <CardContent className="grid gap-4">
        <label className="grid gap-2 text-sm font-medium text-foreground">
          <span className="text-muted-foreground">{copy.nodeName}</span>
          <input
            className="h-11 rounded-xl border border-input bg-background px-3 text-sm text-foreground outline-none ring-offset-background transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            value={newName}
            onChange={(event) => setNewName(event.target.value)}
          />
        </label>
        {submitError ? <div className="rounded-2xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">{submitError}</div> : null}
        <div className="grid gap-2 sm:flex sm:justify-end">
          <Button variant="outline" type="button" onClick={onClose} disabled={submitting}>
            {copy.cancel}
          </Button>
          <Button type="button" onClick={onSubmit} disabled={submitting}>
            {submitting ? copy.creating : copy.createNode}
          </Button>
        </div>
      </CardContent>
    </ResponsiveDialog>
  );
}

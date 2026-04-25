import { FileText } from "lucide-react";
import { Button } from "@/shared/ui/Button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/Card";
import { resolveNodeName, type ExecNode, type TaskResult } from "./adminExecShared";

type AdminExecResultsSectionProps = {
  title: string;
  description: string;
  emptyText: string;
  noOutputText: string;
  executingStatusText: string;
  successStatusText: string;
  failedStatusText: string;
  auditLinkText: string;
  nodes: ExecNode[];
  results: TaskResult[];
  openExecAuditLogs: (taskId: string) => void;
};

export function AdminExecResultsSection({
  title,
  description,
  emptyText,
  noOutputText,
  executingStatusText,
  successStatusText,
  failedStatusText,
  auditLinkText,
  nodes,
  results,
  openExecAuditLogs,
}: AdminExecResultsSectionProps) {
  return (
    <Card className="border-border/60 bg-card/70 shadow-sm backdrop-blur">
      <CardHeader>
        <CardTitle className="text-xl">{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        {results.map((result) => {
          const nodeName = result.client_info?.name || resolveNodeName(result.client, nodes);
          const statusText = result.finished_at === null ? executingStatusText : result.exit_code === 0 ? successStatusText : failedStatusText;
          const statusClass = result.finished_at === null ? "text-amber-500" : result.exit_code === 0 ? "text-emerald-500" : "text-red-500";

          return (
            <div key={`${result.task_id}-${result.client}`} className="rounded-2xl border border-border/60 bg-background/70 p-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <div className="text-sm font-semibold text-foreground">{nodeName}</div>
                  <div className="mt-1 text-xs text-muted-foreground">Client: {result.client}</div>
                </div>
                <div className="text-right">
                  <div className={`text-sm font-semibold ${statusClass}`}>{statusText}</div>
                  <div className="mt-1 text-xs text-muted-foreground">Exit code: {result.exit_code ?? "-"}</div>
                  {result.task_id ? (
                    <Button className="mt-3" variant="outline" size="sm" type="button" onClick={() => openExecAuditLogs(result.task_id)}>
                      <FileText className="h-4 w-4" />
                      {auditLinkText}
                    </Button>
                  ) : null}
                </div>
              </div>
              <pre className="mt-4 overflow-x-auto rounded-2xl border border-border/60 bg-card p-4 text-xs text-foreground">{result.result || noOutputText}</pre>
            </div>
          );
        })}
        {results.length === 0 ? <div className="rounded-2xl border border-dashed border-border/60 px-4 py-12 text-center text-sm text-muted-foreground">{emptyText}</div> : null}
      </CardContent>
    </Card>
  );
}

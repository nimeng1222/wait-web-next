import { FileText, RefreshCw } from "lucide-react";
import { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/shared/ui/Button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/Card";
import { buildLogsPath } from "@/domains/logs/query";
import type { AuditLog } from "@/domains/logs/types";
import { extractAuditLogKeyword, summarizeAuditMessage } from "./terminalPageShared";

type TerminalAuditSectionProps = {
  copy: {
    auditTitle: string;
    auditDescription: string;
    auditOpenLogs: string;
    auditScope: string;
    auditKeyword: string;
    auditKeywordPlaceholder: string;
    auditRefresh: string;
    auditLoading: string;
    auditEmpty: string;
    auditDetailTitle: string;
    auditDetailDescription: string;
    auditOpenSelectedLog: string;
    auditNoSelection: string;
    auditTime: string;
    auditRequester: string;
    auditIp: string;
    auditMessage: string;
  };
  auditKeywordFieldId: string;
  selectedClientName: string;
  selectedUuid: string;
  auditKeyword: string;
  setAuditKeyword: (value: string) => void;
  loadAuditLogs: (preferredAuditId?: number) => Promise<void>;
  selectedAuditLog: AuditLog | null;
  selectedAuditId: number | null;
  setSelectedAuditId: (value: number) => void;
  auditLogs: AuditLog[];
  auditLoading: boolean;
  auditError: string | null;
};

export function TerminalAuditSection({
  copy,
  auditKeywordFieldId,
  selectedClientName,
  selectedUuid,
  auditKeyword,
  setAuditKeyword,
  loadAuditLogs,
  selectedAuditLog,
  selectedAuditId,
  setSelectedAuditId,
  auditLogs,
  auditLoading,
  auditError,
}: TerminalAuditSectionProps) {
  const navigate = useNavigate();

  const terminalAuditPath = useMemo(() => buildLogsPath({
    msg_type: "terminal",
    keyword: [selectedUuid, auditKeyword.trim()].filter(Boolean).join(" "),
  }), [auditKeyword, selectedUuid]);

  const selectedAuditPath = useMemo(() => buildLogsPath({
    msg_type: "terminal",
    uuid: selectedAuditLog?.uuid ?? "",
    keyword: selectedAuditLog ? extractAuditLogKeyword(selectedAuditLog.message) : [selectedUuid, auditKeyword.trim()].filter(Boolean).join(" "),
  }), [auditKeyword, selectedAuditLog, selectedUuid]);

  return (
    <div className="grid gap-6 lg:grid-cols-[420px_minmax(0,1fr)]">
      <Card className="border-border/60 bg-card/70 shadow-sm backdrop-blur">
        <CardHeader className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <CardTitle className="text-xl">{copy.auditTitle}</CardTitle>
            <CardDescription>{copy.auditDescription}</CardDescription>
          </div>
          <Button type="button" variant="outline" className="w-full sm:w-auto" onClick={() => navigate(terminalAuditPath)}>
            <FileText className="h-4 w-4" />
            {copy.auditOpenLogs}
          </Button>
        </CardHeader>
        <CardContent className="grid gap-4">
          <div className="grid gap-3">
            <div className="rounded-2xl border border-border/60 bg-background/70 p-4">
              <div className="text-xs uppercase tracking-wide text-muted-foreground">{copy.auditScope}</div>
              <div className="mt-2 break-all text-sm font-semibold text-foreground">{selectedClientName} ({selectedUuid || "-"})</div>
            </div>

            <div className="grid gap-2 text-sm">
              <label htmlFor={auditKeywordFieldId} className="font-medium text-muted-foreground">{copy.auditKeyword}</label>
              <input
                id={auditKeywordFieldId}
                className="h-11 rounded-xl border border-input bg-background px-3 text-sm text-foreground outline-none ring-offset-background transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                value={auditKeyword}
                onChange={(event) => setAuditKeyword(event.target.value)}
                placeholder={copy.auditKeywordPlaceholder}
              />
            </div>

            <div className="grid gap-2 sm:flex sm:justify-end">
              <Button type="button" variant="outline" className="w-full sm:w-auto" onClick={() => void loadAuditLogs(selectedAuditLog?.id)}>
                <RefreshCw className="h-4 w-4" />
                {copy.auditRefresh}
              </Button>
            </div>
          </div>

          {auditError ? <div className="rounded-2xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">{auditError}</div> : null}

          <div className="grid gap-3">
            {auditLoading ? <div className="rounded-2xl border border-border/60 bg-background/70 px-4 py-6 text-sm text-muted-foreground">{copy.auditLoading}</div> : null}
            {!auditLoading && auditLogs.map((log) => (
              <button
                key={log.id}
                type="button"
                onClick={() => setSelectedAuditId(log.id)}
                className={`rounded-2xl border px-4 py-4 text-left transition-colors ${selectedAuditId === log.id ? "border-primary/40 bg-primary/5" : "border-border/60 bg-background/70 hover:bg-secondary/20"}`}
              >
                <div className="text-xs text-muted-foreground">{new Date(log.time).toLocaleString()}</div>
                <div className="mt-2 text-sm font-semibold text-foreground">{summarizeAuditMessage(log.message)}</div>
                <div className="mt-2 flex flex-wrap gap-3 text-xs text-muted-foreground">
                  <span>{copy.auditRequester}: {log.uuid || "-"}</span>
                  <span>{copy.auditIp}: {log.ip || "-"}</span>
                </div>
              </button>
            ))}
            {!auditLoading && auditLogs.length === 0 ? <div className="rounded-2xl border border-dashed border-border/60 px-4 py-12 text-center text-sm text-muted-foreground">{copy.auditEmpty}</div> : null}
          </div>
        </CardContent>
      </Card>

      <Card className="border-border/60 bg-card/70 shadow-sm backdrop-blur">
        <CardHeader className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <CardTitle className="text-xl">{copy.auditDetailTitle}</CardTitle>
            <CardDescription>{copy.auditDetailDescription}</CardDescription>
          </div>
          <Button type="button" variant="outline" className="w-full sm:w-auto" onClick={() => navigate(selectedAuditPath)} disabled={!selectedAuditLog}>
            <FileText className="h-4 w-4" />
            {copy.auditOpenSelectedLog}
          </Button>
        </CardHeader>
        <CardContent className="grid gap-4">
          {!selectedAuditLog ? (
            <div className="rounded-2xl border border-dashed border-border/60 px-4 py-12 text-center text-sm text-muted-foreground">{copy.auditNoSelection}</div>
          ) : (
            <>
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-2xl border border-border/60 bg-background/70 p-4">
                  <div className="text-xs uppercase tracking-wide text-muted-foreground">{copy.auditTime}</div>
                  <div className="mt-2 text-sm font-semibold text-foreground">{new Date(selectedAuditLog.time).toLocaleString()}</div>
                </div>
                <div className="rounded-2xl border border-border/60 bg-background/70 p-4">
                  <div className="text-xs uppercase tracking-wide text-muted-foreground">{copy.auditRequester}</div>
                  <div className="mt-2 break-all text-sm font-semibold text-foreground">{selectedAuditLog.uuid || "-"}</div>
                </div>
                <div className="rounded-2xl border border-border/60 bg-background/70 p-4">
                  <div className="text-xs uppercase tracking-wide text-muted-foreground">{copy.auditIp}</div>
                  <div className="mt-2 break-all text-sm font-semibold text-foreground">{selectedAuditLog.ip || "-"}</div>
                </div>
              </div>

              <div className="rounded-2xl border border-border/60 bg-background/70 p-4">
                <div className="text-xs uppercase tracking-wide text-muted-foreground">{copy.auditMessage}</div>
                <pre className="mt-3 overflow-x-auto whitespace-pre-wrap rounded-2xl border border-border/60 bg-card p-4 text-sm text-foreground">{selectedAuditLog.message}</pre>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

import type { ReactNode } from "react";
import { useEffect, useMemo, useState } from "react";
import { Copy, Pencil, Plus, Power, Search, TerminalSquare, Trash2 } from "lucide-react";

import { ApiError } from "@/shared/utils/http";
import { formatBillingCycle } from "@/shared/utils/billing";
import { copyText } from "@/shared/utils/clipboard";
import { Badge } from "@/shared/ui/Badge";
import { Button } from "@/shared/ui/Button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/Card";
import { AlertBanner } from "@/shared/ui/AlertBanner";
import { EmptyState } from "@/shared/ui/EmptyState";
import { LoadingView } from "@/shared/ui/LoadingView";
import { ResponsiveDataView } from "@/shared/ui/ResponsiveDataView";
import { ResponsiveDialog } from "@/shared/ui/ResponsiveDialog";
import { StatCard } from "@/shared/ui/StatCard";
import { useLang } from "@/shared/i18n/LangProvider";
import { deferEffectTask } from "@/shared/utils/deferredEffect";
import type { Lang } from "@/shared/i18n/LangProvider";
import { useSiteSettings } from "@/domains/settings/hooks/useSiteSettings";
import { AdminClientCreateDialog } from "./AdminClientCreateDialog";
import { AdminClientDetailPanel } from "./AdminClientDetailPanel";
import { AdminClientUninstallDialog } from "./AdminClientUninstallDialog";
import { useAdminClients } from "../hooks/useAdminClients";
import type { AdminClient } from "../types";

function formatDateParts(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatDateInputValue(value?: string | null) {
  const trimmed = typeof value === "string" ? value.trim() : "";
  if (!trimmed) return "";

  const parsed = new Date(trimmed);
  if (!Number.isNaN(parsed.getTime())) {
    return formatDateParts(parsed);
  }

  const match = trimmed.match(/^(\d{4}-\d{2}-\d{2})/);
  return match?.[1] ?? "";
}

function parseDateInputValue(value: string) {
  const match = value.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;

  const year = Number.parseInt(match[1], 10);
  const month = Number.parseInt(match[2], 10);
  const day = Number.parseInt(match[3], 10);
  const date = new Date(year, month - 1, day);
  if (
    Number.isNaN(date.getTime()) ||
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null;
  }
  return date;
}

function formatDisplayDate(value: string | null | undefined, t: (key: string) => string) {
  if (!value) return "—";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    const dateOnly = formatDateInputValue(value);
    return dateOnly || "—";
  }
  return parsed.toLocaleDateString(t("common.locale") === "zh" ? "zh-CN" : "en-US", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
}

function calculateDerivedExpiryDate(purchaseDate: string, billingCycle: number) {
  const baseDate = parseDateInputValue(purchaseDate);
  if (!baseDate || billingCycle <= 0) return "";

  let derived: Date;
  if (billingCycle >= 27 && billingCycle <= 32) {
    derived = new Date(baseDate.getFullYear(), baseDate.getMonth() + 1, baseDate.getDate());
  } else if (billingCycle >= 87 && billingCycle <= 95) {
    derived = new Date(baseDate.getFullYear(), baseDate.getMonth() + 3, baseDate.getDate());
  } else if (billingCycle >= 175 && billingCycle <= 185) {
    derived = new Date(baseDate.getFullYear(), baseDate.getMonth() + 6, baseDate.getDate());
  } else if (billingCycle >= 360 && billingCycle <= 370) {
    derived = new Date(baseDate.getFullYear() + 1, baseDate.getMonth(), baseDate.getDate());
  } else if (billingCycle >= 720 && billingCycle <= 750) {
    derived = new Date(baseDate.getFullYear() + 2, baseDate.getMonth(), baseDate.getDate());
  } else if (billingCycle >= 1080 && billingCycle <= 1150) {
    derived = new Date(baseDate.getFullYear() + 3, baseDate.getMonth(), baseDate.getDate());
  } else if (billingCycle >= 1800 && billingCycle <= 1850) {
    derived = new Date(baseDate.getFullYear() + 5, baseDate.getMonth(), baseDate.getDate());
  } else {
    derived = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate() + billingCycle);
  }

  return formatDateParts(derived);
}

type TrafficLimitUnit = "MB" | "GB" | "TB";

const TRAFFIC_LIMIT_MULTIPLIERS: Record<TrafficLimitUnit, number> = {
  MB: 1024 ** 2,
  GB: 1024 ** 3,
  TB: 1024 ** 4,
};

const TRAFFIC_LIMIT_UNIT_OPTIONS = [
  { label: "MB", value: "MB" },
  { label: "GB", value: "GB" },
  { label: "TB", value: "TB" },
];

function trimNumericString(value: number) {
  if (!Number.isFinite(value)) return "";
  return Number.parseFloat(value.toFixed(3)).toString();
}

function pickTrafficLimitUnit(bytes: number): TrafficLimitUnit {
  if (!Number.isFinite(bytes) || bytes <= 0) return "GB";
  if (bytes >= TRAFFIC_LIMIT_MULTIPLIERS.TB && bytes % TRAFFIC_LIMIT_MULTIPLIERS.TB === 0) return "TB";
  if (bytes >= TRAFFIC_LIMIT_MULTIPLIERS.GB && bytes % TRAFFIC_LIMIT_MULTIPLIERS.GB === 0) return "GB";
  if (bytes >= TRAFFIC_LIMIT_MULTIPLIERS.MB && bytes % TRAFFIC_LIMIT_MULTIPLIERS.MB === 0) return "MB";
  if (bytes >= TRAFFIC_LIMIT_MULTIPLIERS.TB) return "TB";
  if (bytes >= TRAFFIC_LIMIT_MULTIPLIERS.GB) return "GB";
  return "MB";
}

function formatTrafficLimitValue(bytes: number, unit: TrafficLimitUnit) {
  if (!Number.isFinite(bytes) || bytes <= 0) return "";
  return trimNumericString(bytes / TRAFFIC_LIMIT_MULTIPLIERS[unit]);
}

function parseTrafficLimitInput(input: string, fallbackUnit: TrafficLimitUnit) {
  const trimmed = input.trim();
  if (!trimmed) {
    return {
      bytes: 0,
      normalizedValue: "",
      unit: fallbackUnit,
    };
  }

  const match = trimmed.match(/^(\d+(?:\.\d+)?)\s*([mgt]b?|[MGT]B?)?$/);
  if (!match) return null;

  const numericValue = Number.parseFloat(match[1]);
  if (!Number.isFinite(numericValue) || numericValue < 0) return null;

  const suffix = match[2]?.toLowerCase();
  const unitMap: Record<string, TrafficLimitUnit> = {
    m: "MB",
    mb: "MB",
    g: "GB",
    gb: "GB",
    t: "TB",
    tb: "TB",
  };
  const unit = suffix ? unitMap[suffix] : fallbackUnit;
  if (!unit) return null;

  const bytes = Math.round(numericValue * TRAFFIC_LIMIT_MULTIPLIERS[unit]);
  if (!Number.isSafeInteger(bytes) || bytes < 0) return null;

  return {
    bytes,
    normalizedValue: bytes === 0 ? "" : trimNumericString(numericValue),
    unit,
  };
}

function SelectField({
  label,
  value,
  options,
  onChange,
  className = "",
}: {
  label: string;
  value: string;
  options: Array<{ label: string; value: string }>;
  onChange: (v: string) => void;
  className?: string;
}) {
  return (
    <label className={`grid min-w-0 gap-1.5 text-sm font-medium text-foreground ${className}`}>
      <span className="text-muted-foreground">{label}</span>
      <select
        className="h-11 w-full min-w-0 rounded-xl border border-input bg-background px-3 text-sm text-foreground outline-none ring-offset-background transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
    </label>
  );
}

function FormSection({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <section className="rounded-3xl border border-border/60 bg-background/70 p-4 shadow-sm sm:p-5">
      <div className="mb-4">
        <div className="text-sm font-semibold text-foreground">{title}</div>
        {description ? <div className="mt-1 text-xs leading-5 text-muted-foreground">{description}</div> : null}
      </div>
      <div className="grid gap-4">{children}</div>
    </section>
  );
}

function buildInstallScript(token: string) {
  const endpoint = window.location.origin;
  // 安全校验（review-2026-07-21 F3）：token 应为 alnum 格式，含特殊字符会破坏 shell 引用。
  // 用单引号包裹防止 `"$/` 等字符被 shell 解释；endpoint 来自 window.location.origin 可信。
  const safeToken = /^[A-Za-z0-9_-]+$/.test(token) ? token : "";
  if (!safeToken) {
    return "# Error: invalid token format. Please regenerate the agent token in admin panel.";
  }
  return `curl -fsSL https://raw.githubusercontent.com/nimeng1222/wait-release/v0.1.72/install-agent.sh -o install.sh && chmod +x install.sh && read -r -s WAIT_AGENT_TOKEN && printf '%s\\n' "$WAIT_AGENT_TOKEN" | sudo ./install.sh --endpoint '${endpoint}' --token-stdin; unset WAIT_AGENT_TOKEN`;
}

function buildUninstallScript() {
  return "curl -fsSL https://raw.githubusercontent.com/nimeng1222/wait-release/v0.1.72/install-agent.sh -o install.sh && chmod +x install.sh && sudo ./install.sh --uninstall";
}

function formatClientVersion(version?: string) {
  if (!version) return "—";
  return version.replace(/^v/i, "") || "—";
}

function normalizeConfirmPhrase(value: string) {
  return value.trim().toUpperCase().split(/\s+/).filter(Boolean).join(" ");
}

function ClientRow({
  client,
  active,
  onSelect,
  onCopyInstallScript,
  onCopyUninstallScript,
  onOpenUninstall,
  onRemoveRecord,
  onEdit,
  t,
  lang,
  copy,
  uninstallDisabled,
}: {
  client: AdminClient;
  active: boolean;
  onSelect: (client: AdminClient) => void;
  onCopyInstallScript: (client: AdminClient) => void;
  onCopyUninstallScript: () => void;
  onOpenUninstall: (client: AdminClient) => void;
  onRemoveRecord: (client: AdminClient) => void;
  onEdit: (client: AdminClient) => void;
  t: (key: string) => string;
  lang: Lang;
  copy: {
    free: string;
    terminal: string;
    installScript: string;
    uninstallScript: string;
    uninstall: string;
    remove: string;
  };
  uninstallDisabled: boolean;
}) {
  return (
    <tr
      className={active ? "cursor-pointer border-t border-border/40 bg-primary/5" : "cursor-pointer border-t border-border/40 transition-colors hover:bg-secondary/20"}
      onClick={() => onSelect(client)}
    >
      <td className="px-4 py-3">
        <div className="grid gap-1">
          <div className="font-semibold text-foreground">{client.name || client.uuid}</div>
          <div className="text-xs text-muted-foreground">{client.uuid}</div>
        </div>
      </td>
      <td className="px-4 py-3">{client.ipv4 || client.ipv6 || "—"}</td>
      <td className="px-4 py-3">{formatClientVersion(client.version)}</td>
      <td className="px-4 py-3">{client.group || "—"}</td>
      <td className="max-w-[260px] px-4 py-3">{client.remark || "—"}</td>
      <td className="px-4 py-3">
        {client.price > 0
          ? `${client.currency || "$"}${client.price.toFixed(2)} / ${formatBillingCycle(client.billing_cycle, t, lang)}`
          : copy.free}
      </td>
      <td className="px-4 py-3">
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            size="sm"
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              window.open(`/terminal?uuid=${client.uuid}`, "_blank", "noopener,noreferrer");
            }}
          >
            <TerminalSquare className="h-4 w-4" />
            {copy.terminal}
          </Button>
          <Button
            variant="outline"
            size="sm"
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              onCopyInstallScript(client);
            }}
          >
            <Copy className="h-4 w-4" />
            {copy.installScript}
          </Button>
          <Button
            variant="outline"
            size="sm"
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              onCopyUninstallScript();
            }}
          >
            <Copy className="h-4 w-4" />
            {copy.uninstallScript}
          </Button>
          <Button
            variant="outline"
            size="sm"
            type="button"
            disabled={uninstallDisabled}
            onClick={(event) => {
              event.stopPropagation();
              onOpenUninstall(client);
            }}
          >
            <Power className="h-4 w-4" />
            {copy.uninstall}
          </Button>
          <Button
            variant="outline"
            size="sm"
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              onRemoveRecord(client);
            }}
          >
            <Trash2 className="h-4 w-4" />
            {copy.remove}
          </Button>
          <Button
            variant="outline"
            size="sm"
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              onEdit(client);
            }}
          >
            <Pencil className="h-4 w-4" />
          </Button>
        </div>
      </td>
    </tr>
  );
}

export function AdminClientsPage() {
  const { t, lang } = useLang();
  const { settings } = useSiteSettings();
  const pageSize = 50;
  const [searchTerm, setSearchTerm] = useState("");
  const [page, setPage] = useState(1);
  // 搜索防抖（review-P1 #29）：原实现 searchTerm 直接传给 hook，每输入一个字符
  // 就触发一次 fetchAdminClients 请求。debounce 300ms 后，用户停止输入才发起请求。
  const [debouncedSearchTerm, setDebouncedSearchTerm] = useState("");
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearchTerm(searchTerm);
      setPage(1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchTerm]);
  const { clients, filteredTotal, total, loading, error, create, remove, forceRemove, edit, resetToken } = useAdminClients({
    page,
    limit: pageSize,
    keyword: debouncedSearchTerm,
  });
  const [dialogOpen, setDialogOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [selected, setSelected] = useState<AdminClient | null>(null);

  // edit dialog — stores the client uuid being edited
  const [editOpen, setEditOpen] = useState(false);
  const [editClientUuid, setEditClientUuid] = useState<string | null>(null);
  const [editForm, setEditForm] = useState({
    name: "",
    group: "",
    remark: "",
    public_remark: "",
    price: "",
    currency: "$",
    billing_cycle: 30,
    purchase_date: "",
    traffic_limit: "",
    traffic_limit_unit: "GB" as TrafficLimitUnit,
    traffic_limit_type: "sum" as "sum" | "max" | "min" | "up" | "down",
    traffic_reset_type: "none" as "none" | "month_start" | "purchase_day",
  });
  const [editSubmitting, setEditSubmitting] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [uninstallTarget, setUninstallTarget] = useState<AdminClient | null>(null);
  const [uninstallReason, setUninstallReason] = useState("");
  const [uninstallConfirmPhrase, setUninstallConfirmPhrase] = useState("");
  const [uninstallSubmitting, setUninstallSubmitting] = useState(false);
  const [uninstallError, setUninstallError] = useState<string | null>(null);
  const [installTarget, setInstallTarget] = useState<AdminClient | null>(null);
  const [installSubmitting, setInstallSubmitting] = useState(false);
  const [generatedInstall, setGeneratedInstall] = useState<{ script: string; token: string } | null>(null);
  const [installError, setInstallError] = useState<string | null>(null);
  const [installStatus, setInstallStatus] = useState<string | null>(null);

  const billingOptions = [
    { label: t("home.card.billingCycle.onetime"), days: -1 },
    { label: `${t("home.card.billingCycle.month")} (30d)`, days: 30 },
    { label: `${t("home.card.billingCycle.quarter")} (90d)`, days: 90 },
    { label: `${t("home.card.billingCycle.halfyear")} (180d)`, days: 180 },
    { label: `${t("home.card.billingCycle.year")} (365d)`, days: 365 },
    { label: `${t("home.card.billingCycle.years2")} (730d)`, days: 730 },
    { label: `${t("home.card.billingCycle.years3")} (1095d)`, days: 1095 },
    { label: `${t("home.card.billingCycle.years5")} (1825d)`, days: 1825 },
  ];
  const currencyOptions = [
    { label: "USD ($)", value: "$" },
    { label: "CNY (¥)", value: "¥" },
    { label: "EUR (€)", value: "€" },
    { label: "GBP (£)", value: "£" },
    { label: "JPY (¥)", value: "JPY" },
    { label: "HKD", value: "HKD" },
    { label: "KRW (₩)", value: "KRW" },
    { label: "TWD", value: "TWD" },
    { label: "SGD", value: "SGD" },
    { label: "AUD", value: "AUD" },
    { label: "CAD", value: "CAD" },
    { label: "CHF", value: "CHF" },
  ];
  const trafficOptions = [
    { label: t("adminClients.trafficSum"), value: "sum" },
    { label: t("nodeDetail.trafficDown"), value: "down" },
    { label: t("nodeDetail.trafficUp"), value: "up" },
    { label: t("adminClients.trafficMax"), value: "max" },
    { label: t("adminClients.trafficMin"), value: "min" },
  ];
  const uninstallRequiredPhrase = "EXECUTE HIGH RISK";

  const copy = {
    createFailed: t("adminClients.createFailed"),
    tokenMissing: t("adminClients.tokenMissing"),
    scriptCopied: t("adminClients.scriptCopied"),
    scriptCopyFailed: t("adminClients.scriptCopyFailed"),
    installConfirmDialog: t("adminClients.installConfirmDialog"),
    installConfirmDialogDesc: t("adminClients.installConfirmDialogDesc"),
    installConfirmSubmit: t("adminClients.installConfirmSubmit"),
    installReadyDesc: t("adminClients.installReadyDesc"),
    oneTimeToken: t("adminClients.oneTimeToken"),
    copyToken: t("adminClients.copyToken"),
    tokenCopied: t("adminClients.tokenCopied"),
    tokenCopyFailed: t("adminClients.tokenCopyFailed"),
    copyInstallScript: t("adminClients.copyInstallScript"),
    uninstallScriptCopied: t("adminClients.uninstallScriptCopied"),
    uninstallScriptCopyFailed: t("adminClients.uninstallScriptCopyFailed"),
    uninstallFailed: t("adminClients.uninstallFailed"),
    uninstallDisabled: t("adminClients.uninstallDisabled"),
    uninstallDialog: t("adminClients.uninstallDialog"),
    uninstallDialogDesc: t("adminClients.uninstallDialogDesc"),
    uninstallReasonLabel: t("adminClients.uninstallReasonLabel"),
    uninstallReasonPlaceholder: t("adminClients.uninstallReasonPlaceholder"),
    uninstallConfirmLabel: t("adminClients.uninstallConfirmLabel"),
    uninstallConfirmPlaceholder: t("adminClients.uninstallConfirmPlaceholder"),
    uninstallConfirmHint: t("adminClients.uninstallConfirmHint").replace("{phrase}", uninstallRequiredPhrase),
    uninstallSubmit: t("adminClients.uninstallSubmit"),
    uninstallSubmitting: t("adminClients.uninstallSubmitting"),
    uninstallSuccess: t("adminClients.uninstallSuccess"),
    removeFailed: t("adminClients.removeFailed"),
    removeConfirm: (name: string) => t("adminClients.removeConfirm").replace("{name}", name),
    loadingTitle: t("adminClients.loadingTitle"),
    loadingDesc: t("adminClients.loadingDesc"),
    pageTitle: t("adminClients.pageTitle"),
    pageDesc: t("adminClients.pageDesc"),
    addNode: t("adminClients.addNode"),
    totalNodes: t("adminClients.totalNodes"),
    filtered: t("adminClients.filtered"),
    pageLabel: t("adminClients.pageLabel"),
    pageSummary: (currentPage: number, totalPages: number, currentCount: number, currentTotal: number) => t("adminClients.pageSummary").replace("{current}", String(currentPage)).replace("{total}", String(totalPages)).replace("{count}", String(currentCount)).replace("{total2}", String(currentTotal)),
    prevPage: t("adminClients.prevPage"),
    nextPage: t("adminClients.nextPage"),
    currentPanel: t("adminClients.currentPanel"),
    noNodes: t("adminClients.noNodes"),
    searchNode: t("adminClients.searchNode"),
    searchPlaceholder: t("adminClients.searchPlaceholder"),
    nodeList: t("adminClients.nodeList"),
    nodeListDesc: t("adminClients.nodeListDesc"),
    colName: t("adminClients.colName"),
    colVersion: t("adminClients.colVersion"),
    colGroup: t("adminClients.colGroup"),
    colRemark: t("adminClients.colRemark"),
    colBilling: t("adminClients.colBilling"),
    colAction: t("adminClients.colAction"),
    noNodeData: t("adminClients.noNodeData"),
    nodeDetail: t("adminClients.nodeDetail"),
    nodeDetailDesc: t("adminClients.nodeDetailDesc"),
    os: t("adminClients.os"),
    arch: t("adminClients.arch"),
    virtualization: t("adminClients.virtualization"),
    memory: t("adminClients.memory"),
    disk: t("adminClients.disk"),
    publicRemark: t("adminClients.publicRemark"),
    purchaseDate: t("adminClients.purchaseDate"),
    expiryDate: t("adminClients.expiryDate"),
    billingStatus: t("adminClients.billingStatus"),
    ungrouped: t("adminClients.ungrouped"),
    free: t("adminClients.free"),
    noDetail: t("adminClients.noDetail"),
    addNodeDialog: t("adminClients.addNodeDialog"),
    addNodeDialogDesc: t("adminClients.addNodeDialogDesc"),
    close: t("adminClients.close"),
    nodeName: t("adminClients.nodeName"),
    cancel: t("adminClients.cancel"),
    creating: t("adminClients.creating"),
    createNode: t("adminClients.createNode"),
    editNode: t("adminClients.editNode"),
    editNodeDesc: t("adminClients.editNodeDesc"),
    editBasics: t("adminClients.editBasics"),
    editBasicsDesc: t("adminClients.editBasicsDesc"),
    editNotes: t("adminClients.editNotes"),
    editNotesDesc: t("adminClients.editNotesDesc"),
    editBillingSection: t("adminClients.editBillingSection"),
    editBillingSectionDesc: t("adminClients.editBillingSectionDesc"),
    editTrafficSection: t("adminClients.editTrafficSection"),
    editTrafficSectionDesc: t("adminClients.editTrafficSectionDesc"),
    editActionsHint: t("adminClients.editActionsHint"),
    editName: t("adminClients.editName"),
    editGroup: t("adminClients.editGroup"),
    editPrivateRemark: t("adminClients.editPrivateRemark"),
    editPublicRemark: t("adminClients.editPublicRemark"),
    editPrice: t("adminClients.editPrice"),
    editCurrency: t("adminClients.editCurrency"),
    editBillingCycle: t("adminClients.editBillingCycle"),
    editPurchaseDate: t("adminClients.editPurchaseDate"),
    editPurchaseDateHelp: t("adminClients.editPurchaseDateHelp"),
    editDerivedExpiry: t("adminClients.editDerivedExpiry"),
    editDerivedExpiryEmpty: t("adminClients.editDerivedExpiryEmpty"),
    editDerivedExpiryOneTime: t("adminClients.editDerivedExpiryOneTime"),
    editTrafficLimit: t("adminClients.editTrafficLimit"),
    editTrafficLimitUnit: t("adminClients.editTrafficLimitUnit"),
    editTrafficLimitHelp: t("adminClients.editTrafficLimitHelp"),
    editTrafficLimitExamples: t("adminClients.editTrafficLimitExamples"),
    editTrafficLimitType: t("adminClients.editTrafficLimitType"),
    editTrafficResetType: t("adminClients.editTrafficResetType"),
    editTrafficLimitInvalid: t("adminClients.editTrafficLimitInvalid"),
    editFailed: t("adminClients.editFailed"),
    save: t("adminClients.save"),
    terminal: t("adminClients.terminal"),
    installScript: t("adminClients.installScript"),
    uninstallScript: t("adminClients.uninstallScript"),
    uninstall: t("adminClients.uninstall"),
    remove: t("adminClients.remove"),
    clientDetail: t("adminClients.clientDetail"),
    resetMonthStart: t("adminClients.resetMonthStart"),
    resetPurchaseDay: t("adminClients.resetPurchaseDay"),
    trafficResetOptions: [
      { label: t("adminClients.trafficResetNone"), value: "none" },
      { label: t("adminClients.trafficResetMonthStart"), value: "month_start" },
      { label: t("adminClients.trafficResetPurchaseDay"), value: "purchase_day" },
    ],
  };

  const displayedClients = useMemo(() => [...clients].sort((a, b) => a.weight - b.weight), [clients]);
  const totalPages = Math.max(1, Math.ceil(filteredTotal / pageSize));
  const activeClient = selected ?? displayedClients[0] ?? null;

  useEffect(() => {
    if (page > totalPages) {
      return deferEffectTask(() => setPage(totalPages));
    }
    return undefined;
  }, [page, totalPages]);

  useEffect(() => {
    // 只在「列表空且 selected 非空」时清空 selected，不再在翻页时强制重置为第一行
    // （review-P1 #28）。原实现翻到第二页会把 selected 强改成第二页第一行，导致
    // 右侧详情面板「自动跳节点」。现在翻页后 selected 即便不在当前页也保留，
    // 详情面板仍显示用户原本选中的节点。
    if (displayedClients.length === 0 && selected) {
      return deferEffectTask(() => setSelected(null));
    }
    return undefined;
  }, [displayedClients, selected]);

  async function handleCreate() {
    setSubmitting(true);
    setSubmitError(null);
    try {
      await create(newName);
      setNewName("");
      setDialogOpen(false);
    } catch (cause) {
      setSubmitError(cause instanceof ApiError || cause instanceof Error ? cause.message : copy.createFailed);
    } finally {
      setSubmitting(false);
    }
  }

  function requestCopyInstallScript(client: AdminClient) {
    setGeneratedInstall(null);
    setInstallError(null);
    setInstallStatus(null);
    setInstallTarget(client);
  }

  function closeInstallDialog() {
    if (installSubmitting) return;
    setInstallTarget(null);
    setGeneratedInstall(null);
    setInstallError(null);
    setInstallStatus(null);
  }

  async function handleConfirmInstallScript() {
    if (!installTarget) return;
    setInstallSubmitting(true);
    setInstallError(null);
    setInstallStatus(null);
    try {
      const token = await resetToken(installTarget.uuid);
      if (!token) throw new Error(copy.tokenMissing);
      const generated = { script: buildInstallScript(token), token };
      setGeneratedInstall(generated);

      try {
        await copyText(generated.script);
        setInstallStatus(copy.scriptCopied);
      } catch {
        setInstallError(copy.scriptCopyFailed);
      }
    } catch (cause) {
      setInstallError(cause instanceof Error ? cause.message : copy.tokenMissing);
    } finally {
      setInstallSubmitting(false);
    }
  }

  async function handleCopyGeneratedInstall(value: string, successMessage: string, failureMessage: string) {
    setInstallError(null);
    setInstallStatus(null);
    try {
      await copyText(value);
      setInstallStatus(successMessage);
    } catch {
      setInstallError(failureMessage);
    }
  }

  async function handleCopyUninstallScript() {
    try {
      await copyText(buildUninstallScript());
      window.alert(copy.uninstallScriptCopied);
    } catch {
      window.alert(copy.uninstallScriptCopyFailed);
    }
  }

  function openUninstallDialog(client: AdminClient) {
    setUninstallTarget(client);
    setUninstallReason("");
    setUninstallConfirmPhrase("");
    setUninstallError(null);
  }

  async function handleRemoveRecord(client: AdminClient) {
    if (!window.confirm(copy.removeConfirm(client.name || client.uuid))) return;
    try {
      await remove(client.uuid);
      if (selected?.uuid === client.uuid) setSelected(null);
    } catch {
      window.alert(copy.removeFailed);
    }
  }

  async function handleSubmitUninstall() {
    if (!uninstallTarget) return;

    setUninstallSubmitting(true);
    setUninstallError(null);
    try {
      await forceRemove(
        uninstallTarget.uuid,
        uninstallReason.trim(),
        normalizeConfirmPhrase(uninstallConfirmPhrase),
      );
      setUninstallTarget(null);
      setUninstallReason("");
      setUninstallConfirmPhrase("");
      window.alert(copy.uninstallSuccess);
    } catch (cause) {
      setUninstallError(cause instanceof ApiError || cause instanceof Error ? cause.message : copy.uninstallFailed);
    }
    finally {
      setUninstallSubmitting(false);
    }
  }

  function openEditDialog(client: AdminClient) {
    const trafficLimitUnit = pickTrafficLimitUnit(client.traffic_limit);
    setEditClientUuid(client.uuid);
    setEditForm({
      name: client.name || "",
      group: client.group || "",
      remark: client.remark || "",
      public_remark: client.public_remark || "",
      price: client.price > 0 ? String(client.price) : "",
      currency: client.currency || "$",
      billing_cycle: client.billing_cycle !== 0 ? client.billing_cycle : 30,
      purchase_date: formatDateInputValue(client.purchase_date),
      traffic_limit: formatTrafficLimitValue(client.traffic_limit, trafficLimitUnit),
      traffic_limit_unit: trafficLimitUnit,
      traffic_limit_type: client.traffic_limit_type || "sum",
      traffic_reset_type: client.traffic_reset_type || "none",
    });
    setEditError(null);
    setEditOpen(true);
  }

  function handleTrafficLimitBlur() {
    const parsed = parseTrafficLimitInput(editForm.traffic_limit, editForm.traffic_limit_unit);
    if (!parsed) return;

    setEditForm((previous) => ({
      ...previous,
      traffic_limit: parsed.normalizedValue,
      traffic_limit_unit: parsed.unit,
    }));
  }

  async function handleEdit() {
    if (!editClientUuid) return;
    setEditSubmitting(true);
    setEditError(null);
    try {
      const original = clients.find((c) => c.uuid === editClientUuid);
      const updates: Record<string, unknown> = {};

      if (editForm.name !== (original?.name || "")) updates.name = editForm.name;
      if (editForm.group !== (original?.group || "")) updates.group = editForm.group;
      if (editForm.remark !== (original?.remark || "")) updates.remark = editForm.remark;
      if (editForm.public_remark !== (original?.public_remark || "")) updates.public_remark = editForm.public_remark;
      if (editForm.currency !== (original?.currency || "$")) updates.currency = editForm.currency;

      const priceNum = parseFloat(editForm.price);
      if (editForm.price !== "" && !isNaN(priceNum) && priceNum !== (original?.price || 0)) {
        updates.price = priceNum;
      }
      if (editForm.billing_cycle !== (original?.billing_cycle || 0)) {
        updates.billing_cycle = editForm.billing_cycle;
      }
      const originalPurchaseDate = formatDateInputValue(original?.purchase_date);
      if (editForm.purchase_date !== originalPurchaseDate) {
        updates.purchase_date = editForm.purchase_date;
      }
      const parsedTrafficLimit = parseTrafficLimitInput(editForm.traffic_limit, editForm.traffic_limit_unit);
      if (!parsedTrafficLimit) {
        setEditError(copy.editTrafficLimitInvalid);
        setEditSubmitting(false);
        return;
      }
      if (parsedTrafficLimit.bytes !== (original?.traffic_limit || 0)) {
        updates.traffic_limit = parsedTrafficLimit.bytes;
      }
      if (editForm.traffic_limit_type !== (original?.traffic_limit_type || "sum")) {
        updates.traffic_limit_type = editForm.traffic_limit_type;
      }
      if (editForm.traffic_reset_type !== (original?.traffic_reset_type || "none")) {
        updates.traffic_reset_type = editForm.traffic_reset_type;
      }

      if (Object.keys(updates).length === 0) {
        setEditOpen(false);
        setEditSubmitting(false);
        return;
      }

      await edit(editClientUuid, updates);
      setEditForm((previous) => ({
        ...previous,
        traffic_limit: parsedTrafficLimit.normalizedValue,
        traffic_limit_unit: parsedTrafficLimit.unit,
      }));
      setEditOpen(false);
    } catch (cause) {
      setEditError(cause instanceof ApiError || cause instanceof Error ? cause.message : copy.editFailed);
    } finally {
      setEditSubmitting(false);
    }
  }

  const derivedExpiryPreview = useMemo(
    () => calculateDerivedExpiryDate(editForm.purchase_date, editForm.billing_cycle),
    [editForm.purchase_date, editForm.billing_cycle],
  );
  const uninstallReady = uninstallReason.trim().length >= 8 && normalizeConfirmPhrase(uninstallConfirmPhrase) === uninstallRequiredPhrase;

  if (loading && clients.length === 0) {
    return <LoadingView title={copy.loadingTitle} description={copy.loadingDesc} />;
  }

  return (
    <div className="grid gap-6">
      <Card className="border-border/60 bg-card/70 shadow-sm backdrop-blur">
        <CardHeader className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <div className="text-sm font-medium text-primary">Clients</div>
            <CardTitle className="mt-2 text-3xl">{copy.pageTitle}</CardTitle>
            <CardDescription className="mt-2">{copy.pageDesc}</CardDescription>
          </div>
          <Button type="button" className="w-full sm:w-auto" onClick={() => setDialogOpen(true)}>
            <Plus className="h-4 w-4" />
            {copy.addNode}
          </Button>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <StatCard label={copy.totalNodes}>{total}</StatCard>
          <StatCard label={copy.filtered}>{filteredTotal}</StatCard>
          <StatCard label={copy.pageLabel} valueClassName="text-sm">{copy.pageSummary(page, totalPages, displayedClients.length, filteredTotal)}</StatCard>
          <StatCard label={copy.currentPanel} className="sm:col-span-2 lg:col-span-3" valueClassName="text-sm">
            {activeClient?.name || activeClient?.uuid || copy.noNodes}
          </StatCard>
        </CardContent>
      </Card>

      {error ? <AlertBanner variant="error">{error}</AlertBanner> : null}
      {!settings.allow_remote_exec ? (
        <AlertBanner variant="warning">{copy.uninstallDisabled}</AlertBanner>
      ) : null}

      <Card className="border-border/60 bg-card/70 shadow-sm backdrop-blur">
        <CardContent className="p-6">
          <label className="grid gap-2 text-sm font-medium text-foreground">
            <span className="flex items-center gap-2 text-muted-foreground">
              <Search className="h-4 w-4" />
              {copy.searchNode}
            </span>
            <input
              className="h-11 rounded-xl border border-input bg-background px-3 text-sm text-foreground outline-none ring-offset-background transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
              placeholder={copy.searchPlaceholder}
              value={searchTerm}
              onChange={(e) => {
                // 只更新本地 state，debounce effect 会在 300ms 后才触发请求 + setPage(1)
                // （review-P1 #29）。
                setSearchTerm(e.target.value);
              }}
            />
          </label>
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <Card className="border-border/60 bg-card/70 shadow-sm backdrop-blur">
          <CardHeader>
            <CardTitle className="text-xl">{copy.nodeList}</CardTitle>
            <CardDescription>{copy.nodeListDesc}</CardDescription>
          </CardHeader>
          <CardContent>
            <ResponsiveDataView
              breakpoint="md"
              mobile={(
                <div className="grid gap-3">
                  {displayedClients.map((client) => {
                    const active = activeClient?.uuid === client.uuid;
                    return (
                      <div
                        key={client.uuid}
                        role="button"
                        tabIndex={0}
                        className={active ? "rounded-2xl border border-primary/40 bg-primary/5 px-4 py-4 text-left" : "rounded-2xl border border-border/60 bg-background/70 px-4 py-4 text-left transition-colors hover:bg-secondary/20"}
                        onClick={() => setSelected(client)}
                        onKeyDown={(event) => {
                          if (event.key === "Enter" || event.key === " ") {
                            event.preventDefault();
                            setSelected(client);
                          }
                        }}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0 flex-1">
                            <div className="text-sm font-semibold text-foreground">{client.name || client.uuid}</div>
                            <div className="mt-1 text-xs text-muted-foreground">{client.uuid}</div>
                          </div>
                          <Badge variant="outline">{client.group || copy.ungrouped}</Badge>
                        </div>
                        <div className="mt-3 grid gap-2 text-xs text-muted-foreground">
                          <span>IP: {client.ipv4 || client.ipv6 || "—"}</span>
                          <span>{copy.colVersion}: {formatClientVersion(client.version)}</span>
                          <span>{copy.colBilling}: {client.price > 0 ? `${client.currency || "$"}${client.price.toFixed(2)} / ${formatBillingCycle(client.billing_cycle, t, lang)}` : copy.free}</span>
                        </div>
                        <div className="mt-4 grid gap-2">
                          <Button
                            variant="outline"
                            size="sm"
                            className="w-full"
                            type="button"
                            onClick={(event) => {
                              event.stopPropagation();
                              window.open(`/terminal?uuid=${client.uuid}`, "_blank", "noopener,noreferrer");
                            }}
                          >
                            <TerminalSquare className="h-4 w-4" />
                            {copy.terminal}
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            className="w-full"
                            type="button"
                            onClick={(event) => {
                              event.stopPropagation();
                              requestCopyInstallScript(client);
                            }}
                          >
                            <Copy className="h-4 w-4" />
                            {copy.installScript}
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            className="w-full"
                            type="button"
                            onClick={(event) => {
                              event.stopPropagation();
                              void handleCopyUninstallScript();
                            }}
                          >
                            <Copy className="h-4 w-4" />
                            {copy.uninstallScript}
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            className="w-full"
                            type="button"
                            disabled={!settings.allow_remote_exec}
                            onClick={(event) => {
                              event.stopPropagation();
                              openUninstallDialog(client);
                            }}
                          >
                            <Power className="h-4 w-4" />
                            {copy.uninstall}
                          </Button>
                          <div className="grid grid-cols-2 gap-2">
                            <Button
                              variant="outline"
                              size="sm"
                              type="button"
                              onClick={(event) => {
                                event.stopPropagation();
                                void handleRemoveRecord(client);
                              }}
                            >
                              <Trash2 className="h-4 w-4" />
                              {copy.remove}
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              type="button"
                              onClick={(event) => {
                                event.stopPropagation();
                                void openEditDialog(client);
                              }}
                            >
                              <Pencil className="h-4 w-4" />
                              {copy.editNode}
                            </Button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                  {displayedClients.length === 0 ? (
                    <EmptyState>{copy.noNodeData}</EmptyState>
                  ) : null}
                </div>
              )}
              desktop={(
                <div className="overflow-x-auto rounded-2xl border border-border/60">
                  <table className="min-w-[980px] w-full border-collapse text-sm">
                    <thead className="bg-secondary/40 text-left text-xs uppercase tracking-wide text-muted-foreground">
                      <tr>
                        <th className="px-4 py-3">{copy.colName}</th>
                        <th className="px-4 py-3">IP</th>
                        <th className="px-4 py-3">{copy.colVersion}</th>
                        <th className="px-4 py-3">{copy.colGroup}</th>
                        <th className="px-4 py-3">{copy.colRemark}</th>
                        <th className="px-4 py-3">{copy.colBilling}</th>
                        <th className="px-4 py-3">{copy.colAction}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {displayedClients.map((client) => (
                        <ClientRow
                          key={client.uuid}
                          client={client}
                          active={activeClient?.uuid === client.uuid}
                          onSelect={setSelected}
                          onCopyInstallScript={(item) => requestCopyInstallScript(item)}
                          onCopyUninstallScript={() => void handleCopyUninstallScript()}
                          onOpenUninstall={(item) => openUninstallDialog(item)}
                          onRemoveRecord={(item) => void handleRemoveRecord(item)}
                          onEdit={(item) => void openEditDialog(item)}
                          t={t}
                          lang={lang}
                          copy={copy}
                          uninstallDisabled={!settings.allow_remote_exec}
                        />
                      ))}
                      {displayedClients.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="px-4 py-12 text-center text-sm text-muted-foreground">
                            {copy.noNodeData}
                          </td>
                        </tr>
                      ) : null}
                    </tbody>
                  </table>
                </div>
              )}
            />
            <div className="mt-4 flex flex-col gap-3 border-t border-border/60 pt-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="text-sm text-muted-foreground">{copy.pageSummary(page, totalPages, displayedClients.length, filteredTotal)}</div>
              <div className="flex items-center gap-2">
                <Button type="button" variant="outline" size="sm" onClick={() => setPage((current) => Math.max(1, current - 1))} disabled={page <= 1 || loading}>
                  {copy.prevPage}
                </Button>
                <Button type="button" variant="outline" size="sm" onClick={() => setPage((current) => Math.min(totalPages, current + 1))} disabled={page >= totalPages || loading}>
                  {copy.nextPage}
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>

        <AdminClientDetailPanel
          activeClient={activeClient}
          copy={copy}
          formatBillingCycle={(days, translate) => formatBillingCycle(days, translate, lang)}
          formatDisplayDate={formatDisplayDate}
          t={t}
        />
      </div>

      <AdminClientCreateDialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        newName={newName}
        setNewName={setNewName}
        submitError={submitError}
        submitting={submitting}
        onSubmit={() => void handleCreate()}
        copy={copy}
      />

      {/* 编辑节点弹窗 */}
      <ResponsiveDialog open={editOpen} onClose={() => setEditOpen(false)} className="sm:max-w-4xl">
            <CardHeader className="flex flex-col gap-3 space-y-0 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <CardTitle className="text-xl">{copy.editNode}</CardTitle>
                <CardDescription className="mt-2">{copy.editNodeDesc}</CardDescription>
              </div>
              <Button variant="ghost" size="sm" type="button" className="w-full sm:w-auto" onClick={() => setEditOpen(false)}>
                {copy.close}
              </Button>
            </CardHeader>
            <CardContent className="grid max-h-[calc(92vh-7rem)] gap-5 overflow-y-auto px-4 pb-4 sm:px-6 sm:pb-6">
              <div className="max-h-[72vh] overflow-y-auto pr-1">
                <div className="grid gap-5 lg:grid-cols-[minmax(320px,1fr)_minmax(420px,1fr)]">
                  <div className="grid gap-5">
                    <FormSection title={copy.editBasics} description={copy.editBasicsDesc}>
                        <div className="grid gap-3">
                          <label className="grid gap-1.5 text-sm font-medium text-foreground">
                            <span className="text-muted-foreground">{copy.editName}</span>
                            <input
                              className="h-11 w-full min-w-0 rounded-xl border border-input bg-background px-3 text-sm text-foreground outline-none ring-offset-background transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                              value={editForm.name}
                              onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                            />
                          </label>
                          <label className="grid gap-1.5 text-sm font-medium text-foreground">
                            <span className="text-muted-foreground">{copy.editGroup}</span>
                            <input
                              className="h-11 w-full min-w-0 rounded-xl border border-input bg-background px-3 text-sm text-foreground outline-none ring-offset-background transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                              value={editForm.group}
                              onChange={(e) => setEditForm({ ...editForm, group: e.target.value })}
                            />
                          </label>
                        </div>
                      </FormSection>

                      <FormSection title={copy.editTrafficSection} description={copy.editTrafficSectionDesc}>
                        <div className="grid gap-3">
                          <div className="grid items-start gap-3 sm:grid-cols-[minmax(0,1fr)_120px]">
                            <label className="grid min-w-0 gap-1.5 text-sm font-medium text-foreground">
                              <span className="text-muted-foreground">{copy.editTrafficLimit}</span>
                              <input
                                type="text"
                                inputMode="decimal"
                                className="h-11 w-full min-w-0 rounded-xl border border-input bg-background px-3 text-sm text-foreground outline-none ring-offset-background transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                                value={editForm.traffic_limit}
                                onChange={(e) => {
                                  setEditError(null);
                                  setEditForm({ ...editForm, traffic_limit: e.target.value });
                                }}
                                onBlur={handleTrafficLimitBlur}
                                placeholder={copy.editTrafficLimitHelp}
                              />
                            </label>
                            <SelectField
                              label={copy.editTrafficLimitUnit}
                              value={editForm.traffic_limit_unit}
                              options={TRAFFIC_LIMIT_UNIT_OPTIONS}
                              onChange={(v) => {
                                setEditError(null);
                                setEditForm({ ...editForm, traffic_limit_unit: v as TrafficLimitUnit });
                              }}
                            />
                          </div>
                          <div className="text-xs leading-5 text-muted-foreground">{copy.editTrafficLimitExamples}</div>
                        </div>
                        <SelectField
                          label={copy.editTrafficLimitType}
                          value={editForm.traffic_limit_type}
                          options={trafficOptions}
                          onChange={(v) => setEditForm({ ...editForm, traffic_limit_type: v as typeof editForm.traffic_limit_type })}
                        />
                        <SelectField
                          label={copy.editTrafficResetType}
                          value={editForm.traffic_reset_type}
                          options={copy.trafficResetOptions}
                          onChange={(v) => setEditForm({ ...editForm, traffic_reset_type: v as typeof editForm.traffic_reset_type })}
                        />
                        {editForm.traffic_reset_type !== "none" ? (
                          <div className="text-xs leading-5 text-muted-foreground">
                            {editForm.traffic_reset_type === "month_start"
                              ? copy.resetMonthStart
                              : copy.resetPurchaseDay}
                          </div>
                        ) : null}
                      </FormSection>
                    </div>

                    <div className="grid gap-5">
                      <FormSection title={copy.editBillingSection} description={copy.editBillingSectionDesc}>
                      <div className="grid gap-3 sm:grid-cols-[160px_minmax(0,1fr)]">
                        <SelectField
                          label={copy.editCurrency}
                          value={editForm.currency}
                          options={currencyOptions}
                          onChange={(v) => setEditForm({ ...editForm, currency: v })}
                        />
                        <label className="grid gap-1.5 text-sm font-medium text-foreground">
                          <span className="text-muted-foreground">{copy.editPrice}</span>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            className="h-11 rounded-xl border border-input bg-background px-3 text-sm text-foreground outline-none ring-offset-background transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                            value={editForm.price}
                            onChange={(e) => setEditForm({ ...editForm, price: e.target.value })}
                            placeholder="0"
                          />
                        </label>
                      </div>

                      <div className="grid gap-3 lg:grid-cols-2">
                        <SelectField
                          label={copy.editBillingCycle}
                          value={String(editForm.billing_cycle)}
                          options={billingOptions.map((o) => ({ label: o.label, value: String(o.days) }))}
                          onChange={(v) => setEditForm({ ...editForm, billing_cycle: parseInt(v, 10) })}
                        />
                        <label className="grid gap-1.5 text-sm font-medium text-foreground">
                          <span className="text-muted-foreground">{copy.editPurchaseDate}</span>
                          <input
                            type="date"
                            className="h-11 rounded-xl border border-input bg-background px-3 text-sm text-foreground outline-none ring-offset-background transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                            value={editForm.purchase_date}
                            onChange={(e) => setEditForm({ ...editForm, purchase_date: e.target.value })}
                          />
                        </label>
                      </div>

                      <div className="rounded-2xl border border-border/60 bg-card/80 p-4">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <div className="text-[11px] uppercase tracking-[0.2em] text-muted-foreground">{copy.editDerivedExpiry}</div>
                            <div className="mt-2 text-sm font-semibold text-foreground">
                              {editForm.billing_cycle === -1
                                ? copy.editDerivedExpiryOneTime
                                : derivedExpiryPreview || copy.editDerivedExpiryEmpty}
                            </div>
                          </div>
                        </div>
                        <div className="mt-3 text-xs leading-5 text-muted-foreground">{copy.editPurchaseDateHelp}</div>
                      </div>
                    </FormSection>

                    <FormSection title={copy.editNotes} description={copy.editNotesDesc}>
                      <div className="grid gap-3 lg:grid-cols-2">
                        <label className="grid gap-1.5 text-sm font-medium text-foreground">
                          <span className="text-muted-foreground">{copy.editPrivateRemark}</span>
                          <textarea
                            className="min-h-[116px] rounded-xl border border-input bg-background px-3 py-2 text-sm text-foreground outline-none ring-offset-background transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                            value={editForm.remark}
                            onChange={(e) => setEditForm({ ...editForm, remark: e.target.value })}
                          />
                        </label>
                        <label className="grid gap-1.5 text-sm font-medium text-foreground">
                          <span className="text-muted-foreground">{copy.editPublicRemark}</span>
                          <textarea
                            className="min-h-[116px] rounded-xl border border-input bg-background px-3 py-2 text-sm text-foreground outline-none ring-offset-background transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                            value={editForm.public_remark}
                            onChange={(e) => setEditForm({ ...editForm, public_remark: e.target.value })}
                          />
                        </label>
                      </div>
                    </FormSection>
                  </div>
                </div>
              </div>

              {editError ? <AlertBanner variant="error">{editError}</AlertBanner> : null}

              <div className="flex flex-col gap-3 rounded-2xl border border-border/60 bg-background/75 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="text-xs text-muted-foreground">{copy.editActionsHint}</div>
                <div className="grid gap-2 sm:flex sm:justify-end">
                  <Button variant="outline" type="button" onClick={() => setEditOpen(false)} disabled={editSubmitting}>
                    {copy.cancel}
                  </Button>
                  <Button type="button" onClick={() => handleEdit()} disabled={editSubmitting}>
                    {editSubmitting ? copy.creating : copy.save}
                  </Button>
                </div>
              </div>
            </CardContent>
      </ResponsiveDialog>

      {/* 复制安装脚本确认弹窗：生成新脚本会重置节点 Token */}
      {installTarget ? (
        <ResponsiveDialog open onClose={closeInstallDialog} className="sm:max-w-2xl">
          <CardHeader className="flex flex-col gap-3 space-y-0 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <CardTitle className="text-xl">{copy.installConfirmDialog}</CardTitle>
              <CardDescription className="mt-2">
                {generatedInstall ? copy.installReadyDesc : copy.installConfirmDialogDesc}
              </CardDescription>
            </div>
            <Button variant="ghost" size="sm" type="button" className="w-full sm:w-auto" onClick={closeInstallDialog} disabled={installSubmitting}>
              {copy.close}
            </Button>
          </CardHeader>
          <CardContent className="grid gap-4">
            <div className="rounded-2xl border border-amber-500/20 bg-amber-500/10 p-4">
              <div className="text-[11px] uppercase tracking-[0.2em] text-amber-700 dark:text-amber-200">UUID</div>
              <div className="mt-2 break-all text-sm font-semibold text-foreground">{installTarget.uuid}</div>
              <div className="mt-1 text-xs text-muted-foreground">{installTarget.name || installTarget.uuid}</div>
            </div>

            {installError ? <AlertBanner variant="error">{installError}</AlertBanner> : null}
            {installStatus ? <AlertBanner variant="success">{installStatus}</AlertBanner> : null}

            {generatedInstall ? (
              <div className="grid gap-4">
                <label className="grid gap-2 text-sm font-medium text-muted-foreground">
                  <span>{copy.oneTimeToken}</span>
                  <input
                    className="h-11 w-full rounded-xl border border-input bg-background px-3 font-mono text-sm text-foreground"
                    readOnly
                    value={generatedInstall.token}
                  />
                </label>
                <Button
                  variant="outline"
                  type="button"
                  onClick={() => void handleCopyGeneratedInstall(generatedInstall.token, copy.tokenCopied, copy.tokenCopyFailed)}
                >
                  <Copy className="h-4 w-4" />
                  {copy.copyToken}
                </Button>

                <label className="grid gap-2 text-sm font-medium text-muted-foreground">
                  <span>{copy.installScript}</span>
                  <textarea
                    className="min-h-40 w-full resize-y rounded-xl border border-input bg-background px-3 py-3 font-mono text-xs leading-5 text-foreground"
                    readOnly
                    value={generatedInstall.script}
                  />
                </label>
                <div className="grid gap-2 sm:flex sm:justify-end">
                  <Button variant="outline" type="button" onClick={closeInstallDialog}>
                    {copy.close}
                  </Button>
                  <Button
                    type="button"
                    onClick={() => void handleCopyGeneratedInstall(generatedInstall.script, copy.scriptCopied, copy.scriptCopyFailed)}
                  >
                    <Copy className="h-4 w-4" />
                    {copy.copyInstallScript}
                  </Button>
                </div>
              </div>
            ) : (
              <div className="grid gap-2 sm:flex sm:justify-end">
                <Button variant="outline" type="button" onClick={closeInstallDialog} disabled={installSubmitting}>
                  {copy.cancel}
                </Button>
                <Button type="button" onClick={() => void handleConfirmInstallScript()} disabled={installSubmitting}>
                  {installSubmitting ? copy.creating : copy.installConfirmSubmit}
                </Button>
              </div>
            )}
          </CardContent>
        </ResponsiveDialog>
      ) : null}

      <AdminClientUninstallDialog
        uninstallTarget={uninstallTarget}
        uninstallSubmitting={uninstallSubmitting}
        uninstallReason={uninstallReason}
        setUninstallReason={setUninstallReason}
        uninstallConfirmPhrase={uninstallConfirmPhrase}
        setUninstallConfirmPhrase={setUninstallConfirmPhrase}
        uninstallRequiredPhrase={uninstallRequiredPhrase}
        uninstallError={uninstallError}
        uninstallReady={uninstallReady}
        allowRemoteExec={settings.allow_remote_exec}
        onClose={() => setUninstallTarget(null)}
        onSubmit={() => void handleSubmitUninstall()}
        copy={copy}
      />
    </div>
  );
}

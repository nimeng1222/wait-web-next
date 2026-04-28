import type { ReactNode } from "react";
import { useEffect, useMemo, useState } from "react";
import { Copy, Pencil, Plus, Power, Search, TerminalSquare, Trash2 } from "lucide-react";

import { ApiError } from "@/shared/utils/http";
import { Badge } from "@/shared/ui/Badge";
import { Button } from "@/shared/ui/Button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/Card";
import { LoadingView } from "@/shared/ui/LoadingView";
import { ResponsiveDataView } from "@/shared/ui/ResponsiveDataView";
import { ResponsiveDialog } from "@/shared/ui/ResponsiveDialog";
import { useLang } from "@/shared/i18n/LangProvider";
import { useSiteSettings } from "@/domains/settings/hooks/useSiteSettings";
import { AdminClientCreateDialog } from "./AdminClientCreateDialog";
import { AdminClientDetailPanel } from "./AdminClientDetailPanel";
import { AdminClientUninstallDialog } from "./AdminClientUninstallDialog";
import { useAdminClients } from "../hooks/useAdminClients";
import type { AdminClient } from "../types";

function formatBillingCycle(days: number, lang: "zh" | "en"): string {
  if (days === -1) return lang === "zh" ? "一次性" : "One-time";
  if (days >= 27 && days <= 32) return lang === "zh" ? "月付" : "Monthly";
  if (days >= 87 && days <= 95) return lang === "zh" ? "季付" : "Quarterly";
  if (days >= 175 && days <= 185) return lang === "zh" ? "半年付" : "Semiannual";
  if (days >= 360 && days <= 370) return lang === "zh" ? "年付" : "Yearly";
  if (days >= 720 && days <= 750) return lang === "zh" ? "两年付" : "2-year";
  if (days >= 1080 && days <= 1150) return lang === "zh" ? "三年付" : "3-year";
  if (days >= 1800 && days <= 1850) return lang === "zh" ? "五年付" : "5-year";
  if (days > 0) return lang === "zh" ? `${days} 天` : `${days} days`;
  return lang === "zh" ? "未知" : "Unknown";
}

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

function formatDisplayDate(value: string | null | undefined, lang: "zh" | "en") {
  if (!value) return "—";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    const dateOnly = formatDateInputValue(value);
    return dateOnly || "—";
  }
  return parsed.toLocaleDateString(lang === "zh" ? "zh-CN" : "en-US", {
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

type BillingCycleOption = { label: string; days: number };

const BILLING_OPTIONS_ZH: BillingCycleOption[] = [
  { label: "一次性", days: -1 },
  { label: "月付（30天）", days: 30 },
  { label: "季付（90天）", days: 90 },
  { label: "半年付（180天）", days: 180 },
  { label: "年付（365天）", days: 365 },
  { label: "两年付（730天）", days: 730 },
  { label: "三年付（1095天）", days: 1095 },
  { label: "五年付（1825天）", days: 1825 },
];

const BILLING_OPTIONS_EN: BillingCycleOption[] = [
  { label: "One-time", days: -1 },
  { label: "Monthly (30d)", days: 30 },
  { label: "Quarterly (90d)", days: 90 },
  { label: "Semiannual (180d)", days: 180 },
  { label: "Yearly (365d)", days: 365 },
  { label: "2-year (730d)", days: 730 },
  { label: "3-year (1095d)", days: 1095 },
  { label: "5-year (1825d)", days: 1825 },
];

const CURRENCY_OPTIONS_ZH = [
  { label: "美元（$）", value: "$" },
  { label: "人民币（¥）", value: "¥" },
  { label: "欧元（€）", value: "€" },
  { label: "英镑（£）", value: "£" },
  { label: "日元（¥）", value: "JPY" },
  { label: "港元（HKD）", value: "HKD" },
  { label: "韩元（₩）", value: "KRW" },
  { label: "新台币（TWD）", value: "TWD" },
  { label: "新加坡元（SGD）", value: "SGD" },
  { label: "澳元（AUD）", value: "AUD" },
  { label: "加元（CAD）", value: "CAD" },
  { label: "瑞士法郎（CHF）", value: "CHF" },
];

const CURRENCY_OPTIONS_EN = [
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

const TRAFFIC_TYPE_ZH = [
  { label: "总和（上下行合计）", value: "sum" },
  { label: "仅下行流量", value: "down" },
  { label: "仅上行流量", value: "up" },
  { label: "取最大值", value: "max" },
  { label: "取最小值", value: "min" },
];

const TRAFFIC_TYPE_EN = [
  { label: "Total (up + down)", value: "sum" },
  { label: "Download only", value: "down" },
  { label: "Upload only", value: "up" },
  { label: "Max of both", value: "max" },
  { label: "Min of both", value: "min" },
];

const TRAFFIC_RESET_TYPE_ZH = [
  { label: "不重置（累计）", value: "none" },
  { label: "每月初重置（1号）", value: "month_start" },
  { label: "按账单日重置", value: "purchase_day" },
];

const TRAFFIC_RESET_TYPE_EN = [
  { label: "No reset (cumulative)", value: "none" },
  { label: "Reset on 1st of month", value: "month_start" },
  { label: "Reset on billing day", value: "purchase_day" },
];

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

async function copyText(text: string) {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.setAttribute("readonly", "true");
  textarea.style.position = "fixed";
  textarea.style.opacity = "0";
  document.body.appendChild(textarea);
  textarea.select();
  document.execCommand("copy");
  document.body.removeChild(textarea);
}

function buildInstallScript(token: string) {
  const endpoint = window.location.origin;
  return `curl -fsSL https://raw.githubusercontent.com/nimeng1222/wait-release/main/install-agent.sh -o install.sh && chmod +x install.sh && sudo ./install.sh --endpoint "${endpoint}" --token "${token}"`;
}

function buildUninstallScript() {
  return "curl -fsSL https://raw.githubusercontent.com/nimeng1222/wait-release/main/install-agent.sh -o install.sh && chmod +x install.sh && sudo ./install.sh --uninstall";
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
  lang,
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
  lang: "zh" | "en";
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
          ? `${client.currency || "$"}${client.price.toFixed(2)} / ${formatBillingCycle(client.billing_cycle, lang)}`
          : lang === "zh" ? "免费" : "Free"}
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
            {lang === "zh" ? "终端" : "Terminal"}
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
            {lang === "zh" ? "安装脚本" : "Install script"}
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
            {lang === "zh" ? "卸载脚本" : "Uninstall script"}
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
            {lang === "zh" ? "卸载" : "Uninstall"}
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
            {lang === "zh" ? "删除记录" : "Remove"}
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
  const { lang } = useLang();
  const { settings } = useSiteSettings();
  const pageSize = 50;
  const [searchTerm, setSearchTerm] = useState("");
  const [page, setPage] = useState(1);
  const { clients, filteredTotal, total, loading, error, create, remove, forceRemove, edit, getToken } = useAdminClients({
    page,
    limit: pageSize,
    keyword: searchTerm,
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

  const billingOptions = lang === "zh" ? BILLING_OPTIONS_ZH : BILLING_OPTIONS_EN;
  const currencyOptions = lang === "zh" ? CURRENCY_OPTIONS_ZH : CURRENCY_OPTIONS_EN;
  const trafficOptions = lang === "zh" ? TRAFFIC_TYPE_ZH : TRAFFIC_TYPE_EN;
  const uninstallRequiredPhrase = "EXECUTE HIGH RISK";

  const copy = lang === "zh"
    ? {
        createFailed: "创建节点失败",
        tokenMissing: "未获取到 token",
        scriptCopied: "一键安装脚本已复制",
        scriptCopyFailed: "复制安装脚本失败",
        uninstallScriptCopied: "一键卸载脚本已复制",
        uninstallScriptCopyFailed: "复制卸载脚本失败",
        uninstallFailed: "卸载节点失败",
        uninstallDisabled: "远程执行已关闭，当前不能发起远程卸载。",
        uninstallDialog: "远程卸载节点",
        uninstallDialogDesc: "该操作会在目标节点上执行卸载脚本。节点记录不会自动删除，若需要移除列表记录，请单独执行“删除记录”。",
        uninstallReasonLabel: "卸载原因",
        uninstallReasonPlaceholder: "填写变更单、维护窗口或处置原因，至少 8 个字符。",
        uninstallConfirmLabel: "确认短语",
        uninstallConfirmPlaceholder: "输入上方显示的确认短语",
        uninstallConfirmHint: `请输入确认短语：${uninstallRequiredPhrase}`,
        uninstallSubmit: "发起卸载",
        uninstallSubmitting: "提交中...",
        uninstallSuccess: "已创建远程卸载任务",
        removeFailed: "删除节点记录失败",
        removeConfirm: (name: string) => `确认仅删除节点记录 "${name}" 吗？这不会向节点发送卸载命令。`,
        loadingTitle: "正在加载节点管理",
        loadingDesc: "正在读取节点列表与筛选数据。",
        pageTitle: "节点管理",
        pageDesc: "查看节点列表、搜索、新增、删除、一键安装脚本复制和基础详情。",
        addNode: "新增节点",
        totalNodes: "节点总数",
        filtered: "筛选结果",
        pageLabel: "当前页",
        pageSummary: (currentPage: number, totalPages: number, currentCount: number, currentTotal: number) => `第 ${currentPage} / ${totalPages} 页 · 当前 ${currentCount} 条，共 ${currentTotal} 条`,
        prevPage: "上一页",
        nextPage: "下一页",
        currentPanel: "当前详情面板",
        noNodes: "暂无节点",
        searchNode: "搜索节点",
        searchPlaceholder: "按名称、UUID、IP、分组或备注搜索",
        nodeList: "节点列表",
        nodeListDesc: "左侧保留真实列表和操作，右侧聚合基础硬件与网络信息。",
        colName: "名称",
        colVersion: "版本",
        colGroup: "分组",
        colRemark: "备注",
        colBilling: "账单",
        colAction: "操作",
        noNodeData: "暂无节点数据",
        nodeDetail: "节点详情",
        nodeDetailDesc: "点击表格行查看节点概览与当前基础信息。",
        os: "系统",
        arch: "架构",
        virtualization: "虚拟化",
        memory: "内存",
        disk: "磁盘",
        publicRemark: "公开备注",
        purchaseDate: "购买日期",
        expiryDate: "到期时间",
        billingStatus: "账单状态",
        ungrouped: "未分组",
        free: "免费",
        noDetail: "暂无详情",
        addNodeDialog: "新增节点",
        addNodeDialogDesc: "名称可选；留空时后端会自动生成。",
        close: "关闭",
        nodeName: "节点名称",
        cancel: "取消",
        creating: "保存中...",
        createNode: "创建节点",
        // edit
        editNode: "编辑节点",
        editNodeDesc: "将基础信息、账单和流量设置拆分展示，减少长表单的拥挤感。",
        editBasics: "基础信息",
        editBasicsDesc: "先维护名称和分组，便于列表检索和展示。",
        editNotes: "节点备注",
        editNotesDesc: "备注信息放在最下方，避免和账单、流量设置互相挤压。",
        editBillingSection: "账单设置",
        editBillingSectionDesc: "购买日期和账单周期会一起决定新的到期时间。",
        editTrafficSection: "流量设置",
        editTrafficSectionDesc: "只在需要提醒或限额时填写，不设置则默认无限制。",
        editActionsHint: "保存后会自动刷新节点列表和详情。",
        editName: "节点名称",
        editGroup: "分组",
        editPrivateRemark: "私有备注",
        editPublicRemark: "公开备注",
        editPrice: "价格",
        editCurrency: "货币单位",
        editBillingCycle: "账单周期",
        editPurchaseDate: "购买日期",
        editPurchaseDateHelp: "保存时会按购买日期和账单周期自动推算到期时间；一次性节点不会自动推算。",
        editDerivedExpiry: "自动推算到期时间",
        editDerivedExpiryEmpty: "填写购买日期后会显示新的到期时间。",
        editDerivedExpiryOneTime: "一次性节点不会根据购买日期自动推算到期时间。",
        editTrafficLimit: "月流量阈值",
        editTrafficLimitUnit: "单位",
        editTrafficLimitHelp: "留空或 0 表示不限制",
        editTrafficLimitExamples: "支持输入 100gb、2tb；纯数字按右侧单位换算。",
        editTrafficLimitType: "流量统计方式",
        editTrafficResetType: "流量重置周期",
        editTrafficLimitInvalid: "请输入合法的流量阈值，例如 100gb、2tb 或纯数字。",
        editFailed: "更新节点失败",
        save: "保存",
      }
    : {
        createFailed: "Failed to create node",
        tokenMissing: "Token not found",
        scriptCopied: "Install script copied",
        scriptCopyFailed: "Failed to copy install script",
        uninstallScriptCopied: "Uninstall script copied",
        uninstallScriptCopyFailed: "Failed to copy uninstall script",
        uninstallFailed: "Failed to uninstall node",
        uninstallDisabled: "Remote execution is disabled, so remote uninstall is unavailable.",
        uninstallDialog: "Remote Uninstall",
        uninstallDialogDesc: "This runs the uninstall script on the target node. The node record is kept; use Remove to delete only the stored record.",
        uninstallReasonLabel: "Uninstall reason",
        uninstallReasonPlaceholder: "Provide the maintenance ticket or cleanup reason, at least 8 characters.",
        uninstallConfirmLabel: "Confirmation phrase",
        uninstallConfirmPlaceholder: "Type the confirmation phrase shown above",
        uninstallConfirmHint: `Required confirmation phrase: ${uninstallRequiredPhrase}`,
        uninstallSubmit: "Schedule uninstall",
        uninstallSubmitting: "Submitting...",
        uninstallSuccess: "Remote uninstall task created",
        removeFailed: "Failed to remove node record",
        removeConfirm: (name: string) => `Remove stored record for "${name}" only? This does not send an uninstall command.`,
        loadingTitle: "Loading node management",
        loadingDesc: "Fetching node list and filters.",
        pageTitle: "Node management",
        pageDesc: "Browse, search, create, delete, and copy one-click install scripts.",
        addNode: "Add node",
        totalNodes: "Total nodes",
        filtered: "Filtered",
        pageLabel: "Page",
        pageSummary: (currentPage: number, totalPages: number, currentCount: number, currentTotal: number) => `Page ${currentPage} / ${totalPages} · ${currentCount} shown · ${currentTotal} total`,
        prevPage: "Previous",
        nextPage: "Next",
        currentPanel: "Current panel",
        noNodes: "No nodes",
        searchNode: "Search nodes",
        searchPlaceholder: "Search by name, UUID, IP, group, or remark",
        nodeList: "Node list",
        nodeListDesc: "List and actions on the left, hardware/network summary on the right.",
        colName: "Name",
        colVersion: "Version",
        colGroup: "Group",
        colRemark: "Remark",
        colBilling: "Billing",
        colAction: "Action",
        noNodeData: "No node data",
        nodeDetail: "Node detail",
        nodeDetailDesc: "Click a row to view current node details.",
        os: "OS",
        arch: "Architecture",
        virtualization: "Virtualization",
        memory: "Memory",
        disk: "Disk",
        publicRemark: "Public remark",
        purchaseDate: "Purchase date",
        expiryDate: "Expiry date",
        billingStatus: "Billing status",
        ungrouped: "Ungrouped",
        free: "Free",
        noDetail: "No details",
        addNodeDialog: "Add node",
        addNodeDialogDesc: "Name is optional; backend can auto-generate one.",
        close: "Close",
        nodeName: "Node name",
        cancel: "Cancel",
        creating: "Saving...",
        createNode: "Create node",
        // edit
        editNode: "Edit node",
        editNodeDesc: "Split node metadata, billing, and traffic into clearer sections.",
        editBasics: "Basics",
        editBasicsDesc: "Keep the searchable identity fields together.",
        editNotes: "Notes",
        editNotesDesc: "Notes stay at the bottom so billing and traffic settings have more room above.",
        editBillingSection: "Billing",
        editBillingSectionDesc: "Purchase date and billing cycle together determine the next expiry.",
        editTrafficSection: "Traffic",
        editTrafficSectionDesc: "Only fill this in when you actually want a quota or reminder.",
        editActionsHint: "Saving refreshes the node list and detail panel.",
        editName: "Node name",
        editGroup: "Group",
        editPrivateRemark: "Private remark",
        editPublicRemark: "Public remark",
        editPrice: "Price",
        editCurrency: "Currency",
        editBillingCycle: "Billing cycle",
        editPurchaseDate: "Purchase date",
        editPurchaseDateHelp: "Saving recalculates expiry from the purchase date and billing cycle. One-time nodes are not recalculated automatically.",
        editDerivedExpiry: "Derived expiry",
        editDerivedExpiryEmpty: "Fill in a purchase date to preview the new expiry.",
        editDerivedExpiryOneTime: "One-time nodes are not recalculated from purchase date.",
        editTrafficLimit: "Monthly traffic limit",
        editTrafficLimitUnit: "Unit",
        editTrafficLimitHelp: "Empty or 0 = unlimited",
        editTrafficLimitExamples: "Supports values like 100gb or 2tb. Plain numbers use the selected unit.",
        editTrafficLimitType: "Traffic accounting",
        editTrafficResetType: "Traffic reset cycle",
        editTrafficLimitInvalid: "Enter a valid traffic limit, such as 100gb, 2tb, or a plain number.",
        editFailed: "Failed to update node",
        save: "Save",
      };

  const displayedClients = useMemo(() => [...clients].sort((a, b) => a.weight - b.weight), [clients]);
  const totalPages = Math.max(1, Math.ceil(filteredTotal / pageSize));
  const activeClient = selected ?? displayedClients[0] ?? null;

  useEffect(() => {
    if (page > totalPages) {
      setPage(totalPages);
    }
  }, [page, totalPages]);

  useEffect(() => {
    if (displayedClients.length === 0) {
      setSelected(null);
      return;
    }
    if (!selected || !displayedClients.some((client) => client.uuid === selected.uuid)) {
      setSelected(displayedClients[0]);
    }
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

  async function handleCopyInstallScript(client: AdminClient) {
    try {
      const token = await getToken(client.uuid);
      if (!token) throw new Error(copy.tokenMissing);
      await copyText(buildInstallScript(token));
      window.alert(copy.scriptCopied);
    } catch {
      window.alert(copy.scriptCopyFailed);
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
          <div className="rounded-2xl border border-border/60 bg-background/70 p-4">
            <div className="text-xs uppercase tracking-wide text-muted-foreground">{copy.totalNodes}</div>
            <div className="mt-2 text-2xl font-semibold text-foreground">{total}</div>
          </div>
          <div className="rounded-2xl border border-border/60 bg-background/70 p-4">
            <div className="text-xs uppercase tracking-wide text-muted-foreground">{copy.filtered}</div>
            <div className="mt-2 text-2xl font-semibold text-foreground">{filteredTotal}</div>
          </div>
          <div className="rounded-2xl border border-border/60 bg-background/70 p-4">
            <div className="text-xs uppercase tracking-wide text-muted-foreground">{copy.pageLabel}</div>
            <div className="mt-2 text-sm font-semibold text-foreground">{copy.pageSummary(page, totalPages, displayedClients.length, filteredTotal)}</div>
          </div>
          <div className="rounded-2xl border border-border/60 bg-background/70 p-4 sm:col-span-2 lg:col-span-3">
            <div className="text-xs uppercase tracking-wide text-muted-foreground">{copy.currentPanel}</div>
            <div className="mt-2 text-sm font-semibold text-foreground">
              {activeClient?.name || activeClient?.uuid || copy.noNodes}
            </div>
          </div>
        </CardContent>
      </Card>

      {error ? (
        <div className="rounded-2xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">{error}</div>
      ) : null}
      {!settings.allow_remote_exec ? (
        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-700 dark:text-amber-300">
          {copy.uninstallDisabled}
        </div>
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
                setSearchTerm(e.target.value);
                setPage(1);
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
                          <span>{copy.colBilling}: {client.price > 0 ? `${client.currency || "$"}${client.price.toFixed(2)} / ${formatBillingCycle(client.billing_cycle, lang)}` : copy.free}</span>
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
                            {lang === "zh" ? "终端" : "Terminal"}
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            className="w-full"
                            type="button"
                            onClick={(event) => {
                              event.stopPropagation();
                              void handleCopyInstallScript(client);
                            }}
                          >
                            <Copy className="h-4 w-4" />
                            {lang === "zh" ? "安装脚本" : "Install script"}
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
                            {lang === "zh" ? "卸载脚本" : "Uninstall script"}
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
                            {lang === "zh" ? "卸载" : "Uninstall"}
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
                              {lang === "zh" ? "删除记录" : "Remove"}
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
                    <div className="rounded-2xl border border-dashed border-border/60 px-4 py-12 text-center text-sm text-muted-foreground">
                      {copy.noNodeData}
                    </div>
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
                          onCopyInstallScript={(item) => void handleCopyInstallScript(item)}
                          onCopyUninstallScript={() => void handleCopyUninstallScript()}
                          onOpenUninstall={(item) => openUninstallDialog(item)}
                          onRemoveRecord={(item) => void handleRemoveRecord(item)}
                          onEdit={(item) => void openEditDialog(item)}
                          lang={lang}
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
          lang={lang}
          copy={copy}
          formatBillingCycle={formatBillingCycle}
          formatDisplayDate={formatDisplayDate}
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
                          options={lang === "zh" ? TRAFFIC_RESET_TYPE_ZH : TRAFFIC_RESET_TYPE_EN}
                          onChange={(v) => setEditForm({ ...editForm, traffic_reset_type: v as typeof editForm.traffic_reset_type })}
                        />
                        {editForm.traffic_reset_type !== "none" ? (
                          <div className="text-xs leading-5 text-muted-foreground">
                            {editForm.traffic_reset_type === "month_start"
                              ? (lang === "zh" ? "每月 1 号重置流量统计周期。" : "Resets the traffic accounting period on the 1st of each month.")
                              : (lang === "zh" ? "按购买日期对应的日数每月重置，需配合购买日期使用。" : "Resets monthly on the purchase day; requires a valid purchase date.")}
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

              {editError ? (
                <div className="rounded-2xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">{editError}</div>
              ) : null}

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

import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Bell, Send } from "lucide-react";

import { ApiError } from "@/shared/utils/http";
import { Badge } from "@/shared/ui/Badge";
import { Button } from "@/shared/ui/Button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/Card";
import { LoadingView } from "@/shared/ui/LoadingView";
import { useLang } from "@/shared/i18n/LangProvider";
import { useSiteSettings } from "../hooks/useSiteSettings";
import {
  fetchMessageSenderConfig,
  fetchMessageSenderDefinitions,
  saveMessageSenderConfig,
  sendNotificationTestMessage,
} from "../api";
import type { MessageSenderFieldDefinition } from "../api";
import type { SiteSettings } from "../types";

function parseOptions(input: string) {
  return input
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

function buildInitialValues(fields: MessageSenderFieldDefinition[], source: Record<string, unknown>) {
  const next: Record<string, string> = {};

  for (const field of fields) {
    const current = source[field.name];
    next[field.name] = typeof current === "string" ? current : field.default || "";
  }

  return next;
}

function Field({ label, children, help }: { label: string; children: React.ReactNode; help?: string }) {
  return (
    <label className="grid gap-2 text-sm">
      <span className="font-medium text-muted-foreground">{label}</span>
      {children}
      {help ? <span className="text-sm text-muted-foreground">{help}</span> : null}
    </label>
  );
}

function ToggleRow({ checked, label, onChange }: { checked: boolean; label: string; onChange: (checked: boolean) => void }) {
  return (
    <label className="flex items-center justify-between gap-4 rounded-2xl border border-border/60 bg-background/70 px-4 py-3 text-sm">
      <span className="font-medium text-foreground">{label}</span>
      <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} className="h-4 w-4" />
    </label>
  );
}

export function NotificationSettingsPage() {
  const { lang } = useLang();
  const copy = lang === "zh" ? {
    loadingTitle: "正在加载通知设置",
    loadingDescription: "正在读取通知模板与消息通道配置。",
    sectionTitle: "通知设置",
    sectionSubtitle: "管理通知总开关、模板、消息通道和测试发送。",
    headerEn: "Notification Settings",
    coreEn: "Notification Core",
    senderEn: "Message Sender",
    totalSwitch: "通知总开关",
    messageChannel: "消息通道",
    expiryNotification: "到期通知",
    enabled: "已启用",
    disabled: "未启用",
    coreTitle: "通知总配置",
    coreDescription: "控制通知总开关、模板、登录提醒与到期提醒基础参数。",
    enableNotification: "启用通知",
    enableExpiryNotification: "启用到期通知",
    enableLoginNotification: "启用登录通知",
    leadDaysLabel: "提前通知天数",
    trafficThresholdLabel: "流量告警阈值（%）",
    templateLabel: "通知模板",
    saving: "保存中...",
    saveTemplate: "保存通知模板",
    saveFailed: "保存通知设置失败",
    channelTitle: "消息通道",
    channelDescription: "动态读取字段定义，保存当前消息发送器配置。",
    currentChannel: "当前通道",
    loadingChannelConfig: "正在加载消息通道配置。",
    saveChannelConfig: "保存消息通道配置",
    sending: "发送中...",
    sendTestMessage: "发送测试消息",
    testMessageSent: "测试消息已发送",
    sendTestFailed: "发送测试消息失败",
    saveChannelFailed: "保存通知通道配置失败",
    loadChannelListFailed: "加载消息通道列表失败",
    loadChannelConfigFailed: "加载消息通道配置失败",
    fillField: (name: string) => `请填写 ${name}`,
    savedAs: (name: string) => `${name} 通知配置已保存`,
    none: "无",
    rulesLink: "通知规则页",
    rulesDescription: "更细的离线、负载和通用通知规则可在",
    rulesDescriptionSuffix: "查看与调整。",
  } : {
    loadingTitle: "Loading Notification Settings",
    loadingDescription: "Reading notification template and message sender configuration.",
    sectionTitle: "Notification Settings",
    sectionSubtitle: "Manage notification toggles, templates, message senders, and test sending.",
    headerEn: "Notification Settings",
    coreEn: "Notification Core",
    senderEn: "Message Sender",
    totalSwitch: "Notification Toggle",
    messageChannel: "Message Sender",
    expiryNotification: "Expiry Notification",
    enabled: "Enabled",
    disabled: "Disabled",
    coreTitle: "Notification Core",
    coreDescription: "Control notification toggles, templates, login alerts, and expiry reminder settings.",
    enableNotification: "Enable Notifications",
    enableExpiryNotification: "Enable Expiry Notifications",
    enableLoginNotification: "Enable Login Notifications",
    leadDaysLabel: "Advance Notice Days",
    trafficThresholdLabel: "Traffic Alert Threshold (%)",
    templateLabel: "Notification Template",
    saving: "Saving...",
    saveTemplate: "Save Notification Template",
    saveFailed: "Failed to save notification settings",
    channelTitle: "Message Sender",
    channelDescription: "Dynamically read field definitions and save the current message sender configuration.",
    currentChannel: "Current Sender",
    loadingChannelConfig: "Loading message sender configuration.",
    saveChannelConfig: "Save Message Sender Config",
    sending: "Sending...",
    sendTestMessage: "Send Test Message",
    testMessageSent: "Test message sent",
    sendTestFailed: "Failed to send test message",
    saveChannelFailed: "Failed to save message sender configuration",
    loadChannelListFailed: "Failed to load message sender list",
    loadChannelConfigFailed: "Failed to load message sender configuration",
    fillField: (name: string) => `Please fill in ${name}`,
    savedAs: (name: string) => `${name} sender config saved`,
    none: "none",
    rulesLink: "Notification Rules",
    rulesDescription: "More granular offline, load, and general notification rules can be viewed and adjusted on the",
    rulesDescriptionSuffix: "page.",
  };
  const { settings, loading, error, saving, save } = useSiteSettings();
  const [template, setTemplate] = useState("");
  const [messageDefs, setMessageDefs] = useState<Record<string, MessageSenderFieldDefinition[]>>({});
  const [messageList, setMessageList] = useState<string[]>([]);
  const [currentMessageSender, setCurrentMessageSender] = useState("");
  const [messageValues, setMessageValues] = useState<Record<string, string>>({});
  const [messageLoading, setMessageLoading] = useState(false);
  const [messageSaving, setMessageSaving] = useState(false);
  const [testingMessage, setTestingMessage] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [actionState, setActionState] = useState<string | null>(null);

  useEffect(() => {
    setTemplate(settings.notification_template || "");
  }, [settings.notification_template]);

  useEffect(() => {
    let cancelled = false;

    if (loading) {
      return undefined;
    }

    setMessageLoading(true);
    setSubmitError(null);

    void fetchMessageSenderDefinitions()
      .then((definitions) => {
        if (cancelled) {
          return;
        }

        setMessageDefs(definitions);
        const senders = Object.keys(definitions);
        setMessageList(senders);
        const preferred = settings.notification_method && senders.includes(settings.notification_method) ? settings.notification_method : senders[0] || "";
        setCurrentMessageSender(preferred);
      })
      .catch((cause) => {
        if (!cancelled) {
          setSubmitError(cause instanceof Error ? cause.message : copy.loadChannelListFailed);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setMessageLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [copy.loadChannelListFailed, loading, settings.notification_method]);

  useEffect(() => {
    let cancelled = false;

    if (!currentMessageSender) {
      return undefined;
    }

    const fields = messageDefs[currentMessageSender] || [];
    setMessageLoading(true);
    setSubmitError(null);

    void fetchMessageSenderConfig(currentMessageSender)
      .then((config) => {
        if (cancelled) {
          return;
        }

        let parsed: Record<string, unknown> = {};
        try {
          parsed = config.addition ? (JSON.parse(config.addition) as Record<string, unknown>) : {};
        } catch {
          parsed = {};
        }
        setMessageValues(buildInitialValues(fields, parsed));
      })
      .catch((cause) => {
        if (cancelled) {
          return;
        }

        const message = cause instanceof ApiError || cause instanceof Error ? cause.message : copy.loadChannelConfigFailed;
        if (/Provider not found/i.test(message)) {
          setMessageValues(buildInitialValues(fields, {}));
          setSubmitError(null);
        } else {
          setSubmitError(message);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setMessageLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [copy.loadChannelConfigFailed, currentMessageSender, messageDefs]);

  const currentFields = useMemo(() => messageDefs[currentMessageSender] || [], [currentMessageSender, messageDefs]);

  async function handleSave(input: Partial<SiteSettings>, fallback = copy.saveFailed) {
    setSubmitError(null);
    setActionState(null);

    try {
      await save(input);
    } catch (cause) {
      setSubmitError(cause instanceof ApiError || cause instanceof Error ? cause.message : fallback);
    }
  }

  async function handleTemplateSave() {
    await handleSave({ notification_template: template });
  }

  async function handleMessageSenderSave() {
    setSubmitError(null);
    setActionState(null);

    for (const field of currentFields) {
      const value = messageValues[field.name] ?? "";
      if (field.required && !String(value).trim()) {
        setSubmitError(copy.fillField(field.name));
        return;
      }
    }

    setMessageSaving(true);

    try {
      await saveMessageSenderConfig({
        name: currentMessageSender,
        addition: JSON.stringify(messageValues),
      });
      setActionState(copy.savedAs(currentMessageSender));
    } catch (cause) {
      setSubmitError(cause instanceof ApiError || cause instanceof Error ? cause.message : copy.saveChannelFailed);
    } finally {
      setMessageSaving(false);
    }
  }

  async function handleSendTestMessage() {
    setTestingMessage(true);
    setSubmitError(null);
    setActionState(null);

    try {
      await sendNotificationTestMessage();
      setActionState(copy.testMessageSent);
    } catch (cause) {
      setSubmitError(cause instanceof ApiError || cause instanceof Error ? cause.message : copy.sendTestFailed);
    } finally {
      setTestingMessage(false);
    }
  }

  if (loading) {
    return <LoadingView title={copy.loadingTitle} description={copy.loadingDescription} />;
  }

  return (
    <div className="grid gap-6">
      <Card className="border-border/60 bg-card/70 shadow-sm backdrop-blur">
        <CardHeader>
          <div className="text-sm font-medium text-primary">{copy.headerEn}</div>
          <CardTitle className="mt-2 text-3xl">{copy.sectionTitle}</CardTitle>
          <CardDescription className="mt-2">{copy.sectionSubtitle}</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div className="rounded-2xl border border-border/60 bg-background/70 p-4">
            <div className="text-xs uppercase tracking-wide text-muted-foreground">{copy.totalSwitch}</div>
            <div className="mt-2"><Badge variant={settings.notification_enabled ? "default" : "outline"}>{settings.notification_enabled ? copy.enabled : copy.disabled}</Badge></div>
          </div>
          <div className="rounded-2xl border border-border/60 bg-background/70 p-4">
            <div className="text-xs uppercase tracking-wide text-muted-foreground">{copy.messageChannel}</div>
            <div className="mt-2 text-sm font-semibold text-foreground">{settings.notification_method || copy.none}</div>
          </div>
          <div className="rounded-2xl border border-border/60 bg-background/70 p-4 sm:col-span-2 lg:col-span-1">
            <div className="text-xs uppercase tracking-wide text-muted-foreground">{copy.expiryNotification}</div>
            <div className="mt-2"><Badge variant={settings.expire_notification_enabled ? "default" : "outline"}>{settings.expire_notification_enabled ? copy.enabled : copy.disabled}</Badge></div>
          </div>
        </CardContent>
      </Card>

      {error ? <div className="rounded-2xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">{error}</div> : null}
      {submitError ? <div className="rounded-2xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">{submitError}</div> : null}
      {actionState ? <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-600 dark:text-emerald-400">{actionState}</div> : null}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="border-border/60 bg-card/70 shadow-sm backdrop-blur">
          <CardHeader>
            <div className="flex items-center gap-2 text-sm font-medium text-primary">
              <Bell className="h-4 w-4" />
              {copy.coreEn}
            </div>
            <CardTitle className="text-xl">{copy.coreTitle}</CardTitle>
            <CardDescription>{copy.coreDescription}</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4">
            <ToggleRow checked={settings.notification_enabled} label={copy.enableNotification} onChange={(checked) => void handleSave({ notification_enabled: checked })} />
            <ToggleRow checked={settings.expire_notification_enabled} label={copy.enableExpiryNotification} onChange={(checked) => void handleSave({ expire_notification_enabled: checked })} />
            <ToggleRow checked={settings.login_notification} label={copy.enableLoginNotification} onChange={(checked) => void handleSave({ login_notification: checked })} />
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={copy.leadDaysLabel}>
                <input
                  className="h-11 rounded-xl border border-input bg-background px-3 text-sm text-foreground outline-none ring-offset-background transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                  value={String(settings.expire_notification_lead_days ?? 7)}
                  onChange={(event) => {
                    const value = Number.parseInt(event.target.value, 10);
                    if (!Number.isNaN(value)) {
                      void handleSave({ expire_notification_lead_days: value });
                    }
                  }}
                />
              </Field>
              <Field label={copy.trafficThresholdLabel}>
                <input
                  className="h-11 rounded-xl border border-input bg-background px-3 text-sm text-foreground outline-none ring-offset-background transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                  value={String(settings.traffic_limit_percentage ?? 80)}
                  onChange={(event) => {
                    const value = Number.parseFloat(event.target.value);
                    if (!Number.isNaN(value)) {
                      void handleSave({ traffic_limit_percentage: value });
                    }
                  }}
                />
              </Field>
            </div>
            <Field label={copy.templateLabel}>
              <textarea className="min-h-40 rounded-xl border border-input bg-background px-3 py-3 text-sm text-foreground outline-none ring-offset-background transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2" value={template} onChange={(event) => setTemplate(event.target.value)} />
            </Field>
            <div className="grid gap-2 sm:flex sm:justify-end">
              <Button type="button" disabled={saving} onClick={() => void handleTemplateSave()}>{saving ? copy.saving : copy.saveTemplate}</Button>
            </div>
          </CardContent>
        </Card>

        <Card className="border-border/60 bg-card/70 shadow-sm backdrop-blur">
          <CardHeader>
            <div className="flex items-center gap-2 text-sm font-medium text-primary">
              <Send className="h-4 w-4" />
              {copy.senderEn}
            </div>
            <CardTitle className="text-xl">{copy.channelTitle}</CardTitle>
            <CardDescription>{copy.channelDescription}</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4">
            <Field label={copy.currentChannel}>
              <select
                className="h-11 rounded-xl border border-input bg-background px-3 text-sm text-foreground outline-none ring-offset-background transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                value={currentMessageSender}
                onChange={(event) => {
                  const nextSender = event.target.value;
                  setCurrentMessageSender(nextSender);
                  void handleSave({ notification_method: nextSender });
                }}
                disabled={messageLoading || messageList.length === 0}
              >
                {messageList.map((sender) => (
                  <option key={sender} value={sender}>{sender}</option>
                ))}
              </select>
            </Field>

            {messageLoading ? <div className="text-sm text-muted-foreground">{copy.loadingChannelConfig}</div> : null}

            {currentFields.length ? (
              <div className="grid gap-4 md:grid-cols-2">
                {currentFields.map((field) => {
                  const options = parseOptions(field.options);
                  const value = messageValues[field.name] ?? "";
                  const label = field.required ? `${field.name} *` : field.name;

                  if (field.type === "option" && options.length) {
                    return (
                      <Field key={field.name} label={label} help={field.help}>
                        <select
                          className="h-11 rounded-xl border border-input bg-background px-3 text-sm text-foreground outline-none ring-offset-background transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                          value={value}
                          onChange={(event) => setMessageValues((current) => ({ ...current, [field.name]: event.target.value }))}
                        >
                          {options.map((option) => (
                            <option key={option} value={option}>{option}</option>
                          ))}
                        </select>
                      </Field>
                    );
                  }

                  if (field.type === "richtext") {
                    return (
                      <Field key={field.name} label={label} help={field.help}>
                        <textarea
                          className="min-h-36 rounded-xl border border-input bg-background px-3 py-3 text-sm text-foreground outline-none ring-offset-background transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                          value={value}
                          onChange={(event) => setMessageValues((current) => ({ ...current, [field.name]: event.target.value }))}
                        />
                      </Field>
                    );
                  }

                  const isSecret = /secret|token|key|password/i.test(field.name);

                  return (
                    <Field key={field.name} label={label} help={field.help}>
                      <input
                        className="h-11 rounded-xl border border-input bg-background px-3 text-sm text-foreground outline-none ring-offset-background transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                        type={isSecret ? "password" : "text"}
                        value={value}
                        onChange={(event) => setMessageValues((current) => ({ ...current, [field.name]: event.target.value }))}
                      />
                    </Field>
                  );
                })}
              </div>
            ) : null}

            <div className="grid gap-2 sm:flex sm:flex-wrap sm:justify-end">
              <Button type="button" disabled={messageSaving || !currentMessageSender} onClick={() => void handleMessageSenderSave()}>{messageSaving ? copy.saving : copy.saveChannelConfig}</Button>
              <Button variant="outline" type="button" disabled={testingMessage} onClick={() => void handleSendTestMessage()}>{testingMessage ? copy.sending : copy.sendTestMessage}</Button>
            </div>

            <div className="text-sm text-muted-foreground">
              {copy.rulesDescription} <Link to="/admin/notification/general" className="text-primary underline-offset-4 hover:underline">{copy.rulesLink}</Link> {copy.rulesDescriptionSuffix}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

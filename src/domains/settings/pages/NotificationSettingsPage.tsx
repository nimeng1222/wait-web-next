import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router";
import { Bell, Send } from "lucide-react";

import { ApiError } from "@/shared/utils/http";
import { Badge } from "@/shared/ui/Badge";
import { Button } from "@/shared/ui/Button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/Card";
import { AlertBanner } from "@/shared/ui/AlertBanner";
import { LoadingView } from "@/shared/ui/LoadingView";
import { StatCard } from "@/shared/ui/StatCard";
import { useLang } from "@/shared/i18n/LangProvider";
import { deferEffectTask } from "@/shared/utils/deferredEffect";
import { useSiteSettings } from "../hooks/useSiteSettings";
import {
  fetchMessageSenderConfig,
  fetchMessageSenderDefinitions,
  saveMessageSenderConfig,
  sendNotificationTestMessage,
} from "../api";
import type { MessageSenderFieldDefinition } from "../api";
import type { SiteSettings } from "../types";

// 服务端对敏感字段返回的掩码哨兵：回传它代表"该字段未修改"。
const MASKED_SECRET_VALUE = "__masked__";

function parseOptions(input: string) {
  return input
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

// 掩码字段渲染为空输入框（避免把哨兵当明文展示），未修改时保存会原样回传哨兵。
function buildInitialValues(fields: MessageSenderFieldDefinition[], source: Record<string, unknown>) {
  const next: Record<string, string> = {};

  for (const field of fields) {
    const current = source[field.name];
    next[field.name] = typeof current === "string" && current !== MASKED_SECRET_VALUE ? current : field.default || "";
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

function NotificationThresholdFields({
  invalidMessage,
  leadDays,
  leadDaysLabel,
  onInvalid,
  onSave,
  saveLabel,
  saving,
  savingLabel,
  trafficThreshold,
  trafficThresholdLabel,
}: {
  invalidMessage: string;
  leadDays: number;
  leadDaysLabel: string;
  onInvalid: (message: string) => void;
  onSave: (input: Pick<SiteSettings, "expire_notification_lead_days" | "traffic_limit_percentage">) => Promise<void>;
  saveLabel: string;
  saving: boolean;
  savingLabel: string;
  trafficThreshold: number;
  trafficThresholdLabel: string;
}) {
  const [leadDaysDraft, setLeadDaysDraft] = useState(() => String(leadDays));
  const [trafficThresholdDraft, setTrafficThresholdDraft] = useState(() => String(trafficThreshold));

  async function saveThresholds() {
    const nextLeadDays = Number(leadDaysDraft.trim());
    const nextTrafficThreshold = Number(trafficThresholdDraft.trim());
    if (
      !leadDaysDraft.trim() ||
      !trafficThresholdDraft.trim() ||
      !Number.isInteger(nextLeadDays) ||
      nextLeadDays < 0 ||
      !Number.isFinite(nextTrafficThreshold) ||
      nextTrafficThreshold < 0 ||
      nextTrafficThreshold > 100
    ) {
      onInvalid(invalidMessage);
      return;
    }

    await onSave({
      expire_notification_lead_days: nextLeadDays,
      traffic_limit_percentage: nextTrafficThreshold,
    });
  }

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label={leadDaysLabel}>
        <input
          type="number"
          min="0"
          step="1"
          className="h-11 rounded-xl border border-input bg-background px-3 text-sm text-foreground outline-none ring-offset-background transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          disabled={saving}
          value={leadDaysDraft}
          onChange={(event) => setLeadDaysDraft(event.target.value)}
        />
      </Field>
      <Field label={trafficThresholdLabel}>
        <input
          type="number"
          min="0"
          max="100"
          step="0.1"
          className="h-11 rounded-xl border border-input bg-background px-3 text-sm text-foreground outline-none ring-offset-background transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          disabled={saving}
          value={trafficThresholdDraft}
          onChange={(event) => setTrafficThresholdDraft(event.target.value)}
        />
      </Field>
      <div className="sm:col-span-2 sm:flex sm:justify-end">
        <Button type="button" variant="outline" disabled={saving} onClick={() => void saveThresholds()}>
          {saving ? savingLabel : saveLabel}
        </Button>
      </div>
    </div>
  );
}

export function NotificationSettingsPage() {
  const { t } = useLang();
  const copy = {
    loadingTitle: t("notificationSettings.loadingTitle"),
    loadingDescription: t("notificationSettings.loadingDescription"),
    sectionTitle: t("notificationSettings.sectionTitle"),
    sectionSubtitle: t("notificationSettings.sectionSubtitle"),
    headerEn: t("notificationSettings.headerEn"),
    coreEn: t("notificationSettings.coreEn"),
    senderEn: t("notificationSettings.senderEn"),
    totalSwitch: t("notificationSettings.totalSwitch"),
    messageChannel: t("notificationSettings.messageChannel"),
    expiryNotification: t("notificationSettings.expiryNotification"),
    enabled: t("notificationSettings.enabled"),
    disabled: t("notificationSettings.disabled"),
    coreTitle: t("notificationSettings.coreTitle"),
    coreDescription: t("notificationSettings.coreDescription"),
    enableNotification: t("notificationSettings.enableNotification"),
    enableExpiryNotification: t("notificationSettings.enableExpiryNotification"),
    enableLoginNotification: t("notificationSettings.enableLoginNotification"),
    leadDaysLabel: t("notificationSettings.leadDaysLabel"),
    trafficThresholdLabel: t("notificationSettings.trafficThresholdLabel"),
    saveThresholds: t("notificationSettings.saveThresholds"),
    invalidThresholds: t("notificationSettings.invalidThresholds"),
    templateLabel: t("notificationSettings.templateLabel"),
    saving: t("notificationSettings.saving"),
    saveTemplate: t("notificationSettings.saveTemplate"),
    saveFailed: t("notificationSettings.saveFailed"),
    channelTitle: t("notificationSettings.channelTitle"),
    channelDescription: t("notificationSettings.channelDescription"),
    currentChannel: t("notificationSettings.currentChannel"),
    loadingChannelConfig: t("notificationSettings.loadingChannelConfig"),
    saveChannelConfig: t("notificationSettings.saveChannelConfig"),
    sending: t("notificationSettings.sending"),
    sendTestMessage: t("notificationSettings.sendTestMessage"),
    testMessageSent: t("notificationSettings.testMessageSent"),
    sendTestFailed: t("notificationSettings.sendTestFailed"),
    saveChannelFailed: t("notificationSettings.saveChannelFailed"),
    loadChannelListFailed: t("notificationSettings.loadChannelListFailed"),
    loadChannelConfigFailed: t("notificationSettings.loadChannelConfigFailed"),
    none: t("notificationSettings.none"),
    fillField: (name: string) => t("notificationSettings.fillField").replace("{name}", name),
    savedAs: (name: string) => t("notificationSettings.savedAs").replace("{name}", name),
    secretUnchanged: t("notificationSettings.secretUnchanged"),
    channelsLink: t("notificationSettings.channelsLink"),
    channelsDescription: t("notificationSettings.channelsDescription"),
    offlineLink: t("notificationSettings.offlineLink"),
    loadLink: t("notificationSettings.loadLink"),
    rulesLinksLabel: t("notificationSettings.rulesLinksLabel"),
  };
  const { settings, loading, error, saving, save } = useSiteSettings();
  const [template, setTemplate] = useState("");
  const [messageDefs, setMessageDefs] = useState<Record<string, MessageSenderFieldDefinition[]>>({});
  const [messageList, setMessageList] = useState<string[]>([]);
  const [currentMessageSender, setCurrentMessageSender] = useState("");
  const [messageValues, setMessageValues] = useState<Record<string, string>>({});
  const [messageOriginals, setMessageOriginals] = useState<Record<string, unknown>>({});
  const [maskedFields, setMaskedFields] = useState<string[]>([]);
  const [messageLoading, setMessageLoading] = useState(false);
  const [messageSaving, setMessageSaving] = useState(false);
  const [testingMessage, setTestingMessage] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [actionState, setActionState] = useState<string | null>(null);

  useEffect(() => {
    return deferEffectTask(() => setTemplate(settings.notification_template || ""));
  }, [settings.notification_template]);

  useEffect(() => {
    let cancelled = false;

    if (loading) {
      return undefined;
    }

    return deferEffectTask(() => {
      setMessageLoading(true);
      setSubmitError(null);

      void fetchMessageSenderDefinitions()
        .then((definitions) => {
          if (cancelled) return;
          setMessageDefs(definitions);
          const senders = Object.keys(definitions);
          setMessageList(senders);
          const preferred = settings.notification_method && senders.includes(settings.notification_method) ? settings.notification_method : senders[0] || "";
          setCurrentMessageSender(preferred);
        })
        .catch((cause) => {
          if (!cancelled) setSubmitError(cause instanceof Error ? cause.message : copy.loadChannelListFailed);
        })
        .finally(() => {
          if (!cancelled) setMessageLoading(false);
        });

      return () => { cancelled = true; };
    });
  }, [copy.loadChannelListFailed, loading, settings.notification_method]);

  useEffect(() => {
    let cancelled = false;

    if (!currentMessageSender) {
      return undefined;
    }

    const fields = messageDefs[currentMessageSender] || [];
    return deferEffectTask(() => {
      setMessageLoading(true);
      setSubmitError(null);

      void fetchMessageSenderConfig(currentMessageSender)
      .then((config) => {
        if (cancelled) {
          return;
        }

        // 声明时不给初值：两条分支都必然赋值，多余的初值会被 no-useless-assignment 命中。
        let parsed: Record<string, unknown>;
        try {
          parsed = config.addition ? (JSON.parse(config.addition) as Record<string, unknown>) : {};
        } catch {
          parsed = {};
        }
        setMessageValues(buildInitialValues(fields, parsed));
        setMessageOriginals(parsed);
        // 以服务端的凭据元数据为准：覆盖 webhook url / headers 这类名称不像
        // 密钥的字段（R3）。
        setMaskedFields(Array.isArray(config.masked_fields) ? config.masked_fields : []);
      })
      .catch((cause) => {
        if (cancelled) {
          return;
        }

        const message = cause instanceof ApiError || cause instanceof Error ? cause.message : copy.loadChannelConfigFailed;
        // review-2026-12-10 W-M4: always clear prior provider fields if fetching the newly selected provider fails.
        setMessageValues(buildInitialValues(fields, {}));
        setMessageOriginals({});
        setMaskedFields([]);
        if (/Provider not found/i.test(message)) {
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

      return () => { cancelled = true; };
    });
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
      // 已保存的敏感凭据（掩码、留空）视为满足必填：留空即保留旧值。
      if (field.required && messageOriginals[field.name] === MASKED_SECRET_VALUE) {
        continue;
      }
      if (field.required && !String(value).trim()) {
        setSubmitError(copy.fillField(field.name));
        return;
      }
    }

    setMessageSaving(true);

    try {
      // 未修改的敏感字段回传掩码哨兵，服务端据此保留库中旧值。
      const addition: Record<string, string> = {};
      for (const field of currentFields) {
        const value = messageValues[field.name] ?? "";
        const original = messageOriginals[field.name];
        if (value === "" && original === MASKED_SECRET_VALUE) {
          addition[field.name] = MASKED_SECRET_VALUE;
          continue;
        }
        addition[field.name] = value;
      }
      await saveMessageSenderConfig({
        name: currentMessageSender,
        addition: JSON.stringify(addition),
      });
      // review-2026-11-30 P1-13: clear saved plaintext secrets from DOM/React state and mark originals as masked.
      const nextOriginals: Record<string, unknown> = { ...messageOriginals };
      const nextValues: Record<string, string> = { ...messageValues };
      for (const field of currentFields) {
        const isSecret =
          maskedFields.includes(field.name) ||
          messageOriginals[field.name] === MASKED_SECRET_VALUE ||
          /secret|token|key|password/i.test(field.name);
        const savedValue = addition[field.name] ?? "";
        if (isSecret && savedValue !== "") {
          nextOriginals[field.name] = MASKED_SECRET_VALUE;
          nextValues[field.name] = "";
        } else {
          nextOriginals[field.name] = savedValue;
          nextValues[field.name] = savedValue;
        }
      }
      setMessageOriginals(nextOriginals);
      setMessageValues(nextValues);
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
          <StatCard label={copy.totalSwitch}>
            <Badge variant={settings.notification_enabled ? "default" : "outline"}>{settings.notification_enabled ? copy.enabled : copy.disabled}</Badge>
          </StatCard>
          <StatCard label={copy.messageChannel} valueClassName="text-sm">{settings.notification_method || copy.none}</StatCard>
          <StatCard label={copy.expiryNotification} className="sm:col-span-2 lg:col-span-1">
            <Badge variant={settings.expire_notification_enabled ? "default" : "outline"}>{settings.expire_notification_enabled ? copy.enabled : copy.disabled}</Badge>
          </StatCard>
        </CardContent>
      </Card>

      {error ? <AlertBanner variant="error">{error}</AlertBanner> : null}
      {submitError ? <AlertBanner variant="error">{submitError}</AlertBanner> : null}
      {actionState ? <AlertBanner variant="success">{actionState}</AlertBanner> : null}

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
            <NotificationThresholdFields
              key={`${settings.expire_notification_lead_days}:${settings.traffic_limit_percentage}`}
              invalidMessage={copy.invalidThresholds}
              leadDays={settings.expire_notification_lead_days ?? 7}
              leadDaysLabel={copy.leadDaysLabel}
              onInvalid={(message) => {
                setSubmitError(message);
                setActionState(null);
              }}
              onSave={(input) => handleSave(input)}
              saveLabel={copy.saveThresholds}
              saving={saving}
              savingLabel={copy.saving}
              trafficThreshold={settings.traffic_limit_percentage ?? 80}
              trafficThresholdLabel={copy.trafficThresholdLabel}
            />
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

                  const masked = messageOriginals[field.name] === MASKED_SECRET_VALUE;
                  const isSecret = maskedFields.includes(field.name) || masked || /secret|token|key|password/i.test(field.name);

                  if (field.type === "richtext") {
                    return (
                      <Field key={field.name} label={label} help={field.help}>
                        <textarea
                          className="min-h-36 rounded-xl border border-input bg-background px-3 py-3 text-sm text-foreground outline-none ring-offset-background transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                          value={value}
                          placeholder={masked ? copy.secretUnchanged : undefined}
                          onChange={(event) => setMessageValues((current) => ({ ...current, [field.name]: event.target.value }))}
                        />
                      </Field>
                    );
                  }

                  return (
                    <Field key={field.name} label={label} help={field.help}>
                      <input
                        className="h-11 rounded-xl border border-input bg-background px-3 text-sm text-foreground outline-none ring-offset-background transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                        type={isSecret ? "password" : "text"}
                        autoComplete={isSecret ? "new-password" : undefined}
                        value={value}
                        placeholder={masked && isSecret ? copy.secretUnchanged : undefined}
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
              {copy.channelsDescription} <Link to="/admin/notification/channels" className="text-primary underline-offset-4 hover:underline">{copy.channelsLink}</Link>
            </div>
            {/* review-2026-11-30 P2-22: direct links to offline & load notification rules */}
            <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
              <span>{copy.rulesLinksLabel}</span>
              <Link to="/admin/notification/offline" className="text-primary underline-offset-4 hover:underline">{copy.offlineLink}</Link>
              <Link to="/admin/notification/load" className="text-primary underline-offset-4 hover:underline">{copy.loadLink}</Link>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

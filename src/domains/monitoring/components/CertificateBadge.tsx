import { useLang } from "@/shared/i18n/LangProvider";
import { Badge } from "@/shared/ui/Badge";
import { cn } from "@/shared/utils/cn";
import { certificateBadgeClass, type CertificateState } from "./certificateStatus";

/**
 * Shows the remaining days and the absolute expiry date of a probe's leaf
 * certificate, coloured by how close the expiry is. Renders nothing when the probe
 * cannot observe a certificate, so TCP/DNS/plain-HTTP checks keep their old layout.
 */
export function CertificateBadge({ state }: { state: CertificateState }) {
  const { t, lang } = useLang();
  if (!state.endsAt || state.tier === "unknown") return null;
  const label = state.expired
    ? t("monitoring.certExpired")
    : t("monitoring.certDaysRemaining", { days: String(state.daysRemaining ?? 0) });
  return (
    <Badge className={cn("gap-1.5 font-semibold", certificateBadgeClass(state.tier))}>
      <span>{label}</span>
      <span className="font-normal opacity-75">
        {t("monitoring.certExpiresAt", { date: new Date(state.endsAt).toLocaleDateString(lang) })}
      </span>
    </Badge>
  );
}

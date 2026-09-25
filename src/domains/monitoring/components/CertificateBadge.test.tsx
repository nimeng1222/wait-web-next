import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { CertificateBadge } from "./CertificateBadge";
import { certificateState } from "./certificateStatus";

vi.mock("@/shared/i18n/LangProvider", () => ({
  useLang: () => ({
    lang: "en",
    t: (key: string, params?: Record<string, string>) => {
      if (key === "monitoring.certDaysRemaining") return `${params?.days} day(s) left`;
      if (key === "monitoring.certExpiresAt") return `expires ${params?.date}`;
      return key;
    },
  }),
}));

const NOW = Date.parse("2026-09-21T12:00:00Z");

function expectedDate(endsAt: string) {
  return new Date(endsAt).toLocaleDateString("en");
}

describe("CertificateBadge", () => {
  it("shows the remaining days and the absolute expiry date", () => {
    const endsAt = "2026-11-03T12:00:00Z";
    render(<CertificateBadge state={certificateState(endsAt, 14, NOW)} />);
    expect(screen.getByText("43 day(s) left")).toBeInTheDocument();
    expect(screen.getByText(`expires ${expectedDate(endsAt)}`)).toBeInTheDocument();
  });

  it("uses the warning colour once the expiry enters the warn window", () => {
    render(<CertificateBadge state={certificateState("2026-09-25T12:00:00Z", 14, NOW)} />);
    const badge = screen.getByText("4 day(s) left").closest("div");
    expect(badge?.className).toContain("amber");
  });

  it("uses the healthy colour for a certificate outside the warn window", () => {
    render(<CertificateBadge state={certificateState("2026-11-03T12:00:00Z", 14, NOW)} />);
    expect(screen.getByText("43 day(s) left").closest("div")?.className).toContain("emerald");
  });

  it("keeps the day count grammatical for zero, one and many days", () => {
    render(<CertificateBadge state={{ endsAt: "2026-11-03T12:00:00Z", daysRemaining: 0, expired: false, tier: "expiring" }} />);
    render(<CertificateBadge state={certificateState("2026-09-22T00:00:00Z", 14, NOW)} />);
    render(<CertificateBadge state={certificateState("2026-09-23T12:00:00Z", 14, NOW)} />);
    expect(screen.getByText("0 day(s) left")).toBeInTheDocument();
    expect(screen.getByText("1 day(s) left")).toBeInTheDocument();
    expect(screen.getByText("2 day(s) left")).toBeInTheDocument();
    expect(screen.queryByText(/1 days/)).not.toBeInTheDocument();
  });

  it("labels an expired certificate and marks it as an error", () => {
    const endsAt = "2026-09-01T12:00:00Z";
    render(<CertificateBadge state={certificateState(endsAt, 14, NOW)} />);
    expect(screen.getByText("monitoring.certExpired")).toBeInTheDocument();
    expect(screen.getByText("monitoring.certExpired").closest("div")?.className).toContain("rose");
    expect(screen.getByText(`expires ${expectedDate(endsAt)}`)).toBeInTheDocument();
  });

  it("renders nothing when the probe cannot observe a certificate", () => {
    const { container } = render(<CertificateBadge state={certificateState(null, 14, NOW)} />);
    expect(container).toBeEmptyDOMElement();
  });
});

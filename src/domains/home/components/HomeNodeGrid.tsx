import { memo, useEffect, useMemo, useState } from "react";
import type { LiveData, NodeBasicInfo } from "../types";
import { HomeNodeCard } from "./HomeNodeCard";
import { useLang } from "@/shared/i18n/LangProvider";
import { EmptyState } from "@/shared/ui/EmptyState";
import { getRatesWithCache, normalizeCurrency, type RateMap } from "@/shared/utils/fxRate";
import { deferEffectTask } from "@/shared/utils/deferredEffect";

type HomeNodeGridProps = {
  nodes: NodeBasicInfo[];
  liveData: LiveData;
  allowExternalRates?: boolean;
};

const defaultRates: RateMap = { CNY: 1 };

export function HomeNodeGridComponent({ nodes, liveData, allowExternalRates = false }: HomeNodeGridProps) {
  const { t } = useLang();
  const onlineSet = useMemo(() => new Set(liveData.online), [liveData.online]);
  const [rates, setRates] = useState<RateMap>(defaultRates);
  const needsFxRates = useMemo(
    () => nodes.some((node) => normalizeCurrency(node.currency || "$") !== "CNY"),
    [nodes],
  );

  useEffect(() => {
    if (!needsFxRates || !allowExternalRates) {
      return deferEffectTask(() => setRates(defaultRates));
    }

    let cancelled = false;

    return deferEffectTask(() => {
      void getRatesWithCache(allowExternalRates).then((payload) => {
        if (!cancelled && payload?.rates) setRates(payload.rates);
      });
      return () => { cancelled = true; };
    });
  }, [needsFxRates, allowExternalRates]);

  if (nodes.length === 0) {
    return <EmptyState>{t("home.grid.empty")}</EmptyState>;
  }

  return (
    <section className="grid gap-3.5 [grid-template-columns:repeat(auto-fill,minmax(min(330px,100%),1fr))]">
      {nodes.map((node) => (
        <HomeNodeCard
          key={node.uuid}
          basic={node}
          live={liveData.data[node.uuid]}
          online={onlineSet.has(node.uuid)}
          rates={rates}
        />
      ))}
    </section>
  );
}

export const HomeNodeGrid = memo(HomeNodeGridComponent);
HomeNodeGrid.displayName = "HomeNodeGrid";

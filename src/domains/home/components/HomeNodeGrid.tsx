import { useEffect, useMemo, useState } from "react";
import type { LiveData, NodeBasicInfo } from "../types";
import { HomeNodeCard } from "./HomeNodeCard";
import { useLang } from "@/shared/i18n/LangProvider";
import { getRatesWithCache, normalizeCurrency, type RateMap } from "@/shared/utils/fxRate";

type HomeNodeGridProps = {
  nodes: NodeBasicInfo[];
  liveData: LiveData;
};

const defaultRates: RateMap = { CNY: 1 };

export function HomeNodeGrid({ nodes, liveData }: HomeNodeGridProps) {
  const { lang } = useLang();
  const onlineSet = new Set(liveData.online);
  const [rates, setRates] = useState<RateMap>(defaultRates);
  const needsFxRates = useMemo(
    () => nodes.some((node) => normalizeCurrency(node.currency || "$") !== "CNY"),
    [nodes],
  );

  useEffect(() => {
    if (!needsFxRates) {
      setRates(defaultRates);
      return;
    }

    let cancelled = false;

    void getRatesWithCache().then((payload) => {
      if (!cancelled && payload?.rates) {
        setRates(payload.rates);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [needsFxRates]);

  if (nodes.length === 0) {
    return <section className="empty-card">{lang === "zh" ? "暂无节点数据" : "No node data"}</section>;
  }

  return (
    <section className="flex flex-wrap gap-3">
      {nodes.map((node) => (
        <div key={node.uuid} className="w-full max-w-[370px] flex-none">
          <HomeNodeCard
            basic={node}
            live={liveData.data[node.uuid]}
            online={onlineSet.has(node.uuid)}
            rates={rates}
          />
        </div>
      ))}
    </section>
  );
}

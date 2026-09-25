export type ChartPoint = {
  time: number;
  label: string;
  /** null creates a break in the line — missing samples must not connect. */
  value: number | null;
};

export type ChartSeries = {
  name: string;
  color: string;
  points: ChartPoint[];
};

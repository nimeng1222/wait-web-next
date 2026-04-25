export type Subscription = {
  id: number;
  subscription_name: string;
  plan_name: string;
  price: number;
  billing_cycle: number;
  currency: string;
  auto_renewal: boolean;
  next_renewal_at: string;
  created_at: string;
  updated_at: string;
};

export type CurrencyStat = {
  currency: string;
  total_price: number;
  monthly_cost: number;
  yearly_cost: number;
  count: number;
};

export type SubscriptionStats = {
  total_count: number;
  expiring_soon: Subscription[];
  expired: Subscription[];
  expiring_count: number;
  expired_count: number;
  currency_stats: CurrencyStat[];
};

export type SubscriptionFormData = {
  subscription_name: string;
  plan_name: string;
  price: string;
  billing_cycle: string;
  currency: string;
  auto_renewal: boolean;
  next_renewal_at: string;
};

export const emptySubscriptionForm: SubscriptionFormData = {
  subscription_name: "",
  plan_name: "",
  price: "",
  billing_cycle: "30",
  currency: "$",
  auto_renewal: false,
  next_renewal_at: "",
};

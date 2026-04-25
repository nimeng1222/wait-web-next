export type AccountSession = {
  username: string;
  logged_in: boolean;
  uuid?: string;
  sso_id?: string;
  sso_type?: string;
  "2fa_enabled"?: boolean;
};

export type BindRedirectPayload = {
  redirect: string;
};

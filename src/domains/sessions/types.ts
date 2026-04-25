export type SessionRecord = {
  uuid: string;
  session: string;
  user_agent: string;
  ip: string;
  login_method: string;
  latest_online: string;
  latest_ip: string;
  latest_user_agent: string;
  expires: string;
  created_at: string;
};

export type SessionsPayload = {
  status: string;
  current: string;
  data: SessionRecord[];
};

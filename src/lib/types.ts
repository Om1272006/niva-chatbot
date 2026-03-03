export type Message = {
  id: string;
  role: "user" | "assistant";
  content: string;
  model?: string;
  modelLabel?: string;
  modelColor?: string;
  is_best?: boolean;
  response_time_ms?: number;
  responses?: ModelResponse[];
};

export type ModelResponse = {
  model: string;
  label: string;
  color: string;
  content: string;
  response_time_ms: number;
  is_best?: boolean;
};

export type Conversation = {
  id: string;
  title: string;
  session_id: string;
  created_at: string;
  updated_at: string;
};

export const getSessionId = (): string => {
  let id = localStorage.getItem("niva_session_id");
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem("niva_session_id", id);
  }
  return id;
};

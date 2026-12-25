import {
  EntitlementController,
  type Entitlement,
} from "../entitlements/controller";
import type { Input, Quota, Reply } from "./types";
import type {
  RealtimeInput,
  RealtimeReply,
  RealtimeQuota,
} from "./realtime-types";
export interface TokenStore {
  get(): Promise<string | null>;
  set(token: string): Promise<void>;
}
export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    public quota?: Quota | RealtimeQuota,
    public retryAfter?: number,
  ) {
    super(code);
  }
}
export class AnalysisConfigurationError extends Error {}
/** 端末登録は同時に一度だけ。401でも権利とひも付くトークンを勝手に作り直さない。 */
export class AnalysisClient {
  private token: Promise<string> | undefined;
  readonly access: EntitlementController;
  constructor(
    private base: string,
    private store: TokenStore,
    private http: typeof fetch = (url, init) => fetch(url, init),
    allowDevelopment = false,
  ) {
    this.access = new EntitlementController(this, allowDevelopment);
  }
  entitlements = (): Promise<Entitlement> => this.request("/v1/entitlements");
  redeem = (code: string): Promise<Entitlement> =>
    this.request("/v1/invitations/redeem", "POST", { code });
  private async requirePaid() {
    if (!(await this.access.refresh()).paid)
      throw new ApiError(403, "paid_required");
  }
  private async request(
    path: string,
    method = "GET",
    body?: object,
    auth = true,
  ): Promise<any> {
    if (!this.base)
      throw new AnalysisConfigurationError("解析サーバーの接続先が未設定です");
    if (
      !/^https:\/\//.test(this.base) &&
      !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(this.base)
    )
      throw new AnalysisConfigurationError("解析の接続先はHTTPSにしてください");
    const token = auth ? await this.getToken() : null;
    const controller = new AbortController();
    const abort = () => controller.abort();
    let timer = setTimeout(abort, 15000);
    try {
      const response = await this.http(this.base + path, {
        method,
        signal: controller.signal,
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(body ? { "Content-Type": "application/json" } : {}),
        },
        ...(body
          ? {
              body: JSON.stringify(body),
            }
          : {}),
      });
      let data;
      const jobs = path.startsWith("/v1/jobs");
      const stream =
        jobs && typeof TextDecoder === "function" ? response.body : null;
      if (stream) {
        // 旧精密の完了応答などは全件を返す。全体の所要時間ではなく無通信の時間を測る。
        const reader = stream.getReader();
        const decoder = new TextDecoder();
        let text = "";
        try {
          for (;;) {
            clearTimeout(timer);
            timer = setTimeout(abort, 15000);
            const { value, done } = await reader.read();
            if (done) break;
            text += decoder.decode(value, { stream: true });
          }
        } finally {
          reader.releaseLock();
        }
        data = JSON.parse(text + decoder.decode());
      } else {
        if (jobs) {
          // 本文を逐次読めないfetchでは、全件の受信に長めの上限を使う。
          clearTimeout(timer);
          timer = setTimeout(abort, 60000);
        }
        data = await response.json();
      }
      if (!response.ok)
        throw new ApiError(
          response.status,
          data.error || "server_error",
          data.quota,
          retryAfterSeconds(response.headers.get("Retry-After")),
        );
      return data;
    } finally {
      clearTimeout(timer);
    }
  }
  private getToken() {
    return (this.token ??= (async () => {
      const old = await this.store.get();
      if (old) return old;
      const data = await this.request("/v1/devices", "POST", undefined, false);
      if (!/^[a-f0-9]{64}$/.test(data.token))
        throw new Error("端末の登録応答を読めません");
      await this.store.set(data.token);
      return data.token as string;
    })().catch((e) => {
      this.token = undefined;
      throw e;
    }));
  }
  quota = async (): Promise<Quota> => {
    const reply = (await this.request("/v1/quota")) as Quota;
    await this.checkQuotaPlan(reply);
    return reply;
  };
  checkQuotaPlan = async (reply: Quota) => {
    const access = this.access.snapshot;
    // 前面で無期限招待の取消などがあり、回数APIのプランが確認済みの権利と食い違うときは
    // 権利を照会し直す。未確認の間は起動時の照会に任せ、同時照会は既存のpendingで集約する。
    // 照会に失敗しても回数APIの応答自体は捨てず、画面側で不一致として残数を隠す。
    if (
      access.checked &&
      (access.offline || reply.paid !== access.entitlement.paid)
    ) {
      await this.access.refresh().catch(() => {});
    }
  };
  // 新規解析は全局 std だけを受け付ける。旧 precise は送信せず、応答不明の回収も std だけ。
  create = async (input: Input): Promise<Reply> => {
    if (input.mode !== "std") throw new ApiError(400, "invalid_mode");
    return this.request("/v1/jobs", "POST", {
      initial: input.initial,
      moves: input.moves,
      mode: "std",
    });
  };
  get = (id: string, from: number): Promise<Reply> =>
    this.request(`/v1/jobs/${encodeURIComponent(id)}?from=${from}`);
  realtime = async (): Promise<RealtimeReply> => {
    const reply = await this.request("/v1/realtime");
    // 350msの進捗取得ごとに権利GETを重ねず、変更の兆候があるときだけ再確認する。
    if (
      !this.access.snapshot.checked ||
      reply.paid !== this.access.snapshot.entitlement.paid
    )
      await this.access.refresh();
    return { ...reply, paid: this.access.snapshot.entitlement.paid };
  };
  startRealtime = (input: RealtimeInput): Promise<RealtimeReply> =>
    this.requirePaid().then(() =>
      this.request("/v1/realtime", "POST", {
        initial: input.initial,
        moves: input.moves,
        hold: input.hold,
      }),
    );
  updateRealtime = (
    id: string,
    input: RealtimeInput,
    sequence: number,
  ): Promise<RealtimeReply> =>
    this.requirePaid().then(() =>
      this.request(`/v1/realtime/${encodeURIComponent(id)}`, "PUT", {
        initial: input.initial,
        moves: input.moves,
        hold: input.hold,
        sequence,
      }),
    );
  stopRealtime = (id: string): Promise<RealtimeReply> =>
    this.request(`/v1/realtime/${encodeURIComponent(id)}`, "DELETE");
  cancel = (id: string): Promise<Reply> =>
    this.request(`/v1/jobs/${encodeURIComponent(id)}`, "DELETE");
}
export function errorText(error: unknown) {
  if (error instanceof AnalysisConfigurationError) return error.message;
  if (!(error instanceof ApiError))
    return "通信できません。つながると解析できます";
  if (error.status === 429 && error.code === "daily_limit")
    return "今日の解析の上限に達しました";
  return (
    (
      {
        400:
          error.code === "invalid_mode"
            ? "この解析は現在受け付けられません。アプリを更新してください"
            : "解析の依頼を確認できませんでした",
        401: "端末の登録を確認できません。データは消さずにお問い合わせください",
        403: "この機能は有料プランで使えます",
        404: "サーバーの解析の保存期間が過ぎました。もう一度解析できます",
        413: "棋譜が長すぎます。解析は512手までです",
        429: "リクエストが多すぎます。少し待ってからお試しください",
        503: "いまは解析を受け付けていません。時間をおいてお試しください",
      } as Record<number, string>
    )[error.status] ||
    "解析を終えられませんでした。回数は減っていません。もう一度試せます"
  );
}

export function retryAfterSeconds(value: string | null, now = Date.now()) {
  if (!value) return undefined;
  const seconds = /^\d+$/.test(value)
    ? Number(value)
    : Math.ceil((Date.parse(value) - now) / 1000);
  return Number.isFinite(seconds) ? Math.max(0, seconds) : undefined;
}

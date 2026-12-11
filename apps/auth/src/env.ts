export interface Env {
  SMS_RATE_LIMIT: RateLimit;
  /** Google OAuth 客户端（类型选「电视和受限输入设备」），用 Worker Secret 配置 */
  YOUTUBE_CLIENT_ID?: string;
  YOUTUBE_CLIENT_SECRET?: string;
}

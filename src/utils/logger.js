import pino from "pino";
const logger = pino({
  transport: {
    target: "pino-pretty",
  },

  redact: {
    paths: [
      "req.headers.authorization",
      "req.headers.cookie",
      "access_token",
      "refresh_token",
    ],
    censor: "[REDACTED]",
  },
});

export default logger;
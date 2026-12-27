import { Worker } from "bullmq";
import Redis from "ioredis";
import { processMetaLead } from "../services/ProcessMetaLead.js";

let worker = null;

export const startWebhookWorker = () => {
  if (worker) return;
  if (!process.env.REDIS_URL) {
    console.log("WEBHOOK WORKER NOT STARTED - REDIS DISABLED");
    return;
  }

  const connection = new Redis(process.env.REDIS_URL, {
    maxRetriesPerRequest: null,
  });

  worker = new Worker(
    "meta-webhooks",
    async (job) => {
      const { payload, eventId } = job.data;
      await processMetaLead({ payload, eventId });
    },
    { connection }
  );

  worker.on("completed", (job) => {
    console.log("WEBHOOK JOB COMPLETED:", job.id);
  });

  worker.on("failed", (job, err) => {
    console.error("WEBHOOK JOB FAILED:", job?.id, err?.message);
  });

  console.log("WEBHOOK WORKER STARTED");
};

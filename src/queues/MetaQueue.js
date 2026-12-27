import { Queue } from "bullmq";
import Redis from "ioredis";
let metaQueue = null; // add extra line for by pass redis 
if (process.env.REDIS_URL) {
const connection = new Redis(process.env.REDIS_URL);
// remove const bottom function const metaQueue
 metaQueue = new Queue(
  "meta-webhooks",
  { connection }
);
}

export default metaQueue;
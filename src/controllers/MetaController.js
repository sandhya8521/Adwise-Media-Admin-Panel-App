import crypto from "crypto";
import pool from "../config/db.js";
import metaQueue from "../../src/queues/MetaQueue.js";
import { processMetaLead } from "../services/ProcessMetaLead.js"

export const verifyWebhook = async (req, res) => {
  try {
    const mode = req.query["hub.mode"];
    const token = req.query["hub.verify_token"];
    const challenge = req.query["hub.challenge"];

    console.log("META VERIFY REQUEST");
    console.log("MODE:", mode);
    console.log("TOKEN:", token);

    if (
      mode === "subscribe" &&
      token === process.env.META_VERIFY_TOKEN
    ) {
      console.log("WEBHOOK VERIFIED SUCCESSFULLY");
      return res.status(200).send(challenge);
    }

    console.log("WEBHOOK VERIFICATION FAILED");
    return res.sendStatus(403);
  } catch (error) {
    console.error("VERIFY WEBHOOK ERROR:", error);
    return res.sendStatus(500);
  }
};

export const receiveWebhook = async (req, res) => {
  console.log("====================================");
  console.log("META WEBHOOK RECEIVED");
  console.log("TIME:", new Date().toISOString());
  console.log("BODY:", JSON.stringify(req.body, null, 2));
  console.log("====================================");

  try {
    console.log("STEP 1 - READING SIGNATURE");

    const signature =
      req.headers["x-hub-signature-256"];

    console.log("STEP 2 - SIGNATURE HEADER:");
    console.log(signature);

    if (!signature) {
      console.log("FAILED - NO SIGNATURE HEADER");

      return res.status(401).json({
        message: "Invalid signature",
      });
    }

    console.log("STEP 3 - GENERATING SIGNATURE");

    const expectedSignature =
      "sha256=" +
      crypto
        .createHmac(
          "sha256",
          process.env.META_APP_SECRET
        )
        .update(req.rawBody)
        .digest("hex");

    console.log("STEP 4 - GENERATED SIGNATURE");
    console.log("META SIGNATURE:", signature);
    console.log(
      "SERVER SIGNATURE:",
      expectedSignature
    );

    if (signature !== expectedSignature) {
      console.log("FAILED - SIGNATURE MISMATCH");

      return res.status(401).json({
        message: "Signature mismatch",
      });
    }

    console.log(
      "STEP 5 - SIGNATURE VERIFIED"
    );

    const entries = req.body.entry || [];

    console.log(
      "STEP 6 - TOTAL ENTRIES:",
      entries.length
    );

    for (const entry of entries) {
      console.log("PROCESSING ENTRY");
      console.log(entry);

      const changes = entry.changes || [];

      console.log(
        "TOTAL CHANGES:",
        changes.length
      );

      for (const change of changes) {
        console.log(
          "PROCESSING CHANGE:"
        );
        console.log(change);

        const eventId =
          change?.value?.leadgen_id ||
          crypto.randomUUID();

        console.log(
          "EVENT ID:",
          eventId
        );

        console.log(
          "STEP 7 - INSERTING WEBHOOK LOG"
        );

        const result = await pool.query(
          `
          INSERT INTO meta_webhook_logs
          (
            event_id,
            event_type,
            source_page_id,
            payload
          )
          VALUES ($1,$2,$3,$4)
          ON CONFLICT (event_id)
          DO NOTHING
          RETURNING *
          `,
          [
            eventId,
            change.field,
            entry.id,
            change,
          ]
        );

        console.log(
          "WEBHOOK LOG INSERT RESULT:"
        );
        console.log(result.rowCount);

        console.log(
          "STEP 8 - CHECKING REDIS QUEUE"
        );

        console.log(
          "META QUEUE EXISTS:",
          !!metaQueue
        );
 // processMetaLeads.js file update
        if (metaQueue) {
  console.log(
    "ADDING JOB TO QUEUE"
  );

  await metaQueue.add(
    "process-meta-webhook",
    {
      eventId,
      payload: change,
    },
    {
      attempts: 5,
      backoff: {
        type: "exponential",
        delay: 5000,
      },
      removeOnComplete: 100,
      removeOnFail: 500,
    }
  );

  console.log(
    "QUEUE JOB ADDED"
  );
} else {
  console.log(
    "REDIS DISABLED - PROCESSING DIRECTLY"
  );

  await processMetaLead({
    eventId,
    payload: change,
  });

  console.log(
    "DIRECT PROCESSING COMPLETE"
  );
}
}
    }    
    // change top line complete. 
    console.log(
      "STEP 9 - WEBHOOK PROCESSING COMPLETE"
    );

    return res.sendStatus(200);
  } catch (error) {
    console.error(
      "WEBHOOK PROCESSING ERROR:"
    );
    console.error(error);

    return res.sendStatus(500);
  }
};
  
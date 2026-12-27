import {
  addDesignFile,
  createDesignRequest,
  imageType,
} from "../services/DesignRequestService.js";

const text = (value, max) =>
  typeof value === "string" && value.trim() ? value.trim().slice(0, max) : null;

const isId = (value) => /^\d{1,9}$/.test(value);

const fail = (res, status, message) => res.status(status).json({ success: false, message });

export const addDesignRequest = async (req, res) => {
  try {
    const request = {
      made_by: req.body?.made_by,
      headline: text(req.body?.headline, 200),
      language: text(req.body?.language, 40),
      phone: text(req.body?.phone, 20),
      sample: text(req.body?.sample, 60),
      notes: text(req.body?.notes, 1000),
    };
    if (!["designer", "customer"].includes(request.made_by)) {
      return fail(res, 400, "Choose who makes the ad image.");
    }
    if (request.made_by === "designer" && (!request.headline || !request.phone)) {
      return fail(res, 400, "Enter the ad message and phone number.");
    }
    const id = await createDesignRequest(req.user.id, req.business.id, request);
    return res.status(201).json({ success: true, id });
  } catch (error) {
    console.error("[ADD_DESIGN_REQUEST_ERROR]", error);
    return fail(res, 500, "Could not save the design details.");
  }
};

export const uploadDesignFile = async (req, res) => {
  try {
    const { kind } = req.query;
    if (!isId(req.params.id) || !["logo", "photo", "ad"].includes(kind)) {
      return fail(res, 400, "Invalid upload.");
    }
    const mime = imageType(req.body);
    if (!mime) return fail(res, 400, "Use a JPG, PNG or WebP image.");

    const saved = await addDesignFile(req.user.id, req.params.id, kind, mime, req.body);
    return saved
      ? res.status(201).json({ success: true })
      : fail(res, 404, "Design request not found.");
  } catch (error) {
    console.error("[UPLOAD_DESIGN_FILE_ERROR]", error);
    return fail(res, 500, "Could not save the image.");
  }
};

import { createBusiness, listBusinesses } from "../services/BusinessService.js";

const clean = (value) => (typeof value === "string" ? value.trim() : "");

export const getBusinesses = async (req, res) => {
  try {
    return res
      .status(200)
      .json({ success: true, businesses: await listBusinesses(req.user.id) });
  } catch (error) {
    console.error("[GET_BUSINESSES_ERROR]", error);
    return res
      .status(500)
      .json({ success: false, message: "Failed to fetch businesses" });
  }
};

export const addBusiness = async (req, res) => {
  const name = clean(req.body?.name);
  const category = clean(req.body?.category);
  const phone = clean(req.body?.phone);

  const problem =
    !name || name.length > 100
      ? "Enter a business name (up to 100 characters)."
      : !category || category.length > 100
      ? "Select a business category."
      : !/^\+?\d{10,15}$/.test(phone)
      ? "Enter a valid mobile number."
      : null;
  if (problem) return res.status(400).json({ success: false, message: problem });

  try {
    const business = await createBusiness(req.user.id, { name, category, phone });
    return res.status(201).json({ success: true, business });
  } catch (error) {
    if (error.code === "23505") {
      return res.status(409).json({
        success: false,
        message: "You already have a business with this name.",
      });
    }
    console.error("[ADD_BUSINESS_ERROR]", error);
    return res
      .status(500)
      .json({ success: false, message: "Failed to add business" });
  }
};

import pool from "../config/db.js";
const createActivity = async ({
  userId,
  actorId = null,
  actorRole = "user",
  activityType,
  activityCategory,
  title,
  subtitle = "",
  metadata = {},
  entityId = null,
  entityType = null,
  isAdminAction = false,
}) => {
  try {
    // =====================================================
    // REQUIRED VALIDATIONS
    // =====================================================

    if (!userId) {
      throw new Error("createActivity: userId is required");
    }

    if (!activityType) {
      throw new Error("createActivity: activityType is required");
    }

    if (!activityCategory) {
      throw new Error("createActivity: activityCategory is required");
    }

    if (!title) {
      throw new Error("createActivity: title is required");
    }

    // =====================================================
    // SAFE METADATA HANDLING
    // =====================================================

    const safeMetadata =
      metadata &&
      typeof metadata === "object" &&
      !Array.isArray(metadata)
        ? metadata
        : {};

    // =====================================================
    // INSERT QUERY
    // =====================================================

    const query = `
      INSERT INTO dashboard_recent_activities (
        user_id,
        actor_id,
        actor_role,
        activity_type,
        activity_category,
        title,
        subtitle,
        metadata,
        entity_id,
        entity_type,
        is_admin_action
      )
      VALUES (
        $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11
      )

      ON CONFLICT DO NOTHING

      RETURNING
        id,
        user_id,
        activity_type,
        activity_category,
        title,
        created_at
    `;

    const values = [
      userId,
      actorId,
      actorRole,
      activityType,
      activityCategory,
      title,
      subtitle,
      JSON.stringify(safeMetadata),
      entityId,
      entityType,
      isAdminAction,
    ];

    const result = await pool.query(query, values);

    // =====================================================
    // DUPLICATE HANDLING
    // =====================================================

    if (result.rowCount === 0) {
      console.warn(
        `[RECENT_ACTIVITY_DUPLICATE] activity skipped`
      );

      return {
        success: true,
        duplicate: true,
      };
    }

    // =====================================================
    // SUCCESS RESPONSE
    // =====================================================

    return {
      success: true,
      duplicate: false,
      activity: result.rows[0],
    };
  } catch (error) {
    // =====================================================
    // ERROR LOGGING
    // =====================================================

    console.error(
      "[RECENT_ACTIVITY_CREATE_ERROR]",
      {
        message: error.message,
        stack: error.stack,
        activityType,
        activityCategory,
        userId,
      }
    );

    return {
      success: false,
      error: error.message,
    };
  }
};

export  {
  createActivity,
};
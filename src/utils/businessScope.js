// SQL conditions that limit a query to one business. `b` is the placeholder for
// the business id, `d` for the account's default business id. $1 must be the
// user id. Rows without a business belong to the default one.

export const rowInBusiness = (alias, b, d) =>
  `COALESCE(${alias}.business_id, ${d}::int) = ${b}::int`;

/** Campaigns (and so their leads) belong to the business of their Page. */
export const campaignInBusiness = (alias, b, d) => `COALESCE((
        SELECT scope_page.business_id
        FROM facebook_pages scope_page
        INNER JOIN businesses scope_business
          ON scope_business.id = scope_page.business_id
        WHERE scope_page.page_id = ${alias}.page_id
          AND scope_business.user_id = $1
      ), ${d}::int) = ${b}::int`;

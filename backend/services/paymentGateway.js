import crypto from "node:crypto";
import db from "../config/db.js";

const secureHash = (fields, salt = process.env.JAZZCASH_INTEGRITY_SALT || "") => {
  const payload = Object.keys(fields).filter((key) => key.startsWith("pp_") && key !== "pp_SecureHash" && fields[key] !== "").sort().map((key) => String(fields[key])).join("&");
  return crypto.createHmac("sha256", salt).update(payload).digest("hex").toUpperCase();
};
const verifyHash = (fields) => {
  if (!process.env.JAZZCASH_INTEGRITY_SALT || !fields.pp_SecureHash) return false;
  const expected = Buffer.from(secureHash(fields)); const received = Buffer.from(String(fields.pp_SecureHash));
  return expected.length === received.length && crypto.timingSafeEqual(expected, received);
};
const jazzcash = {
  name: "JazzCash",
  configured: () => Boolean(process.env.JAZZCASH_MERCHANT_ID && process.env.JAZZCASH_PASSWORD && process.env.JAZZCASH_INTEGRITY_SALT),
  createCheckout: ({ fee, student, merchant_ref }) => {
    const now = new Date(); const stamp = `${now.getFullYear()}${String(now.getMonth()+1).padStart(2,"0")}${String(now.getDate()).padStart(2,"0")}${String(now.getHours()).padStart(2,"0")}${String(now.getMinutes()).padStart(2,"0")}${String(now.getSeconds()).padStart(2,"0")}`;
    const fields = { pp_Version: "2.0", pp_TxnType: "MWALLET", pp_Language: "EN", pp_MerchantID: process.env.JAZZCASH_MERCHANT_ID, pp_Password: process.env.JAZZCASH_PASSWORD, pp_TxnRefNo: merchant_ref, pp_Amount: String(Math.round(Number(fee.amount) * 100)), pp_TxnCurrency: "PKR", pp_TxnDateTime: stamp, pp_BillReference: String(fee.challan_no).slice(0, 20), pp_Description: `SMIU fee ${fee.challan_no}`.slice(0, 200), pp_ReturnURL: process.env.JAZZCASH_RETURN_URL };
    fields.pp_SecureHash = secureHash(fields);
    return { mode: "live", endpoint: process.env.JAZZCASH_ENDPOINT_URL, fields };
  },
  verify: verifyHash,
};
const sandbox = { name: "JazzCash", createCheckout: ({ merchant_ref }) => ({ mode: "sandbox", merchant_ref }), verify: () => true };
export const gateways = { jazzcash, sandbox };
export async function initiateFeePayment({ fee, student, provider = process.env.PAYMENT_PROVIDER || "jazzcash" }) {
  const adapter = gateways[provider] || gateways.jazzcash;
  // Temporarily forced to sandbox for demo — change back to `live ? adapter : sandbox` for live JazzCash
  const live = false; // adapter === jazzcash && adapter.configured();
  const selected = live ? adapter : sandbox;
  const merchant_ref = `SMIU-${fee.id}-${crypto.randomBytes(8).toString("hex").toUpperCase()}`;
  await db.query(
    "INSERT INTO payment_transactions (fee_id, student_id, provider, merchant_ref, amount, currency, status) VALUES (?, ?, ?, ?, ?, ?, 'Initiated')",
    [fee.id, student.id, selected.name, merchant_ref, fee.amount, process.env.PAYMENT_CURRENCY || "PKR"]
  );
  return { merchant_ref, checkout: selected.createCheckout({ fee, student, merchant_ref }), provider: selected.name };
}

export async function verifyAndCompletePayment({ merchant_ref, gateway_txn_id = null, status = "Success", raw_response = {} }) {
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const [[txn]] = await connection.query("SELECT * FROM payment_transactions WHERE merchant_ref = ? FOR UPDATE", [merchant_ref]);
    if (!txn) throw Object.assign(new Error("Payment transaction not found."), { statusCode: 404 });
    if (txn.status === "Success") { await connection.commit(); return { success: true, transaction_ref: txn.merchant_ref, fee_id: txn.fee_id }; }
    if (status !== "Success") {
      await connection.query("UPDATE payment_transactions SET status = 'Failed', gateway_txn_id = ?, raw_response = ? WHERE merchant_ref = ?", [gateway_txn_id, JSON.stringify(raw_response), merchant_ref]);
      await connection.commit(); return { success: false, transaction_ref: merchant_ref, fee_id: txn.fee_id };
    }
    await connection.query("UPDATE payment_transactions SET status = 'Success', gateway_txn_id = ?, raw_response = ? WHERE merchant_ref = ?", [gateway_txn_id, JSON.stringify(raw_response), merchant_ref]);
    await connection.query("UPDATE fees SET status = 'Paid', payment_gateway = 'JazzCash', transaction_ref = ?, paid_at = NOW() WHERE id = ?", [gateway_txn_id || merchant_ref, txn.fee_id]);
    await connection.commit(); return { success: true, transaction_ref: gateway_txn_id || merchant_ref, fee_id: txn.fee_id };
  } catch (error) { await connection.rollback(); throw error; } finally { connection.release(); }
}

export const verifyJazzCashResponse = (payload) => jazzcash.verify(payload);

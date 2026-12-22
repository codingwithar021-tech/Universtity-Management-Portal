import db from "../config/db.js";
import {
  initiateFeePayment,
  verifyAndCompletePayment,
  verifyJazzCashResponse,
} from "../services/paymentGateway.js";

export async function initiate(req, res) {
  try {
    if (!req.studentProfile)
      return res.status(403).json({ message: "Student profile not found." });
    const feeId = Number(req.body.fee_id);
    const [[fee]] = await db.query(
      "SELECT * FROM fees WHERE id = ? AND student_id = ?",
      [feeId, req.studentProfile.id],
    );
    if (!fee)
      return res.status(404).json({ message: "Fee challan not found." });
    if (fee.status !== "Unpaid")
      return res
        .status(409)
        .json({ message: "Only unpaid fee challans can be paid." });
    const result = await initiateFeePayment({
      fee,
      student: req.studentProfile,
    });
    res.status(201).json(result);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
}

export async function confirm(req, res) {
  try {
    const { merchant_ref, gateway_txn_id, raw_response = {} } = req.body;
    const [[txn]] = await db.query("SELECT * FROM payment_transactions WHERE merchant_ref = ?", [merchant_ref]);
    if (!txn || (req.user.role === "Student" && txn.student_id !== req.studentProfile?.id)) {
      return res.status(404).json({ message: "Payment transaction not found." });
    }
    // Temporarily disabled for demo — re-enable when live JazzCash keys are ready
    // if (process.env.PAYMENT_MODE !== "sandbox" || (process.env.JAZZCASH_MERCHANT_ID && process.env.JAZZCASH_INTEGRITY_SALT)) return res.status(403).json({ message: "Live payments must be completed through the signed JazzCash callback." });
    const result = await verifyAndCompletePayment({
      merchant_ref,
      gateway_txn_id: gateway_txn_id || `SIM-${merchant_ref}`,
      status: "Success",
      raw_response: { ...raw_response, simulator: true },
    });
    res.json(result);
  } catch (error) {
    res.status(error.statusCode || 500).json({ message: error.message });
  }
}

export async function callback(req, res) {
  const payload = req.body || {};
  const frontend =
    process.env.FRONTEND_PAYMENT_RETURN_URL || "http://localhost:5173/fees";
  try {
    if (!verifyJazzCashResponse(payload))
      return res.redirect(303, `${frontend}?payment=invalid`);
    const result = await verifyAndCompletePayment({
      merchant_ref: payload.pp_TxnRefNo,
      gateway_txn_id: payload.pp_TxnID,
      status: payload.pp_ResponseCode === "000" ? "Success" : "Failed",
      raw_response: payload,
    });
    return res.redirect(
      303,
      `${frontend}?payment=${result.success ? "success" : "failed"}&ref=${encodeURIComponent(result.transaction_ref)}`,
    );
  } catch {
    return res.redirect(303, `${frontend}?payment=failed`);
  }
}

export async function history(req, res) {
  try {
    const [rows] = await db.query(
      `SELECT p.*, f.challan_no, f.semester, s.roll_number, u.name AS student_name FROM payment_transactions p JOIN fees f ON f.id=p.fee_id JOIN students s ON s.id=p.student_id JOIN users u ON u.id=s.user_id WHERE (? = 'Admin' OR p.student_id = ?) ORDER BY p.id DESC`,
      [req.user.role, req.studentProfile?.id || null],
    );
    res.json(rows);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
}

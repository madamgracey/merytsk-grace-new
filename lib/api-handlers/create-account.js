
"use strict";

const crypto = require("crypto");
const { promisify } = require("util");

const scrypt = promisify(crypto.scrypt);

const {
  readJSON,
  writeJSON
} = require("../github-storage");

const PAYMENTS_FILE = "data/payments.json";
const USERS_FILE = "data/users.json";
const SETTINGS_FILE = "data/admin-settings.json";

const MOVANTRA_SLUG = "2d1edebc57";

const CHECKOUT_URL =
  `https://api.movantrapay.com/v1/checkout/${MOVANTRA_SLUG}/initiate`;

const DYNAMIC_PAGA_URL =
  "https://api.movantrapay.com/v1/paga/dynamic-accounts";

const DEFAULT_SETTINGS = {
  paymentMethods: {
    dynamicPaga: false,
    virtualPaga: false,
    dynamicPalmpay: false,
    movantraCheckout: true
  },
  activationFees: {
    creator: 20500,
    master: 15500,
    director: 10500,
    novice: 5500,
    trial: 3500
  }
};

const VALID_PACKAGES = [
  "creator",
  "master",
  "director",
  "novice",
  "trial"
];

function send(res, status, data) {
  return res.status(status).json(data);
}

function getBody(req) {
  if (req.body && typeof req.body === "object") {
    return req.body;
  }

  if (typeof req.body === "string") {
    try {
      return JSON.parse(req.body);
    } catch {
      return {};
    }
  }

  return {};
}

function normalizeEmail(value) {
  return String(value || "").trim().toLowerCase();
}

function normalizePhone(value) {
  return String(value || "").replace(/\D/g, "");
}

function makeId() {
  return "mt_" + Date.now() + "_" +
    crypto.randomBytes(8).toString("hex");
}

function makeReference() {
  return "mt_" + Date.now() + "_" +
    crypto.randomBytes(5).toString("hex");
}

function hashToken(token) {
  return crypto.createHash("sha256")
    .update(String(token))
    .digest("hex");
}

async function hashPassword(password) {
  const salt = crypto.randomBytes(16);

  const derivedKey = await scrypt(
    password,
    salt,
    64
  );

  return [
    "scrypt",
    salt.toString("hex"),
    derivedKey.toString("hex")
  ].join("$");
}

function safeArray(data, key) {
  if (Array.isArray(data)) return data;

  return Array.isArray(data && data[key])
    ? data[key]
    : [];
}

function mergeSettings(defaults, saved) {
  return {
    ...defaults,
    ...(saved || {}),
    paymentMethods: {
      ...defaults.paymentMethods,
      ...((saved && saved.paymentMethods) || {})
    },
    activationFees: {
      ...defaults.activationFees,
      ...((saved && saved.activationFees) || {})
    }
  };
}

function getPackageAmount(packageId, settings) {
  const fees = settings.activationFees || {};
  const defaults = DEFAULT_SETTINGS.activationFees;

  const amount = Number(
    fees[packageId] !== undefined
      ? fees[packageId]
      : defaults[packageId]
  );

  return Number.isFinite(amount) && amount > 0
    ? amount
    : null;
}

function getSelectedMethod(settings) {
  const methods = settings.paymentMethods || {};

  const enabled = [
    "dynamicPaga",
    "virtualPaga",
    "dynamicPalmpay",
    "movantraCheckout"
  ].filter(key => methods[key] === true);

  return enabled.length === 1 ? enabled[0] : null;
}

function getProviderObject(result) {
  if (result && result.account) return result.account;
  if (result && result.data) return result.data;
  return result || {};
}

function validateSignup(body) {
  const firstName = String(body.firstName || "").trim();
  const lastName = String(body.lastName || "").trim();
  const email = normalizeEmail(body.email);
  const phone = String(body.phone || "").trim();
  const country = String(body.country || "").trim();
  const countryCode = String(body.countryCode || "").trim();
  const username = String(body.username || "").trim();
  const password = String(body.password || "");
  const referredBy = String(body.referredBy || "")
    .trim()
    .replace(/^@/, "")
    .toLowerCase();

  if (!firstName || !lastName) {
    return { error: "First name and last name are required." };
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { error: "Enter a valid email address." };
  }

  if (normalizePhone(phone).length < 7 ||
      normalizePhone(phone).length > 16) {
    return { error: "Enter a valid phone number." };
  }

  if (!country || !countryCode) {
    return { error: "Country details are required." };
  }

  if (!/^[a-zA-Z0-9]{1,10}$/.test(username)) {
    return { error: "Username must contain 1–10 letters or numbers." };
  }

  if (password.length < 8) {
    return { error: "Password must contain at least 8 characters." };
  }

  return {
    account: {
      firstName,
      lastName,
      fullName: firstName + " " + lastName,
      email,
      phone,
      country,
      countryCode,
      username,
      password,
      referredBy
    }
  };
}

async function createMovantraCheckout(account, amountKobo) {
  const response = await fetch(CHECKOUT_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      customer_name: account.fullName,
      customer_email: account.email,
      customer_phone: account.phone,
      amount_kobo: amountKobo
    })
  });

  const result = await response.json().catch(() => ({}));

  if (!response.ok || !result.payment) {
    console.error("[MERRYTASK MOVANTRA ERROR]", result);

    throw new Error(
      result.message ||
      "Unable to generate Movantra payment account."
    );
  }

  const checkout = result.payment;

  const reference = String(checkout.reference || "").trim();
  const accountNumber = String(checkout.account_number || "").trim();
  const accountName = String(checkout.account_name || "").trim();
  const bankName = String(checkout.bank_name || "").trim();

  const returnedAmount = Number(
    checkout.total_kobo || checkout.amount_kobo
  );

  if (
    !reference ||
    !accountNumber ||
    !accountName ||
    !bankName ||
    returnedAmount !== amountKobo
  ) {
    console.error("[MERRYTASK INVALID CHECKOUT]", checkout);

    throw new Error(
      "Movantra returned invalid payment details."
    );
  }

  const parsedExpiry = checkout.expires_at
    ? new Date(checkout.expires_at)
    : null;

  const expiresAt =
    parsedExpiry && !Number.isNaN(parsedExpiry.getTime())
      ? parsedExpiry.toISOString()
      : new Date(Date.now() + 30 * 60 * 1000).toISOString();

  return {
    provider: "movantra",
    method: "checkout",
    reference,
    accountNumber,
    accountName,
    bankName,
    expiresAt
  };
}

async function createDynamicPagaAccount(account, amountKobo) {
  const secretKey = String(
    process.env.MOVANTRA_SECRET_KEY || ""
  ).trim();

  if (!secretKey) {
    throw new Error(
      "Dynamic Paga is not configured. Missing MOVANTRA_SECRET_KEY."
    );
  }

  const reference = makeReference();

  const response = await fetch(DYNAMIC_PAGA_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Accept": "application/json",
      "Authorization": "Bearer " + secretKey
    },
    body: JSON.stringify({
      amount_kobo: amountKobo,
      customer_name: account.fullName,
      customer_email: account.email,
      customer_phone: account.phone,
      reference,
      expiry_minutes: 30
    })
  });

  const result = await response.json().catch(() => ({}));

  if (!response.ok || result.status !== true) {
    console.error("[MERRYTASK DYNAMIC PAGA ERROR]", result);

    throw new Error(
      result.message ||
      result.error ||
      "Unable to generate Dynamic Paga account."
    );
  }

  const providerAccount = getProviderObject(result);

  const returnedReference = String(
    providerAccount.reference || result.reference || reference
  ).trim();

  const accountNumber = String(
    providerAccount.account_number || result.account_number || ""
  ).trim();

  const accountName = String(
    providerAccount.account_name || result.account_name || ""
  ).trim();

  const bankName = String(
    providerAccount.bank_name || result.bank_name || ""
  ).trim();

  const returnedAmount = Number(
    providerAccount.amount_kobo !== undefined
      ? providerAccount.amount_kobo
      : result.amount_kobo
  );

  if (
    !returnedReference ||
    !accountNumber ||
    !accountName ||
    !bankName ||
    returnedAmount !== amountKobo
  ) {
    console.error(
      "[MERRYTASK INVALID DYNAMIC PAGA ACCOUNT]",
      result
    );

    throw new Error(
      "Dynamic Paga returned incomplete or invalid account details."
    );
  }

  const rawExpiry =
    providerAccount.expires_at || result.expires_at;

  const parsedExpiry = rawExpiry
    ? new Date(rawExpiry)
    : null;

  const expiresAt =
    parsedExpiry && !Number.isNaN(parsedExpiry.getTime())
      ? parsedExpiry.toISOString()
      : new Date(Date.now() + 30 * 60 * 1000).toISOString();

  return {
    provider: "movantra",
    method: "dynamic_paga",
    reference: returnedReference,
    accountNumber,
    accountName,
    bankName,
    expiresAt,
    feeKobo: Number(
      providerAccount.fee_kobo || result.fee_kobo || 0
    ),
    netKobo: Number(
      providerAccount.net_kobo || result.net_kobo || 0
    )
  };
}

module.exports = async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  res.setHeader("Cache-Control", "no-store");

  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  if (req.method !== "POST") {
    return send(res, 405, {
      success: false,
      message: "Method not allowed."
    });
  }

  try {
    const body = getBody(req);

    const packageId = String(
      body.packageId || body.package_id || ""
    ).trim().toLowerCase();

    if (!VALID_PACKAGES.includes(packageId)) {
      return send(res, 400, {
        success: false,
        message: "Select a valid activation package."
      });
    }

    const validation = validateSignup(body);

    if (validation.error) {
      return send(res, 400, {
        success: false,
        message: validation.error
      });
    }

    const account = validation.account;

    const [
      settingsResult,
      usersResult,
      paymentsResult
    ] = await Promise.all([
      readJSON(SETTINGS_FILE, DEFAULT_SETTINGS),
      readJSON(USERS_FILE, { users: [] }),
      readJSON(PAYMENTS_FILE, { payments: [] })
    ]);

    const settings = mergeSettings(
      DEFAULT_SETTINGS,
      settingsResult.data
    );

    const selectedMethod = getSelectedMethod(settings);

    if (!selectedMethod) {
      return send(res, 409, {
        success: false,
        message: "No payment method is currently enabled. Please contact support."
      });
    }

    if (
      !["dynamicPaga", "movantraCheckout"].includes(selectedMethod)
    ) {
      return send(res, 503, {
        success: false,
        message: "The selected payment method is not available yet."
      });
    }

    const amount = getPackageAmount(packageId, settings);

    if (amount === null) {
      return send(res, 400, {
        success: false,
        message: "Invalid activation package or activation fee."
      });
    }

    const users = safeArray(usersResult.data, "users");
    const payments = safeArray(paymentsResult.data, "payments");

    const existingUser = users.find(user =>
      normalizeEmail(user.email) === account.email ||
      normalizePhone(user.phone) === normalizePhone(account.phone)
    );

    if (existingUser) {
      return send(res, 409, {
        success: false,
        message: "An account with this email or phone already exists. Please log in."
      });
    }

    const existingPendingPayment = payments.find(payment =>
      payment &&
      payment.activation === true &&
      payment.status === "pending" &&
      (
        normalizeEmail(payment.email) === account.email ||
        normalizePhone(payment.phone) === normalizePhone(account.phone)
      )
    );

    if (
      existingPendingPayment &&
      existingPendingPayment.activationExpiresAt &&
      Date.now() < new Date(
        existingPendingPayment.activationExpiresAt
      ).getTime()
    ) {
      return send(res, 409, {
        success: false,
        message: "You already have a pending activation payment. Please continue with that payment or wait for it to expire."
      });
    }

    const passwordHash = await hashPassword(account.password);

    const amountKobo = amount * 100;

    let providerPayment;

    if (selectedMethod === "dynamicPaga") {
      providerPayment = await createDynamicPagaAccount(
        account,
        amountKobo
      );
    } else {
      providerPayment = await createMovantraCheckout(
        account,
        amountKobo
      );
    }

    const paymentId = makeId();
    const statusToken = crypto.randomBytes(32).toString("hex");
    const now = new Date().toISOString();

    // Supersede previous pending activation payments only
    // after the new payment account has been generated successfully.
    for (const payment of payments) {
      if (
        payment.activation === true &&
        payment.status === "pending" &&
        (
          normalizeEmail(payment.email) === account.email ||
          normalizePhone(payment.phone) === normalizePhone(account.phone)
        )
      ) {
        payment.status = "superseded";
        payment.supersededAt = now;
      }
    }

    payments.push({
      id: paymentId,
      reference: providerPayment.reference,
      customerName: account.fullName,
      firstName: account.firstName,
      lastName: account.lastName,
      fullName: account.fullName,
      name: account.fullName,
      email: account.email,
      phone: account.phone,
      username: account.username,
      country: account.country,
      countryCode: account.countryCode,
      passwordHash,
      referredBy: account.referredBy,
      packageId,
      amount,
      amountKobo,
      provider: providerPayment.provider,
      method: providerPayment.method,
      accountNumber: providerPayment.accountNumber,
      accountName: providerPayment.accountName,
      bankName: providerPayment.bankName,
      feeKobo: providerPayment.feeKobo || 0,
      netKobo: providerPayment.netKobo || 0,
      status: "pending",
      statusTokenHash: hashToken(statusToken),
      activation: true,
      createdAt: now,
      processedAt: null,
      activationExpiresAt: providerPayment.expiresAt
    });

    await writeJSON(
      PAYMENTS_FILE,
      { payments },
      paymentsResult.sha
    );

    return send(res, 200, {
      success: true,
      paymentId,
      statusToken,
      reference: providerPayment.reference,
      packageId,
      amount,
      amount_kobo: amountKobo,
      account_number: providerPayment.accountNumber,
      account_name: providerPayment.accountName,
      bank_name: providerPayment.bankName,
      expires_at: providerPayment.expiresAt,
      status_text: "Awaiting payment",
      payment_method: providerPayment.method
    });

  } catch (error) {
    console.error("[MERRYTASK CREATE ACCOUNT ERROR]", error);

    return send(res, 500, {
      success: false,
      message: error.message ||
        "Unable to create activation payment. Please try again."
    });
  }
};


"use strict";

const crypto = require("crypto");
const { promisify } = require("util");

const { readJSON, writeJSON } = require("../github-storage");

const scrypt = promisify(crypto.scrypt);

const REGISTRATIONS_FILE = "data/registrations.json";
const USERS_FILE = "data/users.json";

const REGISTRATION_DURATION = 24 * 60 * 60 * 1000;

function safeArray(data, key) {
  if (Array.isArray(data)) return data;

  return Array.isArray(data && data[key])
    ? data[key]
    : [];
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

function normalizeUsername(value) {
  return String(value || "").trim().toLowerCase();
}

function getIdempotencyKey(req) {
  const headers = req.headers || {};

  return String(
    headers["idempotency-key"] ||
    headers["Idempotency-Key"] ||
    ""
  ).trim();
}

function getEncryptionKey() {
  const secret = process.env.REGISTRATION_IDEMPOTENCY_SECRET;

  if (!secret || secret.length < 32) {
    throw new Error(
      "REGISTRATION_IDEMPOTENCY_SECRET must contain at least 32 characters."
    );
  }

  return crypto
    .createHash("sha256")
    .update(secret)
    .digest();
}

function encryptToken(token) {
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(12);

  const cipher = crypto.createCipheriv(
    "aes-256-gcm",
    key,
    iv
  );

  const encrypted = Buffer.concat([
    cipher.update(token, "utf8"),
    cipher.final()
  ]);

  return {
    iv: iv.toString("hex"),
    tag: cipher.getAuthTag().toString("hex"),
    data: encrypted.toString("hex")
  };
}

function decryptToken(encryptedToken) {
  const key = getEncryptionKey();

  const decipher = crypto.createDecipheriv(
    "aes-256-gcm",
    key,
    Buffer.from(encryptedToken.iv, "hex")
  );

  decipher.setAuthTag(
    Buffer.from(encryptedToken.tag, "hex")
  );

  return Buffer.concat([
    decipher.update(
      Buffer.from(encryptedToken.data, "hex")
    ),
    decipher.final()
  ]).toString("utf8");
}

function hashIdempotencyKey(key) {
  return crypto
    .createHash("sha256")
    .update(key)
    .digest("hex");
}

function registrationResponse(registration, token, replayed) {
  return {
    success: true,
    message: replayed
      ? "Your previous registration was recovered successfully."
      : "Registration details saved successfully.",
    registrationId: registration.id,
    registrationToken: token,
    user: {
      firstName: registration.firstName,
      lastName: registration.lastName,
      fullName: registration.fullName,
      email: registration.email,
      phone: registration.phone,
      country: registration.country,
      countryCode: registration.countryCode,
      username: registration.username,
      referredBy: registration.referredBy
    }
  };
}

module.exports = async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader(
    "Access-Control-Allow-Methods",
    "POST, OPTIONS"
  );
  res.setHeader(
    "Access-Control-Allow-Headers",
    "Content-Type, Authorization, Idempotency-Key"
  );
  res.setHeader("Cache-Control", "no-store");

  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  if (req.method !== "POST") {
    return res.status(405).json({
      success: false,
      message: "Method not allowed."
    });
  }

  try {
    const body = getBody(req);

    const idempotencyKey = getIdempotencyKey(req);

    if (
      !idempotencyKey ||
      idempotencyKey.length < 16 ||
      idempotencyKey.length > 200
    ) {
      return res.status(400).json({
        success: false,
        message: "A valid registration request key is required."
      });
    }

    const idempotencyKeyHash =
      hashIdempotencyKey(idempotencyKey);

    const firstName = String(body.firstName || "").trim();
    const lastName = String(body.lastName || "").trim();
    const fullName = `${firstName} ${lastName}`.trim();
    const email = normalizeEmail(body.email);
    const phone = String(body.phone || "").trim();
    const country = String(body.country || "").trim();
    const countryCode = String(body.countryCode || "").trim();
    const username = String(body.username || "").trim();
    const password = String(body.password || "");

    const referralInput = String(
      body.referredBy || body.ref || ""
    ).trim();

    if (
      !firstName ||
      !lastName ||
      !email ||
      !phone ||
      !username ||
      !password
    ) {
      return res.status(400).json({
        success: false,
        message: "All required fields must be provided."
      });
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({
        success: false,
        message: "Enter a valid email address."
      });
    }

    if (!/^[a-zA-Z0-9]{1,10}$/.test(username)) {
      return res.status(400).json({
        success: false,
        message: "Username must contain 1 to 10 letters or numbers."
      });
    }

    if (password.length < 8) {
      return res.status(400).json({
        success: false,
        message: "Password must contain at least 8 characters."
      });
    }

    const [usersResult, registrationsResult] = await Promise.all([
      readJSON(USERS_FILE, { users: [] }),
      readJSON(REGISTRATIONS_FILE, { registrations: [] })
    ]);

    const users = safeArray(usersResult.data, "users");
    const registrations = safeArray(
      registrationsResult.data,
      "registrations"
    );

    /*
     * IDEMPOTENCY RECOVERY
     *
     * If this exact signup attempt was already saved,
     * return its original registration token and details.
     */

    const previousAttempt = registrations.find(
      item =>
        item.idempotencyKeyHash === idempotencyKeyHash
    );

    if (previousAttempt) {
      if (previousAttempt.status !== "pending") {
        return res.status(409).json({
          success: false,
          message: "This registration has already been processed. Please log in."
        });
      }

      if (
        Number(previousAttempt.expiresAt || 0) <= Date.now()
      ) {
        return res.status(410).json({
          success: false,
          message: "This registration session has expired. Please start registration again."
        });
      }

      if (!previousAttempt.encryptedRegistrationToken) {
        return res.status(500).json({
          success: false,
          message: "Your registration session could not be recovered. Please contact support."
        });
      }

      const originalToken = decryptToken(
        previousAttempt.encryptedRegistrationToken
      );

      return res.status(200).json(
        registrationResponse(
          previousAttempt,
          originalToken,
          true
        )
      );
    }

    const existingUser = users.find(
      user => normalizeEmail(user.email) === email
    );

    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: "An account with this email already exists."
      });
    }

    const existingRegistration = registrations.find(
      item =>
        normalizeEmail(item.email) === email &&
        item.status === "pending" &&
        Number(item.expiresAt || 0) > Date.now()
    );

    if (existingRegistration) {
      return res.status(409).json({
        success: false,
        message: "A pending registration already exists for this email. Please continue with your existing registration."
      });
    }

    let referredBy = "";

    if (referralInput) {
      if (!/^[a-zA-Z0-9]{1,10}$/.test(referralInput)) {
        return res.status(400).json({
          success: false,
          message: "Invalid referral username."
        });
      }

      const referrer = users.find(
        user =>
          normalizeUsername(user.username) ===
          normalizeUsername(referralInput) &&
          user.status === "active"
      );

      if (!referrer) {
        return res.status(400).json({
          success: false,
          message: "This referral link is invalid or inactive."
        });
      }

      referredBy = referrer.username;
    }

    const salt = crypto.randomBytes(16);

    const derivedKey = await scrypt(
      password,
      salt,
      64
    );

    const passwordHash =
      `scrypt$${salt.toString("hex")}$${derivedKey.toString("hex")}`;

    const registrationId = crypto.randomUUID();

    const registrationToken = crypto
      .randomBytes(32)
      .toString("hex");

    const registrationTokenHash = crypto
      .createHash("sha256")
      .update(registrationToken)
      .digest("hex");

    const encryptedRegistrationToken =
      encryptToken(registrationToken);

    const now = Date.now();

    const registration = {
      id: registrationId,
      firstName,
      lastName,
      fullName,
      email,
      phone,
      country,
      countryCode,
      username,
      referredBy,
      passwordHash,
      registrationTokenHash,
      encryptedRegistrationToken,
      idempotencyKeyHash,
      status: "pending",
      createdAt: new Date(now).toISOString(),
      expiresAt: now + REGISTRATION_DURATION
    };

    registrations.push(registration);

    await writeJSON(
      REGISTRATIONS_FILE,
      { registrations },
      registrationsResult.sha
    );

    return res.status(201).json(
      registrationResponse(
        registration,
        registrationToken,
        false
      )
    );

  } catch (error) {
    console.error(
      "[MERRYTASK REGISTER HANDLER ERROR]",
      error
    );

    return res.status(500).json({
      success: false,
      message: "Registration could not be completed. Please try again."
    });
  }
};

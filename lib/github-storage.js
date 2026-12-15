
"use strict";

const API = "https://api.github.com";
const CACHE_DURATION = 120 * 1000;

const cache = new Map();
const pendingReads = new Map();
const cacheVersions = new Map();

function config() {
  const owner = process.env.GITHUB_OWNER;
  const repo = process.env.GITHUB_REPO;
  const token = process.env.GITHUB_TOKEN;
  const branch = process.env.GITHUB_BRANCH || "main";

  if (!owner || !repo || !token) {
    throw new Error("GitHub storage environment variables are missing.");
  }

  return { owner, repo, token, branch };
}

async function request(path, options = {}) {
  const { token } = config();

  const response = await fetch(`${API}${path}`, {
    ...options,
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${token}`,
      "X-GitHub-Api-Version": "2022-11-28",
      "Content-Type": "application/json",
      ...(options.headers || {})
    }
  });

  const result = await response.json().catch(() => ({}));

  if (!response.ok) {
    const error = new Error(
      `[GitHub ${response.status}] ${result.message || "Unknown API error"} | Endpoint: ${path}`
    );

    error.status = response.status;
    error.githubMessage = result.message || null;
    error.endpoint = path;

    throw error;
  }

  return result;
}

function filePath(path) {
  return path.split("/")
    .filter(Boolean)
    .map(encodeURIComponent)
    .join("/");
}

function cloneData(data) {
  if (data === undefined) return undefined;
  return JSON.parse(JSON.stringify(data));
}

function cacheKey(owner, repo, branch, path) {
  return `${owner}/${repo}/${branch}/${path}`;
}

function saveCache(key, value) {
  cache.set(key, {
    value: cloneData(value),
    expiresAt: Date.now() + CACHE_DURATION
  });
}

async function readJSON(path, fallback = {}) {
  const { owner, repo, branch } = config();
  const key = cacheKey(owner, repo, branch, path);

  const cached = cache.get(key);

  if (cached && cached.expiresAt > Date.now()) {
    return cloneData(cached.value);
  }

  if (cached) cache.delete(key);

  if (pendingReads.has(key)) {
    return cloneData(await pendingReads.get(key));
  }

  const version = cacheVersions.get(key) || 0;

  const readPromise = (async () => {
    try {
      const result = await request(
        `/repos/${owner}/${repo}/contents/${filePath(path)}?ref=${encodeURIComponent(branch)}`
      );

      if (result.type !== "file" || !result.content) {
        throw new Error(`Invalid GitHub file response for ${path}.`);
      }

      const content = Buffer
        .from(result.content, "base64")
        .toString("utf8");

      const data = {
        data: JSON.parse(content),
        sha: result.sha
      };

      if ((cacheVersions.get(key) || 0) === version) {
        saveCache(key, data);
      }

      return data;

    } catch (error) {
      if (error.status === 404) {
        // Confirm that the repository and branch are accessible.
        try {
          await request(
            `/repos/${owner}/${repo}/branches/${encodeURIComponent(branch)}`
          );
        } catch (branchError) {
          throw new Error(
            `GitHub could not find/access repository or branch. ${branchError.message}`
          );
        }

        const missingFile = {
          data: cloneData(fallback),
          sha: null
        };

        if ((cacheVersions.get(key) || 0) === version) {
          saveCache(key, missingFile);
        }

        return missingFile;
      }

      throw error;

    } finally {
      pendingReads.delete(key);
    }
  })();

  pendingReads.set(key, readPromise);

  return cloneData(await readPromise);
}

async function writeJSON(path, data, sha = null) {
  const { owner, repo, branch } = config();

  const encodedPath = filePath(path);
  const endpoint = `/repos/${owner}/${repo}/contents/${encodedPath}`;

  // Always retrieve the latest SHA before updating an existing file.
  let latestSha = null;

  try {
    const existing = await request(
      `${endpoint}?ref=${encodeURIComponent(branch)}`
    );

    if (existing.type !== "file" || !existing.sha) {
      throw new Error(`GitHub did not return a valid file SHA for ${path}.`);
    }

    latestSha = existing.sha;

  } catch (error) {
    if (error.status !== 404) throw error;

    // A 404 may mean the repository or branch is inaccessible.
    try {
      await request(
        `/repos/${owner}/${repo}/branches/${encodeURIComponent(branch)}`
      );
    } catch (branchError) {
      throw new Error(
        `Cannot write ${path}: repository/branch check failed. ${branchError.message}`
      );
    }

    // File genuinely does not exist; GitHub can create it.
    latestSha = null;
  }

  const content = Buffer
    .from(JSON.stringify(data, null, 2), "utf8")
    .toString("base64");

  const payload = {
    message: `Update ${path}`,
    content,
    branch
  };

  if (latestSha) {
    payload.sha = latestSha;
  }

  const result = await request(endpoint, {
    method: "PUT",
    body: JSON.stringify(payload)
  });

  if (!result.content || !result.content.sha) {
    throw new Error(`GitHub did not confirm the saved file SHA for ${path}.`);
  }

  const updatedData = {
    sha: result.content.sha,
    data: cloneData(data)
  };

  const key = cacheKey(owner, repo, branch, path);

  cacheVersions.set(key, (cacheVersions.get(key) || 0) + 1);
  pendingReads.delete(key);
  saveCache(key, updatedData);

  return {
    sha: result.content.sha,
    data: cloneData(data)
  };
}

module.exports = { readJSON, writeJSON };
